import { FrameStore } from './store.js';
import { TimelapseRecorder, OUTPUT_FPS, INITIAL_INTERVAL_MS } from './recorder.js';
import { exportMp4, canExport } from './exporter.js';
import { saveVideo, canPickSaveLocation } from './save.js';
import { escapeHtml, formatDuration, formatInterval, formatRemaining, fileStamp, createBanners, createConfirm } from './ui.js';

const $ = (id) => document.getElementById(id);
const el = {
  video: $('preview'),
  previewEmpty: $('preview-empty'),
  previewEmptyText: $('preview-empty-text'),
  cameraStartButton: $('camera-start-button'),
  recChip: $('rec-chip'),
  recElapsed: $('rec-elapsed'),
  meterNow: $('meter-now'),
  meterTarget: $('meter-target'),
  lengthProgress: $('length-progress'),
  recordButton: $('record-button'),
  recordLabel: $('record-label'),
  elapsed: $('stat-elapsed'),
  interval: $('stat-interval'),
  next: $('stat-next'),
  frames: $('stat-frames'),
  missed: $('stat-missed'),
  exportCard: $('export-card'),
  exportSummary: $('export-summary'),
  resultVideo: $('result-video'),
  deflicker: $('deflicker-check'),
  progressWrap: $('export-progress-wrap'),
  progress: $('export-progress'),
  progressText: $('export-progress-text'),
  exportButton: $('export-button'),
  saveButton: $('save-button'),
  saveHelp: $('save-help'),
  discardButton: $('discard-button'),
  settingsLock: $('settings-lock'),
  cameraSelect: $('camera-select'),
  lengthPresets: [...document.querySelectorAll('input[name="length-preset"]')],
  lengthCustom: $('length-custom'),
  lengthInput: $('length-input'),
  qualitySelect: $('quality-select'),
  qualityHelp: $('quality-help'),
  aspectRadios: [...document.querySelectorAll('input[name="aspect"]')],
  canvas: $('work-canvas'),
};

const PRESETS = [15, 30, 60];
const SETTINGS_KEY = 'timelapse-settings';
const QUALITIES = [
  { longEdge: 1280, label: '軽い' },
  { longEdge: 1920, label: '標準' },
  { longEdge: 3840, label: '高画質' },
];
const ASPECTS = { '16:9': 9 / 16, '4:3': 3 / 4 };
const settings = { deviceId: '', length: 30, quality: '1920', aspect: '16:9', deflicker: true, ...readSettings() };
let cameraMax = null; // カメラが出せる最大の幅と高さ { width, height }（分からなければ null）
// 動作確認用：?interval=ミリ秒 で最初の撮影間隔を変えられる
const DEBUG_INTERVAL = Number(new URLSearchParams(location.search).get('interval')) || undefined;

const banners = createBanners($('banners'));
const confirm = createConfirm($('confirm-dialog'));
const store = new FrameStore();
const recorder = new TimelapseRecorder({
  store,
  video: el.video,
  canvas: el.canvas,
  onUpdate: render,
  onWarning: (error) => console.warn('撮影できなかったコマ:', error),
});

let stream = null;
let wakeLock = null;
let reconnectTimer = null;
let result = null; // { blob, url, name }
let exporting = false;
let missedWhenHidden = 0;

function readSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function clampLength(value) {
  const n = Math.round(Number(value));
  return Math.min(120, Math.max(5, Number.isFinite(n) ? n : 30));
}

// ===== 画面の更新 =====
function render() {
  const s = recorder.session;
  const recording = recorder.recording;
  const count = s?.frames.length ?? 0;
  const hasData = !recording && count > 0;
  const now = Date.now();
  const end = recording ? now : s?.stoppedAt ?? s?.startedAt ?? 0;
  const elapsed = s ? end - s.startedAt : 0;

  // 撮影ボタン：一番強いボタンは画面に1つだけ。撮影データがあるときは書き出しを主役にする
  el.recordLabel.textContent = recording ? '撮影を終了' : hasData ? '新しく撮影' : '撮影を開始';
  el.recordButton.classList.toggle('btn-filled', !recording && !hasData);
  el.recordButton.classList.toggle('btn-tonal', hasData);
  el.recordButton.classList.toggle('btn-stop', recording);
  el.recordButton.disabled = exporting || (!recording && !stream);
  el.recChip.hidden = !recording;
  el.recElapsed.textContent = formatDuration(elapsed);

  // 設定は撮影中・書き出し中は変えられない
  const locked = recording || exporting;
  el.settingsLock.hidden = !recording;
  for (const input of [el.cameraSelect, el.qualitySelect, el.lengthInput, ...el.lengthPresets, ...el.aspectRadios]) input.disabled = locked;

  // 今止めたときの長さ
  const targetSeconds = recording ? s.outputSeconds : settings.length;
  const nowSeconds = Math.min(count, targetSeconds * OUTPUT_FPS) / OUTPUT_FPS;
  el.meterNow.textContent = Math.floor(nowSeconds);
  el.meterTarget.textContent = targetSeconds;
  el.lengthProgress.value = nowSeconds / targetSeconds;

  el.elapsed.textContent = formatDuration(elapsed);
  el.interval.textContent = formatInterval(s?.intervalMs ?? DEBUG_INTERVAL ?? INITIAL_INTERVAL_MS);
  el.next.textContent = recording ? formatRemaining(Math.max(0, s.targetFrames * 2 - count) * s.intervalMs) : '—';
  el.frames.textContent = count.toLocaleString('ja-JP');
  el.missed.hidden = !s?.missed;
  el.missed.textContent = s?.missed ? `撮れなかったコマ ${s.missed.toLocaleString('ja-JP')}` : '';

  // 書き出し
  el.exportCard.hidden = !hasData;
  if (hasData) {
    const outSeconds = Math.min(count, settings.length * OUTPUT_FPS) / OUTPUT_FPS;
    const short = count < settings.length * OUTPUT_FPS;
    el.exportSummary.textContent =
      `${formatDuration(elapsed)} の撮影から、${Math.round(outSeconds)}秒（${s.width}×${s.height}）の動画を作ります。` +
      (short ? ' 撮影が短いため、設定した長さより短くなります。' : '');
    el.exportButton.hidden = Boolean(result);
    el.exportButton.disabled = exporting || !canExport();
    el.saveButton.hidden = !result;
    el.saveButton.textContent = canPickSaveLocation() ? '保存先を選んで保存' : 'ダウンロード';
    el.saveHelp.hidden = !result || canPickSaveLocation();
    el.saveHelp.textContent =
      'このブラウザでは保存先を選べないため、ダウンロードフォルダに保存されます。Safari は「設定」→「一般」→「ファイルのダウンロード先」を「ダウンロードごとに確認」にすると選べます。';
    el.discardButton.disabled = exporting;
    el.deflicker.disabled = exporting;
  }
}

// ===== 画質と縦横比 =====
// 選んだ画質と縦横比で、このカメラが実際に出せる大きさ
function sizeFor(longEdge) {
  const ratio = ASPECTS[settings.aspect];
  let width = longEdge;
  if (cameraMax) width = Math.min(width, cameraMax.width, cameraMax.height / ratio);
  width = Math.floor(width / 2) * 2;
  return { width, height: Math.round((width * ratio) / 2) * 2 };
}

function renderQualityOptions() {
  // 大きさが変わらない（カメラの上限に当たる）画質は出さない
  const options = [];
  for (const q of QUALITIES) {
    const size = sizeFor(q.longEdge);
    if (!options.length || size.width > options.at(-1).size.width) options.push({ ...q, size });
  }
  el.qualitySelect.replaceChildren(
    ...options.map((q) => new Option(`${q.label}（${q.size.width}×${q.size.height}）`, String(q.longEdge))),
  );
  const wanted = Number(settings.quality);
  const chosen = options.findLast((q) => q.longEdge <= wanted) ?? options[0];
  el.qualitySelect.value = String(chosen.longEdge);

  const hidden = QUALITIES.filter((q) => !options.some((o) => o.longEdge === q.longEdge));
  const max = options.at(-1).size;
  el.qualityHelp.hidden = hidden.length === 0;
  el.qualityHelp.textContent = hidden.length
    ? `このカメラは ${max.width}×${max.height} が最大のため、${hidden.map((q) => q.label).join('・')}は選べません。`
    : '';
}

function fitPreviewToVideo() {
  const { videoWidth, videoHeight } = el.video;
  if (videoWidth && videoHeight) el.video.parentElement.style.aspectRatio = `${videoWidth} / ${videoHeight}`;
}

// ===== カメラ =====
async function listCameras() {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  el.cameraSelect.replaceChildren();
  if (devices.length === 0) {
    el.cameraSelect.append(new Option('カメラが見つかりません', ''));
    return;
  }
  devices.forEach((d, i) => el.cameraSelect.append(new Option(d.label || `カメラ ${i + 1}`, d.deviceId)));
  // 保存した選択 → iPhone（連係カメラ）→ 先頭 の順で選ぶ
  const saved = devices.find((d) => d.deviceId === settings.deviceId);
  const iphone = devices.find((d) => /iphone/i.test(d.label));
  el.cameraSelect.value = (saved ?? iphone ?? devices[0]).deviceId;
}

async function startCamera({ silent = false } = {}) {
  const deviceId = el.cameraSelect.value;
  const longEdge = Number(el.qualitySelect.value);
  const ratio = ASPECTS[settings.aspect];
  stream?.getTracks().forEach((t) => t.stop());
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: longEdge },
        height: { ideal: Math.round(longEdge * ratio) },
        aspectRatio: { ideal: 1 / ratio },
      },
    });
  } catch (error) {
    stream = null;
    if (!silent) {
      banners.show('camera', {
        kind: 'warning',
        html: `<strong>カメラを使えませんでした。</strong> ブラウザのカメラの許可を確認してください。（${escapeHtml(error.name)}）`,
      });
    }
    render();
    return false;
  }
  banners.remove('camera');
  const track = stream.getVideoTracks()[0];
  track.addEventListener('ended', onTrackEnded);
  recorder.setTrack(track);
  el.video.srcObject = stream;

  // カメラが出せない画質は選べないようにする
  const caps = track.getCapabilities?.();
  cameraMax = caps?.width?.max && caps?.height?.max ? { width: caps.width.max, height: caps.height.max } : null;
  renderQualityOptions();
  el.previewEmpty.hidden = true;

  // 許可をもらうとカメラ名が読めるようになるので、一覧を作り直す
  const chosen = track.getSettings().deviceId || deviceId;
  await listCameras();
  if (chosen) el.cameraSelect.value = chosen;
  settings.deviceId = el.cameraSelect.value;
  saveSettings();
  render();
  return true;
}

function onTrackEnded() {
  recorder.setTrack(null);
  el.previewEmpty.hidden = false;
  if (!recorder.recording) {
    stream = null;
    el.previewEmptyText.textContent = 'カメラが切れました';
    el.cameraStartButton.hidden = false;
    render();
    return;
  }
  el.previewEmptyText.textContent = 'カメラが切れました。つながり直すのを待っています…';
  el.cameraStartButton.hidden = true;
  banners.show('reconnect', {
    kind: 'warning',
    dismissible: false,
    html: '<strong>カメラが切れました。</strong> つながり直すのを待っています。撮影は続いていて、撮ったコマは保存されています。',
  });
  clearInterval(reconnectTimer);
  reconnectTimer = setInterval(async () => {
    if (!recorder.recording) return clearInterval(reconnectTimer);
    if (await startCamera({ silent: true })) {
      clearInterval(reconnectTimer);
      banners.remove('reconnect');
    }
  }, 3000);
}

// ===== 画面のスリープを防ぐ =====
async function requestWakeLock() {
  if (!('wakeLock' in navigator) || wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => (wakeLock = null));
  } catch {
    wakeLock = null;
  }
}

function releaseWakeLock() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

// ===== 撮影 =====
function clearResult() {
  if (result) URL.revokeObjectURL(result.url);
  result = null;
  el.resultVideo.removeAttribute('src');
  el.resultVideo.hidden = true;
  el.progressWrap.hidden = true;
}

async function discardRecording({ ask = true } = {}) {
  if (ask) {
    const ok = await confirm({
      heading: '撮影データを削除しますか？',
      body: '保存したコマはすべて消え、元に戻せません。',
      okLabel: '削除する',
      danger: true,
    });
    if (!ok) return false;
  }
  await store.clear();
  recorder.clear();
  clearResult();
  banners.remove('restore');
  render();
  return true;
}

async function toggleRecording() {
  if (recorder.recording) {
    const ok = await confirm({
      heading: '撮影を終了しますか？',
      body: '終了すると、この撮影の続きは撮れません。撮ったコマは書き出せます。',
      okLabel: '終了する',
    });
    if (!ok) return;
    await recorder.stop();
    clearInterval(reconnectTimer);
    banners.remove('reconnect');
    releaseWakeLock();
    render();
    el.exportButton.focus();
    el.exportCard.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  if (recorder.session?.frames.length) {
    const ok = await confirm({
      heading: '新しく撮影しますか？',
      body: '今ある撮影データは削除され、元に戻せません。必要なら先に書き出して保存してください。',
      okLabel: '削除して撮影',
      danger: true,
    });
    if (!ok || !(await discardRecording({ ask: false }))) return;
  }
  clearResult();
  try {
    await recorder.start({ outputSeconds: settings.length, longEdge: Number(el.qualitySelect.value), initialIntervalMs: DEBUG_INTERVAL });
    missedWhenHidden = 0;
    await requestWakeLock();
  } catch (error) {
    banners.show('record', { kind: 'warning', html: `<strong>撮影を始められませんでした。</strong> ${escapeHtml(error.message)}` });
  }
  render();
}

// ===== 書き出しと保存 =====
async function runExport() {
  if (!recorder.session || exporting) return;
  exporting = true;
  clearResult();
  el.progressWrap.hidden = false;
  el.progress.value = 0;
  el.progressText.textContent = '0%';
  render();
  try {
    const { blob } = await exportMp4({
      store,
      session: recorder.session,
      outputSeconds: settings.length,
      deflicker: el.deflicker.checked,
      canvas: el.canvas,
      onProgress: (ratio) => {
        el.progress.value = ratio;
        el.progressText.textContent = `${Math.floor(ratio * 100)}%`;
      },
    });
    result = { blob, url: URL.createObjectURL(blob), name: `timelapse-${fileStamp(recorder.session.startedAt)}.mp4` };
    el.resultVideo.src = result.url;
    el.resultVideo.hidden = false;
    el.progressWrap.hidden = true;
  } catch (error) {
    el.progressWrap.hidden = true;
    banners.show('export', { kind: 'warning', html: `<strong>書き出しに失敗しました。</strong> ${escapeHtml(error.message)}` });
  } finally {
    exporting = false;
    render();
    if (result) el.saveButton.focus();
  }
}

async function runSave() {
  if (!result) return;
  try {
    const { saved, name, downloaded } = await saveVideo(result.blob, result.name);
    if (!saved) return;
    banners.show('saved', {
      kind: 'success',
      html: downloaded
        ? `<strong>ダウンロードしました：</strong>${escapeHtml(name)}`
        : `<strong>保存しました：</strong>${escapeHtml(name)}`,
    });
  } catch (error) {
    banners.show('saved', { kind: 'warning', html: `<strong>保存できませんでした。</strong> ${escapeHtml(error.message)}` });
  }
}

// ===== 設定 =====
function applyLengthUI() {
  const preset = PRESETS.includes(settings.length) && el.lengthCustom.hidden ? String(settings.length) : 'custom';
  for (const radio of el.lengthPresets) radio.checked = radio.value === preset;
  el.lengthCustom.hidden = preset !== 'custom';
  el.lengthInput.value = settings.length;
}

function setLength(seconds) {
  settings.length = clampLength(seconds);
  saveSettings();
  if (result) clearResult(); // 長さが変わったら書き出し直す
  render();
}

for (const radio of el.lengthPresets) {
  radio.addEventListener('change', () => {
    if (radio.value === 'custom') {
      el.lengthCustom.hidden = false;
      el.lengthInput.value = settings.length;
      el.lengthInput.focus();
      return;
    }
    el.lengthCustom.hidden = true;
    setLength(radio.value);
  });
}
el.lengthInput.addEventListener('change', () => {
  setLength(el.lengthInput.value);
  el.lengthInput.value = settings.length;
});

el.cameraSelect.addEventListener('change', () => {
  settings.deviceId = el.cameraSelect.value;
  saveSettings();
  startCamera();
});
for (const radio of el.aspectRadios) {
  radio.addEventListener('change', () => {
    settings.aspect = radio.value;
    saveSettings();
    renderQualityOptions();
    if (stream) startCamera();
  });
}
el.video.addEventListener('loadedmetadata', fitPreviewToVideo);
el.video.addEventListener('resize', fitPreviewToVideo);

el.qualitySelect.addEventListener('change', () => {
  settings.quality = el.qualitySelect.value;
  saveSettings();
  if (stream) startCamera();
});
el.deflicker.addEventListener('change', () => {
  settings.deflicker = el.deflicker.checked;
  saveSettings();
  if (result) {
    clearResult();
    render();
  }
});

el.cameraStartButton.addEventListener('click', () => startCamera());
el.recordButton.addEventListener('click', toggleRecording);
el.exportButton.addEventListener('click', runExport);
el.saveButton.addEventListener('click', runSave);
el.discardButton.addEventListener('click', () => discardRecording());

document.addEventListener('visibilitychange', () => {
  if (!recorder.recording) return;
  if (document.hidden) {
    missedWhenHidden = recorder.session.missed;
    return;
  }
  requestWakeLock();
  if (recorder.session.missed > missedWhenHidden) {
    banners.show('hidden', { html: 'タブが隠れている間に、撮れなかったコマがありました。撮影中はこのタブを表示したままにしてください。' });
  }
});

window.addEventListener('beforeunload', (event) => {
  if (recorder.recording) event.preventDefault();
});

navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  if (recorder.recording) return; // 撮影中は切断時の再接続処理に任せる
  const current = el.cameraSelect.value;
  await listCameras();
  if (current) el.cameraSelect.value = current;
});

setInterval(() => recorder.recording && render(), 1000);

// ===== 起動 =====
async function cameraAlreadyAllowed() {
  try {
    return (await navigator.permissions.query({ name: 'camera' })).state === 'granted';
  } catch {
    return false;
  }
}

async function init() {
  settings.length = clampLength(settings.length);
  applyLengthUI();
  if (!ASPECTS[settings.aspect]) settings.aspect = '16:9';
  for (const radio of el.aspectRadios) radio.checked = radio.value === settings.aspect;
  renderQualityOptions();
  el.deflicker.checked = settings.deflicker;

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    banners.show('support', { kind: 'warning', dismissible: false, html: '<strong>このページではカメラを使えません。</strong> HTTPS で開くか、最新の Chrome か Safari を使ってください。' });
    el.cameraStartButton.disabled = true;
  }
  if (!canExport()) {
    banners.show('export-support', { kind: 'warning', html: '<strong>このブラウザは動画の書き出しに対応していません。</strong> 最新の Chrome か Safari を使ってください。' });
  }

  await store.open();
  const saved = await store.loadSession();
  if (saved?.frames?.length) {
    const interrupted = saved.state === 'recording';
    recorder.restore(saved);
    banners.show('restore', {
      html: interrupted
        ? '<strong>前回の撮影が途中で終わっていました。</strong> そこまでに撮ったコマは保存されているので、書き出せます。'
        : '<strong>前回の撮影データがあります。</strong> 書き出すか、削除してから新しく撮影してください。',
    });
  } else if (saved) {
    await store.clear();
  }

  if (navigator.mediaDevices?.enumerateDevices) await listCameras();
  render();
  // 許可済みならすぐにカメラを起動する
  if (await cameraAlreadyAllowed()) startCamera({ silent: true });
}

init().catch((error) => {
  banners.show('init', { kind: 'warning', html: `<strong>起動に失敗しました。</strong> ${escapeHtml(error.message)}` });
});

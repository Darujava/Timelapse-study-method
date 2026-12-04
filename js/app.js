import { FrameStore } from './store.js';
import { TimelapseRecorder, OUTPUT_FPS } from './recorder.js';
import { exportMp4, canExport } from './exporter.js';

const $ = (id) => document.getElementById(id);
const el = {
  banners: $('banners'),
  video: $('preview'),
  previewEmpty: $('preview-empty'),
  recChip: $('rec-chip'),
  elapsed: $('stat-elapsed'),
  frames: $('stat-frames'),
  interval: $('stat-interval'),
  output: $('stat-output'),
  cameraSelect: $('camera-select'),
  cameraButton: $('camera-button'),
  lengthInput: $('length-input'),
  qualitySelect: $('quality-select'),
  recordButton: $('record-button'),
  exportCard: $('export-card'),
  exportSummary: $('export-summary'),
  deflicker: $('deflicker-check'),
  progressWrap: $('export-progress-wrap'),
  progress: $('export-progress'),
  progressText: $('export-progress-text'),
  resultVideo: $('result-video'),
  exportButton: $('export-button'),
  downloadLink: $('download-link'),
  discardButton: $('discard-button'),
  dialog: $('confirm-dialog'),
  canvas: $('work-canvas'),
};

const SETTINGS_KEY = 'timelapse-settings';
const settings = { deviceId: '', length: 30, quality: '1920', deflicker: true, ...readSettings() };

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
let resultUrl = null;
let exporting = false;
let missedWhenHidden = 0;

// ===== 表示用の整形 =====
function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatInterval(ms) {
  const sec = ms / 1000;
  if (sec < 60) return `${Number(sec.toFixed(sec < 1 ? 2 : 1))}秒`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s ? `${m}分${s}秒` : `${m}分`;
}

function outputLength() {
  const value = Math.round(Number(el.lengthInput.value));
  return Math.min(120, Math.max(5, Number.isFinite(value) ? value : 30));
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// 動作確認用：?interval=ミリ秒 で最初の撮影間隔を変えられる
const DEBUG_INTERVAL = Number(new URLSearchParams(location.search).get('interval')) || undefined;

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

// ===== お知らせ =====
function showBanner(id, { text, warning = false, actions = [] }) {
  removeBanner(id);
  const banner = document.createElement('div');
  banner.className = `banner${warning ? ' banner-warning' : ''}`;
  banner.dataset.id = id;
  banner.setAttribute('role', warning ? 'alert' : 'status');
  const p = document.createElement('p');
  p.className = 'banner-text';
  p.innerHTML = text;
  banner.append(p);
  if (actions.length) {
    const wrap = document.createElement('div');
    wrap.className = 'banner-actions';
    for (const { label, onClick, filled } of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn ${filled ? 'btn-filled' : 'btn-text'}`;
      button.textContent = label;
      button.addEventListener('click', onClick);
      wrap.append(button);
    }
    banner.append(wrap);
  }
  el.banners.append(banner);
}

function removeBanner(id) {
  el.banners.querySelector(`[data-id="${id}"]`)?.remove();
}

// ===== 画面の更新 =====
function render() {
  const s = recorder.session;
  const recording = recorder.recording;
  const count = s?.frames.length ?? 0;

  el.recChip.hidden = !recording;
  el.recordButton.textContent = recording ? '撮影を終了' : '撮影を開始';
  const showExport = !recording && count > 0;
  // 一番強いボタンは画面に1つだけ：撮影データがあるときは書き出しを主役にする
  el.recordButton.classList.toggle('btn-filled', !recording && !showExport);
  el.recordButton.classList.toggle('btn-tonal', !recording && showExport);
  el.recordButton.classList.toggle('btn-stop', recording);
  el.recordButton.disabled = exporting || (!recording && !stream);

  for (const input of [el.cameraSelect, el.cameraButton, el.qualitySelect]) input.disabled = recording || exporting;
  el.lengthInput.disabled = recording || exporting;

  const end = recording ? Date.now() : s?.stoppedAt ?? s?.startedAt ?? 0;
  el.elapsed.textContent = formatDuration(s ? end - s.startedAt : 0);
  el.frames.textContent = count.toLocaleString('ja-JP');
  el.interval.textContent = s ? formatInterval(s.intervalMs) : '—';
  const target = recording ? s.targetFrames : outputLength() * OUTPUT_FPS;
  el.output.textContent = `${Math.round(Math.min(count, target) / OUTPUT_FPS)}秒`;

  el.exportCard.hidden = !showExport;
  if (showExport) {
    const seconds = Math.min(count, outputLength() * OUTPUT_FPS) / OUTPUT_FPS;
    el.exportSummary.textContent =
      `${formatDuration(end - s.startedAt)} の撮影から、約${Math.round(seconds)}秒（${s.width}×${s.height}）の動画を作ります。` +
      (count < outputLength() * OUTPUT_FPS ? ' 撮影が短いため、設定した長さより短くなります。' : '');
    el.exportButton.disabled = exporting || !canExport();
    el.exportButton.textContent = resultUrl ? 'もう一度書き出す' : 'MP4に書き出す';
    el.exportButton.classList.toggle('btn-filled', !resultUrl);
    el.exportButton.classList.toggle('btn-tonal', Boolean(resultUrl));
    el.discardButton.disabled = exporting;
  }
}

// ===== カメラ =====
async function listCameras() {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  el.cameraSelect.replaceChildren();
  if (devices.length === 0) {
    el.cameraSelect.append(new Option('カメラが見つかりません', ''));
    return devices;
  }
  devices.forEach((d, i) => el.cameraSelect.append(new Option(d.label || `カメラ ${i + 1}`, d.deviceId)));
  // 保存した選択 → iPhone（連係カメラ）→ 先頭 の順で選ぶ
  const saved = devices.find((d) => d.deviceId === settings.deviceId);
  const iphone = devices.find((d) => /iphone/i.test(d.label));
  el.cameraSelect.value = (saved ?? iphone ?? devices[0]).deviceId;
  return devices;
}

async function startCamera({ silent = false } = {}) {
  const deviceId = el.cameraSelect.value;
  const longEdge = Number(el.qualitySelect.value);
  stream?.getTracks().forEach((t) => t.stop());
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: longEdge },
        height: { ideal: Math.round((longEdge * 9) / 16) },
      },
    });
  } catch (error) {
    stream = null;
    if (!silent) {
      showBanner('camera', {
        warning: true,
        text: `<strong>カメラを使えませんでした。</strong> ブラウザのカメラの許可を確認してください。（${escapeHtml(error.name)}）`,
      });
    }
    render();
    return false;
  }
  removeBanner('camera');
  const track = stream.getVideoTracks()[0];
  track.addEventListener('ended', onTrackEnded);
  recorder.setTrack(track);
  el.video.srcObject = stream;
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
    render();
    return;
  }
  showBanner('reconnect', {
    warning: true,
    text: '<strong>カメラが切れました。</strong> つながり直すのを待っています。撮影は続いていて、撮ったコマは保存されています。',
  });
  clearInterval(reconnectTimer);
  reconnectTimer = setInterval(async () => {
    if (!recorder.recording) return clearInterval(reconnectTimer);
    if (await startCamera({ silent: true })) {
      clearInterval(reconnectTimer);
      removeBanner('reconnect');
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

// ===== 確認ダイアログ =====
function confirmDialog(title, text) {
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  return new Promise((resolve) => {
    el.dialog.addEventListener('close', () => resolve(el.dialog.returnValue === 'ok'), { once: true });
    el.dialog.returnValue = 'cancel';
    el.dialog.showModal();
  });
}

async function discardRecording({ ask = true } = {}) {
  if (ask && !(await confirmDialog('撮影データを削除しますか？', '保存したコマはすべて消え、元に戻せません。'))) return false;
  await store.clear();
  recorder.clear();
  clearResult();
  removeBanner('restore');
  render();
  return true;
}

function clearResult() {
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = null;
  el.resultVideo.removeAttribute('src');
  el.resultVideo.hidden = true;
  el.downloadLink.hidden = true;
  el.progressWrap.hidden = true;
}

// ===== 撮影 =====
async function toggleRecording() {
  if (recorder.recording) {
    await recorder.stop();
    clearInterval(reconnectTimer);
    removeBanner('reconnect');
    releaseWakeLock();
    render();
    el.exportButton.focus();
    return;
  }
  if (recorder.session?.frames.length) {
    const ok = await confirmDialog('新しく撮影しますか？', '今ある撮影データは削除され、元に戻せません。先に書き出しておくことをおすすめします。');
    if (!ok || !(await discardRecording({ ask: false }))) return;
  }
  clearResult();
  settings.length = outputLength();
  el.lengthInput.value = settings.length;
  saveSettings();
  try {
    await recorder.start({ outputSeconds: settings.length, longEdge: Number(el.qualitySelect.value), initialIntervalMs: DEBUG_INTERVAL });
    missedWhenHidden = 0;
    await requestWakeLock();
  } catch (error) {
    showBanner('record', { warning: true, text: `<strong>撮影を始められませんでした。</strong> ${escapeHtml(error.message)}` });
  }
  render();
}

// ===== 書き出し =====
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
      outputSeconds: outputLength(),
      deflicker: el.deflicker.checked,
      canvas: el.canvas,
      onProgress: (ratio) => {
        el.progress.value = ratio;
        el.progressText.textContent = `${Math.floor(ratio * 100)}%`;
      },
    });
    resultUrl = URL.createObjectURL(blob);
    const started = new Date(recorder.session.startedAt);
    const stamp = `${started.getFullYear()}${String(started.getMonth() + 1).padStart(2, '0')}${String(started.getDate()).padStart(2, '0')}-${String(started.getHours()).padStart(2, '0')}${String(started.getMinutes()).padStart(2, '0')}`;
    el.resultVideo.src = resultUrl;
    el.resultVideo.hidden = false;
    el.downloadLink.href = resultUrl;
    el.downloadLink.download = `timelapse-${stamp}.mp4`;
    el.downloadLink.hidden = false;
    el.progressWrap.hidden = true;
    el.downloadLink.focus();
  } catch (error) {
    el.progressWrap.hidden = true;
    showBanner('export', { warning: true, text: `<strong>書き出しに失敗しました。</strong> ${escapeHtml(error.message)}` });
  } finally {
    exporting = false;
    render();
  }
}

// ===== イベント =====
el.cameraButton.addEventListener('click', () => startCamera());
el.cameraSelect.addEventListener('change', () => {
  settings.deviceId = el.cameraSelect.value;
  saveSettings();
  if (stream) startCamera();
});
el.qualitySelect.addEventListener('change', () => {
  settings.quality = el.qualitySelect.value;
  saveSettings();
  if (stream) startCamera();
});
el.lengthInput.addEventListener('change', () => {
  el.lengthInput.value = outputLength();
  settings.length = outputLength();
  saveSettings();
  render();
});
el.deflicker.addEventListener('change', () => {
  settings.deflicker = el.deflicker.checked;
  saveSettings();
});
el.recordButton.addEventListener('click', toggleRecording);
el.exportButton.addEventListener('click', runExport);
el.discardButton.addEventListener('click', () => discardRecording());

document.addEventListener('visibilitychange', () => {
  if (!recorder.recording) return;
  if (document.hidden) {
    missedWhenHidden = recorder.session.missed;
    return;
  }
  requestWakeLock();
  if (recorder.session.missed > missedWhenHidden) {
    showBanner('hidden', {
      text: 'タブが隠れている間に、撮れなかったコマがありました。撮影中はこのタブを表示したままにしてください。',
      actions: [{ label: '閉じる', onClick: () => removeBanner('hidden') }],
    });
  }
});

window.addEventListener('beforeunload', (event) => {
  if (recorder.recording) event.preventDefault();
});

navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  if (recorder.recording) return; // 撮影中は切断時の再接続処理に任せる
  await listCameras();
});

setInterval(() => recorder.recording && render(), 1000);

// ===== 起動 =====
async function init() {
  el.lengthInput.value = settings.length;
  el.qualitySelect.value = settings.quality;
  el.deflicker.checked = settings.deflicker;

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showBanner('support', { warning: true, text: '<strong>このページではカメラを使えません。</strong> HTTPS で開くか、最新の Chrome か Safari を使ってください。' });
    el.cameraButton.disabled = true;
  }
  if (!canExport()) {
    showBanner('export-support', { warning: true, text: '<strong>このブラウザは動画の書き出しに対応していません。</strong> 最新の Chrome か Safari を使ってください。' });
  }

  await store.open();
  const saved = await store.loadSession();
  if (saved?.frames?.length) {
    const interrupted = saved.state === 'recording';
    recorder.restore(saved);
    showBanner('restore', {
      text: interrupted
        ? '<strong>前回の撮影が途中で終わっていました。</strong> そこまでに撮ったコマは保存されているので、書き出せます。'
        : '<strong>前回の撮影データがあります。</strong> 書き出すか、削除してから新しく撮影してください。',
      actions: [{ label: '閉じる', onClick: () => removeBanner('restore') }],
    });
  } else if (saved) {
    await store.clear();
  }

  if (navigator.mediaDevices?.enumerateDevices) await listCameras();
  render();
}

init().catch((error) => {
  showBanner('init', { warning: true, text: `<strong>起動に失敗しました。</strong> ${escapeHtml(error.message)}` });
});

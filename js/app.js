import { FrameStore } from './store.js';
import { TimelapseRecorder, OUTPUT_FPS, INITIAL_INTERVAL_MS, activeElapsed } from './recorder.js';
import { exportSeconds, canExport } from './exporter.js';
import { Review } from './review.js';
import { Dial, remainingText } from './dial.js';
import { WorldCard } from './world/card.js';
import { MiniWindow } from './mini.js';
import { DESIGN_NAMES, videoSize } from './overlay.js';
import { getWorld } from './world/worlds.js';
import * as dashboardSync from './dashboard-sync.js';
import { startWorldSync, syncNow } from './world/sync.js';
import { escapeHtml, formatDuration, formatInterval, formatRemaining, createBanners, createConfirm } from './ui.js';

const $ = (id) => document.getElementById(id);
const el = {
  layout: $('layout'),
  previewFrame: $('preview-frame'),
  video: $('preview'),
  previewEmpty: $('preview-empty'),
  previewEmptyText: $('preview-empty-text'),
  title: $('app-title'),
  recStatus: $('rec-status'),
  recordButton: $('record-button'),
  pauseButton: $('pause-button'),
  pauseLabel: $('pause-label'),
  recLabel: $('rec-label'),
  blind: $('preview-blind'),
  blindToggle: $('blind-toggle'),
  blindLabel: $('blind-label'),
  blindState: $('blind-state'),
  autoBlindCheck: $('auto-blind-check'),
  autoMiniCheck: $('auto-mini-check'),
  miniButton: $('mini-button'),
  miniLabel: $('mini-label'),
  recordLabel: $('record-label'),
  newButton: $('new-button'),
  discardButton: $('discard-button'),
  setupList: $('setup-list'),
  setupLength: $('setup-length'),
  setupAutoStop: $('setup-auto-stop'),
  setupAspect: $('setup-aspect'),
  setupQuality: $('setup-quality'),
  stats: $('stats'),
  elapsed: $('stat-elapsed'),
  interval: $('stat-interval'),
  next: $('stat-next'),
  frames: $('stat-frames'),
  missed: $('stat-missed'),
  lengthLabel: $('stat-length-label'),
  lengthValue: $('stat-length'),
  lengthNote: $('stat-length-note'),
  breakRow: $('stat-break-row'),
  breakValue: $('stat-break'),
  settingsTitle: $('settings-title'),
  settingsLock: $('settings-lock'),
  cameraSelect: $('camera-select'),
  lengthPresets: [...document.querySelectorAll('input[name="length-preset"]')],
  lengthCustom: $('length-custom'),
  lengthInput: $('length-input'),
  aspectRadios: [...document.querySelectorAll('input[name="aspect"]')],
  qualitySelect: $('quality-select'),
  qualityHelp: $('quality-help'),
  autoStopSelect: $('auto-stop-select'),
  autoStopTime: $('auto-stop-time'),
  autoStopHelp: $('auto-stop-help'),
  designs: [...document.querySelectorAll('input[name="design"]')],
  settingsToggle: $('settings-toggle'),
  settingsPane: $('settings-pane'),
  settingsClose: $('settings-close'),
  settingsBackdrop: $('settings-backdrop'),
  worldCheck: $('world-check'),
  worldGrowCheck: $('world-grow-check'),
  helpButton: $('help-button'),
  helpDialog: $('help-dialog'),
  canvas: $('work-canvas'),
};

const PRESETS = [15, 30, 60];
const QUALITIES = [
  { longEdge: 1280, label: '軽い' },
  { longEdge: 1920, label: '標準' },
  { longEdge: 3840, label: '高画質' },
];
const ASPECTS = { '16:9': 9 / 16, '4:3': 3 / 4 };
const SETTINGS_KEY = 'timelapse-settings';
const DEFAULTS = {
  deviceId: '',
  length: 30,
  quality: '1920',
  aspect: '16:9',
  autoStop: '',
  autoStopTime: '23:00',
  design: 'photo',
  previewHidden: false,
  autoBlind: false,
  autoMini: true,
  world: true,
  worldGrow: true,
  deflicker: true,
  clock: true,
  clockPosition: 'bottom-right',
  intro: true,
  introTitle: '',
  outro: true,
};
const settings = { ...DEFAULTS, ...readSettings() };
// 動作確認用：?interval=ミリ秒 で最初の撮影間隔を変えられる
const DEBUG_INTERVAL = Number(new URLSearchParams(location.search).get('interval')) || undefined;

const banners = createBanners($('banners'));
if (DEBUG_INTERVAL) queueMicrotask(() => (window.__timelapse = { recorder, settings }));
const confirm = createConfirm($('confirm-dialog'));
const store = new FrameStore();
const recorder = new TimelapseRecorder({
  store,
  video: el.video,
  canvas: el.canvas,
  onUpdate: render,
  onWarning: (error) => console.warn('撮影できなかったコマ:', error),
  onAutoStop: () => finishRecording({ auto: true }),
});
const dial = new Dial();
const worldCard = new WorldCard();
const review = new Review({ store, recorder, banners, settings, saveSettings, onChange: render });

let stream = null;
let startingCamera = false; // カメラの許可や起動を待っている間
let cameraSupported = true;
let wakeLock = null;
let reconnectTimer = null;
let missedWhenHidden = 0;
// ミニ表示（ほかのタブの上に浮かぶ小さな窓）。開いている間は、別のタブでも撮影が続く
const mini = new MiniWindow({ getStream: () => stream, onTogglePause: () => togglePause() });
async function openMini() {
  try {
    await mini.open(el.video);
  } catch (error) {
    banners.show('mini', { kind: 'warning', html: `<strong>ミニ表示を開けませんでした。</strong> ${escapeHtml(error.message)}` });
  }
  render();
}
let lastHeartbeat = 0;
let cameraMax = null; // カメラが出せる最大の幅と高さ { width, height }（分からなければ null）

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

function clockLabel(time) {
  const d = new Date(time);
  const sameDay = d.toDateString() === new Date().toDateString();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return sameDay ? hm : `明日 ${hm}`;
}

// ===== 自動で終了 =====
function autoStopAt(now = Date.now()) {
  if (!settings.autoStop) return null;
  if (settings.autoStop !== 'at') return now + Number(settings.autoStop) * 60000;
  const [h, m] = settings.autoStopTime.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  if (at.getTime() <= now) at.setDate(at.getDate() + 1); // 過ぎていたら明日
  return at.getTime();
}

function renderAutoStop(active, paused, elapsed) {
  el.autoStopTime.hidden = settings.autoStop !== 'at';
  const s = recorder.session;
  const now = Date.now();
  const planned = active ? s.autoStopAt : autoStopAt();
  // 「◯時間後」は一時停止中は止まり、その分だけ終了が後ろにずれる
  const frozen = active && paused && s.autoStopMode === 'duration';
  const endAt = planned && frozen ? planned + (now - s.pausedAt) : planned;
  el.autoStopHelp.textContent = endAt
    ? `${clockLabel(endAt)} に終了します（${formatRemaining(endAt - now)}）。終了したら通知します。`
    : settings.autoStop === 'at'
      ? '一時停止しても、この時刻に終了します。'
      : '撮影を始めた時点から数えます。一時停止した分だけ後ろにずれます。';

  // ダイヤルとタブの名前に、経過時間と残り時間を出す
  const state = paused ? '一時停止中' : '撮影中';
  if (!active) {
    dial.showReady({ plannedMs: endAt ? endAt - now : null, endText: endAt ? clockLabel(endAt) : '' });
    document.title = 'タイムラプス撮影';
    return;
  }
  const plan = endAt
    ? { total: s.autoStopMode === 'duration' ? s.autoStopTotal : planned - s.startedAt, remaining: endAt - now, endText: clockLabel(endAt) }
    : null;
  dial.showActive({ elapsed, elapsedText: formatDuration(elapsed), plan, paused });
  document.title = `${plan ? `残り ${remainingText(plan.remaining)}・` : ''}${state} | タイムラプス撮影`;
}

// ===== 設定の開け閉め（撮影の画面だけ。書き出しの画面では常に横に出ている） =====
let settingsOpener = null;
function openSettings(opener, fieldId) {
  settingsOpener = opener;
  setSettingsOpen(true);
  const field = fieldId && $(fieldId);
  if (field) {
    field.scrollIntoView({ block: 'center' });
    field.querySelector('input:checked, input, select')?.focus({ preventScroll: true });
  } else el.settingsPane.focus();
}

function closeSettings() {
  if (!('open' in el.settingsPane.dataset)) return;
  setSettingsOpen(false);
  settingsOpener?.focus();
}

function setSettingsOpen(open) {
  el.settingsPane.toggleAttribute('data-open', open);
  el.settingsBackdrop.hidden = !open;
  el.settingsToggle.setAttribute('aria-expanded', String(open));
  // 後ろの画面には触れないようにする
  for (const node of [document.querySelector('.app-header'), $('dial'), document.querySelector('.stage')]) node.inert = open;
}

// ===== 画面の更新 =====
function render() {
  const s = recorder.session;
  const recording = recorder.recording;
  const paused = recorder.paused;
  const active = recording || paused;
  const count = s?.frames.length ?? 0;
  const reviewing = !active && count > 0;
  const now = Date.now();
  const end = active ? now : s?.stoppedAt ?? s?.startedAt ?? 0;
  // 経過時間は休憩を除いて数える
  const elapsed = s ? activeElapsed(s, end) : 0;
  const breakMs = s ? end - s.startedAt - elapsed : 0;

  // 設定を開いたまま自動で終了したら、書き出しの画面に切り替える前に閉じる
  if (reviewing) closeSettings();
  el.layout.dataset.mode = reviewing ? 'review' : 'record';
  el.settingsToggle.hidden = reviewing;
  el.settingsTitle.textContent = reviewing ? '書き出しの設定' : '撮影の設定';
  const video = reviewing ? videoSize(settings.design, s) : null;
  // 縦長の動画は、画面の高さに収まる幅にする
  el.previewFrame.style.width = video && video.height > video.width ? `min(100%, calc(72vh * ${video.width} / ${video.height}))` : '';
  if (video) el.previewFrame.style.aspectRatio = `${video.width} / ${video.height}`;
  else fitPreviewToVideo();

  // 撮影ボタン
  // カメラが動いていないときは、同じボタンでまずカメラを起動する
  el.recordLabel.textContent = active ? '撮影を終了' : stream ? '撮影を開始' : startingCamera ? 'カメラを起動しています…' : 'カメラを起動';
  el.recordButton.disabled = !active && !stream && (startingCamera || !cameraSupported);
  el.pauseButton.hidden = !active;
  el.miniButton.hidden = !active || !MiniWindow.supported;
  const miniText = mini.isOpen ? 'ミニ表示を閉じる' : 'ミニ表示を開く（ほかのタブの上に浮かぶ小さな窓。開いている間は、別のタブでも撮影が続きます）';
  el.miniLabel.textContent = mini.isOpen ? 'ミニを閉じる' : 'ミニ表示';
  el.miniButton.title = miniText;
  mini.update({ recording, paused, elapsed: formatDuration(elapsed), frames: count, missed: s?.missed ?? 0, blind: settings.previewHidden });
  el.pauseLabel.textContent = paused ? '再開' : '一時停止';
  el.pauseButton.classList.toggle('is-paused', paused);
  el.title.hidden = active;
  el.recStatus.hidden = !active;
  el.recStatus.dataset.paused = String(paused);
  el.recLabel.textContent = paused ? '一時停止中' : '撮影中';

  // 映像を隠しているときは、状態だけを出す（カメラが動いていないときは、隠すものがないので案内を見せる）
  const hidden = settings.previewHidden && el.previewEmpty.hidden;
  el.blind.hidden = !hidden;
  el.blindLabel.textContent = hidden ? '映像を出す' : '隠す';
  el.blindState.textContent = recording ? '撮影は続いています' : paused ? '一時停止中' : '撮影の準備ができています';

  // 設定は撮影中・書き出し中は変えられない
  const locked = active || review.exporting;
  el.settingsLock.hidden = !active;
  for (const input of [el.cameraSelect, el.qualitySelect, el.lengthInput, el.autoStopSelect, el.autoStopTime, ...el.lengthPresets, ...el.aspectRadios]) {
    input.disabled = locked;
  }
  for (const radio of el.designs) radio.disabled = review.exporting;
  el.newButton.disabled = review.exporting;
  el.discardButton.disabled = review.exporting;
  renderAutoStop(active, paused, elapsed);

  // 撮影前は設定、撮影中と撮影後は状況を並べる
  el.setupList.hidden = active || reviewing;
  el.stats.hidden = !s;
  el.setupLength.textContent = `${settings.length}秒`;
  el.setupAutoStop.textContent = settings.autoStop === 'at' ? settings.autoStopTime : settings.autoStop ? el.autoStopSelect.selectedOptions[0].textContent : 'しない';
  el.setupAspect.textContent = settings.aspect;
  el.setupQuality.textContent = el.qualitySelect.selectedOptions[0]?.textContent.replace(/（.*/, '') ?? '';

  // 今止めたときの長さ
  const targetSeconds = active ? s.outputSeconds : settings.length;
  const nowSeconds = Math.floor(Math.min(count, targetSeconds * OUTPUT_FPS) / OUTPUT_FPS);
  if (reviewing) {
    el.lengthLabel.textContent = '完成する動画';
    el.lengthValue.textContent = `${Math.round(exportSeconds(s, settings.length, review.options()).total)}秒`;
  } else {
    el.lengthLabel.textContent = '今止めると';
    el.lengthValue.textContent = `${nowSeconds}秒の動画`;
  }
  el.lengthNote.hidden = !active || nowSeconds >= targetSeconds;
  el.lengthNote.textContent = `設定した長さは ${targetSeconds}秒`;

  // 状況
  el.elapsed.textContent = formatDuration(elapsed);
  el.breakRow.hidden = breakMs < 1000;
  el.breakValue.textContent = formatDuration(breakMs);
  const intervalMs = s?.intervalMs ?? DEBUG_INTERVAL ?? INITIAL_INTERVAL_MS;
  el.interval.textContent = formatInterval(intervalMs);
  el.next.hidden = !recording;
  if (recording) el.next.textContent = `${formatRemaining(Math.max(0, s.targetFrames * 2 - count) * intervalMs)}で ${formatInterval(intervalMs * 2)}に広がります`;
  el.frames.textContent = count.toLocaleString('ja-JP');
  el.missed.hidden = !s?.missed;
  if (s?.missed) {
    const r = s.missedReasons ?? {};
    el.missed.textContent = `撮れなかったコマ ${s.missed.toLocaleString('ja-JP')}`;
    el.missed.title = `合図の遅れ ${r.late ?? 0}・映像なし ${r.noFrame ?? 0}・失敗 ${r.error ?? 0}`;
  }

  if (reviewing) review.update(s);
  // 「撮影した時間で島を育てる」がオフなら、撮影していても島には数えない
  const counting = recording && settings.worldGrow;
  worldCard.update(counting, { off: !settings.worldGrow });
  // ダッシュボードにも、島に数えた撮影の時間を送る（連携しているときだけ）
  dashboardSync.trackRecording(counting, recordingNote());
  // ワールドページの集中タイマーと二重に数えないよう、島に数えている撮影中であることを知らせる
  if (counting && now - lastHeartbeat > 5000) {
    localStorage.setItem('timelapse-recording-heartbeat', String(now));
    lastHeartbeat = now;
  } else if (!counting && lastHeartbeat) {
    localStorage.removeItem('timelapse-recording-heartbeat');
    lastHeartbeat = 0;
  }
}

// ダッシュボードに送る記録のメモ（撮影 · 育てているワールドの名前）
function recordingNote() {
  const island = worldCard.progress.activeIsland;
  const world = island ? getWorld(island.world) : null;
  return world ? `撮影 · ${world.name}` : '撮影';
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
  el.qualitySelect.replaceChildren(...options.map((q) => new Option(`${q.label}（${q.size.width}×${q.size.height}）`, String(q.longEdge))));
  const wanted = Number(settings.quality);
  el.qualitySelect.value = String((options.findLast((q) => q.longEdge <= wanted) ?? options[0]).longEdge);

  const hidden = QUALITIES.filter((q) => !options.some((o) => o.longEdge === q.longEdge));
  const max = options.at(-1).size;
  el.qualityHelp.hidden = hidden.length === 0;
  el.qualityHelp.textContent = hidden.length ? `このカメラは ${max.width}×${max.height} が最大のため、${hidden.map((q) => q.label).join('・')}は選べません。` : '';
}

// プレビューは設定した縦横比で表示する（撮れる範囲と同じになるよう、はみ出す部分は切る）
function fitPreviewToVideo() {
  el.previewFrame.style.aspectRatio = settings.aspect.replace(':', ' / ');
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
  // 撮影用に複製したトラックも閉じる。開いたままだと、カメラが前の大きさ・縦横比のまま固定される
  stream?.getTracks().forEach((t) => t.stop());
  recorder.setTrack(null);
  startingCamera = true;
  if (!stream) render();
  try {
    // 縦横比はカメラに「できれば」で頼む。合わない映像が来たら、撮るときに中央を切り取る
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
    startingCamera = false;
    el.previewEmpty.hidden = false;
    if (!silent) {
      banners.show('camera', {
        kind: 'warning',
        html: `<strong>カメラを使えませんでした。</strong> ブラウザのカメラの許可を確認してください。（${escapeHtml(error.name)}）`,
      });
    }
    render();
    return false;
  }
  startingCamera = false;
  banners.remove('camera');
  const track = stream.getVideoTracks()[0];
  track.addEventListener('ended', onTrackEnded);
  recorder.setTrack(track);
  el.video.srcObject = stream;
  el.previewEmpty.hidden = true;

  // カメラが出せない画質は選べないようにする
  const caps = track.getCapabilities?.();
  cameraMax = caps?.width?.max && caps?.height?.max ? { width: caps.width.max, height: caps.height.max } : null;
  renderQualityOptions();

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
  if (!recorder.active) {
    stream = null;
    el.previewEmptyText.textContent = 'カメラが切れました';
    render();
    return;
  }
  el.previewEmptyText.textContent = 'カメラが切れました。つながり直すのを待っています…';
  banners.show('reconnect', {
    kind: 'warning',
    dismissible: false,
    html: '<strong>カメラが切れました。</strong> つながり直すのを待っています。撮影は続いていて、撮ったコマは保存されています。',
  });
  clearInterval(reconnectTimer);
  reconnectTimer = setInterval(async () => {
    if (!recorder.active) return clearInterval(reconnectTimer);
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
async function discardRecording({ ask = true } = {}) {
  if (ask) {
    const ok = await confirm({ heading: '撮影データを削除しますか？', body: '保存したコマはすべて消え、元に戻せません。', okLabel: '削除する', danger: true });
    if (!ok) return false;
  }
  await store.clear();
  recorder.clear();
  review.reset();
  for (const id of ['restore', 'saved', 'auto-stop', 'hidden']) banners.remove(id);
  render();
  return true;
}

async function finishRecording({ auto = false } = {}) {
  mini.close();
  if (!recorder.active) return;
  await recorder.stop();
  clearInterval(reconnectTimer);
  banners.remove('reconnect');
  releaseWakeLock();
  render();
  syncNow(); // render で、撮影した時間が保存されている
  if (auto) {
    const message = '設定した時間になったので、撮影を終了しました。書き出して保存してください。';
    banners.show('auto-stop', { kind: 'success', html: `<strong>撮影が終わりました。</strong> ${message}` });
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('タイムラプスの撮影が終わりました', { body: message });
    }
  }
  $('export-button').focus();
}

async function toggleRecording() {
  if (recorder.active) {
    const ok = await confirm({
      heading: '撮影を終了しますか？',
      body: '終了すると、この撮影の続きは撮れません。撮ったコマは書き出せます。',
      okLabel: '終了する',
    });
    if (ok) await finishRecording();
    return;
  }
  try {
    await recorder.start({
      outputSeconds: settings.length,
      longEdge: Number(el.qualitySelect.value),
      aspect: 1 / ASPECTS[settings.aspect],
      initialIntervalMs: DEBUG_INTERVAL,
      autoStop: settings.autoStop ? { at: autoStopAt(), mode: settings.autoStop === 'at' ? 'clock' : 'duration' } : null,
    });
    missedWhenHidden = 0;
    banners.remove('auto-stop');
    if (settings.autoBlind) {
      settings.previewHidden = true;
      saveSettings();
    }
    // 撮影開始のボタン操作の中で、ミニ表示を開く（別のタブでも撮影が続くように）
    if (settings.autoMini && MiniWindow.supported) await openMini();
    await requestWakeLock();
  } catch (error) {
    banners.show('record', { kind: 'warning', html: `<strong>撮影を始められませんでした。</strong> ${escapeHtml(error.message)}` });
  }
  render();
}

// 一時停止と再開。休憩中はコマを撮らず、経過時間にも数えない
async function togglePause() {
  if (recorder.paused) {
    await recorder.resume();
    await requestWakeLock();
  } else {
    await recorder.pause();
    releaseWakeLock();
  }
  render();
}

async function startNewRecording() {
  const ok = await confirm({
    heading: '新しく撮影しますか？',
    body: '今ある撮影データは削除され、元に戻せません。必要なら先に書き出して保存してください。',
    okLabel: '削除して撮影へ',
    danger: true,
  });
  if (ok) await discardRecording({ ask: false });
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
  review.clearResult(); // 長さが変わったら書き出し直す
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
for (const radio of el.aspectRadios) {
  radio.addEventListener('change', () => {
    settings.aspect = radio.value;
    saveSettings();
    renderQualityOptions();
    fitPreviewToVideo();
    if (stream) startCamera();
  });
}
el.cameraSelect.addEventListener('change', () => {
  settings.deviceId = el.cameraSelect.value;
  saveSettings();
  startCamera();
});
el.qualitySelect.addEventListener('change', () => {
  settings.quality = el.qualitySelect.value;
  saveSettings();
  if (stream) startCamera();
});
el.autoStopSelect.addEventListener('change', () => {
  settings.autoStop = el.autoStopSelect.value;
  saveSettings();
  // 終了を知らせる通知の許可をもらう（操作の直後でないと聞けない）
  if (settings.autoStop && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
  render();
});
for (const radio of el.designs) {
  radio.addEventListener('change', () => {
    settings.design = radio.value;
    review.optionsChanged();
  });
}
el.worldGrowCheck.addEventListener('change', () => {
  settings.worldGrow = el.worldGrowCheck.checked;
  saveSettings();
  render();
});
el.worldCheck.addEventListener('change', () => {
  settings.world = el.worldCheck.checked;
  saveSettings();
  worldCard.setEnabled(settings.world);
  render();
});
el.helpButton.addEventListener('click', () => el.helpDialog.showModal());
// ダイアログの外側を押したら閉じる
el.helpDialog.addEventListener('click', (event) => {
  const r = el.helpDialog.getBoundingClientRect();
  const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
  if (!inside) el.helpDialog.close();
});
el.settingsToggle.addEventListener('click', () => openSettings(el.settingsToggle));
el.setupList.addEventListener('click', (event) => {
  const row = event.target.closest('.fact');
  if (row) openSettings(row, row.dataset.field);
});
el.settingsClose.addEventListener('click', closeSettings);
el.settingsBackdrop.addEventListener('click', closeSettings);
el.settingsPane.addEventListener('keydown', (event) => event.key === 'Escape' && closeSettings());
el.autoStopTime.addEventListener('change', () => {
  settings.autoStopTime = el.autoStopTime.value || DEFAULTS.autoStopTime;
  saveSettings();
  render();
});

el.video.addEventListener('loadedmetadata', fitPreviewToVideo);
el.video.addEventListener('resize', fitPreviewToVideo);
el.recordButton.addEventListener('click', () => (recorder.active || stream ? toggleRecording() : startCamera()));
el.pauseButton.addEventListener('click', togglePause);
el.blindToggle.addEventListener('click', () => {
  settings.previewHidden = !settings.previewHidden;
  saveSettings();
  render();
});
el.autoMiniCheck.addEventListener('change', () => {
  settings.autoMini = el.autoMiniCheck.checked;
  saveSettings();
});
el.miniButton.addEventListener('click', () => {
  if (mini.isOpen) {
    mini.close();
    render();
  } else openMini();
});
el.autoBlindCheck.addEventListener('change', () => {
  settings.autoBlind = el.autoBlindCheck.checked;
  saveSettings();
});
el.newButton.addEventListener('click', startNewRecording);
el.discardButton.addEventListener('click', () => discardRecording());

document.addEventListener('visibilitychange', () => {
  if (!recorder.active) return;
  if (document.hidden) {
    missedWhenHidden = recorder.session.missed;
    return;
  }
  if (recorder.recording) requestWakeLock();
  if (recorder.session.missed > missedWhenHidden) {
    banners.show('hidden', { html: mini.isOpen ? 'タブが隠れている間に、撮れなかったコマがありました。' : 'タブが隠れている間に、撮れなかったコマがありました。<strong>「ミニ表示」を開いておく</strong>と、別のタブを使っていても撮影が続きます。' });
  }
});

// ブラウザが、裏にあるこのタブを一時停止（フリーズ）したとき：戻ってきたら知らせる
let frozenAt = 0;
document.addEventListener('freeze', () => (frozenAt = Date.now()));
document.addEventListener('resume', () => {
  if (!frozenAt || !recorder.active) return;
  const minutes = Math.max(1, Math.round((Date.now() - frozenAt) / 60000));
  frozenAt = 0;
  banners.show('frozen', {
    kind: 'warning',
    html: `<strong>このタブが裏にある間、ブラウザが約${minutes}分止めていました。</strong> その間はコマを撮れていません。撮影中は「ミニ表示」を開いておくか、ブラウザの省メモリ（メモリセーバー）の設定で、このサイトを「常にアクティブにする」に入れてください。`,
  });
});

// ページを閉じるときに、まだ保存していない勉強時間を島に足す
window.addEventListener('pagehide', () => {
  worldCard.progress.flush();
  dashboardSync.persistRecording();
});
dashboardSync.recoverRecording();
dashboardSync.startAutoFlush();
startWorldSync(() => worldCard.reload());

window.addEventListener('beforeunload', (event) => {
  if (recorder.active) event.preventDefault();
});

navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  if (recorder.active) return; // 撮影中は切断時の再接続処理に任せる
  const current = el.cameraSelect.value;
  await listCameras();
  if (current) el.cameraSelect.value = current;
});

// 経過時間や「あと何分」の表示を進める
setInterval(() => (recorder.active || el.layout.dataset.mode === 'record') && render(), 1000);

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
  if (!ASPECTS[settings.aspect]) settings.aspect = DEFAULTS.aspect;
  applyLengthUI();
  for (const radio of el.aspectRadios) radio.checked = radio.value === settings.aspect;
  renderQualityOptions();
  el.autoStopSelect.value = settings.autoStop;
  el.autoStopTime.value = settings.autoStopTime;
  el.autoBlindCheck.checked = settings.autoBlind;
  el.autoMiniCheck.checked = settings.autoMini;
  el.autoMiniCheck.closest('label').hidden = !MiniWindow.supported;
  if (!DESIGN_NAMES.includes(settings.design)) settings.design = DEFAULTS.design;
  for (const radio of el.designs) radio.checked = radio.value === settings.design;
  el.worldCheck.checked = settings.world;
  el.worldGrowCheck.checked = settings.worldGrow;
  worldCard.setEnabled(settings.world);

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    banners.show('support', { kind: 'warning', dismissible: false, html: '<strong>このページではカメラを使えません。</strong> HTTPS で開くか、最新の Chrome か Safari を使ってください。' });
    cameraSupported = false;
  }
  if (!canExport()) {
    banners.show('export-support', { kind: 'warning', html: '<strong>このブラウザは動画の書き出しに対応していません。</strong> 最新の Chrome か Safari を使ってください。' });
  }

  await store.open();
  const saved = await store.loadSession();
  if (saved?.frames?.length) {
    const interrupted = saved.state === 'recording' || saved.state === 'paused';
    recorder.restore(saved);
    banners.show('restore', {
      html: interrupted
        ? document.wasDiscarded
          ? '<strong>このタブが裏にある間に、ブラウザがメモリを空けるためにページを閉じたため、撮影が止まりました。</strong> そこまでに撮ったコマは保存されているので、書き出せます。次からは撮影中に「ミニ表示」を開いておくか、ブラウザの省メモリ（メモリセーバー）の設定で、このサイトを「常にアクティブにする」に入れてください。'
          : '<strong>前回の撮影が途中で終わっていました。</strong> そこまでに撮ったコマは保存されているので、書き出せます。'
        : '<strong>前回の撮影データがあります。</strong> 書き出すか、「新しく撮影」で削除してから撮影してください。',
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

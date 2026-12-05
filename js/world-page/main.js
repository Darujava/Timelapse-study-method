// ワールドページ：群島の表示と、島の情報・新しい島・一覧・バックアップ
import { Archipelago } from './archipelago.js';
import { FocusTimer, recordingElsewhere } from './focus.js';
import { timeFromClock } from './environment.js';
import { WorldProgress, isComplete, STORAGE_KEY } from '../world/progress.js';
import { getWorld, scaledStages, stageInfo, finishMinutes } from '../world/worlds.js';
import { minutesText, islandName } from '../world/card.js';
import { saveFile } from '../save.js';
import { escapeHtml, fileStamp, createBanners, createConfirm } from '../ui.js';

const $ = (id) => document.getElementById(id);
const el = {
  canvas: $('world-canvas'),
  labels: $('labels'),
  summary: $('summary'),
  sheet: $('sheet'),
  sheetEyebrow: $('sheet-eyebrow'),
  sheetTitle: $('sheet-title'),
  sheetBody: $('sheet-body'),
  sheetClose: $('sheet-close'),
  listButton: $('list-button'),
  zoomIn: $('zoom-in'),
  zoomOut: $('zoom-out'),
  zoomAll: $('zoom-all'),
  times: [...document.querySelectorAll('input[name="time"]')],
  menuButton: $('menu-button'),
  menu: $('menu'),
  backupButton: $('backup-button'),
  restoreButton: $('restore-button'),
  restoreFile: $('restore-file'),
  focusButton: $('focus-button'),
  focusCard: $('focus-card'),
  focusLabel: $('focus-label'),
  focusTime: $('focus-time'),
  focusNote: $('focus-note'),
  focusPause: $('focus-pause'),
  focusFinish: $('focus-finish'),
};

const VIEW_KEY = 'timelapse-world-view';
const view = { time: 'auto', ...readView() };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const banners = createBanners($('banners'));
const confirm = createConfirm($('confirm-dialog'));
const progress = new WorldProgress();
const archipelago = new Archipelago(el.canvas, { onSelect: openIsland, reducedMotion: () => reducedMotion.matches });
const labels = new Map(); // id → button
// 動作確認用：?debug で、コンソールから描画の情報を見られるようにする
if (new URLSearchParams(location.search).has('debug')) window.__archipelago = archipelago;
let sheetMode = null; // { type: 'island', id } | { type: 'list' }

function readView() {
  try {
    return JSON.parse(localStorage.getItem(VIEW_KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveView() {
  localStorage.setItem(VIEW_KEY, JSON.stringify(view));
}

function islandById(id) {
  return progress.islands.find((i) => i.id === id);
}

function islandStatus(island) {
  const world = getWorld(island.world);
  const minutes = progress.minutesOf(island);
  const { current } = stageInfo(scaledStages(world), minutes);
  if (isComplete(island)) return '完成';
  return `${current.name}・${Math.floor((minutes / finishMinutes(world)) * 100)}%`;
}

// ===== 名札 =====
function renderLabels() {
  const ids = new Set();
  for (const island of progress.islands) {
    ids.add(island.id);
    const state = island.id === progress.data.active && !isComplete(island) ? 'active' : 'island';
    upsertLabel(island.id, islandName(progress.islands, island), state === 'active' ? `育てています・${islandStatus(island)}` : islandStatus(island), state);
  }
  if (showPlaceholder()) {
    ids.add('placeholder');
    upsertLabel('placeholder', progress.canStartIsland ? '新しい島を始める' : 'まだ見ぬ島', progress.canStartIsland ? 'ここを押して選ぶ' : '今の島を完成させると現れます', 'mystery');
  }
  for (const [id, label] of labels) {
    if (!ids.has(id)) {
      label.remove();
      labels.delete(id);
    }
  }
}

function upsertLabel(id, name, sub, state) {
  let label = labels.get(id);
  if (!label) {
    label = document.createElement('button');
    label.type = 'button';
    label.className = 'wp-label';
    label.addEventListener('click', () => openIsland(id));
    el.labels.append(label);
    labels.set(id, label);
  }
  label.dataset.state = state;
  label.innerHTML = `${escapeHtml(name)}<small>${escapeHtml(sub)}</small>`;
  label.setAttribute('aria-label', `${name}（${sub}）`);
}

// 毎フレーム、名札を島の上に動かす
archipelago.onFrame = () => {
  for (const [id, label] of labels) {
    const p = archipelago.screenPosition(id);
    label.hidden = !p;
    if (p) label.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }
};

function showPlaceholder() {
  return progress.canStartIsland || Boolean(progress.nextLockedWorld);
}

// ===== 全体の表示 =====
// sheet：開いているシートも作り直すか（集中タイマーの毎秒の更新では作り直さない。押している途中のボタンが消えないように）
async function refresh({ sheet = true } = {}) {
  renderSummary();
  renderLabels();
  await archipelago.sync(progress.islands, (i) => progress.minutesOf(i), showPlaceholder());
  if (sheet && sheetMode) renderSheet();
}

function renderSummary() {
  const total = progress.islands.reduce((sum, i) => sum + progress.minutesOf(i), 0) + progress.data.bankMs / 60000;
  const parts = [`勉強した時間 ${minutesText(total)}`, `島 ${progress.islands.length}つ`, `完成 ${progress.completedCount}つ`];
  if (progress.data.bankMs >= 60000) parts.push(`貯金 ${minutesText(progress.data.bankMs / 60000)}`);
  el.summary.textContent = parts.join('・');
}

// ===== シート =====
function openIsland(id) {
  sheetMode = { type: 'island', id };
  archipelago.flyTo(id);
  renderSheet();
}

function openList() {
  sheetMode = { type: 'list' };
  renderSheet();
}

function closeSheet() {
  sheetMode = null;
  el.sheet.hidden = true;
  el.listButton.setAttribute('aria-expanded', 'false');
  el.canvas.focus();
}

function renderSheet() {
  el.sheet.hidden = false;
  el.listButton.setAttribute('aria-expanded', String(sheetMode.type === 'list'));
  if (sheetMode.type === 'list') return renderList();
  if (sheetMode.id === 'placeholder') return renderPlaceholder();
  const island = islandById(sheetMode.id);
  if (!island) return closeSheet();
  renderIslandSheet(island);
}

function renderIslandSheet(island) {
  const world = getWorld(island.world);
  const minutes = progress.minutesOf(island);
  const stages = scaledStages(world);
  const finish = finishMinutes(world);
  const { index } = stageInfo(stages, minutes);
  const active = island.id === progress.data.active && !isComplete(island);
  const complete = isComplete(island);

  el.sheetEyebrow.textContent = complete ? '完成した島' : active ? '育てている島' : '途中の島';
  el.sheetTitle.textContent = islandName(progress.islands, island);
  const items = stages
    .map((s, i) => {
      const state = i < index || complete ? 'done' : i === index ? 'current' : 'todo';
      const mark = state === 'done' ? '✓' : state === 'current' ? '●' : '○';
      return `<li data-state="${state}"><span class="mark" aria-hidden="true">${mark}</span><span>${escapeHtml(s.name)}</span><time>${minutesText(s.at)}</time></li>`;
    })
    .join('');
  const action = complete
    ? ''
    : active
      ? '<p class="wp-text">撮影すると、この島が育ちます。</p>'
      : '<button type="button" class="btn btn-filled" data-action="activate">この島を育てる</button>';
  el.sheetBody.innerHTML = `
    <dl class="wp-stats">
      <div><dt>勉強した時間</dt><dd>${minutesText(minutes)}</dd></div>
      <div><dt>完成まで（全${minutesText(finish)}）</dt><dd>${complete ? '完成' : `あと ${minutesText(Math.max(1, finish - minutes))}`}</dd></div>
    </dl>
    <progress max="1" value="${Math.min(1, minutes / finish)}" aria-label="完成までの進み具合"></progress>
    ${action}
    <h3 class="wp-eyebrow">発展の段階</h3>
    <ol class="wp-timeline">${items}</ol>`;
  el.sheetBody.querySelector('[data-action="activate"]')?.addEventListener('click', () => {
    progress.setActive(island.id);
    refresh();
  });
}

function renderPlaceholder() {
  el.sheetEyebrow.textContent = 'まだ見ぬ島';
  if (!progress.canStartIsland) {
    const next = progress.nextLockedWorld;
    el.sheetTitle.textContent = '新しい島';
    el.sheetBody.innerHTML = `<p class="wp-text">今育てている島を完成させると、ここに新しい島を始められます。${next ? `次は「${escapeHtml(next.name)}」の島も選べるようになります。` : ''}</p>`;
    return;
  }
  el.sheetTitle.textContent = '新しい島を始める';
  const bank = progress.data.bankMs;
  const cards = progress.unlockedWorlds
    .map((w) => {
      const count = progress.islands.filter((i) => i.world === w.id).length;
      const sub = `完成まで${minutesText(finishMinutes(w))}${count ? `・${count + 1}つ目の島` : ''}`;
      return `<button type="button" class="wp-card" data-world="${w.id}">${escapeHtml(w.name)}<small>${escapeHtml(sub)}</small></button>`;
    })
    .join('');
  const next = progress.nextLockedWorld;
  el.sheetBody.innerHTML = `
    <p class="wp-text">育てるワールドを選んでください。${bank >= 60000 ? `貯金の ${minutesText(bank / 60000)} は、新しい島にそのまま足されます。` : ''}</p>
    <div class="wp-cards">${cards}</div>
    ${next ? `<p class="wp-text">島を完成させるごとに、新しいワールドが選べるようになります（次は「${escapeHtml(next.name)}」）。</p>` : ''}`;
  el.sheetBody.querySelectorAll('[data-world]').forEach((button) =>
    button.addEventListener('click', async () => {
      const created = progress.startIsland(button.dataset.world);
      await refresh();
      openIsland(created.id);
      banners.show('world', { kind: 'success', html: `<strong>「${escapeHtml(getWorld(created.world).name)}」の島を始めました。</strong> 撮影すると育ちます。` });
    }),
  );
}

function renderList() {
  el.sheetEyebrow.textContent = `${progress.islands.length}つの島`;
  el.sheetTitle.textContent = '育てた島';
  const cards = progress.islands
    .map((island) => {
      const state = island.id === progress.data.active && !isComplete(island) ? 'active' : '';
      return `<button type="button" class="wp-card" data-state="${state}" data-id="${island.id}">${escapeHtml(islandName(progress.islands, island))}<small>${escapeHtml(islandStatus(island))}・${minutesText(progress.minutesOf(island))}</small></button>`;
    })
    .join('');
  el.sheetBody.innerHTML = `<div class="wp-cards">${cards}</div>`;
  el.sheetBody.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => openIsland(b.dataset.id)));
}

// ===== 時間帯 =====
function applyTime() {
  archipelago.setTime(view.time === 'auto' ? timeFromClock() : view.time);
}

for (const radio of el.times) {
  radio.checked = radio.value === view.time;
  radio.addEventListener('change', () => {
    view.time = radio.value;
    saveView();
    applyTime();
  });
}
setInterval(() => view.time === 'auto' && applyTime(), 60_000);

// ===== 操作 =====
el.listButton.addEventListener('click', () => (sheetMode?.type === 'list' ? closeSheet() : openList()));
el.sheetClose.addEventListener('click', closeSheet);
el.zoomIn.addEventListener('click', () => archipelago.zoom(0.8));
el.zoomOut.addEventListener('click', () => archipelago.zoom(1.25));
el.zoomAll.addEventListener('click', () => archipelago.overview());

// キーボード：矢印で回す、Shift+矢印で動かす、＋−で拡大縮小、0 で全体
el.canvas.addEventListener('keydown', (event) => {
  const step = 0.12;
  const keys = {
    ArrowLeft: () => (event.shiftKey ? archipelago.pan(-3, 0) : archipelago.orbit(step, 0)),
    ArrowRight: () => (event.shiftKey ? archipelago.pan(3, 0) : archipelago.orbit(-step, 0)),
    ArrowUp: () => (event.shiftKey ? archipelago.pan(0, 3) : archipelago.orbit(0, -step)),
    ArrowDown: () => (event.shiftKey ? archipelago.pan(0, -3) : archipelago.orbit(0, step)),
    '+': () => archipelago.zoom(0.8),
    '=': () => archipelago.zoom(0.8),
    '-': () => archipelago.zoom(1.25),
    0: () => archipelago.overview(),
  };
  const action = keys[event.key];
  if (action) {
    event.preventDefault();
    action();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sheetMode && !document.querySelector('dialog[open]')) closeSheet();
});

// ===== メニュー（バックアップと復元） =====
function setMenu(open) {
  el.menu.hidden = !open;
  el.menuButton.setAttribute('aria-expanded', String(open));
  if (open) el.backupButton.focus();
}
el.menuButton.addEventListener('click', () => setMenu(el.menu.hidden));
document.addEventListener('click', (event) => {
  if (!el.menu.hidden && !el.menu.contains(event.target) && event.target !== el.menuButton && !el.menuButton.contains(event.target)) setMenu(false);
});

el.backupButton.addEventListener('click', async () => {
  setMenu(false);
  const json = JSON.stringify(progress.exportData(), null, 2);
  try {
    const { saved, name, downloaded } = await saveFile(new Blob([json], { type: 'application/json' }), `timelapse-world-backup-${fileStamp(Date.now())}.json`, {
      pickerId: 'timelapse-backup',
      description: 'バックアップ（JSON）',
      accept: { 'application/json': ['.json'] },
    });
    if (saved) banners.show('backup', { kind: 'success', html: `<strong>${downloaded ? 'ダウンロードしました' : 'バックアップを保存しました'}：</strong>${escapeHtml(name)}` });
  } catch (error) {
    banners.show('backup', { kind: 'warning', html: `<strong>バックアップできませんでした。</strong> ${escapeHtml(error.message)}` });
  }
});

el.restoreButton.addEventListener('click', () => {
  setMenu(false);
  el.restoreFile.click();
});

el.restoreFile.addEventListener('change', async () => {
  const file = el.restoreFile.files[0];
  el.restoreFile.value = '';
  if (!file) return;
  let data;
  try {
    data = WorldProgress.parseBackup(JSON.parse(await file.text()));
  } catch (error) {
    const message = error instanceof SyntaxError ? 'JSON として読めませんでした' : error.message;
    banners.show('backup', { kind: 'warning', html: `<strong>復元できませんでした。</strong> ${escapeHtml(message)}` });
    return;
  }
  const summarize = (islands) => islands.map((i) => `${getWorld(i.world).name} ${minutesText(i.totalMs / 60000)}`).join('、') || 'なし';
  const ok = await confirm({
    heading: 'バックアップから復元しますか？',
    body: `今の島は、ファイルの内容に置き換わります。撮影中の場合は、撮影を終えてから復元してください。\n今：${summarize(progress.islands)}\nファイル：${summarize(data.islands)}`,
    okLabel: '復元する',
    danger: true,
  });
  if (!ok) return;
  progress.restore(data);
  location.reload(); // 島を作り直すため、読み込み直す
});

// ===== 集中タイマー =====
function clockText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

let lastFocusRefresh = 0;
const focus = new FocusTimer({
  progress,
  onRecovered: () => banners.show('focus', { html: '<strong>前回の集中タイマーは途中で止まっていました。</strong> 止まった時点までの時間は島に足してあります。再開するか、終了してください。' }),
  onChange: () => {
    renderFocus();
    // 育っていく様子を見せる（1秒ごとに島の育ち具合を反映）
    const now = Date.now();
    if (focus.running && now - lastFocusRefresh > 1000) {
      lastFocusRefresh = now;
      refresh({ sheet: false });
    }
  },
});

function renderFocus() {
  const active = focus.active;
  el.focusCard.hidden = !active;
  el.focusButton.hidden = active;
  if (!active) return;
  el.focusCard.dataset.state = focus.running ? 'running' : 'paused';
  el.focusLabel.textContent = focus.running ? '集中しています' : '一時停止中';
  el.focusTime.textContent = clockText(focus.elapsedMs);
  el.focusPause.textContent = focus.running ? '一時停止' : '再開';
  const island = progress.activeIsland;
  el.focusNote.textContent = recordingElsewhere()
    ? '撮影中のため、撮影の時間として島に足しています'
    : island && !isComplete(island)
      ? `「${islandName(progress.islands, island)}」が育っています`
      : '育てる島がないので、時間を貯金しています';
}

el.focusButton.addEventListener('click', () => {
  focus.start();
  closeSheet();
  archipelago.flyTo(progress.activeIsland?.id ?? 'placeholder');
});
el.focusPause.addEventListener('click', () => (focus.running ? focus.pause() : focus.resume()));
el.focusFinish.addEventListener('click', () => {
  const total = focus.finish();
  refresh();
  const label = total < 60000 ? `${Math.round(total / 1000)}秒` : minutesText(total / 60000);
  banners.show('focus', { kind: 'success', html: `<strong>${escapeHtml(label)}集中しました。</strong> おつかれさまでした。` });
});

// ===== 撮影ページからの更新 =====
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  progress.reload();
  refresh();
});

// ===== 起動 =====
applyTime();
renderFocus();
refresh().then(() => {
  archipelago.overview();
  el.canvas.focus({ preventScroll: true });
});

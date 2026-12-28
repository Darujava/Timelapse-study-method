// Terra と Atlas のページ：土地と地球儀の表示、名所の情報・新しい名所・一覧・バックアップ
import { Archipelago } from './archipelago.js';
import { FocusTimer, recordingElsewhere } from './focus.js';
import { Catalog } from './catalog.js';
import { Atlas, PLACES, REGIONS } from './atlas.js';
import { WorldPreview, thumbUrl } from './preview.js';
import { timeFromClock } from './environment.js';
import { WorldProgress, isComplete, STORAGE_KEY } from '../world/progress.js';
import { WORLDS, getWorld, scaledStages, stageInfo, finishMinutes } from '../world/worlds.js';
import { minutesText, islandName } from '../world/card.js';
import { saveFile } from '../save.js';
import * as dashboardSync from '../dashboard-sync.js';
import * as passkey from '../passkey.js';
import { startWorldSync, syncInfo, syncNow } from '../world/sync.js';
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
  dock: $('dock'),
  growCard: $('grow-card'),
  timeButton: $('time-button'),
  timePanel: $('time-panel'),
  atlas: $('atlas'),
  atlasButton: $('atlas-button'),
  atlasCanvas: $('atlas-canvas'),
  atlasPins: $('atlas-pins'),
  atlasSummary: $('atlas-summary'),
  atlasRegions: $('atlas-regions'),
  atlasClose: $('atlas-close'),
  atlasIn: $('atlas-in'),
  atlasOut: $('atlas-out'),
  atlasList: $('atlas-list'),
  atlasPick: $('atlas-pick'),
  zoomIn: $('zoom-in'),
  zoomOut: $('zoom-out'),
  zoomAll: $('zoom-all'),
  times: [...document.querySelectorAll('input[name="time"]')],
  menuButton: $('menu-button'),
  menu: $('menu'),
  backupButton: $('backup-button'),
  restoreButton: $('restore-button'),
  syncButton: $('sync-button'),
  syncDialog: $('sync-dialog'),
  syncUrl: $('sync-url'),
  syncKey: $('sync-key'),
  syncStatus: $('sync-status'),
  syncSave: $('sync-save'),
  syncPasskey: $('sync-passkey'),
  syncLogout: $('sync-logout'),
  syncKeyArea: $('sync-key-area'),
  restoreFile: $('restore-file'),
  focusButton: $('focus-button'),
  focusCard: $('focus-card'),
  focusLabel: $('focus-label'),
  focusTime: $('focus-time'),
  focusNote: $('focus-note'),
  focusPause: $('focus-pause'),
  focusFinish: $('focus-finish'),
  focusProgress: $('focus-progress'),
  focusActions: $('focus-actions'),
  focusCheckActions: $('focus-check-actions'),
  focusContinue: $('focus-continue'),
  focusRollback: $('focus-rollback'),
  focusSetup: $('focus-setup'),
  focusTargets: [...document.querySelectorAll('input[name="focus-target"]')],
  focusChecks: [...document.querySelectorAll('input[name="focus-check"]')],
  focusDialog: $('focus-dialog'),
  focusDialogText: $('focus-dialog-text'),
  focusMinutes: $('focus-minutes'),
};

const VIEW_KEY = 'timelapse-world-view';
const view = { time: 'auto', focusTarget: 0, focusCheck: 60, ...readView() };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const banners = createBanners($('banners'));
const confirm = createConfirm($('confirm-dialog'));
const progress = new WorldProgress();
const archipelago = new Archipelago(el.canvas, { onSelect: openIsland, reducedMotion: () => reducedMotion.matches });
const labels = new Map(); // id → button
// 動作確認用：?debug で、コンソールから描画の情報を見られるようにする
if (new URLSearchParams(location.search).has('debug')) window.__archipelago = archipelago;
let sheetMode = null; // { type: 'island', id } | { type: 'list' } | { type: 'catalog' } | { type: 'world', id }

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

function percent(island) {
  return Math.min(100, Math.floor((progress.minutesOf(island) / finishMinutes(getWorld(island.world))) * 100));
}

function islandStatus(island) {
  const world = getWorld(island.world);
  const minutes = progress.minutesOf(island);
  const { current } = stageInfo(scaledStages(world), minutes);
  if (isComplete(island)) return '完成';
  return `${current.name}・${percent(island)}%`;
}

// ===== 名札 =====
function renderLabels() {
  const ids = new Set();
  for (const island of progress.islands) {
    ids.add(island.id);
    const state = island.id === progress.data.active && !isComplete(island) ? 'active' : 'island';
    upsertLabel(island.id, islandName(progress.islands, island), state === 'active' ? `育てています・${percent(island)}%` : islandStatus(island), state);
  }
  if (progress.canStartIsland) {
    ids.add('plot');
    upsertLabel('plot', 'つぎの名所の場所', 'Atlas で選ぶ', 'plot');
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
    label.addEventListener('click', () => (id === 'plot' ? openAtlas() : openIsland(id)));
    el.labels.append(label);
    labels.set(id, label);
  }
  label.dataset.state = state;
  const html = `${escapeHtml(name)}${state === 'island' ? '' : `<small>${escapeHtml(sub)}</small>`}`;
  if (label.innerHTML !== html) {
    label.innerHTML = html;
    label.size = null;
  }
  label.setAttribute('aria-label', `${name}（${sub}）`);
}

// 毎フレーム、名札を島の上に動かす
archipelago.onFrame = () => {
  const rank = { active: 0, plot: 1, island: 2 };
  const shown = [...labels]
    .map(([id, label]) => ({ label, p: archipelago.screenPosition(id) }))
    .sort((a, b) => rank[a.label.dataset.state] - rank[b.label.dataset.state] || (b.p?.y ?? 0) - (a.p?.y ?? 0));
  const boxes = [];
  for (const { label, p } of shown) {
    label.hidden = !p;
    if (!p) continue;
    label.size ??= { w: label.offsetWidth, h: label.offsetHeight };
    const { w, h } = label.size;
    const box = { l: p.x - w / 2, r: p.x + w / 2, t: p.y - h, b: p.y };
    // 重なる名札は、育てている名所と手前の名所を優先して隠す（寄ると出てくる）
    label.hidden = boxes.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t);
    if (!label.hidden) boxes.push(box);
    label.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }
};

// ===== 全体の表示 =====
// sheet：開いているシートも作り直すか（集中タイマーの毎秒の更新では作り直さない。押している途中のボタンが消えないように）
async function refresh({ sheet = true } = {}) {
  renderSummary();
  renderLabels();
  renderGrowCard();
  if (atlas.open) renderAtlas();
  await archipelago.sync(progress.islands, (i) => progress.minutesOf(i), progress.canStartIsland);
  if (sheet && sheetMode) renderSheet();
}

// 完成した名所の数（同じ名所を何度完成させても1つと数える）
function donePlaces() {
  const done = new Set(progress.islands.filter(isComplete).map((i) => i.world));
  return PLACES.filter((p) => done.has(p.world));
}

function renderSummary() {
  const total = progress.islands.reduce((sum, i) => sum + progress.minutesOf(i), 0) + progress.data.bankMs / 60000;
  const parts = [minutesText(total), `名所 ${donePlaces().length} / ${PLACES.length}`];
  if (progress.data.bankMs >= 60000) parts.push(`貯金 ${minutesText(progress.data.bankMs / 60000)}`);
  el.summary.textContent = parts.join('・');
}

// 下のカード：育てている名所の進み具合。育てているものがなければ、次を選ぶ案内
function renderGrowCard() {
  const island = progress.activeIsland;
  let html;
  if (island && !isComplete(island)) {
    const world = getWorld(island.world);
    const minutes = progress.minutesOf(island);
    const finish = finishMinutes(world);
    const { next } = stageInfo(scaledStages(world), minutes);
    html = `<span class="wp-grow-row"><span>育てています</span><span>完成まで ${minutesText(Math.max(1, finish - minutes))}</span></span>
      <span class="wp-grow-row wp-grow-main"><span>${escapeHtml(islandName(progress.islands, island))}</span><span>${percent(island)}%</span></span>
      <span class="wp-grow-bar"><i style="width:${(minutes / finish) * 100}%"></i></span>
      ${next ? `<span class="wp-grow-row"><span>つぎは「${escapeHtml(next.name)}」・あと${minutesText(Math.max(1, next.at - minutes))}</span></span>` : ''}`;
  } else {
    const main = progress.canStartIsland ? 'Atlas でつぎの名所を選ぶ' : '途中の名所から選ぶ';
    html = `<span class="wp-grow-row"><span>いま育てている名所はありません</span></span><span class="wp-grow-row wp-grow-main"><span>${main}</span></span>`;
  }
  if (el.growCard.innerHTML !== html) el.growCard.innerHTML = html;
}

el.growCard.addEventListener('click', () => {
  const island = progress.activeIsland;
  if (island && !isComplete(island)) openIsland(island.id);
  else if (progress.canStartIsland) openAtlas();
  else openList();
});

// カードやシートに隠れない所へ、土地をずらす
const narrow = matchMedia('(max-width: 719px)');
const upright = matchMedia('(orientation: portrait)');
function updateInset() {
  const sheet = !el.sheet.hidden && el.sheet.dataset.size !== 'wide' ? el.sheet : null;
  if (narrow.matches) archipelago.setInset({ bottom: (sheet ?? el.dock).offsetHeight });
  else if (sheet) archipelago.setInset({ right: sheet.offsetWidth });
  else if (upright.matches) archipelago.setInset({ bottom: el.dock.offsetHeight });
  else archipelago.setInset({ right: -el.dock.offsetWidth * 0.4, bottom: 90 }); // カードは左下にある
}
const insetObserver = new ResizeObserver(updateInset);
insetObserver.observe(el.dock);
insetObserver.observe(el.sheet);
narrow.addEventListener('change', updateInset);
upright.addEventListener('change', updateInset);

// ===== シート =====
const preview = new WorldPreview();
const catalog = new Catalog({
  progress,
  preview,
  confirm,
  banners,
  onStart: (id) => {
    closeAtlas();
    startIsland(id);
  },
  onChanged: () => refresh(),
});
catalog.onOpenWorld = (id) => openWorld(id);

function openIsland(id) {
  closeAtlas();
  sheetMode = { type: 'island', id };
  archipelago.flyTo(id);
  renderSheet();
}

function openList(tab = 'list') {
  sheetMode = { type: tab };
  renderSheet();
}

function openWorld(id) {
  sheetMode = { type: 'world', id };
  renderSheet();
}

function closeSheet() {
  sheetMode = null;
  archipelago.calm = false;
  preview.stopLive();
  el.sheet.hidden = true;
  (atlas.open ? el.atlasCanvas : el.canvas).focus();
}

async function startIsland(worldId) {
  const created = progress.startIsland(worldId);
  syncNow();
  await refresh();
  openIsland(created.id);
  banners.show('world', { kind: 'success', html: `<strong>「${escapeHtml(getWorld(created.world).name)}」の名所を始めました。</strong> 撮影すると育ちます。` });
}

// 「育てた島」と「ワールド図鑑」の切り替え
function tabs(current) {
  const tab = (key, label) => `<button type="button" role="tab" class="wp-tab" aria-selected="${current === key}" data-tab="${key}">${label}</button>`;
  return `<div class="wp-tabs" role="tablist" aria-label="表示するもの">${tab('list', '育てた名所')}${tab('catalog', '名所図鑑')}</div>`;
}

function bindTabs() {
  el.sheetBody.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => openList(b.dataset.tab)));
}

function renderSheet() {
  el.sheet.hidden = false;
  // 図鑑は大きく見られるよう、シートを広げる
  el.sheet.dataset.size = ['catalog', 'world'].includes(sheetMode.type) ? 'wide' : '';
  archipelago.calm = ['catalog', 'world'].includes(sheetMode.type);
  if (sheetMode.type !== 'world') preview.stopLive();
  if (sheetMode.type === 'list') return renderList();
  if (sheetMode.type === 'catalog') return renderCatalog();
  if (sheetMode.type === 'world') return renderWorldSheet(sheetMode.id);
  if (sheetMode.type === 'cluster') return renderCluster(sheetMode.places);
  if (sheetMode.type === 'soon') return renderSoon(sheetMode.place);
  const island = islandById(sheetMode.id);
  if (!island) return closeSheet();
  renderIslandSheet(island);
}

function renderCatalog() {
  el.sheetEyebrow.textContent = `いま育てられる ${WORLDS.length}か所`;
  el.sheetTitle.textContent = '名所図鑑';
  const wrap = document.createElement('div');
  catalog.renderList(wrap);
  el.sheetBody.innerHTML = tabs('catalog');
  el.sheetBody.append(...wrap.childNodes);
  bindTabs();
}

function renderWorldSheet(id) {
  const world = getWorld(id);
  el.sheetEyebrow.textContent = '名所図鑑';
  el.sheetTitle.textContent = world.name;
  el.sheetBody.innerHTML = '<button type="button" class="btn btn-text wp-back" data-back>← 図鑑に戻る</button><div data-world-body></div>';
  el.sheetBody.querySelector('[data-back]').addEventListener('click', () => openList('catalog'));
  catalog.renderWorld(el.sheetBody.querySelector('[data-world-body]'), id);
  el.sheetBody.scrollTop = 0;
}

function renderIslandSheet(island) {
  const world = getWorld(island.world);
  const minutes = progress.minutesOf(island);
  const stages = scaledStages(world);
  const finish = finishMinutes(world);
  const { index } = stageInfo(stages, minutes);
  const active = island.id === progress.data.active && !isComplete(island);
  const complete = isComplete(island);

  el.sheetEyebrow.textContent = complete ? '完成した名所' : active ? '育てている名所' : '途中の名所';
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
      ? '<p class="wp-text">撮影すると、この名所が育ちます。</p>'
      : '<button type="button" class="btn btn-filled" data-action="activate">この名所を育てる</button>';
  el.sheetBody.innerHTML = `
    <dl class="wp-stats">
      <div><dt>勉強した時間</dt><dd>${minutesText(minutes)}</dd></div>
      <div><dt>完成まで（全${minutesText(finish)}）</dt><dd>${complete ? '完成' : `あと ${minutesText(Math.max(1, finish - minutes))}`}</dd></div>
    </dl>
    <progress max="1" value="${Math.min(1, minutes / finish)}" aria-label="完成までの進み具合"></progress>
    ${action}
    <h3 class="wp-eyebrow">発展の段階</h3>
    <ol class="wp-timeline">${items}</ol>
    ${world.credit ? `<p class="wp-text wp-credit">${escapeHtml(world.credit)}</p>` : ''}`;
  el.sheetBody.querySelector('[data-action="activate"]')?.addEventListener('click', () => {
    progress.setActive(island.id);
    syncNow();
    refresh();
  });
}

function renderList() {
  el.sheetEyebrow.textContent = `${progress.islands.length}つの名所`;
  el.sheetTitle.textContent = '育てた名所';
  const cards = progress.islands
    .map((island) => {
      const state = island.id === progress.data.active && !isComplete(island) ? 'active' : '';
      return `<button type="button" class="wp-card" data-state="${state}" data-id="${escapeHtml(island.id)}">${escapeHtml(islandName(progress.islands, island))}<small>${escapeHtml(islandStatus(island))}・${minutesText(progress.minutesOf(island))}</small></button>`;
    })
    .join('');
  el.sheetBody.innerHTML = `${tabs('list')}<div class="wp-cards">${cards}</div>`;
  el.sheetBody.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => openIsland(b.dataset.id)));
  bindTabs();
}

// ===== Atlas =====
const atlas = new Atlas({
  canvas: el.atlasCanvas,
  pins: el.atlasPins,
  reducedMotion: () => reducedMotion.matches,
  stateOf: placeState,
  onPlace: openPlace,
  onCluster: (places) => {
    sheetMode = { type: 'cluster', places };
    renderSheet();
  },
});
if (new URLSearchParams(location.search).has('debug')) window.__atlas = atlas;

// 名所の状態：育てている・完成・育てられる・準備中
function placeState(place) {
  if (!place.world) return { key: 'soon', note: '準備中' };
  const islands = progress.islands.filter((i) => i.world === place.world);
  const growing = islands.find((i) => !isComplete(i));
  const thumb = thumbUrl(place.world);
  if (growing) return { key: 'active', share: percent(growing) / 100, note: `${percent(growing)}%`, thumb };
  if (islands.length) return { key: 'done', share: 1, note: '完成', thumb };
  return { key: 'open', note: progress.isUnlocked(place.world) ? '育てられます' : '未解放', thumb };
}

function openPlace(place) {
  if (place.world) return openWorld(place.world);
  sheetMode = { type: 'soon', place };
  renderSheet();
}

const regionName = (id) => REGIONS.find((r) => r.id === id).name;

function placeCards(places) {
  return `<div class="wp-cards">${places
    .map((p) => {
      const state = placeState(p);
      return `<button type="button" class="wp-card" data-state="${state.key}" data-place="${escapeHtml(p.name)}">${escapeHtml(p.name)}<small>${escapeHtml(state.note)}</small></button>`;
    })
    .join('')}</div>`;
}

function bindPlaceCards() {
  el.sheetBody.querySelectorAll('[data-place]').forEach((b) => b.addEventListener('click', () => openPlace(PLACES.find((p) => p.name === b.dataset.place))));
}

// 近くにまとまった名所の一覧
function renderCluster(places) {
  const regions = [...new Set(places.map((p) => regionName(p.region)))];
  el.sheetEyebrow.textContent = `${places.length}か所`;
  el.sheetTitle.textContent = regions.join('・');
  el.sheetBody.innerHTML = placeCards(places);
  bindPlaceCards();
}

function renderSoon(place) {
  el.sheetEyebrow.textContent = regionName(place.region);
  el.sheetTitle.textContent = place.name;
  el.sheetBody.innerHTML = '<p class="wp-text">この名所は準備中です。3Dができると、ここから育てられるようになります。</p>';
}

function renderAtlas() {
  const done = new Set(donePlaces());
  el.atlasSummary.textContent = `名所 ${done.size} / ${PLACES.length}`;
  el.atlasRegions.innerHTML = REGIONS.map((region) => {
    const all = PLACES.filter((p) => p.region === region.id);
    const count = all.filter((p) => done.has(p)).length;
    return `<button type="button" class="at-region" data-region="${region.id}" data-done="${count === all.length}">${region.name}<small>${count}/${all.length}</small></button>`;
  }).join('');
  el.atlasRegions.querySelectorAll('[data-region]').forEach((b) => b.addEventListener('click', () => atlas.flyTo(...REGIONS.find((r) => r.id === b.dataset.region).center)));
  atlas.wake();
}

function openAtlas() {
  if (sheetMode) closeSheet();
  el.atlas.hidden = false;
  archipelago.paused = true;
  const home = PLACES.find((p) => p.world === progress.activeIsland?.world) ?? PLACES[0];
  atlas.show(home.lat * 0.45, home.lon - 14);
  renderAtlas();
  el.atlasCanvas.focus({ preventScroll: true });
}

function closeAtlas() {
  if (!atlas.open) return;
  atlas.hide();
  el.atlas.hidden = true;
  if (sheetMode) closeSheet();
  archipelago.paused = false;
  archipelago.wake();
  el.canvas.focus({ preventScroll: true });
}

el.atlasButton.addEventListener('click', openAtlas);
el.atlasClose.addEventListener('click', closeAtlas);
el.atlasIn.addEventListener('click', () => atlas.zoom(0.8));
el.atlasOut.addEventListener('click', () => atlas.zoom(1.25));
el.atlasList.addEventListener('click', () => openList());
el.atlasPick.addEventListener('click', () => openList('catalog'));
el.atlasCanvas.addEventListener('keydown', (event) => {
  const keys = {
    ArrowLeft: () => atlas.turn(-0.12, 0),
    ArrowRight: () => atlas.turn(0.12, 0),
    ArrowUp: () => atlas.turn(0, -0.12),
    ArrowDown: () => atlas.turn(0, 0.12),
    '+': () => atlas.zoom(0.8),
    '=': () => atlas.zoom(0.8),
    '-': () => atlas.zoom(1.25),
  };
  if (!keys[event.key]) return;
  event.preventDefault();
  keys[event.key]();
});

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
el.listButton.addEventListener('click', () => {
  setMenu(false);
  openList();
});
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
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (sheetMode) closeSheet();
  else if (atlas.open) closeAtlas();
});

// ===== メニュー（バックアップと復元） =====
function setMenu(open) {
  el.menu.hidden = !open;
  el.menuButton.setAttribute('aria-expanded', String(open));
  if (open) el.backupButton.focus();
}
el.menuButton.addEventListener('click', () => {
  setTimePanel(false);
  setMenu(el.menu.hidden);
});
function setTimePanel(open) {
  el.timePanel.hidden = !open;
  el.timeButton.setAttribute('aria-expanded', String(open));
}
el.timeButton.addEventListener('click', () => {
  setMenu(false);
  setTimePanel(el.timePanel.hidden);
});
document.addEventListener('click', (event) => {
  if (!el.timePanel.hidden && !el.timePanel.contains(event.target) && !el.timeButton.contains(event.target)) setTimePanel(false);
});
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

// ===== ダッシュボードとの連携 =====
// パスキーでログインしたあと、ダッシュボード側でこの端末がログアウトされたか
function isLoggedOut() {
  const { passkey, lastResult } = dashboardSync.getConfig();
  return passkey && (lastResult?.reason === 'unauthorized' || syncInfo().error === 'unauthorized');
}

function syncStatusText() {
  const { key, passkey: byPasskey, lastResult } = dashboardSync.getConfig();
  if (!key) return 'いまは連携していません。';
  const pending = dashboardSync.pendingCount();
  const waiting = pending ? `まだ送っていない記録が ${pending} 件あります。` : '';
  if (isLoggedOut()) return `この端末はログアウトされています。もう一度ログインしてください。${waiting}`;
  const parts = [byPasskey ? 'パスキーでログインしています。' : '連携キーで連携しています。パスキーでログインすると、キーは要らなくなります。'];
  if (lastResult && !lastResult.ok) {
    const why = { unauthorized: '連携キーが違うため', network: 'つながらなかったため', offline: 'オフラインのため' }[lastResult.reason] ?? 'エラーのため';
    parts.push(`前回は${why}送れませんでした。`);
  }
  if (pending) parts.push(waiting);
  const { at, error, devices } = syncInfo();
  if (at) parts.push(`名所の記録は ${new Date(at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} にそろえました（${devices}台）。`);
  if (error) parts.push('いまは名所の記録をそろえられていません。つながったときに、自動でやり直します。');
  return parts.join('');
}

function showSyncDialog() {
  const { url, key, passkey: byPasskey } = dashboardSync.getConfig();
  const loggedIn = byPasskey && !isLoggedOut();
  el.syncUrl.value = url;
  el.syncKey.value = byPasskey ? '' : key;
  el.syncKeyArea.open = false;
  el.syncKeyArea.hidden = loggedIn;
  el.syncPasskey.hidden = loggedIn || !passkey.isSupported();
  el.syncLogout.hidden = !key;
  el.syncStatus.textContent = syncStatusText();
  if (!el.syncPasskey.hidden) passkey.prepare(url);
}

el.syncButton.addEventListener('click', () => {
  setMenu(false);
  showSyncDialog();
  el.syncDialog.showModal();
});

// 入力したダッシュボードのアドレス。使えない形なら伝えて null を返す
function readSyncUrl() {
  const url = el.syncUrl.value.trim().replace(/\/+$/, '') || dashboardSync.DEFAULT_URL;
  if (/^https:\/\/[^/\s]+/.test(url)) return url;
  el.syncStatus.textContent = 'アドレスは https:// で始めてください。';
  return null;
}

async function connectDashboard(config) {
  dashboardSync.setConfig(config);
  el.syncDialog.close();
  const [result, synced] = await Promise.all([dashboardSync.flush(), syncNow()]);
  const sent = result?.sent ? ` たまっていた ${result.sent} 件を送りました。` : ' これからの記録を送ります。';
  const shared = synced ? '名所の記録も、連携した端末どうしでそろえます。' : '名所の記録は、まだそろえられていません。あとで自動でやり直します。';
  banners.show('sync', { kind: synced ? 'success' : 'warning', html: `<strong>ダッシュボードと連携しました。</strong>${sent}${shared}` });
}

el.syncPasskey.addEventListener('click', async () => {
  const url = readSyncUrl();
  if (!url) return;
  el.syncPasskey.disabled = true;
  el.syncStatus.textContent = '確かめています…';
  try {
    const token = await passkey.login(url);
    if (token) {
      await connectDashboard({ url, key: token, passkey: true });
    } else {
      el.syncStatus.textContent = 'ログインをやめました。';
      passkey.prepare(url);
    }
  } catch (error) {
    el.syncStatus.textContent = error.message;
    passkey.prepare(url);
  } finally {
    el.syncPasskey.disabled = false;
  }
});

el.syncLogout.addEventListener('click', async () => {
  const { url, key, passkey: byPasskey } = dashboardSync.getConfig();
  el.syncLogout.disabled = true;
  // つながらなくても、この端末からはトークンを消す
  const revoked = !byPasskey || isLoggedOut() || await passkey.logout(url, key).then(() => true, () => false);
  el.syncLogout.disabled = false;
  dashboardSync.setConfig({ url, key: '' });
  el.syncDialog.close();
  const rest = revoked ? '' : 'ダッシュボードにはつながらなかったので、「ログイン中の端末」の一覧には残っています。';
  banners.show('sync', { kind: revoked ? undefined : 'warning', html: `ダッシュボードとの連携をやめました。${rest}` });
});

el.syncSave.addEventListener('click', async (event) => {
  event.preventDefault();
  const url = readSyncUrl();
  if (!url) return;
  const key = el.syncKey.value.trim();
  if (!key) {
    el.syncStatus.textContent = '連携キーを入力してください。';
    return;
  }
  el.syncSave.disabled = true;
  el.syncStatus.textContent = '確かめています…';
  const test = await dashboardSync.testConnection({ url, key });
  el.syncSave.disabled = false;
  if (!test.ok) {
    el.syncStatus.textContent = test.message;
    return;
  }
  await connectDashboard({ url, key });
});

dashboardSync.startAutoFlush();
startWorldSync(() => {
  progress.reload();
  refresh();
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
    body: `今の名所は、ファイルの内容に置き換わります。撮影中の場合は、撮影を終えてから復元してください。\n今：${summarize(progress.islands)}\nファイル：${summarize(data.islands)}${dashboardSync.isEnabled() ? '\n連携している、ほかの端末の名所も同じ内容になります。' : ''}`,
    okLabel: '復元する',
    danger: true,
  });
  if (!ok) return;
  progress.restore(data);
  location.reload(); // 名所を作り直すため、読み込み直す
});

// ===== 集中タイマー =====
function clockText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function durationLabel(ms) {
  return ms < 60000 ? `${Math.round(ms / 1000)}秒` : minutesText(ms / 60000);
}

function notify(title, body) {
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
}

let lastFocusRefresh = 0;
const focus = new FocusTimer({
  onRecovered: () => banners.show('focus', { html: '<strong>前回の集中タイマーは途中で止まっていました。</strong> 止まった時点で一時停止しています。再開するか、終了して記録を選んでください。' }),
  onCheck: () => notify('まだ集中していますか？', '5分以内に答えないと、確かめた時点まで戻して一時停止します。'),
  onTimeout: () => {
    banners.show('focus', { html: '<strong>答えがなかったので、確かめた時点で一時停止しました。</strong> 離れていた時間は入っていません。' });
    notify('集中タイマーを一時停止しました', '確かめた時点まで戻しています。');
  },
  onTarget: () => {
    notify('目標時間になりました', 'おつかれさまでした。記録するかを選んでください。');
    openRecordDialog({ reachedTarget: true });
  },
  onChange: () => {
    // 仮の時間を、育てている島の表示に足す（記録するかは終了時に選ぶ）
    progress.previewMs = focus.countedMs;
    renderFocus();
    const now = Date.now();
    if (now - lastFocusRefresh > 1000) {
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
  const checking = focus.checking;
  const target = focus.targetMs;
  el.focusCard.dataset.state = checking ? 'check' : focus.running ? 'running' : 'paused';
  el.focusActions.hidden = checking;
  el.focusCheckActions.hidden = !checking;
  el.focusPause.textContent = focus.running ? '一時停止' : '再開';

  if (target) {
    // 目標時間があるときは、残り時間を大きく出す
    const remaining = Math.max(0, target - focus.elapsedMs);
    el.focusTime.textContent = clockText(remaining);
    el.focusProgress.hidden = false;
    el.focusProgress.value = Math.min(1, focus.elapsedMs / target);
  } else {
    el.focusTime.textContent = clockText(focus.elapsedMs);
    el.focusProgress.hidden = true;
  }

  if (checking) {
    el.focusLabel.textContent = 'まだ集中していますか？';
    el.focusNote.textContent = `あと ${clockText(focus.checkRemainingMs).replace(/^0:/, '')} で、確かめた時点まで戻して一時停止します`;
    return;
  }
  // 目標時間があるときは、数字が残り時間であることを見出しで伝える
  const state = focus.running ? '集中しています' : '一時停止中';
  el.focusLabel.textContent = target ? `${state}・残り（目標 ${minutesText(target / 60000)}）` : `${state}・経過`;
  const island = progress.activeIsland;
  el.focusNote.textContent = recordingElsewhere()
    ? '撮影中のため、この時間は撮影のほうで数えています'
    : island && !isComplete(island)
      ? `「${islandName(progress.islands, island)}」が育っています（終わるときに記録を選べます）`
      : '終わるときに記録すると、時間を貯金できます';
}

// 始める前の設定（目標時間・止め忘れの確認）
el.focusButton.addEventListener('click', () => {
  for (const r of el.focusTargets) r.checked = Number(r.value) === view.focusTarget;
  for (const r of el.focusChecks) r.checked = Number(r.value) === view.focusCheck;
  el.focusSetup.returnValue = 'cancel';
  el.focusSetup.showModal();
});
el.focusSetup.addEventListener('close', () => {
  if (el.focusSetup.returnValue !== 'start') return;
  view.focusTarget = Number(el.focusTargets.find((r) => r.checked)?.value ?? 0);
  view.focusCheck = Number(el.focusChecks.find((r) => r.checked)?.value ?? 0);
  saveView();
  if (view.focusCheck && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  focus.start({ targetMin: view.focusTarget, checkEvery: view.focusCheck });
  closeSheet();
  archipelago.flyTo(progress.activeIsland?.id ?? 'plot');
});

el.focusPause.addEventListener('click', () => (focus.running ? focus.pause() : focus.resume()));
el.focusContinue.addEventListener('click', () => focus.confirmContinue());
el.focusRollback.addEventListener('click', () => {
  focus.rollbackToCheck();
  openRecordDialog();
});
el.focusFinish.addEventListener('click', () => {
  focus.pause();
  openRecordDialog();
});

if (new URLSearchParams(location.search).has('debug')) window.__focus = focus;

// 記録するか選ぶ
function openRecordDialog({ reachedTarget = false } = {}) {
  const counted = focus.countedMs;
  const elapsed = focus.elapsedMs;
  const maxMin = Math.ceil(counted / 60000);
  const parts = [`${reachedTarget ? '目標時間になりました。' : ''}集中した時間は ${durationLabel(elapsed)} です。`];
  if (elapsed - counted >= 60000) parts.push(`（撮影と重なった ${durationLabel(elapsed - counted)} は、撮影のほうで数えています）`);
  el.focusDialogText.textContent = parts.join('\n');
  el.focusMinutes.max = String(maxMin);
  el.focusMinutes.value = String(Math.floor(counted / 60000));
  el.focusMinutes.dataset.initial = el.focusMinutes.value;
  el.focusDialog.returnValue = 'back';
  el.focusDialog.showModal();
}

el.focusDialog.addEventListener('close', async () => {
  const choice = el.focusDialog.returnValue;
  if (choice === 'record') {
    // 時間を書き換えていなければ、秒まで含めてそのまま記録する
    const edited = el.focusMinutes.value !== el.focusMinutes.dataset.initial;
    const minutes = Math.max(0, Math.min(Number(el.focusMinutes.value) || 0, Number(el.focusMinutes.max)));
    const ms = edited ? Math.min(minutes * 60000, focus.countedMs) : focus.countedMs;
    const island = progress.activeIsland;
    const where = island && !isComplete(island) ? `「${islandName(progress.islands, island)}」に` : '貯金に';
    progress.previewMs = 0;
    progress.addMs(ms);
    syncNow();
    // ダッシュボードにも送る（連携しているときだけ）
    const world = island ? getWorld(island.world) : null;
    dashboardSync.addSession({ start: focus.state.startedAt ?? Date.now() - ms, end: Date.now(), ms, note: world ? `集中タイマー · ${world.name}` : '集中タイマー', kind: 'f' });
    focus.reset();
    refresh();
    banners.show('focus', { kind: 'success', html: `<strong>${escapeHtml(durationLabel(ms))}を${escapeHtml(where)}記録しました。</strong> おつかれさまでした。` });
  } else if (choice === 'discard') {
    if (focus.countedMs >= 5 * 60000) {
      const ok = await confirm({ heading: '記録しないで終わりますか？', body: `${durationLabel(focus.countedMs)}の集中は、名所に足されません。`, okLabel: '記録しない', danger: true });
      if (!ok) return openRecordDialog();
    }
    progress.previewMs = 0;
    focus.reset();
    refresh();
    banners.show('focus', { html: '記録しないで終わりました。' });
  }
  // back：一時停止のまま、タイマーに戻る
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
updateInset();
refresh().then(() => {
  archipelago.overview();
  if (!atlas.open) el.canvas.focus({ preventScroll: true });
});

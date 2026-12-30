// 端末どうしで名所の記録をそろえる（ダッシュボード daru.click に預ける）
//
// ・端末ごとに「この端末で足した時間」だけを1つの帳面（doc）に書き、ダッシュボードに預ける。
//   ほかの端末の帳面は書き換えないので、同時に使っても、つながらない間に使っても消し合わない
// ・画面に出す記録は、全端末の帳面を足し合わせたもの。同じ名所は時間を足して1つにし、
//   完成を超えた分は、ふだんと同じく貯金にする
// ・localStorage の timelapse-world は今までどおりの形のまま。前にそろえたときの値（base）との
//   差を取って帳面に足すので、撮影ページや集中タイマーの書き込みはこの仕組みを知らなくてよい
import { WORLDS, UNLOCKS, getWorld, finishMinutes } from './worlds.js';
import { migrate, STORAGE_KEY } from './progress.js';
import { getConfig, isEnabled } from '../dashboard-sync.js';

const STATE_KEY = 'timelapse-world-sync';
const BEFORE_KEY = 'timelapse-world-before-sync'; // はじめてそろえる直前の記録（念のための控え）
const EVERY_MS = 10 * 60_000;
const VISIBLE_GAP_MS = 15_000;

const worldOf = (key) => key.slice(0, key.lastIndexOf('#'));
const known = (key) => WORLDS.some((w) => w.id === worldOf(key));
const finishMs = (key) => finishMinutes(getWorld(worldOf(key))) * 60_000;
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function newState(device = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`) {
  return {
    device,
    joined: false,
    doc: { rev: 0, islands: {}, gone: {}, bankMs: 0, unlocked: [], active: null },
    keys: {}, // この端末の名所の ID → 全端末で共通の名前（ワールド#何個目）
    base: { ms: {}, bankMs: 0, active: null },
    others: {},
    sentRev: 0,
    at: null,
    error: null,
  };
}

const docsOf = (state) => [state.doc, ...Object.keys(state.others).sort().map((d) => state.others[d])];

function keysIn(docs) {
  const gone = new Set(docs.flatMap((d) => Object.keys(d.gone)));
  const all = [...new Set(docs.flatMap((d) => Object.keys(d.islands)))];
  return { live: all.filter((k) => !gone.has(k)), gone: all.filter((k) => gone.has(k)) };
}

const rawMs = (docs, key) => Math.max(0, sum(docs.map((d) => d.islands[key]?.ms ?? 0)));

// 名所に、全端末で共通の名前を付ける。別々の端末で始めた同じ名所は、同じ名前になって1つにまとまる
function nameIslands(state, data) {
  const docs = docsOf(state);
  const { live, gone } = keysIn(docs);
  const names = {};
  const used = new Set();
  for (const island of data.islands) {
    const key = state.keys[island.id];
    if (key) {
      names[island.id] = key;
      used.add(key);
    }
  }
  for (const island of data.islands) {
    if (names[island.id]) continue;
    // はじめてそろえるとき：バックアップで写した同じ名所か、同じワールドの名所に重ねる
    const same = state.joined ? null : (live.find((k) => docs.some((d) => d.islands[k]?.id === island.id)) ?? live.find((k) => worldOf(k) === island.world && !used.has(k)));
    let key = same && !used.has(same) ? same : null;
    for (let n = 1; !key; n++) {
      const next = `${island.world}#${n}`;
      if (!used.has(next) && !live.includes(next) && !gone.includes(next)) key = next;
    }
    names[island.id] = key;
    used.add(key);
  }
  state.keys = names;
}

function snapshot(state, data) {
  return {
    ms: Object.fromEntries(data.islands.map((i) => [state.keys[i.id], i.totalMs])),
    bankMs: data.bankMs,
    active: state.keys[data.active] ?? null,
  };
}

// 前にそろえたときからの変化を、この端末の帳面に足す
export function absorb(state, data, now = Date.now()) {
  const { doc } = state;
  const before = JSON.stringify(doc);
  const first = !state.joined;
  nameIslands(state, data);
  if (first) {
    // バックアップで写した名所は、もう預けてある分を二重に足さない
    const others = Object.values(state.others);
    const copied = data.islands.filter((i) => others.some((d) => d.islands[state.keys[i.id]]?.id === i.id));
    const merged = copied.length ? mergeDocs(others) : null;
    for (const i of copied) state.base.ms[state.keys[i.id]] = Math.min(i.totalMs, merged.ms[state.keys[i.id]] ?? 0);
    if (merged) state.base.bankMs = Math.min(data.bankMs, merged.bankMs);
  }
  for (const island of data.islands) {
    const key = state.keys[island.id];
    const mine = (doc.islands[key] ??= { id: island.id, createdAt: island.createdAt ?? now, ms: 0 });
    mine.ms += island.totalMs - (state.base.ms[key] ?? 0);
    if (island.completedAt && !mine.completedAt) mine.completedAt = island.completedAt;
  }
  // 復元で消えた名所。知らないワールド（新しい版の名所）は、読めないだけなので消さない
  const present = new Set(Object.values(state.keys));
  for (const [key, ms] of Object.entries(state.base.ms)) {
    if (present.has(key) || !known(key)) continue;
    const mine = (doc.islands[key] ??= { id: key, createdAt: now, ms: 0 }); // ほかの端末が始めた名所
    mine.ms -= ms;
    doc.gone[key] = now;
  }
  doc.bankMs += data.bankMs - state.base.bankMs;
  doc.unlocked = [...new Set([...doc.unlocked, ...data.unlocked])];
  const active = state.keys[data.active] ?? null;
  if (first) {
    // あとから加わった端末は、先に決まっている「育てている名所」に合わせる
    doc.active = { key: active, at: Object.keys(state.others).length ? 0 : now };
  } else if (active !== state.base.active) {
    doc.active = { key: active, at: now };
  }
  state.base = snapshot(state, data);
  state.joined = true;
  if (JSON.stringify(doc) !== before) doc.rev += 1;
  return state;
}

// 全端末の帳面を足し合わせる
export function mergeDocs(docs) {
  const { live, gone } = keysIn(docs);
  const ms = {};
  let bankMs = sum(docs.map((d) => d.bankMs)) + sum(gone.map((k) => rawMs(docs, k)));
  for (const key of live.filter(known)) {
    const raw = rawMs(docs, key);
    ms[key] = Math.min(raw, finishMs(key));
    bankMs += raw - ms[key];
  }
  const active = docs.map((d) => d.active).filter((a) => a && (a.key === null || a.key in ms)).sort((a, b) => b.at - a.at)[0] ?? null;
  return { ms, bankMs: Math.max(0, bankMs), active };
}

// 足し合わせた記録を、今までどおりの形に直す
export function view(state, data, now = Date.now()) {
  const docs = docsOf(state);
  const merged = mergeDocs(docs);
  const idOf = Object.fromEntries(Object.entries(state.keys).map(([id, key]) => [key, id]));
  const islands = Object.entries(merged.ms).map(([key, totalMs]) => {
    const entries = docs.map((d) => d.islands[key]).filter(Boolean);
    const first = entries.reduce((a, b) => (b.createdAt < a.createdAt ? b : a));
    const done = entries.map((e) => e.completedAt).filter(Boolean);
    const island = { id: idOf[key] ?? first.id, world: worldOf(key), totalMs, createdAt: first.createdAt };
    if (totalMs >= finishMs(key)) island.completedAt = done.length ? Math.min(...done) : now;
    return { key, island };
  });
  // どの端末でも同じ並びになるように、始めた順にする（並びで土地の中の場所が決まる）
  islands.sort((a, b) => a.island.createdAt - b.island.createdAt || (a.key < b.key ? -1 : 1));
  state.keys = Object.fromEntries(islands.map(({ key, island }) => [island.id, key]));
  const activeKey = merged.active ? merged.active.key : (state.base.active ?? null);
  const unlocked = new Set([...docs.flatMap((d) => d.unlocked), ...islands.map(({ island }) => island.world)]);
  const next = {
    ...data,
    islands: islands.map(({ island }) => island),
    active: islands.find(({ key }) => key === activeKey)?.island.id ?? null,
    bankMs: merged.bankMs,
    unlocked: UNLOCKS.filter((id) => unlocked.has(id)),
  };
  state.base = snapshot(state, next);
  return next;
}

// ダッシュボードから届いた帳面を取り込む。届かなかった端末の分は、前に届いたものを使い続ける
export function receive(state, devices) {
  for (const [device, doc] of Object.entries(devices ?? {})) {
    if (device === state.device) state.sentRev = doc.rev;
    else if (!(state.others[device]?.rev >= doc.rev)) state.others[device] = doc;
  }
  if (!devices?.[state.device]) state.sentRev = 0;
}

// ===== ブラウザでの読み書き =====
function readState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATE_KEY));
    return raw?.device && raw.doc ? raw : newState();
  } catch {
    return newState();
  }
}
const readData = () => {
  try {
    return migrate(JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {});
  } catch {
    return migrate({});
  }
};
const writeState = (state) => localStorage.setItem(STATE_KEY, JSON.stringify(state));

export function syncInfo() {
  const state = readState();
  return { at: state.at, error: state.error, devices: Object.keys(state.others).length + (state.joined ? 1 : 0) };
}

async function exchange(state) {
  const { url, key, passkey } = getConfig();
  if (!passkey) throw new Error('unauthorized'); // 廃止した連携キーは送らない
  const body = { device: state.device };
  if (state.joined && state.doc.rev > state.sentRev) body.doc = state.doc;
  const res = await fetch(`${url}/api/study/world`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'unauthorized' : `http-${res.status}`);
  const { devices } = await res.json();
  if (!devices || typeof devices !== 'object') throw new Error('invalid');
  return devices;
}

let running = null;
let again = false;
let onChange = () => {};

// そろえる。動いている間にもう一度頼まれたら、終わったあとにもう一度だけ行う
export function syncNow() {
  if (!isEnabled() || navigator.onLine === false) return Promise.resolve(false);
  if (running) {
    again = true;
    return running;
  }
  running = doSync().finally(() => {
    running = null;
    if (again) {
      again = false;
      syncNow();
    }
  });
  return running;
}

async function doSync() {
  try {
    // はじめての端末は、まず預けてある記録を受け取り、そのうえで自分の分を足して送る
    for (let turn = 0; turn < 3; turn++) {
      const state = readState();
      if (state.joined) absorb(state, readData());
      writeState(state);
      const devices = await exchange(state);
      apply(devices);
      const after = readState();
      if (after.doc.rev <= after.sentRev) break;
    }
    return true;
  } catch (error) {
    writeState({ ...readState(), error: error instanceof TypeError ? 'network' : error.message });
    return false;
  }
}

// 待っている間に増えた時間も足してから、足し合わせた記録を書く（途中で待たないので、書き込みは混ざらない）
function apply(devices) {
  const state = readState();
  const data = readData();
  const before = JSON.stringify(data);
  receive(state, devices);
  if (!state.joined) localStorage.setItem(BEFORE_KEY, before);
  absorb(state, data);
  const next = view(state, data);
  Object.assign(state, { at: Date.now(), error: null });
  writeState(state);
  if (JSON.stringify(next) === before) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  onChange();
}

// 開いたとき・画面に戻ったとき・離れるとき・つながったときと、10分ごとにそろえる
export function startWorldSync(changed) {
  onChange = changed;
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - last < VISIBLE_GAP_MS) return;
    last = Date.now();
    syncNow();
  });
  window.addEventListener('online', () => syncNow());
  setInterval(syncNow, EVERY_MS);
  syncNow();
}

// 勉強のワールドの進み具合：島のリストとして保存する
//
// ・島は1つのワールド（日本庭園など）の1つ分。同じワールドの島をいくつでも育てられる
// ・撮影した時間は「育てている島」に貯まる。完成した後や島を選んでいない間の時間は
//   「貯金」に貯めておき、次に島を始めたときにまとめて足す（勉強時間を無駄にしない）
// ・島が1つ完成するごとに、次のワールドの島を始められるようになる（UNLOCKS の順）
// ・撮影ページとワールドページの両方が書き込むので、保存のたびに最新を読み直してから足す
import { WORLDS, UNLOCKS, SPECIALS, getWorld, finishMinutes } from './worlds.js';

const KEY = 'timelapse-world';
const SAVE_EVERY_MS = 10_000;
const BACKUP_APP = 'timelapse-study-method';

function uid() {
  return `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function emptyData() {
  return { version: 2, islands: [], active: null, bankMs: 0 };
}

// 以前の形式から、島のリストに直す
export function migrate(raw) {
  if (raw?.version === 2 && Array.isArray(raw.islands)) {
    return { ...emptyData(), ...raw, islands: raw.islands.filter((i) => WORLDS.some((w) => w.id === i.world)) };
  }
  const data = emptyData();
  let worlds = raw?.worlds;
  if (!worlds && typeof raw?.totalMs === 'number') worlds = { garden: { totalMs: raw.totalMs } };
  if (worlds && typeof worlds === 'object') {
    for (const id of UNLOCKS) {
      const ms = Number(worlds[id]?.totalMs ?? 0);
      if (Number.isFinite(ms) && ms > 0) data.islands.push({ id: uid(), world: id, totalMs: ms, createdAt: Date.now() });
    }
  }
  const activeWorld = raw?.active ?? 'garden';
  data.active = data.islands.find((i) => i.world === activeWorld)?.id ?? data.islands[0]?.id ?? null;
  if (!data.islands.length) {
    // はじめて：最初の島を用意する
    const first = { id: uid(), world: UNLOCKS[0], totalMs: 0, createdAt: Date.now() };
    data.islands.push(first);
    data.active = first.id;
  }
  return data;
}

export function islandMinutes(island) {
  return island.totalMs / 60000;
}

export function isComplete(island) {
  return islandMinutes(island) >= finishMinutes(getWorld(island.world));
}

export class WorldProgress {
  constructor() {
    this.data = this.read();
    // 以前の形式・はじめての場合は、島のリストの形で保存しておく（読むたびに島の ID が変わらないように）
    if (this.storedVersion() !== 2) localStorage.setItem(KEY, JSON.stringify(this.data));
    this.pendingMs = 0; // まだ保存していない撮影時間
    this.previewMs = 0; // 集中タイマーの仮の時間（表示だけ。記録するかは終了時に選ぶ）
    this.lastTick = null;
    this.lastSave = Date.now();
    // 動作確認用：?worldMinutes=分 で、育てている島の育ち具合を上書きして表示する
    const debug = Number(new URLSearchParams(location.search).get('worldMinutes'));
    this.debugMinutes = Number.isFinite(debug) && debug > 0 ? debug : null;
  }

  read() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY));
    } catch {
      raw = null;
    }
    return migrate(raw ?? {});
  }

  storedVersion() {
    try {
      return JSON.parse(localStorage.getItem(KEY))?.version ?? null;
    } catch {
      return null;
    }
  }

  // 最新を読み直し、change で書き換えて保存する
  update(change) {
    const data = this.read();
    change(data);
    localStorage.setItem(KEY, JSON.stringify(data));
    this.data = data;
    this.lastSave = Date.now();
  }

  reload() {
    this.data = this.read();
  }

  get islands() {
    return this.data.islands;
  }

  get activeIsland() {
    return this.data.islands.find((i) => i.id === this.data.active) ?? null;
  }

  // 表示用：保存前の時間も含めた分数
  minutesOf(island) {
    if (!island) return 0;
    if (this.debugMinutes !== null && island.id === this.data.active) return this.debugMinutes;
    const pending = island.id === this.data.active && !isComplete(island) ? this.pendingMs + this.previewMs : 0;
    return (island.totalMs + pending) / 60000;
  }

  get completedCount() {
    return this.data.islands.filter(isComplete).length;
  }

  // 始められるワールド（完成した島の数 + 1 個目まで）
  get unlockedWorlds() {
    return [...UNLOCKS.slice(0, Math.min(UNLOCKS.length, this.completedCount + 1)), ...SPECIALS].map(getWorld);
  }

  // 次に現れるワールド（まだ解放されていないもののうち最初）
  get nextLockedWorld() {
    const id = UNLOCKS[this.completedCount + 1];
    return id ? getWorld(id) : null;
  }

  // 育てている途中の島がなければ、新しい島を始められる
  get canStartIsland() {
    return !this.data.islands.some((i) => !isComplete(i));
  }

  // 始められるワールド：途中の島がなければ解放済みのすべて、あっても特別なワールドは始められる
  get startableWorlds() {
    return this.canStartIsland ? this.unlockedWorlds : SPECIALS.map(getWorld);
  }

  startIsland(worldId) {
    if (!this.startableWorlds.some((w) => w.id === worldId)) throw new Error('まだ始められないワールドです');
    this.flush();
    let created = null;
    this.update((data) => {
      created = { id: uid(), world: worldId, totalMs: data.bankMs, createdAt: Date.now() };
      data.bankMs = 0;
      data.islands.push(created);
      data.active = created.id;
    });
    return created;
  }

  // 育てる島を選ぶ（完成していない島だけ）
  setActive(islandId) {
    this.flush();
    this.update((data) => {
      const island = data.islands.find((i) => i.id === islandId);
      if (island && !isComplete(island)) data.active = islandId;
    });
  }

  // 撮影中に定期的に呼ぶ。前回からの経過を貯めて、10秒ごとに保存する
  tick(recording, now = Date.now()) {
    if (recording && this.lastTick !== null) {
      // スリープなどで大きく空いたときは、最大1分だけ数える
      this.pendingMs += Math.min(now - this.lastTick, 60_000);
    }
    this.lastTick = recording ? now : null;
    if (this.pendingMs && (!recording || now - this.lastSave >= SAVE_EVERY_MS)) this.flush();
  }

  // 貯めた時間を、育てている島（なければ貯金）に足して保存する
  flush() {
    if (!this.pendingMs) return;
    const add = this.pendingMs;
    this.pendingMs = 0;
    this.addMs(add);
  }

  // 時間を、育てている島（なければ貯金）に足して保存する。完成を超えた分は貯金にする
  addMs(add) {
    if (!(add > 0)) return;
    this.update((data) => {
      const island = data.islands.find((i) => i.id === data.active);
      if (!island) {
        data.bankMs += add;
        return;
      }
      const finish = finishMinutes(getWorld(island.world)) * 60000;
      const room = Math.max(0, finish - island.totalMs);
      island.totalMs += Math.min(add, room);
      data.bankMs += Math.max(0, add - room);
      if (island.totalMs >= finish && !island.completedAt) island.completedAt = Date.now();
    });
  }

  // ===== バックアップと復元 =====
  exportData() {
    this.flush();
    return { app: BACKUP_APP, kind: 'world-progress', version: 2, exportedAt: new Date().toISOString(), data: this.read() };
  }

  static parseBackup(json) {
    if (json?.app !== BACKUP_APP || json.kind !== 'world-progress' || !json.data || typeof json.data !== 'object') {
      throw new Error('このアプリのバックアップファイルではありません');
    }
    const data = migrate(json.data);
    for (const island of data.islands) {
      if (!Number.isFinite(island.totalMs) || island.totalMs < 0) throw new Error('ファイルの中身が壊れています');
    }
    if (!Number.isFinite(data.bankMs) || data.bankMs < 0) data.bankMs = 0;
    return data;
  }

  restore(data) {
    this.pendingMs = 0;
    this.lastTick = null;
    localStorage.setItem(KEY, JSON.stringify(data));
    this.data = data;
  }
}

export const STORAGE_KEY = KEY;

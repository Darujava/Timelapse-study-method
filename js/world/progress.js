// ワールドの育ち具合（ワールドごとの累計の勉強時間）を保存する
// 撮影中は経過時間を、選んでいるワールドに少しずつ足していき、10秒ごとに保存する

const KEY = 'timelapse-world';
const SAVE_EVERY_MS = 10_000;
const BACKUP_APP = 'timelapse-study-method';

export class WorldProgress {
  constructor() {
    const saved = this.read();
    this.data = { active: 'garden', worlds: {}, ...saved };
    // 以前の形式（庭園だけ）から引き継ぐ
    if (typeof saved.totalMs === 'number' && !saved.worlds) {
      this.data.worlds = { garden: { totalMs: saved.totalMs } };
      delete this.data.totalMs;
      delete this.data.world;
    }
    this.lastTick = null;
    this.lastSave = 0;
    // 動作確認用：?worldMinutes=分 で育ち具合を上書きして表示する
    const debug = Number(new URLSearchParams(location.search).get('worldMinutes'));
    this.debugMinutes = Number.isFinite(debug) && debug > 0 ? debug : null;
  }

  read() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch {
      return {};
    }
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.data));
    this.lastSave = Date.now();
  }

  get active() {
    return this.data.active;
  }

  set active(id) {
    this.data.active = id;
    this.save();
  }

  minutesOf(id) {
    if (this.debugMinutes !== null) return this.debugMinutes;
    return (this.data.worlds[id]?.totalMs ?? 0) / 60000;
  }

  get minutes() {
    return this.minutesOf(this.active);
  }

  // バックアップ用のデータ
  exportData() {
    return {
      app: BACKUP_APP,
      kind: 'world-progress',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { active: this.data.active, worlds: structuredClone(this.data.worlds) },
    };
  }

  // バックアップのファイルの中身を確かめて、ワールドごとの時間を返す（おかしければ例外）
  static parseBackup(json, knownIds) {
    if (json?.app !== BACKUP_APP || json.kind !== 'world-progress' || !json.data?.worlds || typeof json.data.worlds !== 'object') {
      throw new Error('このアプリのバックアップファイルではありません');
    }
    const worlds = {};
    for (const id of knownIds) {
      const ms = Number(json.data.worlds[id]?.totalMs ?? 0);
      if (!Number.isFinite(ms) || ms < 0) throw new Error('ファイルの中身が壊れています');
      worlds[id] = { totalMs: ms };
    }
    const active = knownIds.includes(json.data.active) ? json.data.active : knownIds[0];
    return { active, worlds };
  }

  // 復元：中身をそっくり置き換えて保存する
  restore({ active, worlds }) {
    this.data = { ...this.data, active, worlds };
    this.lastTick = null;
    this.save();
  }

  // 撮影中に定期的に呼ぶ。前回からの経過を、選んでいるワールドに足す
  tick(recording, now = Date.now()) {
    if (!recording) {
      if (this.lastTick !== null) this.save();
      this.lastTick = null;
      return;
    }
    if (this.lastTick !== null) {
      const world = (this.data.worlds[this.active] ??= { totalMs: 0 });
      // スリープなどで大きく空いたときは、最大1分だけ数える
      world.totalMs += Math.min(now - this.lastTick, 60_000);
    }
    this.lastTick = now;
    if (now - this.lastSave >= SAVE_EVERY_MS) this.save();
  }
}

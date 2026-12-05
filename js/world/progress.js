// ワールドの育ち具合（ワールドごとの累計の勉強時間）を保存する
// 撮影中は経過時間を、選んでいるワールドに少しずつ足していき、10秒ごとに保存する

const KEY = 'timelapse-world';
const SAVE_EVERY_MS = 10_000;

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

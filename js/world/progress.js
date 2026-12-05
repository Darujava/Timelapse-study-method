// ワールドの育ち具合（累計の勉強時間）を保存する
// 撮影中は経過時間を少しずつ足していき、10秒ごとに保存する（途中で閉じても大きく失わない）

const KEY = 'timelapse-world';
const SAVE_EVERY_MS = 10_000;

export class WorldProgress {
  constructor() {
    this.data = { totalMs: 0, world: 'garden', ...this.read() };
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

  get minutes() {
    return this.debugMinutes ?? this.data.totalMs / 60000;
  }

  // 撮影中に定期的に呼ぶ。前回からの経過を足す
  tick(recording, now = Date.now()) {
    if (!recording) {
      if (this.lastTick !== null) this.save();
      this.lastTick = null;
      return;
    }
    if (this.lastTick !== null) {
      // スリープなどで大きく空いたときは、最大1分だけ数える
      this.data.totalMs += Math.min(now - this.lastTick, 60_000);
    }
    this.lastTick = now;
    if (now - this.lastSave >= SAVE_EVERY_MS) this.save();
  }
}

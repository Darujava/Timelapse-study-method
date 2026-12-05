// 集中タイマー（カメラなしのストップウォッチ）
//
// ・集中中は時間を「仮の時間」として数え、島はその場で育って見える（まだ保存しない）
// ・終了したときに「記録する／時間を直して記録する／記録しない」を選ぶ
// ・止め忘れ対策：決めた間隔で「まだ集中していますか？」と確認し、5分答えがなければ
//   確認を出した時点まで戻して一時停止する
// ・目標時間を決めておくと、その時間で自動で止まり、記録を選ぶ画面を出す
// ・撮影ページで撮影中のあいだは、二重に数えないよう仮の時間に入れない
const KEY = 'timelapse-focus';
export const HEARTBEAT_KEY = 'timelapse-recording-heartbeat';
const HEARTBEAT_FRESH_MS = 15_000;
const STALE_MS = 120_000; // これより長く途切れていたら、途切れた時点で止めたことにする
export const CHECK_GRACE_MS = 5 * 60_000;

function emptyState() {
  return {
    running: false,
    startedAt: null,
    accumulatedMs: 0, // 表示する経過時間（一時停止までの分）
    resumedAt: null,
    countedMs: 0, // 島に記録できる時間（撮影と重なった分は除く）
    lastCountAt: null,
    lastSeen: null,
    checkEvery: 0, // 確認の間隔（分）。0 はしない
    targetMin: 0, // 目標時間（分）。0 はなし
    nextCheckAt: null,
    check: null, // 確認中：{ since, countedAt, elapsedAt }
  };
}

function read() {
  try {
    return { ...emptyState(), ...(JSON.parse(localStorage.getItem(KEY)) ?? {}) };
  } catch {
    return emptyState();
  }
}

// 撮影ページで撮影中か（撮影ページが数秒ごとに時刻を書いている）
export function recordingElsewhere(now = Date.now()) {
  const beat = Number(localStorage.getItem(HEARTBEAT_KEY));
  return Number.isFinite(beat) && now - beat < HEARTBEAT_FRESH_MS;
}

export class FocusTimer {
  // onTimeout：確認に答えがなく一時停止したとき、onRecovered：前回の途中から戻ったとき
  // onTarget：目標時間になって止まったとき
  constructor({ onChange, onCheck, onTimeout, onRecovered, onTarget }) {
    this.onChange = onChange;
    this.onTarget = onTarget;
    this.onCheck = onCheck;
    this.onTimeout = onTimeout;
    this.state = read();
    this.wakeLock = null;

    const now = Date.now();
    if (this.state.running && this.state.lastSeen && now - this.state.lastSeen > STALE_MS) {
      this.state.accumulatedMs += Math.max(0, this.state.lastSeen - this.state.resumedAt);
      this.state.running = false;
      this.state.resumedAt = null;
      this.state.lastCountAt = null;
      this.save();
      onRecovered?.();
    }

    this.timer = setInterval(() => this.tick(), 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.state.running) this.requestWakeLock();
    });
    if (this.state.running) this.requestWakeLock();
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.state));
  }

  get active() {
    return this.state.startedAt !== null;
  }

  get running() {
    return this.state.running;
  }

  get checking() {
    return Boolean(this.state.check);
  }

  get countedMs() {
    return this.state.countedMs;
  }

  get elapsedMs() {
    const s = this.state;
    return s.accumulatedMs + (s.running ? Date.now() - s.resumedAt : 0);
  }

  get targetMs() {
    return this.state.targetMin * 60_000;
  }

  // 確認に答えるまでの残り
  get checkRemainingMs() {
    return this.state.check ? Math.max(0, CHECK_GRACE_MS - (Date.now() - this.state.check.since)) : 0;
  }

  start({ checkEvery = 0, targetMin = 0 } = {}) {
    const now = Date.now();
    this.state = { ...emptyState(), running: true, startedAt: now, resumedAt: now, lastCountAt: now, lastSeen: now, checkEvery, targetMin };
    this.scheduleCheck(now);
    this.save();
    this.requestWakeLock();
    this.tick();
  }

  setCheckEvery(minutes) {
    this.state.checkEvery = minutes;
    this.scheduleCheck(Date.now());
    this.save();
    this.onChange?.();
  }

  scheduleCheck(now) {
    this.state.nextCheckAt = this.state.checkEvery ? now + this.state.checkEvery * 60_000 : null;
  }

  pause() {
    if (!this.state.running) return;
    this.tick();
    const now = Date.now();
    this.state.accumulatedMs += now - this.state.resumedAt;
    this.state.running = false;
    this.state.resumedAt = null;
    this.state.lastCountAt = null;
    this.state.check = null;
    this.save();
    this.releaseWakeLock();
    this.onChange?.();
  }

  resume() {
    if (this.state.running || !this.active) return;
    const now = Date.now();
    Object.assign(this.state, { running: true, resumedAt: now, lastCountAt: now, lastSeen: now, check: null });
    this.scheduleCheck(now);
    this.save();
    this.requestWakeLock();
    this.tick();
  }

  // 確認に「続ける」と答えた
  confirmContinue() {
    if (!this.state.check) return;
    this.state.check = null;
    this.scheduleCheck(Date.now());
    this.save();
    this.onChange?.();
  }

  // 確認を出した時点まで戻して一時停止する（離れていた時間を入れない）
  rollbackToCheck() {
    const c = this.state.check;
    if (!c) return;
    this.state.countedMs = c.countedAt;
    this.state.accumulatedMs = c.elapsedAt;
    Object.assign(this.state, { running: false, resumedAt: null, lastCountAt: null, check: null });
    this.save();
    this.releaseWakeLock();
    this.onChange?.();
  }

  // 終了：タイマーを空にして、記録できる時間を返す（記録するかは呼び出し側が決める）
  reset() {
    this.state = emptyState();
    this.save();
    this.releaseWakeLock();
    this.onChange?.();
  }

  tick() {
    const s = this.state;
    if (s.running) {
      const now = Date.now();
      // スリープなどで大きく空いたときは、最大1分だけ数える
      const delta = Math.min(now - (s.lastCountAt ?? now), 60_000);
      s.lastCountAt = now;
      if (!recordingElsewhere(now)) s.countedMs += delta;
      s.lastSeen = now;
      // 止め忘れの確認
      if (s.nextCheckAt && !s.check && now >= s.nextCheckAt) {
        s.check = { since: now, countedAt: s.countedMs, elapsedAt: this.elapsedMs };
        this.onCheck?.();
      }
      // 目標時間になったら止める（超えた分は数えない）
      if (s.targetMin && this.elapsedMs >= this.targetMs) {
        const over = this.elapsedMs - this.targetMs;
        s.countedMs = Math.max(0, s.countedMs - over);
        s.accumulatedMs = this.targetMs;
        Object.assign(s, { running: false, resumedAt: null, lastCountAt: null, check: null });
        this.save();
        this.releaseWakeLock();
        this.onChange?.();
        this.onTarget?.();
        return;
      }
      if (s.check && now - s.check.since >= CHECK_GRACE_MS) {
        this.save();
        this.rollbackToCheck();
        this.onTimeout?.();
        return;
      }
      this.save();
    }
    this.onChange?.();
  }

  async requestWakeLock() {
    if (!('wakeLock' in navigator) || this.wakeLock || document.hidden) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLock.addEventListener('release', () => (this.wakeLock = null));
    } catch {
      this.wakeLock = null;
    }
  }

  releaseWakeLock() {
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }
}

// 集中タイマー（カメラなしのストップウォッチ）
// 測った時間は、撮影と同じ仕組み（WorldProgress.tick）で育てている島に足す。
// 撮影ページで撮影中のあいだは、二重に数えないよう島には足さない（撮影の時間として数える）
import { STORAGE_KEY } from '../world/progress.js';

const KEY = 'timelapse-focus';
export const HEARTBEAT_KEY = 'timelapse-recording-heartbeat';
const HEARTBEAT_FRESH_MS = 15_000;
const STALE_MS = 120_000; // これより長く途切れていたら、途切れた時点で止めたことにする

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}

// 撮影ページで撮影中か（撮影ページが数秒ごとに時刻を書いている）
export function recordingElsewhere(now = Date.now()) {
  const beat = Number(localStorage.getItem(HEARTBEAT_KEY));
  return Number.isFinite(beat) && now - beat < HEARTBEAT_FRESH_MS;
}

export class FocusTimer {
  constructor({ progress, onChange, onRecovered }) {
    this.progress = progress;
    this.onChange = onChange;
    this.state = read() ?? { running: false, startedAt: null, accumulatedMs: 0, resumedAt: null, lastSeen: null };
    this.wakeLock = null;

    // 長く途切れていた（タブを閉じていた・Mac が眠っていた）なら、途切れた時点で一時停止にする
    const now = Date.now();
    if (this.state.running && this.state.lastSeen && now - this.state.lastSeen > STALE_MS) {
      this.state.accumulatedMs += Math.max(0, this.state.lastSeen - this.state.resumedAt);
      this.state.running = false;
      this.state.resumedAt = null;
      this.save();
      onRecovered?.();
    }

    this.timer = setInterval(() => this.tick(), 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.state.running) this.requestWakeLock();
    });
    window.addEventListener('pagehide', () => this.progress.flush());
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

  get elapsedMs() {
    const s = this.state;
    return s.accumulatedMs + (s.running ? Date.now() - s.resumedAt : 0);
  }

  // 島に時間を足しているか（撮影中は足さない）
  get counting() {
    return this.state.running && !recordingElsewhere();
  }

  start() {
    const now = Date.now();
    this.state = { running: true, startedAt: now, accumulatedMs: 0, resumedAt: now, lastSeen: now };
    this.save();
    this.requestWakeLock();
    this.tick();
  }

  pause() {
    if (!this.state.running) return;
    this.tick();
    const now = Date.now();
    this.state.accumulatedMs += now - this.state.resumedAt;
    this.state.running = false;
    this.state.resumedAt = null;
    this.save();
    this.progress.tick(false);
    this.releaseWakeLock();
    this.onChange?.();
  }

  resume() {
    if (this.state.running || !this.active) return;
    const now = Date.now();
    this.state.running = true;
    this.state.resumedAt = now;
    this.state.lastSeen = now;
    this.save();
    this.requestWakeLock();
    this.tick();
  }

  // 終了：測った時間を返して、タイマーを空にする
  finish() {
    if (this.state.running) this.pause();
    const total = this.state.accumulatedMs;
    this.state = { running: false, startedAt: null, accumulatedMs: 0, resumedAt: null, lastSeen: null };
    this.save();
    this.progress.tick(false);
    this.onChange?.();
    return total;
  }

  tick() {
    if (this.state.running) {
      this.state.lastSeen = Date.now();
      this.save();
    }
    // 撮影ページの保存を取り込んでから足す（progress.update が最新を読み直す）
    this.progress.tick(this.counting);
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

export { STORAGE_KEY };

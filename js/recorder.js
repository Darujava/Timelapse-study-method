// タイムラプスの撮影ロジック（iPhone のカメラアプリと同じ考え方）
//
// 1. 最初は 0.5 秒ごとに1コマ撮る
// 2. 保存したコマが「完成時のコマ数 × 2」に達したら、
//    1枚おきにコマを捨てて撮影間隔を2倍にする
//    → 最初から新しい間隔で撮っていたのと同じ状態になる
// 3. これを繰り返すので、何時間撮ってもコマ数には上限があり、
//    どこで止めてもコマの間隔はそろっている
// 4. 書き出しのときに、完成時のコマ数まで等間隔に間引く
//
// コマを撮る処理は、使えるブラウザでは capture-worker.js（Web Worker）で行う。
// その場合は撮影の予定も Worker が持ち、別のタブを開いていても Worker が時刻どおりに撮る。
// 画面側は、送られてきたコマを順に保存するだけ（タブが止められている間は後でまとめて保存する）。

export const INITIAL_INTERVAL_MS = 500;
export const OUTPUT_FPS = 30;

const LUMA_SIZE = 32;
const WORKER_SUPPORTED = typeof window !== 'undefined' && 'MediaStreamTrackProcessor' in window && 'OffscreenCanvas' in window;

// Worker のファイルにも、このモジュールと同じ版の印（?v=...）を付ける（古いキャッシュを使わないため）
function workerUrl(path) {
  const url = new URL(path, import.meta.url);
  url.search = new URL(import.meta.url).search;
  return url;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('画像に変換できませんでした'))), type, quality);
  });
}

function even(n) {
  return Math.max(2, Math.round(n / 2) * 2);
}

// 映像の中央から、指定の縦横比（aspect = 幅 / 高さ）で切り取る範囲
export function coverCrop(sw, sh, aspect) {
  if (sw / sh > aspect) {
    const cw = sh * aspect;
    return { sx: (sw - cw) / 2, sy: 0, sw: cw, sh };
  }
  const ch = sw / aspect;
  return { sx: 0, sy: (sh - ch) / 2, sw, sh: ch };
}

// 切り取った範囲を、長辺 longEdge 以下の偶数サイズにする（拡大はしない）
export function outputSize(videoWidth, videoHeight, longEdge, aspect = videoWidth / videoHeight) {
  const crop = coverCrop(videoWidth, videoHeight, aspect);
  const scale = Math.min(1, longEdge / Math.max(crop.sw, crop.sh));
  const width = even(crop.sw * scale);
  return { width, height: even(width / aspect) };
}

// 休憩を除いた経過時間（ミリ秒）。t の時点まで
export function activeElapsed(session, t = Date.now()) {
  let paused = 0;
  for (const { start, end } of session.pauses ?? []) {
    if (start >= t) continue;
    paused += Math.min(end, t) - start;
  }
  if (session.pausedAt && session.pausedAt < t) paused += t - session.pausedAt;
  return Math.max(0, t - session.startedAt - paused);
}

export class TimelapseRecorder {
  constructor({ store, video, canvas, onUpdate, onWarning, onAutoStop }) {
    this.store = store;
    this.video = video;
    this.canvas = canvas;
    this.onUpdate = onUpdate;
    this.onWarning = onWarning;
    this.onAutoStop = onAutoStop;
    this.session = null;
    this.busy = false;
    this.track = null;
    this.imageCapture = null;
    this.lumaCanvas = document.createElement('canvas');
    this.lumaCanvas.width = LUMA_SIZE;
    this.lumaCanvas.height = LUMA_SIZE;

    this.timer = new Worker(workerUrl('./timer-worker.js'));
    this.timer.onmessage = () => this.tick();

    // 撮影用 Worker（対応ブラウザのみ）
    this.captureWorker = null;
    this.workerTrack = null;
    this.requests = new Map();
    this.requestId = 0;
    // Worker から届いたコマを、順番に1枚ずつ保存する
    this.queue = Promise.resolve();
    this.pending = 0;
    if (WORKER_SUPPORTED) {
      try {
        this.captureWorker = new Worker(workerUrl('./capture-worker.js'));
        this.captureWorker.onmessage = (event) => {
          if (event.data.type === 'frame') {
            this.enqueue(() => this.storeWorkerFrame(event.data));
            return;
          }
          const { id, ...result } = event.data;
          this.requests.get(id)?.(result);
          this.requests.delete(id);
        };
      } catch {
        this.captureWorker = null;
      }
    }
  }

  // コマを撮っている（一時停止中は false）
  get recording() {
    return this.session?.state === 'recording';
  }

  get paused() {
    return this.session?.state === 'paused';
  }

  // 撮影中か一時停止中（まだ終了していない）
  get active() {
    return this.recording || this.paused;
  }

  // 撮影に Worker を使っているか（画面に出す用）
  get usesWorker() {
    return Boolean(this.captureWorker && this.workerTrack);
  }

  // カメラが切り替わった（つながり直した）ときに呼ぶ
  setTrack(track) {
    this.track = track;
    this.imageCapture = null;

    this.workerTrack?.stop();
    this.workerTrack = null;
    if (this.captureWorker) {
      if (track) {
        try {
          // プレビューと取り合わないよう、複製したトラックを Worker に渡す
          this.workerTrack = track.clone();
          const processor = new MediaStreamTrackProcessor({ track: this.workerTrack });
          this.captureWorker.postMessage({ type: 'setSource', readable: processor.readable }, [processor.readable]);
        } catch (error) {
          console.warn('Worker での撮影を使えません。画面側で撮影します:', error);
          this.workerTrack?.stop();
          this.workerTrack = null;
          this.captureWorker.postMessage({ type: 'setSource', readable: null });
        }
      } else {
        this.captureWorker.postMessage({ type: 'setSource', readable: null });
      }
    }

    // 撮影中にカメラがつながり直したとき：Worker で撮れるなら予定を渡し直し、撮れないなら画面側で撮る
    this.scheduleWorker();

    if (track && !this.workerTrack && 'ImageCapture' in window) {
      try {
        this.imageCapture = new ImageCapture(track);
      } catch {
        this.imageCapture = null;
      }
    }
  }

  // autoStop: { at, mode: 'duration' | 'clock' }。duration は一時停止した分だけ後ろにずらす
  async start({ outputSeconds, longEdge, aspect, initialIntervalMs = INITIAL_INTERVAL_MS, autoStop = null }) {
    const { videoWidth, videoHeight } = this.video;
    if (!videoWidth || !videoHeight) throw new Error('カメラの映像がまだ届いていません');
    const { width, height } = outputSize(videoWidth, videoHeight, longEdge, aspect);
    const now = Date.now();
    this.session = {
      version: 2,
      state: 'recording',
      startedAt: now,
      stoppedAt: null,
      autoStopAt: autoStop?.at ?? null,
      autoStopMode: autoStop?.mode ?? null,
      autoStopTotal: autoStop ? autoStop.at - now : null,
      pausedAt: null,
      pauses: [], // { start, end } 休憩の時間
      intervalMs: initialIntervalMs,
      nextAt: now,
      nextId: 0,
      missed: 0,
      // 撮れなかった理由：late=合図が遅れた、noFrame=映像がなかった、error=変換や保存の失敗
      missedReasons: { late: 0, noFrame: 0, error: 0 },
      fps: OUTPUT_FPS,
      outputSeconds,
      targetFrames: outputSeconds * OUTPUT_FPS,
      width,
      height,
      frames: [], // { id, t, luma }
    };
    await this.store.saveSession(this.session);
    this.timer.postMessage({ type: 'start', period: 100 });
    this.scheduleWorker();
    this.tick();
  }

  // Worker に撮影の予定を渡す（撮影中でなければ止める）
  scheduleWorker() {
    if (!this.captureWorker) return;
    const s = this.session;
    const plan = this.usesWorker && s?.state === 'recording' ? { nextAt: s.nextAt, intervalMs: s.intervalMs, width: s.width, height: s.height, quality: this.quality() } : null;
    this.captureWorker.postMessage({ type: 'schedule', plan });
  }

  enqueue(job) {
    this.pending += 1;
    this.queue = this.queue.then(job).catch((error) => this.onWarning?.(error)).finally(() => (this.pending -= 1));
    return this.queue;
  }

  // 保存待ちのコマを、すべて保存し終えるまで待つ
  async drain() {
    while (this.pending > 0 || this.busy) await this.queue.then(() => new Promise((r) => setTimeout(r, 0)));
  }

  // Worker が撮ったコマを保存する
  async storeWorkerFrame({ t, late, nextAt, ok, reason, message, blob, luma }) {
    const s = this.session;
    if (!s || s.state !== 'recording') return;
    s.nextAt = Math.max(s.nextAt, nextAt);
    if (late) this.miss('late', late);
    if (!ok) {
      this.miss(reason ?? 'error');
      if (message) this.onWarning?.(new Error(message));
      this.onUpdate?.(s);
      return;
    }
    const id = s.nextId++;
    s.frames.push({ id, t, luma });
    await this.store.addFrame(id, blob, s);
    if (s.frames.length >= s.targetFrames * 2) {
      await this.thin();
      // 間隔が2倍になったので、次の撮影時刻も新しい間隔で決め直す
      s.nextAt = t + s.intervalMs;
      this.scheduleWorker();
    }
    this.onUpdate?.(s);
  }

  async stop() {
    if (!this.active) return;
    if (this.paused) this.endPause(Date.now());
    this.timer.postMessage({ type: 'stop' });
    this.captureWorker?.postMessage({ type: 'schedule', plan: null });
    // 撮影中のコマの保存が終わるのを待つ
    await this.drain();
    this.session.state = 'stopped';
    this.session.stoppedAt = Date.now();
    await this.store.saveSession(this.session);
    this.onUpdate?.(this.session);
  }

  // 保存済みの撮影データを読み込む（ページを開き直したとき）
  restore(session) {
    session.pauses ??= [];
    if (session.state === 'paused' && session.pausedAt) {
      session.pauses.push({ start: session.pausedAt, end: session.pausedAt });
      session.state = 'stopped';
      session.stoppedAt = session.pausedAt;
    }
    if (session.state === 'recording') {
      session.state = 'stopped';
      session.stoppedAt = session.frames.at(-1)?.t ?? session.startedAt;
    }
    session.missedReasons ??= { late: 0, noFrame: 0, error: 0 };
    this.session = session;
  }

  clear() {
    this.timer.postMessage({ type: 'stop' });
    this.captureWorker?.postMessage({ type: 'schedule', plan: null });
    this.session = null;
  }

  // 一時停止：コマを撮るのをやめる（休憩はタイムラプスに入らない）
  async pause() {
    if (!this.recording) return;
    this.captureWorker?.postMessage({ type: 'schedule', plan: null });
    await this.drain();
    this.session.state = 'paused';
    this.session.pausedAt = Date.now();
    await this.store.saveSession(this.session);
    this.onUpdate?.(this.session);
  }

  async resume() {
    if (!this.paused) return;
    this.endPause(Date.now());
    this.session.state = 'recording';
    await this.store.saveSession(this.session);
    this.scheduleWorker();
    this.tick();
  }

  endPause(now) {
    const s = this.session;
    const length = now - s.pausedAt;
    s.pauses.push({ start: s.pausedAt, end: now });
    s.pausedAt = null;
    // 撮影の予定と「◯時間後に終了」を、休んだ分だけ後ろにずらす
    s.nextAt += length;
    if (s.autoStopAt && s.autoStopMode === 'duration') s.autoStopAt += length;
  }

  tick() {
    if (!this.active) return;
    const now = Date.now();
    // 一時停止中は、時刻を指定した自動終了だけ確かめる
    if (this.paused) {
      if (this.session.autoStopMode === 'clock' && this.session.autoStopAt && now >= this.session.autoStopAt) {
        this.session.autoStopAt = null;
        this.onAutoStop?.();
      }
      return;
    }
    if (this.session.autoStopAt && now >= this.session.autoStopAt) {
      this.session.autoStopAt = null;
      this.onAutoStop?.();
      return;
    }
    // Worker が撮っているときは、画面側では撮らない
    if (this.busy || this.usesWorker) return;
    if (now >= this.session.nextAt) {
      this.capture(now);
    } else {
      this.onUpdate?.(this.session);
    }
  }

  miss(reason, count = 1) {
    this.session.missed += count;
    this.session.missedReasons[reason] += count;
  }

  async capture(now) {
    const s = this.session;
    this.busy = true;
    // 次の撮影時刻を決める。遅れて取りこぼした分は飛ばして数える
    s.nextAt += s.intervalMs;
    let late = 0;
    while (s.nextAt <= now) {
      s.nextAt += s.intervalMs;
      late += 1;
    }
    if (late) this.miss('late', late);
    try {
      const shot = this.usesWorker ? await this.captureInWorker() : await this.captureOnPage();
      if (!shot.ok) {
        this.miss(shot.reason ?? 'error');
        if (shot.message) this.onWarning?.(new Error(shot.message));
        return;
      }
      const id = s.nextId++;
      s.frames.push({ id, t: now, luma: shot.luma });
      await this.store.addFrame(id, shot.blob, s);
      if (s.frames.length >= s.targetFrames * 2) await this.thin();
    } catch (error) {
      this.miss('error');
      this.onWarning?.(error);
    } finally {
      this.busy = false;
      this.onUpdate?.(s);
    }
  }

  quality() {
    return this.session.width > 2000 ? 0.85 : 0.9;
  }

  captureInWorker() {
    const { width, height } = this.session;
    const id = ++this.requestId;
    return new Promise((resolve) => {
      // Worker が応答しないときに撮影が止まり続けないよう、5秒で諦める
      const timeout = setTimeout(() => {
        this.requests.delete(id);
        resolve({ ok: false, reason: 'error', message: '撮影の Worker が応答しませんでした' });
      }, 5000);
      this.requests.set(id, (result) => {
        clearTimeout(timeout);
        resolve(result);
      });
      this.captureWorker.postMessage({ type: 'capture', id, width, height, quality: this.quality() });
    });
  }

  async captureOnPage() {
    const drawn = await this.drawCurrentFrame();
    if (!drawn) return { ok: false, reason: 'noFrame' };
    const blob = await canvasToBlob(this.canvas, 'image/jpeg', this.quality());
    return { ok: true, blob, luma: this.measureLuma() };
  }

  // 1枚おきにコマを捨てて、撮影間隔を2倍にする
  async thin() {
    const s = this.session;
    const kept = [];
    const removed = [];
    s.frames.forEach((frame, i) => (i % 2 === 0 ? kept : removed).push(frame));
    s.frames = kept;
    s.intervalMs *= 2;
    await this.store.deleteFrames(removed.map((f) => f.id), s);
  }

  async drawCurrentFrame() {
    const { width, height } = this.session;
    const ctx = this.canvas.getContext('2d');
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;

    let source = null;
    let bitmap = null;
    const trackLive = this.track?.readyState === 'live';
    if (trackLive && this.imageCapture) {
      try {
        bitmap = await this.imageCapture.grabFrame();
        source = bitmap;
      } catch {
        bitmap = null;
      }
    }
    if (!source) {
      if (!trackLive || this.video.readyState < 2 || !this.video.videoWidth) return false;
      source = this.video;
    }

    const sw = source.videoWidth ?? source.width;
    const sh = source.videoHeight ?? source.height;
    // 設定した縦横比になるよう、中央を切り取って描く
    const c = coverCrop(sw, sh, width / height);
    ctx.drawImage(source, c.sx, c.sy, c.sw, c.sh, 0, 0, width, height);
    bitmap?.close?.();
    return true;
  }

  // 書き出し時のちらつき補正に使う平均の明るさ（0〜255）
  measureLuma() {
    const ctx = this.lumaCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(this.canvas, 0, 0, LUMA_SIZE, LUMA_SIZE);
    const { data } = ctx.getImageData(0, 0, LUMA_SIZE, LUMA_SIZE);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    return sum / (data.length / 4);
  }
}

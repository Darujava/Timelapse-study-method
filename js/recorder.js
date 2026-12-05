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
    if (WORKER_SUPPORTED) {
      try {
        this.captureWorker = new Worker(workerUrl('./capture-worker.js'));
        this.captureWorker.onmessage = (event) => {
          const { id, ...result } = event.data;
          this.requests.get(id)?.(result);
          this.requests.delete(id);
        };
      } catch {
        this.captureWorker = null;
      }
    }
  }

  get recording() {
    return this.session?.state === 'recording';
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

    if (track && !this.workerTrack && 'ImageCapture' in window) {
      try {
        this.imageCapture = new ImageCapture(track);
      } catch {
        this.imageCapture = null;
      }
    }
  }

  async start({ outputSeconds, longEdge, aspect, initialIntervalMs = INITIAL_INTERVAL_MS, autoStopAt = null }) {
    const { videoWidth, videoHeight } = this.video;
    if (!videoWidth || !videoHeight) throw new Error('カメラの映像がまだ届いていません');
    const { width, height } = outputSize(videoWidth, videoHeight, longEdge, aspect);
    const now = Date.now();
    this.session = {
      version: 2,
      state: 'recording',
      startedAt: now,
      stoppedAt: null,
      autoStopAt,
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
    this.tick();
  }

  async stop() {
    if (!this.recording) return;
    this.timer.postMessage({ type: 'stop' });
    // 撮影中のコマの保存が終わるのを待つ
    while (this.busy) await new Promise((r) => setTimeout(r, 50));
    this.session.state = 'stopped';
    this.session.stoppedAt = Date.now();
    await this.store.saveSession(this.session);
    this.onUpdate?.(this.session);
  }

  // 保存済みの撮影データを読み込む（ページを開き直したとき）
  restore(session) {
    if (session.state === 'recording') {
      session.state = 'stopped';
      session.stoppedAt = session.frames.at(-1)?.t ?? session.startedAt;
    }
    session.missedReasons ??= { late: 0, noFrame: 0, error: 0 };
    this.session = session;
  }

  clear() {
    this.timer.postMessage({ type: 'stop' });
    this.session = null;
  }

  tick() {
    if (!this.recording) return;
    const now = Date.now();
    if (this.session.autoStopAt && now >= this.session.autoStopAt) {
      this.session.autoStopAt = null;
      this.onAutoStop?.();
      return;
    }
    if (this.busy) return;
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

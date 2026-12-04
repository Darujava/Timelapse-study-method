// タイムラプスの撮影ロジック（iPhone のカメラアプリと同じ考え方）
//
// 1. 最初は 0.5 秒ごとに1コマ撮る
// 2. 保存したコマが「完成時のコマ数 × 2」に達したら、
//    1枚おきにコマを捨てて撮影間隔を2倍にする
//    → 最初から新しい間隔で撮っていたのと同じ状態になる
// 3. これを繰り返すので、何時間撮ってもコマ数には上限があり、
//    どこで止めてもコマの間隔はそろっている
// 4. 書き出しのときに、完成時のコマ数まで等間隔に間引く

export const INITIAL_INTERVAL_MS = 500;
export const OUTPUT_FPS = 30;

const LUMA_SIZE = 32;

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('画像に変換できませんでした'))), type, quality);
  });
}

function even(n) {
  return Math.max(2, Math.round(n / 2) * 2);
}

// 映像の縦横比を保ったまま、長辺を longEdge に合わせた偶数サイズを返す
export function outputSize(videoWidth, videoHeight, longEdge) {
  const scale = Math.min(1, longEdge / Math.max(videoWidth, videoHeight));
  return { width: even(videoWidth * scale), height: even(videoHeight * scale) };
}

export class TimelapseRecorder {
  constructor({ store, video, canvas, onUpdate, onWarning }) {
    this.store = store;
    this.video = video;
    this.canvas = canvas;
    this.onUpdate = onUpdate;
    this.onWarning = onWarning;
    this.session = null;
    this.busy = false;
    this.track = null;
    this.imageCapture = null;
    this.lumaCanvas = document.createElement('canvas');
    this.lumaCanvas.width = LUMA_SIZE;
    this.lumaCanvas.height = LUMA_SIZE;
    this.worker = new Worker(new URL('./timer-worker.js', import.meta.url));
    this.worker.onmessage = () => this.tick();
  }

  get recording() {
    return this.session?.state === 'recording';
  }

  // カメラが切り替わった（つながり直した）ときに呼ぶ
  setTrack(track) {
    this.track = track;
    this.imageCapture = null;
    if (track && 'ImageCapture' in window) {
      try {
        this.imageCapture = new ImageCapture(track);
      } catch {
        this.imageCapture = null;
      }
    }
  }

  async start({ outputSeconds, longEdge, initialIntervalMs = INITIAL_INTERVAL_MS }) {
    const { videoWidth, videoHeight } = this.video;
    if (!videoWidth || !videoHeight) throw new Error('カメラの映像がまだ届いていません');
    const { width, height } = outputSize(videoWidth, videoHeight, longEdge);
    const now = Date.now();
    this.session = {
      version: 1,
      state: 'recording',
      startedAt: now,
      stoppedAt: null,
      intervalMs: initialIntervalMs,
      nextAt: now,
      nextId: 0,
      missed: 0,
      fps: OUTPUT_FPS,
      outputSeconds,
      targetFrames: outputSeconds * OUTPUT_FPS,
      width,
      height,
      frames: [], // { id, t, luma }
    };
    await this.store.saveSession(this.session);
    this.worker.postMessage({ type: 'start', period: 100 });
    this.tick();
  }

  async stop() {
    if (!this.recording) return;
    this.worker.postMessage({ type: 'stop' });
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
    this.session = session;
  }

  clear() {
    this.worker.postMessage({ type: 'stop' });
    this.session = null;
  }

  tick() {
    if (!this.recording || this.busy) return;
    const now = Date.now();
    if (now >= this.session.nextAt) {
      this.capture(now);
    } else {
      this.onUpdate?.(this.session);
    }
  }

  async capture(now) {
    const s = this.session;
    this.busy = true;
    // 次の撮影時刻を決める。遅れて取りこぼした分は飛ばして数える
    s.nextAt += s.intervalMs;
    while (s.nextAt <= now) {
      s.nextAt += s.intervalMs;
      s.missed += 1;
    }
    try {
      const drawn = await this.drawCurrentFrame();
      if (!drawn) {
        s.missed += 1;
        return;
      }
      const blob = await canvasToBlob(this.canvas, 'image/jpeg', s.width > 2000 ? 0.85 : 0.9);
      const luma = this.measureLuma();
      const id = s.nextId++;
      s.frames.push({ id, t: now, luma });
      await this.store.addFrame(id, blob, s);
      if (s.frames.length >= s.targetFrames * 2) await this.thin();
    } catch (error) {
      s.missed += 1;
      this.onWarning?.(error);
    } finally {
      this.busy = false;
      this.onUpdate?.(s);
    }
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
      // Chrome：タブが裏にあっても最新の映像を取れる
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
    // 縦横比を保って収める（カメラがつながり直して比率が変わっても歪めない）
    const scale = Math.min(width / sw, height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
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

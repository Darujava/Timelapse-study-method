// 保存したコマを H.264 の MP4 に書き出す（WebCodecs + mp4-muxer）。
// すべてブラウザの中で処理し、映像はどこにも送らない。
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { createOverlay, videoSize, INTRO_SECONDS, OUTRO_SECONDS } from './overlay.js';
import { activeElapsed } from './recorder.js';

// H.264 のプロファイル候補（上から順に試す）
const CODECS = [
  'avc1.640033', // High 5.1（4K）
  'avc1.640028', // High 4.0（1080p）
  'avc1.4d0028', // Main 4.0
  'avc1.42e01f', // Baseline 3.1
];

// 最初の画面から映像に移ったあと、時刻の表示が現れる（最後の画面の前に消える）までのコマ数
const CLOCK_FADE_FRAMES = 10;

export function canExport() {
  return 'VideoEncoder' in window && 'VideoFrame' in window;
}

// 完成時のコマ数まで、等間隔に間引いたコマを選ぶ
export function selectFrames(frames, targetCount) {
  if (frames.length <= targetCount) return frames.slice();
  if (targetCount <= 1) return frames.slice(0, 1);
  const picked = [];
  const step = (frames.length - 1) / (targetCount - 1);
  for (let i = 0; i < targetCount; i++) picked.push(frames[Math.round(i * step)]);
  return picked;
}

// ちらつき補正：前後のコマとの平均の明るさに合わせる倍率を求める
export function deflickerGains(frames) {
  const lumas = frames.map((f) => Math.max(1, f.luma ?? 128));
  const radius = Math.max(2, Math.round(frames.length * 0.015));
  return lumas.map((luma, i) => {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(lumas.length - 1, i + radius); j++) {
      sum += lumas[j];
      count += 1;
    }
    return Math.min(1.6, Math.max(0.6, sum / count / luma));
  });
}

// 書き出す動画の長さ（秒）
export function exportSeconds(session, outputSeconds, options) {
  const main = Math.min(session.frames.length, Math.round(outputSeconds * session.fps)) / session.fps;
  const cards = (options.intro?.enabled ? INTRO_SECONDS : 0) + (options.outro?.enabled ? OUTRO_SECONDS : 0);
  return { main, total: main + cards };
}

async function pickConfig(width, height, fps) {
  const bitrate = Math.round(width * height * fps * 0.12);
  for (const codec of CODECS) {
    const config = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' } };
    try {
      const { supported } = await VideoEncoder.isConfigSupported(config);
      if (supported) return config;
    } catch {
      // 次の候補へ
    }
  }
  throw new Error('このブラウザは H.264 の書き出しに対応していません');
}

// 明るさを gain 倍にして描く（canvas の filter が使えないブラウザでも動く方法）
function drawWithGain(ctx, image, width, height, gain) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(image, 0, 0, width, height);
  if (gain > 1.005) {
    // 同じ画像を加算で重ねる：明るさ × (1 + α)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = gain - 1;
    ctx.drawImage(image, 0, 0, width, height);
  } else if (gain < 0.995) {
    // 黒を重ねる：明るさ × (1 - α)
    ctx.globalAlpha = 1 - gain;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// 最初と最後の画面に使う写真を用意する。
// frames：動画に使うコマ、gains：それぞれの明るさの補正、stripCount：並べて見せる写真の数（使わないなら 0）
export async function loadPictures(store, frames, gains, { width, height, stripCount = 0 }) {
  async function picture(index, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    const blob = await store.getFrameBlob(frames[index].id);
    if (blob) {
      const image = await createImageBitmap(blob);
      drawWithGain(canvas.getContext('2d'), image, canvas.width, canvas.height, gains[index]);
      image.close();
    }
    return canvas;
  }
  const lastIndex = frames.length - 1;
  const first = await picture(0, width, height);
  const last = await picture(lastIndex, width, height);
  const shots = [];
  const count = Math.min(stripCount, frames.length);
  for (let i = 0; i < count; i++) {
    const index = Math.round((lastIndex * i) / Math.max(1, count - 1));
    shots.push({ image: await picture(index, width / 2, height / 2), time: frames[index].t });
  }
  return { first, last, strip: shots };
}

// アルバムのデザインで並べる写真の数（縦横比で変わる）
export function stripCountFor(design, width, height) {
  if (design !== 'album') return 0;
  return width / height > 1.57 ? 6 : 4;
}

// options: { design, deflicker, clock: { enabled, position }, intro: { enabled, title }, outro: { enabled } }
export async function exportMp4({ store, session, outputSeconds, options = {}, canvas, onProgress, signal }) {
  const { width, height, fps } = session;
  const video = videoSize(options.design, session);
  const frames = selectFrames(session.frames, Math.round(outputSeconds * fps));
  if (frames.length === 0) throw new Error('書き出すコマがありません');
  const gains = options.deflicker ? deflickerGains(frames) : frames.map(() => 1);
  const introCount = options.intro?.enabled ? Math.round(INTRO_SECONDS * fps) : 0;
  const outroCount = options.outro?.enabled ? Math.round(OUTRO_SECONDS * fps) : 0;
  const total = introCount + frames.length + outroCount;

  if (document.fonts?.ready) await document.fonts.ready;
  const config = await pickConfig(video.width, video.height, fps);
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: video.width, height: video.height, frameRate: fps },
    fastStart: 'in-memory',
  });

  let encodeError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encodeError = e;
    },
  });
  encoder.configure(config);

  canvas.width = video.width;
  canvas.height = video.height;
  const ctx = canvas.getContext('2d');
  const frameDuration = 1e6 / fps;
  let index = 0;

  async function emit() {
    if (signal?.aborted) throw new DOMException('中止しました', 'AbortError');
    if (encodeError) throw encodeError;
    const frame = new VideoFrame(canvas, { timestamp: Math.round(index * frameDuration), duration: Math.round(frameDuration) });
    encoder.encode(frame, { keyFrame: index % (fps * 2) === 0 });
    frame.close();
    index += 1;
    // エンコーダーが詰まらないように待つ
    while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
    onProgress?.(index / total);
  }

  try {
    const pictures = await loadPictures(store, frames, gains, { width, height, stripCount: outroCount ? stripCountFor(options.design, width, height) : 0 });
    const overlay = await createOverlay({ design: options.design, session, title: options.intro?.title, ...video, pictures, clock: options.clock?.enabled });
    // デザインが映像を配置するときは、明るさを補正したコマをいったん別の canvas に描く
    const source = overlay.drawFrame ? document.createElement('canvas') : canvas;
    if (source !== canvas) Object.assign(source, { width, height });
    const sourceCtx = source.getContext('2d');
    for (let i = 0; i < introCount; i++) {
      overlay.drawIntro(ctx, i / fps);
      await emit();
    }

    for (let i = 0; i < frames.length; i++) {
      const blob = await store.getFrameBlob(frames[i].id);
      // コマが欠けていたら直前の絵をそのまま使う
      if (blob) {
        const image = await createImageBitmap(blob);
        drawWithGain(sourceCtx, image, width, height, gains[i]);
        image.close();
      }
      if (overlay.drawFrame) {
        overlay.drawFrame(ctx, source, frames[i].t, activeElapsed(session, frames[i].t));
      } else if (options.clock?.enabled) {
        const appear = introCount ? (i + 1) / CLOCK_FADE_FRAMES : 1;
        const leave = outroCount ? (frames.length - i) / CLOCK_FADE_FRAMES : 1;
        const alpha = Math.min(1, appear, leave);
        overlay.drawClock(ctx, frames[i].t, activeElapsed(session, frames[i].t), options.clock.position, alpha);
      }
      await emit();
    }

    for (let i = 0; i < outroCount; i++) {
      overlay.drawOutro(ctx, i / fps);
      await emit();
    }

    await encoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }

  return {
    blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }),
    frameCount: total,
    seconds: total / fps,
  };
}

// 保存したコマを H.264 の MP4 に書き出す（WebCodecs + mp4-muxer）。
// すべてブラウザの中で処理し、映像はどこにも送らない。
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { drawClock, drawCard, introText, outroText } from './overlay.js';
import { activeElapsed } from './recorder.js';

// H.264 のプロファイル候補（上から順に試す）
const CODECS = [
  'avc1.640033', // High 5.1（4K）
  'avc1.640028', // High 4.0（1080p）
  'avc1.4d0028', // Main 4.0
  'avc1.42e01f', // Baseline 3.1
];

export const CARD_SECONDS = 2;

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
  const cards = (options.intro?.enabled ? CARD_SECONDS : 0) + (options.outro?.enabled ? CARD_SECONDS : 0);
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

// options: { deflicker, clock: { enabled, position }, intro: { enabled, title }, outro: { enabled } }
export async function exportMp4({ store, session, outputSeconds, options = {}, canvas, onProgress, signal }) {
  const { width, height, fps } = session;
  const frames = selectFrames(session.frames, Math.round(outputSeconds * fps));
  if (frames.length === 0) throw new Error('書き出すコマがありません');
  const gains = options.deflicker ? deflickerGains(frames) : frames.map(() => 1);
  const cardFrames = CARD_SECONDS * fps;
  const introCount = options.intro?.enabled ? cardFrames : 0;
  const outroCount = options.outro?.enabled ? cardFrames : 0;
  const total = introCount + frames.length + outroCount;

  if (document.fonts?.ready) await document.fonts.ready;
  const config = await pickConfig(width, height, fps);
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps },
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

  canvas.width = width;
  canvas.height = height;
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
    const intro = introText(session, options.intro?.title);
    for (let i = 0; i < introCount; i++) {
      drawCard(ctx, width, height, intro, i, introCount);
      await emit();
    }

    for (let i = 0; i < frames.length; i++) {
      const blob = await store.getFrameBlob(frames[i].id);
      if (blob) {
        const image = await createImageBitmap(blob);
        drawWithGain(ctx, image, width, height, gains[i]);
        image.close();
      }
      // コマが欠けていたら直前の絵をそのまま使う
      if (options.clock?.enabled) drawClock(ctx, width, height, frames[i].t, activeElapsed(session, frames[i].t), options.clock.position);
      await emit();
    }

    const end = session.stoppedAt ?? frames.at(-1).t;
    const active = activeElapsed(session, end);
    const outro = outroText(session, active, end - session.startedAt - active);
    for (let i = 0; i < outroCount; i++) {
      drawCard(ctx, width, height, outro, i, outroCount);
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

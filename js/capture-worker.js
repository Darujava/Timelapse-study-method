// 撮影処理の Worker。
// カメラの映像を MediaStreamTrackProcessor で受け取り続けて最新のコマを持っておき、
// 画面側から「撮って」と頼まれたら、そのコマを縮めて JPEG にして返す。
// 重い処理を画面側から外すので、タブが裏にあっても撮影が遅れにくい。

const LUMA_SIZE = 32;

let reader = null;
let latest = null; // 最新の VideoFrame
let canvas = null;
let lumaCanvas = null;

function closeLatest() {
  latest?.close();
  latest = null;
}

async function readLoop(readable) {
  const myReader = readable.getReader();
  reader = myReader;
  try {
    while (reader === myReader) {
      const { value, done } = await myReader.read();
      if (done) break;
      if (reader !== myReader) {
        value.close();
        break;
      }
      latest?.close();
      latest = value;
    }
  } catch {
    // カメラが切れたときなど。次の setSource を待つ
  } finally {
    if (reader === myReader) {
      reader = null;
      closeLatest();
    }
  }
}

function measureLuma() {
  lumaCanvas ??= new OffscreenCanvas(LUMA_SIZE, LUMA_SIZE);
  const ctx = lumaCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, LUMA_SIZE, LUMA_SIZE);
  const { data } = ctx.getImageData(0, 0, LUMA_SIZE, LUMA_SIZE);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return sum / (data.length / 4);
}

async function capture({ width, height, quality }) {
  if (!latest) return { ok: false, reason: 'noFrame' };
  canvas ??= new OffscreenCanvas(width, height);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  const sw = latest.displayWidth;
  const sh = latest.displayHeight;
  // 縦横比を保って収める
  const scale = Math.min(width / sw, height / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(latest, (width - dw) / 2, (height - dh) / 2, dw, dh);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  return { ok: true, blob, luma: measureLuma() };
}

self.onmessage = async (event) => {
  const { type, id } = event.data;
  if (type === 'setSource') {
    const old = reader;
    reader = null;
    old?.cancel().catch(() => {});
    closeLatest();
    if (event.data.readable) readLoop(event.data.readable);
  } else if (type === 'capture') {
    try {
      self.postMessage({ id, ...(await capture(event.data)) });
    } catch (error) {
      self.postMessage({ id, ok: false, reason: 'error', message: String(error?.message ?? error) });
    }
  }
};

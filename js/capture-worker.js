// 撮影処理の Worker。
// カメラの映像を MediaStreamTrackProcessor で受け取り続けて最新のコマを持っておく。
// 撮影の予定（次に撮る時刻と間隔）も Worker が持ち、時刻になったら自分でコマを撮って画面側へ送る。
// 画面側（タブ）は、別のタブを見ている間はブラウザに止められたり遅らされたりするが、
// Worker の時計は止められないので、別のタブを開いていても決まった間隔で撮り続けられる。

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
  // 設定した縦横比になるよう、中央を切り取って描く
  const aspect = width / height;
  let cw = sw;
  let ch = sh;
  if (sw / sh > aspect) cw = sh * aspect;
  else ch = sw / aspect;
  ctx.drawImage(latest, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, width, height);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  return { ok: true, blob, luma: measureLuma() };
}

// ===== 撮影の予定（Worker が自分で撮る）=====
// plan：{ nextAt, intervalMs, width, height, quality }。null なら撮らない
let plan = null;
let shooting = false;
setInterval(async () => {
  if (!plan || shooting) return;
  const now = Date.now();
  if (now < plan.nextAt) return;
  shooting = true;
  const current = plan;
  // 次の撮影時刻を決める。遅れて取りこぼした分は飛ばして数える
  let late = 0;
  let nextAt = current.nextAt + current.intervalMs;
  while (nextAt <= now) {
    nextAt += current.intervalMs;
    late += 1;
  }
  current.nextAt = nextAt;
  let result;
  try {
    result = await capture(current);
  } catch (error) {
    result = { ok: false, reason: 'error', message: String(error?.message ?? error) };
  }
  shooting = false;
  // 撮っている間に予定が止められた（一時停止・終了）ときは送らない
  if (plan !== current) return;
  self.postMessage({ type: 'frame', t: now, late, nextAt, ...result });
}, 100);

self.onmessage = async (event) => {
  const { type, id } = event.data;
  if (type === 'schedule') {
    plan = event.data.plan ? { ...event.data.plan } : null;
    return;
  }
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

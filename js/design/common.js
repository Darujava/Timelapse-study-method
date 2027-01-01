// 映像に描く4つのデザインで共通に使う部品：書体、文字、時間の表記、勉強と休憩の区切り

const SANS = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';

// 数字だけを入れた小さな書体（デザインごとに1つ）：[ファイル名, 太さ]
const FONT_FILES = {
  'TL Archivo': ['archivo-condensed', ['500', '600']],
  'TL Familjen': ['familjen-grotesk', ['500', '600']],
  'TL Barlow': ['barlow-semi-condensed', ['500', '600']],
  'TL Geist': ['geist', ['400']],
};
let fontsReady = null;

// 書体を読み込む。読み込めなかったときは端末の書体で描く
export function loadDesignFonts() {
  fontsReady ??= Promise.allSettled(
    Object.entries(FONT_FILES).flatMap(([family, [file, weights]]) =>
      weights.map(async (weight) => {
        const url = new URL(`../../vendor/fonts/${file}-${weight}.woff2`, import.meta.url);
        const face = new FontFace(family, `url("${url.href}")`, { weight });
        document.fonts.add(await face.load());
      }),
    ),
  );
  return fontsReady;
}

// ===== 動き =====
// start 秒から length 秒かけて 0 → 1（すっと動いて、ゆっくり止まる）
export function progress(t, start, length) {
  const x = Math.min(1, Math.max(0, (t - start) / length));
  return 1 - (1 - x) ** 3;
}

export function mix(from, to, ratio) {
  return from + (to - from) * ratio;
}

// 透明から、少し下から上がりながら現れる
export function rise(ctx, alpha, draw, distance = 28) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(0, (1 - alpha) * distance);
  draw();
  ctx.restore();
}

// ===== 文字 =====
function setFont(ctx, size, { family, weight = 500 } = {}) {
  ctx.font = `${weight} ${size}px ${family ? `"${family}", ` : ''}${SANS}`;
}

export function textWidth(ctx, text, size, style) {
  ctx.save();
  setFont(ctx, size, style);
  const { width } = ctx.measureText(text);
  ctx.restore();
  return width;
}

export function drawText(ctx, text, x, y, size, { color = '#fff', align = 'left', ...style } = {}) {
  ctx.save();
  setFont(ctx, size, style);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// 数字の幅をそろえて描くと、数字が変わっても位置が揺れない
function digitSlot(ctx, size, style) {
  return Math.max(...[...'0123456789'].map((d) => textWidth(ctx, d, size, style)));
}

// 時間を [数字, 単位] の並びにして、数字を大きく、単位を小さく描く。
// fixed：数字の幅をそろえる（タイマー用）。tracking：そのときの字間（文字の大きさに対する比）。戻り値は全体の幅
export function drawDuration(ctx, parts, x, y, size, { unit = 0.34, unitWeight = 600, fixed = false, tracking = 0, draw = true, ...style } = {}) {
  const unitSize = size * unit;
  const slot = fixed ? digitSlot(ctx, size, style) + size * tracking : 0;
  let cursor = x;
  parts.forEach(([number, label], i) => {
    if (i) cursor += size * 0.15;
    if (fixed) {
      for (const digit of number) {
        if (draw) drawText(ctx, digit, cursor + slot / 2, y, size, { ...style, align: 'center' });
        cursor += slot;
      }
    } else {
      if (draw) drawText(ctx, number, cursor, y, size, style);
      cursor += textWidth(ctx, number, size, style);
    }
    cursor += size * 0.05;
    const labelStyle = { color: style.color, weight: unitWeight };
    if (draw) drawText(ctx, label, cursor, y, unitSize, labelStyle);
    cursor += textWidth(ctx, label, unitSize, labelStyle);
  });
  return cursor - x;
}

export function durationWidth(ctx, parts, size, options) {
  return drawDuration(ctx, parts, 0, 0, size, { ...options, draw: false });
}

// 幅に収まる大きさにする
export function fitDuration(ctx, parts, size, maxWidth, options) {
  return Math.min(size, (size * maxWidth) / durationWidth(ctx, parts, size, options));
}

// 単語の切れ目のうち、2行の長さがいちばんそろうところで分ける
function splitInTwo(text) {
  const words = 'Segmenter' in Intl ? [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map((s) => s.segment) : [...text];
  let best = [text];
  let bestLength = text.length;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join('').trim(), words.slice(i).join('').trim()];
    const longest = Math.max(lines[0].length, lines[1].length);
    if (lines[0] && lines[1] && longest < bestLength) [best, bestLength] = [lines, longest];
  }
  return best;
}

// 長いタイトルは少し小さくし、それでも入らなければ2行に分ける
export function fitTitle(ctx, text, size, maxWidth, style) {
  const width = textWidth(ctx, text, size, style);
  if (width <= maxWidth) return { size, lines: [text] };
  if (width * 0.7 <= maxWidth) return { size: (size * maxWidth) / width, lines: [text] };
  const lines = splitInTwo(text);
  const longest = Math.max(...lines.map((line) => textWidth(ctx, line, size, style)));
  return { size: Math.min(size * 0.8, (size * maxWidth) / longest), lines };
}

// 最後の行の下端を y にそろえて描く。戻り値はブロックの高さ
export function drawTitle(ctx, { size, lines }, x, y, style) {
  const lineHeight = size * 1.25;
  lines.forEach((line, i) => drawText(ctx, line, x, y - (lines.length - 1 - i) * lineHeight, size, style));
  return size + (lines.length - 1) * lineHeight;
}

// ===== 図形 =====
export function roundRect(ctx, x, y, width, height, radius, color) {
  if (width <= 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  const r = Math.min(radius, width / 2, height / 2);
  if (ctx.roundRect) ctx.roundRect(x, y, width, height, r);
  else ctx.rect(x, y, width, height);
  ctx.fill();
}

// 縦横比を保ったまま、枠いっぱいに切り取って描く
export function drawCover(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale;
  const sh = height / scale;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, width, height);
}

// ぼかした絵を作る。canvas の filter は Safari で使えないので、縮めてから少しずつ広げる
export function blurredCopy(image, dim) {
  const { width, height } = image;
  const scaled = (source, w, h) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.round(w));
    canvas.height = Math.max(2, Math.round(h));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  let small = image;
  while (small.width > 48) small = scaled(small, small.width / 2, small.height / 2);
  while (small.width < width / 2) small = scaled(small, small.width * 2, (small.width * 2 * height) / width);
  const result = scaled(small, width, height);
  const ctx = result.getContext('2d');
  ctx.fillStyle = `rgba(10, 12, 16, ${dim})`;
  ctx.fillRect(0, 0, width, height);
  return result;
}

// ===== 時間の表記 =====
function pad(n) {
  return String(n).padStart(2, '0');
}

export function clockText(time, seconds = false) {
  const d = new Date(time);
  return `${d.getHours()}:${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ''}`;
}

const SHORT_MS = 10 * 60000;

// 10分より短い撮影は秒まで、それ以上は分まで出す。
// 1コマで数秒〜数十秒進むので、長い撮影で秒を出すと読めない数字がちらつくだけになる
export function durationParts(ms, totalMs = ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (totalMs < 60000) return [[String(seconds), '秒']];
  if (totalMs < SHORT_MS) return [[String(m), '分'], [pad(seconds % 60), '秒']];
  if (!h) return [[String(m), '分']];
  return m ? [[String(h), '時間'], [String(m), '分']] : [[String(h), '時間']];
}

export function durationText(ms) {
  return durationParts(ms, Math.max(ms, SHORT_MS)).flat().join('');
}

// タイマーでいちばん幅を取る表示（枠の幅を最初から決めておくため）
export function widestParts(totalMs) {
  if (totalMs < SHORT_MS) return durationParts(totalMs);
  const hours = Math.floor(totalMs / 3600000);
  return hours ? [[String(hours), '時間'], ['00', '分']] : [['00', '分']];
}

// 撮影の記録から、描くのに必要なことをまとめる。breaks は休憩（{ start, end }）
export function describeSession(session, title) {
  const start = session.startedAt;
  const end = Math.max(start + 1000, session.stoppedAt ?? session.frames.at(-1)?.t ?? start);
  const breaks = (session.pauses ?? [])
    .map((p) => ({ start: Math.max(start, p.start), end: Math.min(end, p.end) }))
    .filter((p) => p.end > p.start);
  const breakMs = breaks.reduce((sum, p) => sum + p.end - p.start, 0);
  const date = new Date(start);
  const long = breaks.filter((p) => p.end - p.start >= 60000);
  return {
    title: title?.trim() || '勉強の記録',
    start,
    end,
    breaks,
    activeMs: end - start - breakMs,
    month: date.getMonth() + 1,
    day: date.getDate(),
    weekday: date.toLocaleDateString('ja-JP', { weekday: 'long' }),
    dateText: `${date.getMonth() + 1}月${date.getDate()}日`,
    year: date.getFullYear(),
    breakText: breakMs < 60000 ? '' : `休憩 ${long.length > 1 ? `${long.length}回 ` : ''}${durationText(breakMs)}`,
    longestBreak: long.sort((a, b) => b.end - b.start - (a.end - a.start))[0] ?? null,
  };
}

// 始まりから until までの、勉強していた区間（休憩で区切る）
export function studySpans({ start, end, breaks }, until = end) {
  const spans = [];
  let from = start;
  for (const rest of [...breaks, { start: end, end }]) {
    const to = Math.min(rest.start, until);
    if (to > from) spans.push([from, to]);
    from = rest.end;
  }
  return spans;
}

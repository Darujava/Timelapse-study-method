// デザイン「映像」：最初と最後のコマをぼかして背景にし、映像と途切れずにつなぐ
import {
  blurredCopy, clockText, drawCover, drawDuration, drawText, drawTitle, durationParts, fitDuration, fitTitle,
  mix, progress, rise, roundRect, studySpans, textWidth,
} from './common.js';

const NUMBER = { family: 'TL Archivo', weight: 600 };
const LIGHT = { family: 'TL Archivo', weight: 500 };
const SOFT = 'rgba(255, 255, 255, 0.84)';
const TRACK = 'rgba(255, 255, 255, 0.28)';
const EDGE = 130; // カードの左右の余白

export class PhotoDesign {
  constructor(info, pictures, { width, height }) {
    this.info = info;
    this.pictures = pictures;
    this.W = width;
    this.H = height;
  }

  // 始まりから終わりまでの線。休憩のところは薄いまま残す
  timeline(ctx, x, y, width, height, until) {
    const { info } = this;
    const at = (time) => x + (width * (time - info.start)) / (info.end - info.start);
    roundRect(ctx, x, y, width, height, height / 2, TRACK);
    for (const [from, to] of studySpans(info, until)) roundRect(ctx, at(from), y, at(to) - at(from), height, height / 2, '#fff');
    return at;
  }

  intro(ctx, t) {
    const { info, pictures, W, H } = this;
    this.introBack ??= blurredCopy(pictures.first, 0.42);
    drawCover(ctx, pictures.first, 0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 1 - progress(t, 1.9, 0.6);
    drawCover(ctx, this.introBack, 0, 0, W, H);
    ctx.restore();

    const leave = 1 - progress(t, 1.75, 0.35);
    const y = H - 160;
    const start = clockText(info.start);
    const startSize = 132;
    const room = W - EDGE * 2 - textWidth(ctx, start, startSize, NUMBER) - 80;
    const title = fitTitle(ctx, info.title, 132, room, { weight: 700 });
    const titleHeight = title.size + (title.lines.length - 1) * title.size * 1.25;
    rise(ctx, progress(t, 0.1, 0.6) * leave, () => {
      drawTitle(ctx, title, EDGE - title.size * 0.05, y, { weight: 700 });
      drawText(ctx, `${info.year}年${info.dateText} ${info.weekday}`, EDGE, y - titleHeight - 24, 38, { color: SOFT });
    });
    rise(ctx, progress(t, 0.25, 0.6) * leave, () => {
      drawText(ctx, start, W - EDGE, y, startSize, { ...NUMBER, align: 'right' });
    });
  }

  clock(ctx, time, elapsed, position) {
    const { info, W, H } = this;
    const top = position.startsWith('top');
    const left = position.endsWith('left');
    // 数字が読めるように、線のある側の端だけを暗くする
    const shade = ctx.createLinearGradient(0, top ? 330 : H - 330, 0, top ? 0 : H);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, top ? 0 : H - 330, W, 330);

    const margin = 64;
    this.timeline(ctx, margin, top ? 40 : H - 48, W - margin * 2, 8, time);
    const y = top ? 144 : H - 80;
    const parts = durationParts(elapsed, info.activeMs);
    const options = { ...NUMBER, unit: 0.36, fixed: true };
    const x = left ? margin : W - margin - drawDuration(ctx, parts, 0, 0, 104, { ...options, draw: false });
    drawDuration(ctx, parts, x, y, 104, options);
    drawText(ctx, clockText(time), left ? W - margin : margin, y, 52, { ...LIGHT, color: SOFT, align: left ? 'right' : 'left' });
  }

  outro(ctx, t) {
    const { info, pictures, W, H } = this;
    this.outroBack ??= blurredCopy(pictures.last, 0.5);
    drawCover(ctx, pictures.last, 0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = progress(t, 0, 0.6);
    drawCover(ctx, this.outroBack, 0, 0, W, H);
    ctx.restore();

    const middle = H / 2;
    const width = W - EDGE * 2;
    const parts = durationParts(info.activeMs);
    const options = { ...NUMBER, unit: 0.24 };
    const size = fitDuration(ctx, parts, 340, width, options);
    const title = fitTitle(ctx, info.title, 46, width, { weight: 600 });
    rise(ctx, progress(t, 0.35, 0.6), () => drawTitle(ctx, title, EDGE, middle + 110 - size * 0.94, { weight: 600, color: SOFT }));
    rise(ctx, progress(t, 0.45, 0.7), () => drawDuration(ctx, parts, EDGE - size * 0.03, middle + 110, size, options));

    const y = middle + 250;
    const appear = progress(t, 0.7, 0.5);
    rise(ctx, appear, () => {
      const until = mix(info.start, info.end, progress(t, 0.8, 1.2));
      const at = this.timeline(ctx, EDGE, y, width, 16, until);
      const labelY = y + 76;
      drawText(ctx, clockText(info.start), EDGE, labelY, 44, LIGHT);
      drawText(ctx, clockText(info.end), W - EDGE, labelY, 44, { ...LIGHT, align: 'right' });
      if (!info.breakText) return;
      const rest = info.longestBreak;
      const center = rest ? at((rest.start + rest.end) / 2) : W / 2;
      const half = textWidth(ctx, info.breakText, 34) / 2 + 150;
      drawText(ctx, info.breakText, Math.min(W - EDGE - half, Math.max(EDGE + half, center)), labelY, 34, { color: SOFT, align: 'center' });
    }, 12);
  }
}

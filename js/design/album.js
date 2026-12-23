// デザイン「アルバム」：明るい紙の上に、撮った写真と記録を並べる
import {
  clockText, drawCover, drawDuration, drawText, drawTitle, durationParts, durationWidth, fitDuration, fitTitle,
  mix, progress, rise, roundRect, textWidth, widestParts,
} from './common.js';

const PAPER = '#ece9e2';
const INK = '#23211d';
const INK_SOFT = '#5d584f';
const RED = '#b83a22';
const NUMBER = { family: 'TL Familjen', weight: 600 };
const LIGHT = { family: 'TL Familjen', weight: 500 };
const EDGE = 120;

export class AlbumDesign {
  constructor(info, pictures, { width, height }) {
    this.info = info;
    this.pictures = pictures;
    this.W = width;
    this.H = height;
    this.wide = width > 1700;
  }

  intro(ctx, t) {
    const { info, pictures, W, H, wide } = this;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    const x = wide ? 790 : 640;
    const leave = 1 - progress(t, 1.7, 0.3);
    const top = (H - 900) / 2;

    rise(ctx, progress(t, 0.05, 0.6) * leave, () => {
      drawText(ctx, String(info.month), EDGE - 8, top + 250, 300, { ...NUMBER, color: INK });
      drawText(ctx, String(info.day), EDGE - 8, top + 530, 300, { ...NUMBER, color: INK });
      const dayWidth = textWidth(ctx, String(info.day), 300, NUMBER);
      drawText(ctx, info.weekday, EDGE + dayWidth + 16, top + 530, 40, { color: INK });
    });
    rise(ctx, progress(t, 0.2, 0.6) * leave, () => {
      const title = fitTitle(ctx, info.title, 72, x - EDGE - 60, { weight: 700 });
      drawTitle(ctx, title, EDGE, top + 800, { weight: 700, color: INK });
      drawText(ctx, `${clockText(info.start)} から`, EDGE, top + 880, 44, { ...LIGHT, color: INK_SOFT });
    });

    // 最後に写真が画面いっぱいに広がって、そのまま映像が始まる
    const open = progress(t, 1.85, 0.65);
    drawCover(ctx, pictures.first, mix(x, 0, open), mix(top, 0, open), mix(W - EDGE - x, W, open), mix(900, H, open));
  }

  clock(ctx, time, elapsed, position) {
    const { info, W, H } = this;
    const size = 60;
    const options = { ...NUMBER, unit: 0.46, fixed: true };
    const clockWidth = textWidth(ctx, '00:00', size, NUMBER);
    this.tagWidth ??= 30 * 4 + clockWidth + durationWidth(ctx, widestParts(info.activeMs), size, options);
    const width = this.tagWidth;
    const height = 132;
    const x = position.endsWith('left') ? 56 : W - 56 - width;
    const y = position.startsWith('top') ? 56 : H - 56 - height;
    const baseline = y + height / 2 + size * 0.35;
    roundRect(ctx, x, y, width, height, 6, PAPER);
    drawText(ctx, clockText(time), x + 30 + clockWidth / 2, baseline, size, { ...NUMBER, color: INK, align: 'center' });
    ctx.fillStyle = '#bdb7ab';
    ctx.fillRect(x + 60 + clockWidth - 1, y + 30, 2, height - 60);
    drawDuration(ctx, durationParts(elapsed, info.activeMs), x + 90 + clockWidth, baseline, size, { ...options, color: RED });
  }

  outro(ctx, t) {
    const { info, pictures, W, H, wide } = this;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);

    // 撮影中の写真を、時刻の順に並べる
    const slots = wide ? 6 : 4;
    const gap = 14;
    const photoWidth = (W - EDGE * 2 - gap * (slots - 1)) / slots;
    const photoHeight = photoWidth * 1.3;
    const top = (H - 900) / 2;
    const shots = pictures.strip;
    const seconds = info.end - info.start < 10 * 60000;
    shots.slice(0, -1).forEach((shot, i) => {
      const x = EDGE + i * (photoWidth + gap);
      rise(ctx, progress(t, 0.5 + i * 0.09, 0.5), () => drawCover(ctx, shot.image, x, top, photoWidth, photoHeight));
    });
    shots.forEach((shot, i) => {
      const x = EDGE + i * (photoWidth + gap);
      rise(ctx, progress(t, 0.7 + i * 0.09, 0.5), () => drawText(ctx, clockText(shot.time, seconds), x, top + photoHeight + 48, 34, { ...LIGHT, color: INK_SOFT }), 0);
    });

    const parts = durationParts(info.activeMs);
    const options = { ...NUMBER, unit: 0.22, unitWeight: 700, color: INK };
    const details = [`${info.dateText} ${info.weekday}`, info.breakText].filter(Boolean).join('　');
    const base = top + (wide ? 810 : 760);
    const size = fitDuration(ctx, parts, 330, wide ? W - EDGE * 2 - 480 : W - EDGE * 2, options);
    rise(ctx, progress(t, 1, 0.7), () => drawDuration(ctx, parts, EDGE - size * 0.04, base, size, options));
    rise(ctx, progress(t, 1.2, 0.6), () => {
      if (wide) {
        const room = W - EDGE * 2 - durationWidth(ctx, parts, size, options) - 70;
        const title = fitTitle(ctx, info.title, 46, room, { weight: 700 });
        drawTitle(ctx, title, W - EDGE, base - 66, { weight: 700, color: INK, align: 'right' });
        drawText(ctx, details, W - EDGE, base, 34, { color: INK_SOFT, align: 'right' });
      } else {
        const room = W - EDGE * 2 - textWidth(ctx, details, 34) - 60;
        drawTitle(ctx, fitTitle(ctx, info.title, 46, room, { weight: 700 }), EDGE, base + 130, { weight: 700, color: INK });
        drawText(ctx, details, W - EDGE, base + 130, 34, { color: INK_SOFT, align: 'right' });
      }
    });

    // 最後のコマは、全画面から自分の場所へ縮んでいく
    const close = progress(t, 0, 0.75);
    const x = EDGE + (shots.length - 1) * (photoWidth + gap);
    drawCover(ctx, pictures.last, mix(0, x, close), mix(0, top, close), mix(W, photoWidth, close), mix(H, photoHeight, close));
  }
}

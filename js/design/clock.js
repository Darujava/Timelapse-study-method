// デザイン「時計」：勉強した時間帯を、時計の輪に塗っていく
import {
  clockText, drawCover, drawDuration, drawText, drawTitle, durationParts, durationWidth, fitDuration, fitTitle,
  mix, progress, rise, roundRect, studySpans, widestParts,
} from './common.js';

const NIGHT = '#10201f';
const SOFT = '#b9c7c4';
const SUN = '#ffc45c';
const NUMBER = { family: 'TL Barlow', weight: 600 };
const LIGHT = { family: 'TL Barlow', weight: 500 };
const TURN = Math.PI * 2;

export class ClockDesign {
  constructor(info, pictures, { width, height }) {
    this.info = info;
    this.pictures = pictures;
    this.W = width;
    this.H = height;
    this.radius = width > 1700 ? 390 : 290;
    // 1時間以内の撮影は1周60分の文字盤にして、短い時間も見えるようにする
    this.minutes = info.end - info.start <= 3600000;
  }

  // 時刻の角度（真上が0）
  angle(time) {
    const d = new Date(time);
    const minutes = d.getMinutes() + d.getSeconds() / 60;
    return (this.minutes ? minutes / 60 : ((d.getHours() % 12) + minutes / 60) / 12) * TURN;
  }

  // 輪と、until までの勉強した時間帯を描く
  ring(ctx, x, y, radius, thickness, until) {
    ctx.save();
    ctx.lineWidth = thickness;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.17)';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TURN);
    ctx.stroke();
    ctx.strokeStyle = SUN;
    const lap = this.minutes ? 3600000 : 12 * 3600000;
    for (const [from, to] of studySpans(this.info, until)) {
      const begin = this.angle(from) - TURN / 4;
      ctx.beginPath();
      ctx.arc(x, y, radius, begin, begin + Math.min(1, (to - from) / lap) * TURN);
      ctx.stroke();
    }
    ctx.restore();
  }

  hand(ctx, x, y, angle, from, to, width) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -from);
    ctx.lineTo(0, -to);
    ctx.stroke();
    ctx.restore();
  }

  // 目盛りの数字。撮影した時間帯にかかるものは明るくする
  numerals(ctx, x, y, radius, lit) {
    const step = this.minutes ? 5 : 1;
    const length = this.minutes ? 60 : 12;
    const lap = length * (this.minutes ? 60000 : 3600000);
    const from = (this.angle(this.info.start) / TURN) * length;
    const span = ((this.info.end - this.info.start) / lap) * length;
    for (let i = 1; i <= 12; i++) {
      const value = i * step;
      const inside = lit && (value - from + length) % length <= span;
      const angle = (i / 12) * TURN - TURN / 4;
      drawText(ctx, String(value), x + Math.cos(angle) * radius, y + Math.sin(angle) * radius + 14, 42, {
        ...LIGHT, align: 'center', color: inside ? '#fff' : 'rgba(255, 255, 255, 0.62)',
      });
    }
  }

  iris(ctx, image, x, y, radius) {
    if (radius <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TURN);
    ctx.clip();
    drawCover(ctx, image, 0, 0, this.W, this.H);
    ctx.restore();
  }

  background(ctx) {
    ctx.fillStyle = NIGHT;
    ctx.fillRect(0, 0, this.W, this.H);
  }

  intro(ctx, t) {
    const { info, pictures, W, H, radius } = this;
    const x = W - 130 - 32 - radius;
    const y = H / 2;
    this.background(ctx);
    this.ring(ctx, x, y, radius, 64, info.start);
    this.numerals(ctx, x, y, radius - 84, false);
    // 針が回ってきて、始めた時刻で止まる
    const angle = this.angle(info.start) - (1 - progress(t, 0, 1.1)) * TURN * 0.5;
    this.hand(ctx, x, y, angle, radius - 32, radius + 32, 8);
    rise(ctx, progress(t, 0.25, 0.6) * (1 - progress(t, 1.65, 0.25)), () => drawText(ctx, clockText(info.start), x, y + 48, radius * 0.38, { ...NUMBER, align: 'center' }));

    rise(ctx, progress(t, 0.1, 0.6), () => {
      const title = fitTitle(ctx, info.title, 112, x - radius - 32 - 130 - 70, { weight: 700 });
      const extra = (title.lines.length - 1) * title.size * 0.6;
      drawTitle(ctx, title, 130, y + 20 + extra, { weight: 700 });
      drawText(ctx, `${info.dateText} ${info.weekday}`, 130, y + 100 + extra, 42, { color: SOFT });
    });
    // 文字盤の中から映像が開く
    const open = Math.min(1, Math.max(0, (t - 1.85) / 0.65));
    this.iris(ctx, pictures.first, x, y, open * open * (3 - 2 * open) * Math.hypot(W, H));
  }

  clock(ctx, time, elapsed, position) {
    const { info, W, H } = this;
    const options = { ...NUMBER, unit: 0.44, fixed: true };
    const size = 66;
    this.pillWidth ??= 150 + durationWidth(ctx, widestParts(info.activeMs), size, options) + 48;
    const width = this.pillWidth;
    const height = 144;
    const x = position.endsWith('left') ? 56 : W - 56 - width;
    const y = position.startsWith('top') ? 56 : H - 56 - height;
    roundRect(ctx, x, y, width, height, height / 2, 'rgba(16, 32, 31, 0.88)');
    this.ring(ctx, x + 74, y + 72, 44, 16, time);
    this.hand(ctx, x + 74, y + 72, this.angle(time), 0, 50, 5);
    drawDuration(ctx, durationParts(elapsed, info.activeMs), x + 150, y + 76, size, options);
    drawText(ctx, clockText(time), x + 152, y + 119, 36, { ...LIGHT, color: SOFT });
  }

  outro(ctx, t) {
    const { info, pictures, W, H, radius } = this;
    const x = 118 + 32 + radius;
    const y = H / 2;
    this.background(ctx);
    const until = mix(info.start, info.end, progress(t, 0.7, 1.4));
    this.ring(ctx, x, y, radius, 64, until);
    this.numerals(ctx, x, y, radius - 84, true);
    this.hand(ctx, x, y, this.angle(until), radius - 32, radius + 32, 8);
    rise(ctx, progress(t, 0.7, 0.5), () => drawText(ctx, info.dateText, x, y + 20, radius * 0.145, { weight: 600, align: 'center' }), 0);

    const left = x + radius + 32 + (W > 1700 ? 98 : 70);
    const room = W - left - 90;
    const parts = durationParts(info.activeMs);
    const options = { ...NUMBER, unit: 0.25 };
    const size = fitDuration(ctx, parts, 250, room, options);
    rise(ctx, progress(t, 0.7, 0.6), () => drawTitle(ctx, fitTitle(ctx, info.title, 48, room, { weight: 600 }), left, y + 60 - size * 0.96, { weight: 600, color: SOFT }));
    rise(ctx, progress(t, 0.8, 0.7), () => drawDuration(ctx, parts, left - size * 0.03, y + 60, size, options));
    rise(ctx, progress(t, 1, 0.6), () => {
      drawText(ctx, `${clockText(info.start)} から ${clockText(info.end)}`, left, y + 180, 50, LIGHT);
      if (info.breakText) drawText(ctx, info.breakText, left, y + 250, 38, { color: SOFT });
    });
    // 映像が文字盤の中へ閉じていく
    this.iris(ctx, pictures.last, x, y, (1 - progress(t, 0, 0.8)) * Math.hypot(W, H));
  }
}

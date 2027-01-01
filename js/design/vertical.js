// デザイン「縦型」：縦長（9:16）の動画。映像の下に、経過時間と進み具合の線を出し続ける。
// ほかのデザインと違って、映像のコマも自分で配置する（frame）
import { clockText, drawCover, drawDuration, drawText, drawTitle, durationParts, fitDuration, fitTitle, progress, rise, studySpans, textWidth, widestParts } from './common.js';

const PAPER = '#f4f3ef';
const INK = '#1d1c1a';
const INK_SOFT = '#66625b';
const ORANGE = '#d2691e';
const TRACK = '#dcd9d1';
const NUMBER = { family: 'TL Geist', weight: 400, color: INK };
const EDGE = 72;
const PHOTO_TOP = 290;
const LINE_TOP = 1710;
const LABEL_Y = 1786;

export class VerticalDesign {
  static base = { width: 1080, height: 1920 };

  // 撮った映像の高さを、そのまま動画の幅にする（1920×1080 → 1080×1920）
  static videoSize({ height }) {
    return { width: height, height: Math.round((height * 16) / 9 / 2) * 2 };
  }

  constructor(info, pictures, { width, height }, { clock }) {
    this.info = info;
    this.pictures = pictures;
    this.W = width;
    this.H = height;
    this.showClock = clock;
  }

  // 紙の地、題名と日付、映像。映像は中央を正方形に切り取る
  page(ctx, image, appear = 1) {
    const { info, W, H } = this;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    drawCover(ctx, image, 0, PHOTO_TOP, W, W);
    rise(ctx, appear, () => {
      const date = `${info.dateText} ${info.weekday}`;
      const room = W - EDGE * 2 - textWidth(ctx, date, 36) - 48;
      drawTitle(ctx, fitTitle(ctx, info.title, 60, room, { weight: 600 }), EDGE, 202, { weight: 600, color: INK });
      drawText(ctx, date, W - EDGE, 200, 36, { color: INK_SOFT, weight: 400, align: 'right' });
    });
  }

  // 始まりから終わりまでの線。休憩のところはすき間になる
  timeline(ctx, until) {
    const { info, W } = this;
    const x = (time) => EDGE + ((W - EDGE * 2) * (time - info.start)) / (info.end - info.start);
    for (const [color, limit] of [[TRACK, info.end], [ORANGE, until]]) {
      ctx.fillStyle = color;
      for (const [from, to] of studySpans(info, limit)) ctx.fillRect(x(from), LINE_TOP, x(to) - x(from), 16);
    }
  }

  duration(ctx, elapsed) {
    const { info, W } = this;
    const options = { ...NUMBER, unit: 0.24, unitWeight: 400, fixed: true, tracking: -0.04 };
    // いちばん幅を取る表示に合わせて大きさを決め、途中で変わらないようにする
    this.size ??= fitDuration(ctx, widestParts(info.activeMs), 210, W - EDGE * 2, options);
    drawDuration(ctx, durationParts(elapsed, info.activeMs), EDGE - 10, 1620, this.size, options);
  }

  startTime(ctx) {
    drawText(ctx, clockText(this.info.start), EDGE, LABEL_Y, 40, { ...NUMBER, color: INK_SOFT });
  }

  endTime(ctx, time) {
    drawText(ctx, clockText(time), this.W - EDGE, LABEL_Y, 40, { ...NUMBER, align: 'right' });
  }

  intro(ctx, t) {
    const { info, pictures } = this;
    this.page(ctx, pictures.first, progress(t, 0.1, 0.6));
    rise(ctx, progress(t, 0.3, 0.6), () => {
      this.timeline(ctx, info.start);
      if (!this.showClock) return;
      this.duration(ctx, 0);
      this.startTime(ctx);
    });
  }

  // 映像の1コマ
  frame(ctx, image, time, elapsed) {
    this.page(ctx, image);
    this.timeline(ctx, time);
    if (!this.showClock) return;
    this.duration(ctx, elapsed);
    this.startTime(ctx);
    if (time > this.info.start) this.endTime(ctx, time);
  }

  outro(ctx, t) {
    const { info, pictures, W } = this;
    this.page(ctx, pictures.last);
    this.timeline(ctx, info.end);
    // 時刻を出していないときは、合計をここで初めて見せる
    rise(ctx, this.showClock ? 1 : progress(t, 0.2, 0.6), () => {
      this.duration(ctx, info.activeMs);
      this.startTime(ctx);
      this.endTime(ctx, info.end);
    });
    if (info.breakText) {
      rise(ctx, progress(t, 0.4, 0.6), () => drawText(ctx, info.breakText, W / 2, LABEL_Y, 34, { color: INK_SOFT, weight: 400, align: 'center' }), 12);
    }
  }
}

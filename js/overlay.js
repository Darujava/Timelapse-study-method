// 書き出す映像に描き込むもの：時刻と経過時間、最初と最後の画面。
// 見た目は js/design/ の4つから選ぶ
import { describeSession, loadDesignFonts } from './design/common.js';
import { PhotoDesign } from './design/photo.js';
import { AlbumDesign } from './design/album.js';
import { ClockDesign } from './design/clock.js';
import { VerticalDesign } from './design/vertical.js';

const DESIGNS = { photo: PhotoDesign, album: AlbumDesign, clock: ClockDesign, vertical: VerticalDesign };
export const DESIGN_NAMES = Object.keys(DESIGNS);
export const INTRO_SECONDS = 2.5;
export const OUTRO_SECONDS = 4;

// 描くときの座標は、高さ 1080（4:3 なら幅 1440）を基準にする。デザインが base を持つときはそちらを使う
const BASE = { width: 1440, height: 1080 };

// 書き出す動画の大きさ。size：撮った映像の大きさ
export function videoSize(design, { width, height }) {
  return DESIGNS[design]?.videoSize?.({ width, height }) ?? { width, height };
}

// width, height：書き出す動画の大きさ。pictures: { first, last, strip: [{ image, time }] }。clock：時刻と経過時間を入れるか
export async function createOverlay({ design, session, title, width, height, pictures, clock = true }) {
  await loadDesignFonts();
  const Design = DESIGNS[design] ?? PhotoDesign;
  const base = Design.base ?? BASE;
  const scale = Math.min(height / base.height, width / base.width);
  const view = { width: width / scale, height: height / scale };
  const painter = new Design(describeSession(session, title), pictures, view, { clock });

  function paint(ctx, alpha, draw) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.scale(scale, scale);
    draw();
    ctx.restore();
  }

  return {
    // 映像のコマもデザインが配置するとき（縦型）だけある。ないときは、全面に描いた映像の上に drawClock を重ねる
    drawFrame: painter.frame && ((ctx, image, time, elapsedMs) => paint(ctx, 1, () => painter.frame(ctx, image, time, elapsedMs))),
    // t：その画面が始まってからの秒数
    drawIntro: (ctx, t) => paint(ctx, 1, () => painter.intro(ctx, t)),
    drawOutro: (ctx, t) => paint(ctx, 1, () => painter.outro(ctx, t)),
    // elapsedMs：休憩を除いた経過時間。position：'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
    drawClock: (ctx, time, elapsedMs, position = 'bottom-right', alpha = 1) => paint(ctx, alpha, () => painter.clock(ctx, time, elapsedMs, position)),
  };
}

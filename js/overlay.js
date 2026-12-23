// 書き出す映像に描き込むもの：時刻と経過時間、最初と最後の画面。
// 見た目は js/design/ の3つから選ぶ
import { describeSession, loadDesignFonts } from './design/common.js';
import { PhotoDesign } from './design/photo.js';
import { AlbumDesign } from './design/album.js';
import { ClockDesign } from './design/clock.js';

const DESIGNS = { photo: PhotoDesign, album: AlbumDesign, clock: ClockDesign };
export const DESIGN_NAMES = Object.keys(DESIGNS);
export const INTRO_SECONDS = 2.5;
export const OUTRO_SECONDS = 4;

// 描くときの座標は、高さ 1080（4:3 なら幅 1440）を基準にする
const BASE_HEIGHT = 1080;
const BASE_MIN_WIDTH = 1440;

// pictures: { first, last, strip: [{ image, time }] }
export async function createOverlay({ design, session, title, width, height, pictures }) {
  await loadDesignFonts();
  const scale = Math.min(height / BASE_HEIGHT, width / BASE_MIN_WIDTH);
  const view = { width: width / scale, height: height / scale };
  const Design = DESIGNS[design] ?? PhotoDesign;
  const painter = new Design(describeSession(session, title), pictures, view);

  function paint(ctx, alpha, draw) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.scale(scale, scale);
    draw();
    ctx.restore();
  }

  return {
    // t：その画面が始まってからの秒数
    drawIntro: (ctx, t) => paint(ctx, 1, () => painter.intro(ctx, t)),
    drawOutro: (ctx, t) => paint(ctx, 1, () => painter.outro(ctx, t)),
    // elapsedMs：休憩を除いた経過時間。position：'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
    drawClock: (ctx, time, elapsedMs, position = 'bottom-right', alpha = 1) => paint(ctx, alpha, () => painter.clock(ctx, time, elapsedMs, position)),
  };
}

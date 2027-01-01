// サーキットのまわりの家並み
import { group, instanced, mat, rng } from './kit.js';
import { unit } from './scenery-kit.js';
import { raw, windows } from './europe-kit.js';

const JAPAN = { walls: ['#e9e3d6', '#d8cfbd', '#f1eee6', '#c9bda8', '#dcdcd8'], roofs: ['#4d535a', '#5d646b', '#6b5448', '#3f4a55', '#7a5a48'] };
// ok(x, z)：建ててよい所か。turn(x, z)：通りの向き。同じ形を並べるので、数が多くても軽い
export function houses(track, ok, { pane, seed = 1, count = 190, gap = 0.235, near = 0.62, tall = 0.11, low = 0.07, colors = JAPAN, turn = (x) => (x < 0 ? 0.35 : -0.25) } = {}) {
  const { land } = track;
  const r = rng(seed);
  const [walls, roofs, holes, homes] = [[], [], [], []];
  for (let i = 0; i < 9000 && homes.length < count; i++) {
    const [x, z] = [(r() - 0.5) * 11, (r() - 0.5) * 11];
    if (Math.hypot(x, z) > 5.4 || track.away(x, z) < near || !ok(x, z) || homes.some(([a, b]) => Math.hypot(x - a, z - b) < gap)) continue;
    homes.push([x, z]);
    const [w, d, h, t] = [0.13 + r() * 0.05, 0.1 + r() * 0.03, r() > 0.3 ? tall : low, turn(x, z) + (r() > 0.5 ? Math.PI / 2 : 0)];
    const y = land(x, z) - 0.03;
    walls.push({ position: [x, y + (h + 0.03) / 2, z], rotation: [0, t, 0], scale: [w, h + 0.03, d], color: colors.walls[Math.floor(r() * colors.walls.length)] });
    roofs.push({ position: [x, y + h + 0.03, z], rotation: [0, t, 0], scale: [w * 1.16, 0.05, d * 1.25], color: colors.roofs[Math.floor(r() * colors.roofs.length)] });
    for (const s of [-1, 1]) for (const e of [-0.27, 0.27]) for (let f = 0; f < Math.max(1, Math.round((h - 0.01) / 0.05)); f++) holes.push([x + e * w * Math.cos(t) + ((s * d) / 2 + 0.002 * s) * Math.sin(t), y + 0.045 + f * 0.05, z - e * w * Math.sin(t) + ((s * d) / 2 + 0.002 * s) * Math.cos(t), t + (s < 0 ? Math.PI : 0), 0.032, 0.026]);
  }
  // 寄せ棟の屋根（底辺 1×1、高さ 1）
  const [A, B, C, D, P, Q] = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.25, 1, 0], [0.25, 1, 0]];
  const hipped = raw([A, B, Q, A, Q, P, C, D, P, C, P, Q, B, C, Q, D, A, P].flat(), mat('#fffbfb')).geometry;
  return group(0, 0, 0, instanced(unit, mat('#fffdfb'), walls), instanced(hipped, mat('#fffafa', { surface: 'stone' }), roofs), windows(holes, { pane, kind: 'square', deep: 0.008 }));
}

// 鈴鹿サーキットのまわり：林・畑・町の広がりは、衛星写真から作られた土地の地図（ESA WorldCover）のとおりに置く
import { THREE, group, instanced, mat, rng } from './kit.js';
import { unit } from './scenery-kit.js';
import { pack, raw, windows } from './europe-kit.js';
import { fields, onPlots, parked, works } from './circuit-base.js';
import { COVER } from './land-cover.js';

const { at: coverAt, woodiness } = COVER.suzuka;
export { woodiness };

// 南を通るバイパス道路と、そこから分かれる道
const ROADS = [
  [[-5.75, 2.1], [-4.9, 2.75], [-3.9, 3.35], [-2.4, 3.95], [-0.9, 3.8], [0.4, 3.3], [1.9, 2.2], [3.0, 1.05], [4.2, 0.1], [5.75, -0.75]],
  [[3.0, 1.05], [3.5, 1.9], [4.1, 3.0], [4.45, 3.75]],
].map((line) => new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(90).filter((p) => Math.hypot(p.x, p.z) < 5.3));
const roadGap = (x, z) => Math.sqrt(Math.min(...ROADS.flat().map((p) => (p.x - x) ** 2 + (p.z - z) ** 2)));

// 大きな工場や倉庫。[x, z, 幅, 奥行き, 高さ, 向き, 屋根の色]
const WORKS = [
  [0.42, 4.5, 0.85, 1.4, 0.2, 0.12, '#eceeee'], [1.75, 4.45, 0.8, 0.75, 0.16, 0.5, '#9fa6ab'], [2.7, 3.6, 0.62, 0.5, 0.17, 0.5, '#e3e6e7'], [5.0, 2.15, 0.55, 0.75, 0.18, 0.45, '#e6e8e8'],
  [3.3, -1.55, 0.95, 0.5, 0.17, -0.28, '#8f979d'], [4.35, -1.35, 0.8, 0.5, 0.16, -0.28, '#a9afb3'], [3.55, -0.75, 0.6, 0.42, 0.17, -0.28, '#eef0f0'], [4.6, -0.5, 0.55, 0.38, 0.15, -0.28, '#dde1e3'],
];
const LOTS = [[1.55, 0.85, 0.95, 0.6, 0.35, '#85847c', '', 0, 'stone'], [-0.35, 2.3, 0.62, 0.8, 0.35, '#6d6f70', '', 0, 'stone'], [-2.75, -3.35, 0.8, 0.55, 0.6, '#6d6f70', '', 0, 'stone']];
const SOLAR = [1.95, -0.72, 1.35, 0.62, 0.3];

// 田んぼと茶畑を、地図で畑の所だけにしきつめる
function farmland(track, busy) {
  const list = [];
  for (let i = -11; i <= 11; i++) for (let j = -13; j <= 13; j++) {
    const [u, v] = [i * 0.56, j * 0.44];
    const [x, z] = [u * Math.cos(0.4) + v * Math.sin(0.4), -u * Math.sin(0.4) + v * Math.cos(0.4)];
    const around = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.17], [0, -0.17]].filter(([a, b]) => coverAt(x + a, z + b) === 'c').length;
    if (around < 4 || Math.hypot(x, z) > 5.25 || track.away(x, z) < 0.6 || roadGap(x, z) < 0.34 || [[0, 0], [0.3, 0.1], [-0.3, -0.1], [0.1, -0.26], [-0.1, 0.26]].some(([a, b]) => busy(x + a, z + b))) continue;
    const k = Math.abs(i * 2 + j) % 3;
    list.push(x < -2.5 ? [x, z, 0.5, 0.38, 0.4, '#5d5a3c', ['#3f6a34', '#477339', '#3f6a34'][k], 5] : [x, z, 0.52, 0.4, 0.4, ['#7d9a52', '#8f8a58', '#8aa35a'][k], ['#88ab55', '#a79f62', '#99b560'][k], 5]);
  }
  return list;
}

// 予定地。PLOTS：畑と駐車場、taken(x, z)：木や草を置かない所か
export function surroundings(track, busy) {
  const sites = [...WORKS.map(([x, z, w, d, , t]) => [x, z, w, d, t]), SOLAR, ...LOTS];
  const onSite = onPlots(sites);
  const farms = farmland(track, (x, z) => busy(x, z) || onSite(x, z));
  const onFarm = onPlots(farms);
  const taken = (x, z) => onSite(x, z) || onFarm(x, z) || roadGap(x, z) < 0.13;
  return { farms, taken };
}

export const farmsAndLots = (track, { farms }) => group(0, 0, 0, fields(track, [...farms, ...LOTS]), parked(track, LOTS));

// 家並み、工場、太陽光パネル、道路
export function town(track, { taken }, busy, pane) {
  const { land } = track;
  const g = group();
  const r = rng(83);
  // 道路
  const [strip, dashes, cars] = [[], [], []];
  ROADS.forEach((line, k) => {
    const w = k ? 0.038 : 0.055;
    const row = (i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const [nx, nz, y] = [-(b.z - a.z) / d, (b.x - a.x) / d, land(line[i].x, line[i].z) + 0.03 + k * -0.006];
      return { turn: Math.atan2(b.x - a.x, b.z - a.z), side: (s) => [line[i].x + nx * s, y, line[i].z + nz * s] };
    };
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [row(i), row(i + 1)];
      const [p, q, s, t] = [a.side(-w), b.side(-w), b.side(w), a.side(w)];
      strip.push(...p, ...s, ...q, ...p, ...t, ...s);
      const at = (v, up) => { const c = a.side(v); return [c[0], c[1] + up, c[2]]; };
      if (i % 2) dashes.push({ position: at(0, 0.011), rotation: [0, a.turn, 0], scale: [0.005, 0.003, 0.05] });
      if (r() > 0.72) cars.push({ position: at((i % 4 < 2 ? 1 : -1) * w * 0.5, 0.02), rotation: [0, a.turn, 0], scale: [0.03, 0.026, r() > 0.75 ? 0.12 : 0.065], color: ['#e9e8e4', '#33373c', '#9a9fa3', '#a33a34', '#3a5f92'][Math.floor(r() * 5)] });
    }
  });
  g.add(raw(strip, mat('#5f6264', { surface: 'stone', side: THREE.DoubleSide })), instanced(unit, mat('#e6e6e0'), dashes), instanced(unit, mat('#fffcfd', { roughness: 0.4 }), cars));
  g.add(works(track, WORKS));
  // 太陽光パネル
  const [sx, sz, sw, sd, st] = SOLAR;
  const panels = [];
  for (let v = -sd / 2 + 0.05; v < sd / 2; v += 0.088) for (let u = -sw / 2 + 0.06; u < sw / 2; u += 0.122) {
    const [x, z] = [sx + u * Math.cos(st) + v * Math.sin(st), sz - u * Math.sin(st) + v * Math.cos(st)];
    if (busy(x, z) || track.away(x, z) < 0.32) continue;
    panels.push({ position: [x, land(x, z) + 0.05, z], rotation: [0.38, st, 0], scale: [0.116, 0.006, 0.066] });
  }
  g.add(instanced(unit, mat('#27466f', { roughness: 0.25, metalness: 0.3 }), panels));
  // 家。地図で建物の所に、向きをそろえて並べる
  const [walls, roofs, holes] = [[], [], []];
  const homes = [];
  for (let i = 0; i < 9000 && homes.length < 190; i++) {
    const [x, z] = [(r() - 0.5) * 11, (r() - 0.5) * 11];
    if (coverAt(x, z) !== 'b' || Math.hypot(x, z) > 5.4 || track.away(x, z) < 0.62 || roadGap(x, z) < 0.2 || taken(x, z) || busy(x, z) || homes.some(([a, b]) => Math.hypot(x - a, z - b) < 0.235)) continue;
    homes.push([x, z]);
    const [w, d, h, t] = [0.13 + r() * 0.05, 0.1 + r() * 0.03, r() > 0.3 ? 0.11 : 0.07, (x < 0 ? 0.35 : -0.25) + (r() > 0.5 ? Math.PI / 2 : 0)];
    const y = land(x, z) - 0.03;
    walls.push({ position: [x, y + (h + 0.03) / 2, z], rotation: [0, t, 0], scale: [w, h + 0.03, d], color: ['#e9e3d6', '#d8cfbd', '#f1eee6', '#c9bda8', '#dcdcd8'][Math.floor(r() * 5)] });
    roofs.push({ position: [x, y + h + 0.03, z], rotation: [0, t, 0], scale: [w * 1.16, 0.05, d * 1.25], color: ['#4d535a', '#5d646b', '#6b5448', '#3f4a55', '#7a5a48'][Math.floor(r() * 5)] });
    for (const s of [-1, 1]) for (const e of [-0.27, 0.27]) for (let f = 0; f < (h > 0.1 ? 2 : 1); f++) holes.push([x + e * w * Math.cos(t) + ((s * d) / 2 + 0.002 * s) * Math.sin(t), y + 0.045 + f * 0.05, z - e * w * Math.sin(t) + ((s * d) / 2 + 0.002 * s) * Math.cos(t), t + (s < 0 ? Math.PI : 0), 0.032, 0.026]);
  }
  // 寄せ棟の屋根（底辺 1×1、高さ 1）
  const [A, B, C, D, P, Q] = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.25, 1, 0], [0.25, 1, 0]];
  const hipped = raw([A, B, Q, A, Q, P, C, D, P, C, P, Q, B, C, Q, D, A, P].flat(), mat('#fffbfb')).geometry;
  g.add(instanced(unit, mat('#fffdfb'), walls), instanced(hipped, mat('#fffafa', { surface: 'stone' }), roofs), windows(holes, { pane, kind: 'square', deep: 0.008 }));
  return pack(g);
}

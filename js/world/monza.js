// モンツァ・サーキット：王立公園の深い森をぬける高速コースと、いまも残る旧コース（バンク付きのオーバル）
import { THREE, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { fbm3, grass, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, burst, fireworks, flock, place, unit } from './scenery-kit.js';
import { cottages, glow, lampposts, light, pack } from './europe-kit.js';
import { CircuitWorld, bigScreens, boards, fields, flags, gantry, gravelOf, grid, kerbsOf, lay, meadow, onPlots, onlookers, parked, pits, race, rails, standPlots, stands, surfaceOf, works } from './circuit-base.js';
import { houses } from './circuit-town.js';
import { COVER } from './land-cover.js';
import { classics, ovalFrame, ovalLine, ovalRoad, parade } from './monza-oval.js';
import { getWorld } from './worlds.js';

const SEED = 141;
const SOIL = ['#64803e', '#4d6a30'];
const lamp = glow('#efe6d2', 0.6);
const pane = glow('#4a5a66', 0.25);
// 高低差は約15m。旧コースの下をくぐる所だけ、少し掘り下げてある
const HEIGHTS = [[0, 181.5], [0.1, 185], [0.2, 188.5], [0.3, 190.5], [0.42, 189], [0.5, 188.5], [0.565, 187.5], [0.603, 181.5], [0.645, 185.5], [0.7, 184], [0.8, 181], [0.9, 179], [0.96, 180]];

const { at: coverAt, woodiness } = COVER.monza;
let made = null;
// 今のコースと旧コース
function course() {
  if (made) return made;
  const t = lay('monza', {
    heights: HEIGHTS, rise: 0.0125, base: 0.22, flat: 0.3,
    shape: (x, z, y, d) => y - 0.045 + fbm3(x * 0.4, 5, z * 0.4, 3) * 0.1 * smooth(0.3, 1.3, d),
  });
  made = { ...t, oval: ovalLine(t) };
  return made;
}

// ゴルフ場のコース。[x, z, 長さ, 幅, 向き]
const GOLF = [[1.25, -1.15, 1.25, 0.17, 0.55], [1.5, -0.7, 0.95, 0.15, 0.6], [1.45, -0.25, 0.85, 0.15, 0.5], [2.35, -1.3, 1.0, 0.16, 0.05], [2.2, 0.55, 1.35, 0.17, 1.0], [1.05, 1.5, 1.35, 0.17, 0.95], [0.72, 2.15, 1.3, 0.16, 0.85], [1.45, 2.0, 1.5, 0.17, 0.85], [-0.7, 4.3, 1.25, 0.18, 0.45], [-0.55, 4.9, 1.2, 0.18, 0.1], [-0.35, 3.5, 1.05, 0.17, 0.3]]
  .map(([x, z, w, d, t]) => [x, z, w, d, t, '#8fb04f', '', 0, 'grass']);
const LOTS = [[-2.28, 1.05, 1.55, 0.36, 1.076, '#75777a', '', 0, 'stone'], [-2.95, 2.75, 0.55, 0.42, 1.076, '#a08d80', '', 0, 'stone']];
// 公園の外の工場や体育館
const WORKS = [[0.15, -4.55, 0.55, 0.4, 0.16, -0.3, '#eceeee'], [2.15, -5.05, 0.9, 0.45, 0.17, -0.1, '#eceeee'], [3.1, -3.75, 0.3, 0.4, 0.14, 0.1, '#e3e6e7'], [2.15, 2.35, 0.45, 0.4, 0.14, 0.2, '#e6e2d8'], [4.9, -1.55, 0.45, 0.6, 0.15, 0.3, '#e6e8e8'], [3.9, 0.55, 0.22, 0.75, 0.13, 0.1, '#c98a66']];
const inPlot = onPlots([...GOLF, ...LOTS, ...WORKS.map(([x, z, w, d, , t]) => [x, z, w, d, t])]);

// スタンド：[コース上の位置, 横の位置, 幅, 段, 形]。左がコースの外側
const SEATS_A = [
  [0.002, -0.3, 1.35, 15, { seat: '#3f6fa8' }],
  [0.045, -0.3, 0.75, 12, { seat: '#c23a30' }],
  [0.974, -0.3, 0.6, 11, { seat: '#4fa36a', roof: false }],
];
const SEATS_B = [
  [0.128, -0.45, 0.7, 9, { seat: '#3f6fa8', roof: false }],
  [0.355, -0.45, 0.65, 8, { seat: '#c23a30', roof: false }],
  [0.425, -0.5, 0.7, 9, { seat: '#4fa36a', roof: false }],
  [0.48, -0.5, 0.6, 8, { seat: '#c23a30', roof: false }],
  [0.683, -0.45, 0.8, 10, { seat: '#3f6fa8' }],
  [0.865, -0.42, 0.85, 10, { seat: '#c23a30', roof: false }],
];

// 大型画面：[コース上の位置, 横の位置]
const SCREENS = [[0.025, 0.95], [0.43, 0.36], [0.69, 0.36], [0.9, 0.34]];

// 公園の農家と、森の中の小さな池の家
const FARMS = [[3.35, 1.2, 0.36, 0.17, 0.16, 0.2], [3.1, 1.45, 0.2, 0.15, 0.13, 1.5], [1.55, 3.15, 0.3, 0.17, 0.16, -0.4], [1.85, 3.3, 0.2, 0.14, 0.13, 0.8], [-4.55, 0.75, 0.34, 0.18, 0.2, 0.5]];
function outskirts(busy) {
  const t = course();
  const { land, oval } = t;
  const g = group();
  g.add(works(t, WORKS));
  g.add(cottages(FARMS.map(([x, z, w, d, h, r], i) => [x, z, w, d, h, r, ['#e6cf9f', '#dcb98a', '#ead9b6'][i % 3], ['#a85f42', '#b56c4a'][i % 2], land(x, z) - 0.01]), { pane, pitch: 0.42, floors: 0.1 }));
  const inCircuit = (x, z) => x > -4.3 && x < -1.2 && z > -2.2 && z < 3.7;
  g.add(houses(t, (x, z) => coverAt(x, z) === 'b' && !inCircuit(x, z) && oval.gap(x, z) > 0.5 && !inPlot(x, z) && !busy(x, z), {
    pane, seed: 87, count: 230, gap: 0.215, near: 0.55, tall: 0.16, low: 0.11, turn: (x) => (x < 0 ? 0.5 : -0.15),
    colors: { walls: ['#ecd9b0', '#e2bd8c', '#f0e6d0', '#dca98a', '#e9cfa2', '#e6e0d2'], roofs: ['#a85a3e', '#b5664a', '#9a5038', '#bd7350'] },
  }));
  return pack(g);
}
// ゴルフ場の砂地と、旗
function golf() {
  const { land } = course();
  const r = rng(29);
  const [sand, greens, poles, cloth] = [[], [], [], []];
  for (const [x, z, w, d, t] of GOLF) {
    const at = (u, v) => [x + u * Math.cos(t) + v * Math.sin(t), z - u * Math.sin(t) + v * Math.cos(t)];
    const [gx, gz] = at(w / 2 - 0.1, 0);
    const y = land(gx, gz);
    greens.push({ position: [gx, y + 0.032, gz], scale: [0.1, 0.006, 0.085], rotation: [0, t, 0] });
    poles.push({ position: [gx, y + 0.09, gz], scale: [0.005, 0.12, 0.005] });
    cloth.push({ position: [gx + 0.022, y + 0.135, gz], scale: [0.04, 0.025, 0.003] });
    for (let k = 0; k < 3; k++) { const [sx, sz] = at(w / 2 - 0.05 - r() * 0.45, (k % 2 ? 1 : -1) * (d / 2 + 0.01)); sand.push({ position: [sx, land(sx, sz) + 0.03, sz], scale: [0.05 + r() * 0.03, 0.007, 0.03 + r() * 0.02], rotation: [0, r() * 3, 0] }); }
  }
  const disc = new THREE.CylinderGeometry(1, 1.05, 1, 18);
  return group(0, 0, 0, fields(course(), GOLF), instanced(disc, mat('#a5c95e', { surface: 'grass' }), greens), instanced(disc, mat('#e6d9b4', { surface: 'sand' }), sand), instanced(unit, mat('#f4f2ea'), poles), instanced(unit, mat('#d8342c'), cloth));
}
// 表彰台：ピットの上からコースへ張り出した円盤
function podium() {
  const t = course();
  const p = t.at(0.008, t.half + 0.16 + 0.1);
  const g = place(group(), p.x, p.y, p.z, p.turn);
  const steel = mat('#c9ced2', { roughness: 0.35, metalness: 0.4 });
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.03, 28), steel, 0.1, 0.25, 0), mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.26, 10), steel, 0.02, 0.12, 0), box(0.2, 0.02, 0.1, steel, -0.05, 0.24, 0));
  for (const [z, h, c] of [[0, 0.045, '#e2b63c'], [-0.055, 0.032, '#c9ced0'], [0.055, 0.022, '#b0764a']]) g.add(box(0.05, h, 0.05, mat(c), 0.1, 0.265, z));
  return pack(g);
}

export default class Monza extends CircuitWorld {
  static staticParts = ['island', 'road', 'oval', 'frame', 'gravel', 'start', 'pits', 'podium', 'golf', 'outskirts', 'lots'];
  constructor(scene) {
    const t = course();
    const { half, land, away, oval } = t;
    const onStand = onPlots(standPlots(t, [...SEATS_A, ...SEATS_B]));
    const paddock = (x, z) => { const p = t.at(0.012, 0.75); const a = p.turn; const [u, v] = [(x - p.x) * Math.sin(a) + (z - p.z) * Math.cos(a), (x - p.x) * Math.cos(a) - (z - p.z) * Math.sin(a)]; return Math.abs(u) < 1.05 && Math.abs(v) < 0.62; };
    const open = (gap) => (x, z) => away(x, z) > half + gap && oval.gap(x, z) > 0.25 && !inPlot(x, z) && !onStand(x, z) && !paddock(x, z) && FARMS.every(([a, b]) => Math.hypot(x - a, z - b) > 0.28);
    const posts = SCREENS.map(([u, side]) => t.at(u, side));
    const ok = (x, z) => open(0.2)(x, z) && posts.every((p) => Math.hypot(x - p.x, z - p.z) > 0.36);
    // 森は重なり合うように、場所を変えて2回に分けて植える
    const wood = [151, 157].flatMap((seed) => scatter(170, { seed, radius: 5.5, size: [0.145, 0.215], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => ok(x, z) && woodiness(x, z) > 0.75 }));
    const ring = [0.02, 0.06, 0.11, 0.18, 0.24, 0.3, 0.38, 0.45, 0.53, 0.64, 0.72, 0.79, 0.86, 0.92, 0.97];
    const tone = ['#2f8a4c', '#f4f2ea', '#c8302c'];
    super(scene, getWorld('monza').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#857f72' }),
      ground: meadow(t, { seed: SEED, base: SOIL, colors: ['#6a8740', '#517033', '#82964c'] }),
      oval: ovalRoad(oval),
      frame: ovalFrame(oval, t),
      road: surfaceOf(t),
      gravel: gravelOf(t, { wide: 0.32, skip: [[0.1, 0.19], [0.58, 0.63]] }),
      kerbs: kerbsOf(t, { colors: ['#c8322c', '#f1efe9'] }),
      woods: trees(wood.filter((_, i) => i % 2), { seed: 6, light: true, colors: ['#4c6d30', '#5b7a38', '#42602b', '#688540'] }),
      start: group(0, 0, 0, grid(t), gantry(t)),
      pits: pits(t, { side: 1, from: -0.042, to: 0.064, build: [-0.016, 0.038], floors: 2, wall: '#e4e6e4' }),
      stands: stands(t, SEATS_A),
      barriers: rails(t, [[0.16, 0.34, -0.26], [0.37, 0.415, -0.32], [0.5, 0.585, -0.24], [0.5, 0.585, 0.24], [0.62, 0.65, 0.24], [0.71, 0.855, 0.24], [0.71, 0.84, -0.24]], { ok: (x, z) => away(x, z) > half + 0.1 && oval.gap(x, z) > 0.14 && !inPlot(x, z) }),
      corners: stands(t, SEATS_B),
      podium: podium(),
      lots: group(0, 0, 0, fields(t, LOTS), parked(t, LOTS.slice(0, 1), 17)),
      golf: golf(),
      forest: trees(wood.filter((_, i) => !(i % 2)), { seed: 9, light: true, colors: ['#557536', '#476829', '#64823e', '#3f5c2a'] }),
      outskirts: outskirts((x, z) => onStand(x, z)),
      boards: boards(t, [[0.004, 0.06, -0.15], [0.165, 0.2, -0.19], [0.3, 0.335, -0.19], [0.52, 0.56, -0.18], [0.73, 0.8, 0.18], [0.82, 0.85, -0.18]]),
      lawn: grass(roundOutline(SEED), { seed: SEED, count: 1100, height: 0.065, heightAt: land, colors: ['#7f9648', '#6a853c', '#94a058'], avoid: (x, z) => Math.hypot(x, z) > 5.35 || away(x, z) < half + 0.2 || inPlot(x, z) || oval.gap(x, z) < 0.15 || coverAt(x, z) === 'T' }),
      screens: bigScreens(t, SCREENS),
      cars: race(t, { lap: 26 }),
      fans: onlookers(t, [[0.23, -0.34, 14, 0.9], [0.32, -0.34, 12, 0.9], [0.54, -0.32, 12, 0.8], [0.76, 0.34, 14, 1.1]]),
      classics: classics(oval),
      flags: flags([...Array.from({ length: 12 }, (_, i) => { const p = t.at(-0.03 + i * 0.0075, -1.0); return [p.x, land(p.x, p.z), p.z, tone[i % 3]]; }), ...Array.from({ length: 9 }, (_, i) => { const p = t.at(0.885 + i * 0.004, -0.34); return [p.x, land(p.x, p.z), p.z, tone[i % 3]]; }).filter(([x, , z]) => oval.gap(x, z) > 0.14)]),
      lamps: lampposts(ring.map((u, i) => { const p = t.at(u, (i % 2 ? 1 : -1) * 0.22); return [p.x, land(p.x, p.z), p.z, 0.3]; }).filter(([x, , z]) => oval.gap(x, z) > 0.14), lamp, { size: 0.8 }),
      complete: group(0, 0, 0, birds(8, [0.5, 2.6, -0.5], { color: '#4a4c50', size: 0.4 }), fireworks([[-3.2, 3, 0.3, '#7fd08a'], [-2.5, 3.5, -0.9, '#f4f2ea'], [-1.9, 3.1, -2.0, '#ff7a6a']])),
    });
    // 小さなものは影を落とさない（影の描き直しを軽くする）
    for (const key of ['road', 'oval', 'gravel', 'kerbs', 'barriers', 'golf', 'lots', 'boards', 'lawn', 'fans', 'flags']) this.parts[key].traverse((o) => { o.castShadow = false; });
  }

  tick(minutes, time, moving) {
    super.tick(minutes, time, moving);
    const night = ambience.night;
    light(lamp, night && minutes >= this.unlockedAt('lamps'), '#ffdf9f', 1);
    light(pane, night, '#ffc878', 0.8);
    if (minutes >= this.unlockedAt('classics')) parade(this.parts.classics, time);
    const [flying, show] = this.parts.complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
  }
}

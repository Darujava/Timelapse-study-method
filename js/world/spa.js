// スパ・フランコルシャン：もみの森の谷をかける長いコース。オー・ルージュの坂、霧の山、赤い小川
import { THREE, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { fbm3, grass, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, burst, drift, fireworks, flock, mist, place } from './scenery-kit.js';
import { cottages, firs, gable, glow, lampposts, light, pack, raw } from './europe-kit.js';
import { CircuitWorld, bigScreens, boards, camp, fields, flags, gantry, gravelOf, grid, kerbsOf, lay, meadow, onPlots, onlookers, parked, pits, race, rails, standPlots, stands, surfaceOf } from './circuit-base.js';
import { getWorld } from './worlds.js';

const SEED = 131;
const SOIL = ['#61783c', '#4b6630'];
const lamp = glow('#efe6d2', 0.6);
const pane = glow('#4a5a66', 0.25);
// 高低差は約100m。オー・ルージュで谷に下り、ケメルの上まで一気にのぼる
const HEIGHTS = [[0, 418], [0.04, 421], [0.08, 408], [0.13, 392], [0.17, 430], [0.23, 448], [0.3, 465], [0.335, 470], [0.36, 466], [0.42, 435], [0.45, 420], [0.54, 395], [0.64, 380], [0.72, 368], [0.78, 380], [0.84, 400], [0.9, 410], [0.955, 415]];

let track = null;
const course = () => (track ??= lay('spa', {
  heights: HEIGHTS, rise: 0.0125, base: 0.24, flat: 0.28,
  shape: (x, z, y, d) => {
    const far = smooth(0.35, 2.0, d);
    return y - 0.05 + far * 0.2 + fbm3(x * 0.55, 9, z * 0.55, 4) * 0.42 * smooth(0.25, 1.2, d) - 0.035 * smooth(0.2, 0.05, brook(x, z));
  },
}));
// オー・ルージュの名のもとになった、赤い小川
const STREAM = [[-5.75, 1.05], [-5.0, 1.45], [-4.2, 1.5], [-3.5, 1.85], [-2.96, 1.86], [-2.3, 1.55], [-1.5, 2.3], [-0.5, 2.5], [0.5, 3.1], [1.5, 3.3], [2.5, 4.1], [3.2, 4.8]];
const flow = new THREE.CatmullRomCurve3(STREAM.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(110);
function brook(x, z) {
  let best = 1e9;
  for (const p of flow) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(best);
}
function stream() {
  const { land } = course();
  const pos = [];
  const row = (i) => {
    const [a, b] = [flow[Math.max(0, i - 1)], flow[Math.min(flow.length - 1, i + 1)]];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const w = (0.045 + Math.sin(i * 0.7) * 0.01) * smooth(-1, 12, Math.min(i, flow.length - 1 - i));
    return [-1, 0, 1].map((s) => { const [x, z] = [flow[i].x - ((b.z - a.z) / d) * w * s, flow[i].z + ((b.x - a.x) / d) * w * s]; return [x, land(x, z) + 0.022, z]; });
  };
  for (let i = 0; i < flow.length - 1; i++) {
    const [a, b] = [row(i), row(i + 1)];
    for (let j = 0; j < 2; j++) pos.push(...a[j], ...a[j + 1], ...b[j + 1], ...a[j], ...b[j + 1], ...b[j]);
  }
  const water = raw(pos, mat('#8a8c8c', { roughness: 0.12, metalness: 0.2, side: THREE.DoubleSide }));
  const r = rng(51);
  const stones = flow.filter((_, i) => i % 2 === 0).map((p) => { const [x, z] = [p.x + (r() - 0.5) * 0.16, p.z + (r() - 0.5) * 0.16]; return { position: [x, land(x, z) + 0.008, z], scale: 0.018 + r() * 0.022, rotation: [r() * 3, r() * 6, 0], color: ['#9a8272', '#8d8a80', '#a5705a'][Math.floor(r() * 3)] }; }).filter(({ position: [x, , z] }) => course().away(x, z) > course().half + 0.05);
  return group(0, 0, 0, water, instanced(rockGeometry(52, 2), rockMat(), stones));
}

const MEADOWS = [[3.1, 2.3, 1.3, 0.9, -0.2, '#7d9644', '', 0, 'grass'], [1.7, 1.55, 1.2, 0.8, -0.2, '#869c4c', '', 0, 'grass'], [-4.55, -0.75, 0.9, 1.0, 0.2, '#7d9644', '', 0, 'grass']];
const LOTS = [[-1.15, 3.55, 1.0, 0.6, 0.5, '#6f7172', '', 0, 'stone'], [-4.35, 2.95, 0.7, 0.55, 1.4, '#6f7172', '', 0, 'stone'], [0.2, 1.15, 0.9, 0.5, 0.3, '#6f7172', '', 0, 'stone']];
const inPlot = onPlots([...MEADOWS, ...LOTS]);
// 谷の村。石造りの家と、とがった塔の教会
const HOUSES = [[1.0, 4.35, 0.26, 0.17, 0.17, 0.3], [0.55, 4.55, 0.24, 0.16, 0.15, 1.2], [1.45, 4.5, 0.22, 0.16, 0.16, -0.4], [0.15, 4.2, 0.26, 0.17, 0.15, 0.1], [1.85, 4.1, 0.22, 0.16, 0.15, 0.8], [0.7, 3.95, 0.22, 0.15, 0.14, 0.2], [-0.35, 4.55, 0.24, 0.16, 0.16, 0.6], [3.9, 2.6, 0.26, 0.17, 0.14, 0.2], [-4.6, 0.15, 0.24, 0.16, 0.14, 0.4]];
const nearHouse = (x, z) => HOUSES.some(([a, b]) => Math.hypot(x - a, z - b) < 0.3) || Math.hypot(x - 1.3, z - 3.7) < 0.32;
function village() {
  const { land } = course();
  const g = group(0, 0, 0, cottages(HOUSES.map(([x, z, w, d, h, t], i) => [x, z, w, d, h, t, ['#d9cdb8', '#b9aa94', '#e6dcc8', '#a88a74'][i % 4], ['#4a4f58', '#565b64'][i % 2], land(x, z) - 0.01]), { pane, pitch: 0.75, floors: 0.1, deep: 0.16 }));
  const c = place(group(), 1.3, land(1.3, 3.7) - 0.03, 3.7, 0.4);
  const stone = mat('#a99a86', { surface: 'stone' });
  const slate = mat('#474c56');
  c.add(box(0.15, 0.34, 0.15, stone, -0.16, 0, 0), box(0.3, 0.19, 0.17, stone, 0.06, 0, 0));
  const spire = mesh(new THREE.ConeGeometry(0.11, 0.3, 4).rotateY(Math.PI / 4), slate, -0.16, 0.49, 0);
  c.add(spire, place(gable(0.3, 0.17, 0.13, slate), 0.06, 0.19, 0));
  g.add(c);
  return pack(g);
}

// スタンド：[コース上の位置, 横の位置, 幅, 段, 形]
const SEATS_A = [
  [0.002, -0.36, 1.1, 13, { seat: '#c23a30' }],
  [0.045, -0.55, 0.9, 11, { seat: '#d8b23a', roof: false }],
  [0.955, -0.5, 0.8, 10, { seat: '#d8b23a', roof: false }],
];
const SEATS_B = [
  [0.128, -0.5, 0.9, 12, { seat: '#c23a30', roof: false }],
  [0.165, -0.55, 0.9, 12, { seat: '#d8b23a' }],
  [0.335, -0.5, 0.7, 8, { seat: '#c23a30', roof: false }],
  [0.54, -0.55, 0.8, 9, { seat: '#d8b23a', roof: false }],
  [0.72, -0.5, 0.6, 7, { seat: '#c23a30', roof: false }],
];

export default class Spa extends CircuitWorld {
  static staticParts = ['island', 'road', 'stream', 'gravel', 'start', 'pits', 'fields', 'village'];
  constructor(scene) {
    const t = course();
    const onStand = onPlots(standPlots(t, [...SEATS_A, ...SEATS_B]));
    const { half, land, away } = t;
    // スタンドとピットのまわりは木を植えない
    const busy = [[0.0, 0.5, 0.95], [0.97, 0.5, 0.8], [0.04, -0.5, 0.8], [0.13, -0.5, 0.6], [0.165, -0.55, 0.7], [0.54, -0.5, 0.6], [0.955, -0.5, 0.7]].map(([u, s, r]) => { const p = t.at(u, s); return [p.x, p.z, r]; });
    const open = (gap) => (x, z) => away(x, z) > half + gap && !inPlot(x, z) && !onStand(x, z) && !nearHouse(x, z) && brook(x, z) > 0.12 && busy.every(([a, b, r]) => Math.hypot(x - a, z - b) > r * 0.75);
    // 重なり合う深い森にするため、場所を変えて3回に分けて植える
    const wood = [137, 141, 149].flatMap((seed) => scatter(330, { seed, radius: 5.5, size: [0.28, 0.48], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => open(0.26)(x, z) && fbm3(x * 0.8, 3, z * 0.8, 3) > -0.14 }));
    const mid = Math.round(wood.length * 0.5);
    const ring = [0.02, 0.06, 0.11, 0.18, 0.25, 0.31, 0.37, 0.45, 0.54, 0.62, 0.7, 0.79, 0.88, 0.94, 0.98];
    const tone = ['#1f1f22', '#e8c23a', '#c8302c'];
    super(scene, getWorld('spa').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#6f6d6a' }),
      ground: meadow(t, { seed: SEED, base: SOIL, colors: ['#6a8340', '#4f6d33', '#7f924c'], dust: '#8a8a5c' }),
      stream: stream(),
      road: surfaceOf(t),
      gravel: gravelOf(t, { wide: 0.34, color: '#b3a68c', skip: [[0.435, 0.485]] }),
      kerbs: kerbsOf(t, { colors: ['#c8322c', '#e8c23a'] }),
      firs: firs(wood.slice(0, mid)),
      start: group(0, 0, 0, grid(t, { pitch: 0.056 }), gantry(t)),
      pits: pits(t, { side: 1, build: [-0.026, 0.02], floors: 3 }),
      stands: stands(t, SEATS_A),
      barriers: rails(t, [[0.06, 0.125, -0.26], [0.18, 0.31, -0.24], [0.18, 0.31, 0.24], [0.37, 0.41, -0.34], [0.46, 0.52, -0.3], [0.56, 0.62, -0.34], [0.73, 0.82, -0.28], [0.83, 0.94, 0.27]]),
      fields: group(0, 0, 0, fields(t, [...MEADOWS, ...LOTS]), parked(t, LOTS, 19)),
      hill: stands(t, SEATS_B),
      village: village(),
      forest: group(0, 0, 0, firs(wood.slice(mid), { seed: 9 }), trees(scatter(120, { seed: 139, radius: 5.5, size: [0.1, 0.17], y: (x, z) => land(x, z) - 0.02, ok: open(0.3) }), { seed: 5, colors: ['#6a8638', '#7d9244', '#5a7832', '#94984a'] })),
      boards: boards(t, [[0.004, 0.032, -0.17], [0.065, 0.11, 0.17], [0.24, 0.3, -0.19], [0.47, 0.51, -0.2], [0.75, 0.81, 0.19], [0.88, 0.93, -0.19]]),
      camp: camp(t, [[3.1, 2.3, 0.55, 54], [-4.55, -0.75, 0.38, 40], [1.7, 1.55, 0.45, 24]]),
      lawn: grass(roundOutline(SEED), { seed: SEED, count: 1400, height: 0.075, heightAt: land, colors: ['#7a8f44', '#64803a', '#8c9650'], avoid: (x, z) => Math.hypot(x, z) > 5.35 || away(x, z) < half + 0.2 || inPlot(x, z) || brook(x, z) < 0.08 }),
      screens: bigScreens(t, [[0.03, 0.4], [0.14, 0.42], [0.18, 0.4], [0.34, 0.4], [0.55, 0.42], [0.95, 0.4]]),
      cars: race(t, { lap: 32 }),
      fans: onlookers(t, [[0.1, -0.36, 26, 0.9], [0.19, -0.36, 26, 0.8], [0.27, -0.34, 24, 1.1], [0.44, -0.42, 22, 0.7], [0.58, -0.46, 24, 0.9], [0.85, 0.38, 22, 1.0]]),
      flags: flags([...Array.from({ length: 9 }, (_, i) => { const p = t.at(-0.02 + i * 0.0065, half + 0.72); return [p.x, land(p.x, p.z), p.z, tone[i % 3]]; }), ...[0.04, 0.13, 0.17, 0.34, 0.54].map((u, i) => { const p = t.at(u, -0.95); return [p.x, land(p.x, p.z), p.z, tone[i % 3]]; })]),
      mist: mist([[-4.3, 1.5, 0.2, 1.3], [-0.6, 1.75, -4.2, 1.5], [3.4, 1.3, -2.4, 1.3], [4.1, 0.9, 1.4, 1.2], [-0.5, 1.15, 2.3, 1.3]], { opacity: 0.055 }),
      lamps: lampposts(ring.map((u, i) => { const p = t.at(u, (i % 2 ? 1 : -1) * 0.22); return [p.x, land(p.x, p.z), p.z, 0.3]; }), lamp, { size: 0.8 }),
      complete: group(0, 0, 0, birds(7, [0.4, 3.1, -0.5], { color: '#3c3f44', size: 0.5 }), fireworks([[-3.1, 3, 3.2, '#ffd27a'], [-2.2, 3.6, 2.4, '#ff8a7a'], [-3.5, 3.3, 1.6, '#e8e0c0']])),
    });
  }

  tick(minutes, time, moving) {
    super.tick(minutes, time, moving);
    const night = ambience.night;
    light(lamp, night && minutes >= this.unlockedAt('lamps'), '#ffdf9f', 1);
    light(pane, night, '#ffc878', 0.9);
    drift(this.parts.mist, time);
    const [flying, show] = this.parts.complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
  }
}

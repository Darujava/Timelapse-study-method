// シルバーストン・サーキット：昔の飛行場あとにできた、平らで速いコース。波うつ屋根の長いピットビル、生け垣の畑、キャンプ場
import { THREE, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { fbm3, grass, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { balloons, birds, burst, fireworks, float, flock, place, unit } from './scenery-kit.js';
import { cottages, glow, lampposts, light, pack, raw, sheep } from './europe-kit.js';
import { COVER } from './land-cover.js';
import { CircuitWorld, bigScreens, boards, camp, fields, flags, gantry, gravelOf, grid, hedges, kerbsOf, lay, meadow, onPlots, onlookers, parked, pits, race, rails, standPlots, stands, surfaceOf, works } from './circuit-base.js';
import { getWorld } from './worlds.js';

const SEED = 121;
const SOIL = ['#6a8240', '#52702f'];
const lamp = glow('#efe6d2', 0.6);
const pane = glow('#4a5a66', 0.25);

let track = null;
const course = () => (track ??= lay('silverstone', {
  heights: [[0, 4], [0.084, 5], [0.166, 8], [0.25, 7], [0.354, 4], [0.45, 6], [0.537, 11], [0.64, 9], [0.73, 7], [0.869, 2], [0.95, 0], [0.98, 2]], rise: 0.012, base: 0.2,
  shape: (x, z, y, d) => y - 0.04 + fbm3(x * 0.4, 7, z * 0.4, 3) * 0.1 * smooth(0.3, 1.2, d),
}));

// 昔の滑走路。コースの内側に残る、色のあせた長い舗装。[x, z, 幅, 奥行き, 向き, 色, 畝の色, 畝の数, 質感]
const RUNWAYS = [[-1.3, 1.5, 3.3, 0.2, 0.73, '#8b8d88', '', 0, 'stone'], [-1.1, 0.42, 2.1, 0.17, 0.06, '#96978f', '', 0, 'stone'], [2.5, -0.95, 1.5, 0.18, 0.83, '#8b8d88', '', 0, 'stone']];
// 南に広がる大きな畑と、羊のいる牧草地
const CROPS = [
  [-0.75, 4.35, 2.1, 1.15, 0.12, '#8a6a42', '#977650', 12], [2.45, 3.25, 1.75, 1.05, 0.25, '#b9a65a', '#c9b566', 11], [2.3, 4.55, 1.6, 0.95, 0.25, '#6c8a3e', '#7b9a48', 10],
  [4.15, 2.65, 1.25, 1.25, 0.25, '#8a6a42', '#977650', 11], [3.55, 1.55, 0.9, 0.62, 0.25, '#5f8038', '', 0, 'grass'],
];
const LOTS = [[-3.0, -1.95, 1.35, 1.0, 0.72, '#6f7172', '', 0, 'stone'], [-2.2, -3.05, 1.35, 0.95, 0.72, '#6f7172', '', 0, 'stone'], [1.0, -5.0, 1.1, 0.42, -0.1, '#7a8350', '', 0, 'grass'], [-0.55, 1.5, 0.5, 0.5, 0.73, '#77797a', '', 0, 'stone']];
// 北西の工場と、昔のピットのまわりの建物
const WORKS = [
  [-4.65, -1.2, 0.5, 0.45, 0.16, 0.72, '#eceeee'], [-4.45, -2.0, 0.5, 0.45, 0.16, 0.72, '#dfe3e4'], [-3.85, -3.3, 0.65, 0.45, 0.17, 0.72, '#eceeee'], [-3.2, -4.05, 0.6, 0.45, 0.16, 0.72, '#cfd4d6'],
  [-1.05, -2.6, 0.3, 0.55, 0.14, 0.5, '#eceeee'],
  [2.3, -3.55, 0.95, 0.2, 0.14, -0.5, '#dfe3e4'], [2.5, -2.85, 0.5, 0.4, 0.13, -0.5, '#e8dcb8'],
];
const PLOTS = [...RUNWAYS, ...CROPS, ...LOTS];
const inPlot = onPlots([...PLOTS, ...WORKS.map(([x, z, w, d, , t]) => [x, z, w, d, t])]);
// カート場の細いコース
const KART = new THREE.CatmullRomCurve3([[-0.05, 2.75], [0.5, 2.62], [1.05, 2.5], [1.2, 2.75], [0.85, 2.9], [0.95, 3.15], [0.6, 3.3], [0.35, 3.0], [0.05, 3.3], [-0.2, 3.1]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true).getPoints(80);
const onKart = (x, z) => KART.some((p) => Math.hypot(p.x - x, p.z - z) < 0.14);
function kart() {
  const { land } = course();
  const pos = [];
  const row = (i) => {
    const [a, p, b] = [KART[(i + 79) % 80], KART[i % 80], KART[(i + 1) % 80]];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    return [-0.045, 0.045].map((s) => { const [x, z] = [p.x - ((b.z - a.z) / d) * s, p.z + ((b.x - a.x) / d) * s]; return [x, land(x, z) + 0.03, z]; });
  };
  for (let i = 0; i < 80; i++) { const [a, b] = [row(i), row(i + 1)]; pos.push(...a[0], ...a[1], ...b[1], ...a[0], ...b[1], ...b[0]); }
  return raw(pos, mat('#5f6264', { surface: 'stone', side: THREE.DoubleSide }));
}

// 滑走路の白い線
function markings() {
  const dashes = [];
  const { land } = course();
  for (const [x, z, w, d, t] of RUNWAYS) {
    const at = (u, v) => { const [px, pz] = [x + u * Math.cos(t) + v * Math.sin(t), z - u * Math.sin(t) + v * Math.cos(t)]; return [px, land(px, pz) + 0.032, pz]; };
    for (let u = -w / 2 + 0.3; u < w / 2 - 0.25; u += 0.16) dashes.push({ position: at(u, 0), rotation: [0, t, 0], scale: [0.08, 0.004, 0.009] });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) dashes.push({ position: at(s * (w / 2 - 0.1), (i - 2.5) * d * 0.14), rotation: [0, t, 0], scale: [0.1, 0.004, 0.011] });
  }
  return instanced(unit, mat('#dedfd8'), dashes);
}
// 長いピットビルの上の、波うつ屋根
const WING = [-0.006, 0.07];
function wing() {
  const { course: c, half } = course();
  const g = group();
  const [top, under] = [[], []];
  const n = 64;
  const row = (i) => {
    const k = i / n;
    const u = WING[0] - 0.003 + k * (WING[1] - WING[0] + 0.006);
    const wave = 0.44 + Math.abs(Math.sin(k * Math.PI * 2.5)) * 0.085 + Math.sin(k * Math.PI) * 0.03;
    return [[0.0, 0.055], [0.1, 0.03], [0.26, 0.0], [0.42, -0.015], [0.54, -0.07]].map(([off, up]) => { const p = c.at(u, half + 0.16 + 0.08 + off); return [p.x, p.y + wave + up, p.z]; });
  };
  const quad = (list, a, b, e, f) => list.push(...a, ...b, ...e, ...a, ...e, ...f);
  for (let i = 0; i < n; i++) {
    const [a, b] = [row(i), row(i + 1)];
    const low = (p) => [p[0], p[1] - 0.022, p[2]];
    for (let j = 0; j < a.length - 1; j++) {
      quad(top, a[j], a[j + 1], b[j + 1], b[j]);
      quad(top, b[j], b[j + 1], a[j + 1], a[j]);
      quad(under, low(a[j]), low(b[j]), low(b[j + 1]), low(a[j + 1]));
    }
    quad(top, a[0], b[0], low(b[0]), low(a[0]));
    quad(top, low(a[0]), low(b[0]), b[0], a[0]);
  }
  g.add(raw(top, mat('#dfe3e4', { roughness: 0.35, metalness: 0.25 })), raw(under, mat('#b9bec0')));
  // 屋根をささえるガラスの壁
  const posts = [];
  for (let i = 0; i <= 32; i++) for (const off of [0.14, 0.46]) { const p = c.at(WING[0] + (i / 32) * (WING[1] - WING[0]), half + 0.16 + off); posts.push({ position: [p.x, p.y + 0.42, p.z], rotation: [0, p.turn, 0], scale: [0.012, 0.11, 0.012] }); }
  g.add(instanced(unit, mat('#c9ced0'), posts));
  return pack(g);
}
// 飛行場のころの格納庫と、農家
function hangars() {
  const { land } = course();
  const g = group();
  for (const [x, z, t] of [[0.25, -2.6, 0.5], [0.75, -2.35, 0.5]]) {
    const h = place(group(), x, land(x, z) - 0.02, z, t);
    const roof = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.5, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), mat('#7d8a78', { surface: 'stone' }), 0, 0.03, 0);
    roof.scale.y = 0.85;
    h.add(roof, box(0.38, 0.05, 0.5, mat('#9a9d92')), box(0.26, 0.12, 0.01, mat('#5b6660'), 0, 0.02, 0.252));
    g.add(h);
  }
  const farms = [[4.45, 1.35, 0.3, 0.17, 0.15, 0.5], [4.15, 1.2, 0.2, 0.14, 0.12, 2.0], [-2.6, 4.15, 0.28, 0.17, 0.15, 0.4], [-2.4, 3.85, 0.2, 0.14, 0.11, 1.9]];
  g.add(cottages(farms.map(([x, z, w, d, h, t], i) => [x, z, w, d, h, t, ['#b5694c', '#c9b48c', '#a85f46'][i % 3], ['#6a4a40', '#7a5a4a'][i % 2], land(x, z) - 0.01]), { pane, pitch: 0.55, floors: 0.1 }));
  g.add(works(course(), WORKS));
  return pack(g);
}

// スタンド：[コース上の位置, 横の位置, 幅, 段, 形]
const SEATS_A = [
  [0.008, -0.34, 1.5, 11, { seat: '#27407c', roof: false }],
  [0.975, -0.4, 0.8, 11, { seat: '#c23a30', roof: false }],
  [0.087, -0.5, 0.8, 9, { seat: '#27407c', roof: false }],
  [0.36, -0.55, 0.9, 11, { seat: '#27407c' }],
  [0.385, 0.45, 0.7, 8, { seat: '#c23a30', roof: false }],
];
const SEATS_B = [
  [0.495, -0.34, 1.5, 12, { seat: '#27407c' }],
  [0.54, -0.52, 0.85, 10, { seat: '#c23a30', roof: false }],
  [0.66, -0.55, 0.9, 9, { seat: '#27407c', roof: false }],
  [0.7, 0.5, 0.6, 7, { seat: '#c23a30', roof: false }],
  [0.872, -0.55, 0.9, 10, { seat: '#27407c', roof: false }],
];

export default class Silverstone extends CircuitWorld {
  static staticParts = ['island', 'road', 'runway', 'gravel', 'start', 'pits', 'wing', 'fields', 'farms'];
  constructor(scene) {
    const t = course();
    const onStand = onPlots(standPlots(t, [...SEATS_A, ...SEATS_B]));
    const { half, land, away } = t;
    const near = [[0.01, 0.5, 0.95], [0.05, 0.5, 0.95]].map(([u, s, r]) => { const p = t.at(u, s); return [p.x, p.z, r]; });
    const open = (x, z) => away(x, z) > half + 0.34 && !inPlot(x, z) && !onStand(x, z) && near.every(([a, b, r]) => Math.hypot(x - a, z - b) > r * 0.8);
    const ring = [0.02, 0.07, 0.13, 0.2, 0.28, 0.36, 0.44, 0.5, 0.57, 0.66, 0.74, 0.82, 0.9, 0.96];
    const tone = ['#27407c', '#f4f2ea', '#c8302c'];
    const herd = rng(44);
    super(scene, getWorld('silverstone').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8d8674' }),
      ground: meadow(t, { seed: SEED, base: SOIL, colors: ['#6f8a3e', '#567434', '#869a4e'] }),
      runway: group(0, 0, 0, fields(t, RUNWAYS), markings(), kart()),
      road: surfaceOf(t),
      gravel: gravelOf(t, { wide: 0.36 }),
      kerbs: kerbsOf(t, { colors: ['#c8322c', '#f1efe9'] }),
      fields: group(0, 0, 0, fields(t, [...CROPS, ...LOTS]), parked(t, LOTS, 15)),
      hedges: hedges(t, CROPS, { seed: 8 }),
      start: group(0, 0, 0, grid(t), gantry(t)),
      pits: pits(t, { side: 1, build: WING, floors: 3, deep: 0.3, wall: '#e6e8e8' }),
      wing: wing(),
      barriers: rails(t, [[0.1, 0.16, -0.42], [0.23, 0.34, -0.34], [0.4, 0.45, -0.42], [0.46, 0.53, -0.28], [0.54, 0.62, -0.44], [0.7, 0.85, -0.38], [0.87, 0.94, -0.44]]),
      stands: stands(t, SEATS_A),
      national: stands(t, SEATS_B),
      woods: trees(scatter(130, { seed: 127, radius: 5.5, size: [0.11, 0.17], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => open(x, z) && !onKart(x, z) && COVER.silverstone.woodiness(x, z) > 0.55 }), { seed: 6, colors: ['#557534', '#64843e', '#49672e', '#728e46'] }),
      farms: hangars(),
      boards: boards(t, [[0.005, 0.07, -0.17], [0.25, 0.33, -0.2], [0.47, 0.52, -0.18], [0.57, 0.61, -0.2], [0.76, 0.84, 0.2], [0.91, 0.94, -0.18]]),
      lawn: group(0, 0, 0, grass(roundOutline(SEED), { seed: SEED, count: 1500, height: 0.065, heightAt: land, colors: ['#7f9648', '#6a853c', '#94a058'], avoid: (x, z) => Math.hypot(x, z) > 5.35 || away(x, z) < half + 0.2 || inPlot(x, z) || onKart(x, z) }), sheep(Array.from({ length: 22 }, (_, i) => { const [x, z] = [3.55 + (herd() - 0.5) * 0.7, 1.55 + (herd() - 0.5) * 0.4]; return [x, land(x, z) + 0.02, z, herd() * 6]; }), { s: 0.5 })),
      camp: camp(t, [[4.5, 0.65, 0.4, 46], [3.8, -3.7, 0.4, 36], [-4.4, 2.5, 0.35, 30]]),
      screens: bigScreens(t, [[0.02, -0.9], [0.37, 0.42], [0.53, 0.4], [0.68, 0.4], [0.88, 0.42]]),
      cars: race(t, { lap: 28 }),
      fans: onlookers(t, [[0.11, -0.46, 26, 0.8], [0.27, -0.42, 26, 1.1], [0.6, -0.5, 30, 1.2], [0.75, -0.44, 24, 1.1], [0.85, -0.5, 20, 0.8], [0.93, -0.5, 20, 0.8]]),
      flags: flags([...Array.from({ length: 12 }, (_, i) => { const p = t.at(-0.03 + i * 0.0075, half + 0.85); return [p.x, land(p.x, p.z), p.z, tone[i % 3]]; }), ...[0.09, 0.36, 0.48, 0.5, 0.54, 0.87].map((u, i) => { const p = t.at(u, -0.95); return [p.x, land(p.x, p.z), p.z, tone[i % 3]]; })]),
      balloons: balloons([[-2.9, 3.1, -2.3, 0.3, '#c8302c', '#f4f2ea'], [1.9, 3.7, -3.5, 0.26, '#27407c', '#e8c24a'], [-4.7, 3.2, 1.2, 0.3, '#e8c24a', '#3c8a5c'], [4.3, 3.2, -2.9, 0.24, '#f4f2ea', '#27407c']]),
      lamps: lampposts(ring.map((u, i) => { const p = t.at(u, (i % 2 ? 1 : -1) * 0.26); return [p.x, land(p.x, p.z), p.z, 0.3]; }), lamp, { size: 0.8 }),
      complete: group(0, 0, 0, birds(8, [0.5, 2.4, 0.5], { color: '#4a4c50', size: 0.4 }), fireworks([[-3.3, 2.9, -0.4, '#ffd27a'], [-2.1, 3.4, 0.2, '#ff8a7a'], [1.6, 3, -3.6, '#9fd0ff']])),
    });
  }

  tick(minutes, time, moving) {
    super.tick(minutes, time, moving);
    const night = ambience.night;
    light(lamp, night && minutes >= this.unlockedAt('lamps'), '#ffdf9f', 1);
    light(pane, night, '#ffc878', 0.8);
    float(this.parts.balloons, time);
    const [flying, show] = this.parts.complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
  }
}

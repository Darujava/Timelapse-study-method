// 鈴鹿サーキット：8の字に立体交差するコースと、大観覧車のある遊園地、春の桜
import { THREE, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, burst, fireworks, flock, people, place, unit } from './scenery-kit.js';
import { glow, lampposts, lattice3, light, pack } from './europe-kit.js';
import { CircuitWorld, bigScreens, boards, fields, flags, gantry, gravelOf, grid, kerbsOf, lay, meadow, onPlots, onlookers, parked, pits, race, rails, standPlots, stands, surfaceOf } from './circuit-base.js';
import { getWorld } from './worlds.js';

const SEED = 101;
const SOIL = ['#6d8442', '#557038'];
const lamp = glow('#efe6d2', 0.6);
const neon = glow('#f3ede0', 0.5);
const OVER = [0.8385, 0.857]; // 上を通る橋
// 高低差は約40m。1コーナーの先がいちばん低く、スプーンの出口がいちばん高い
const HEIGHTS = [[0, 39], [0.0964, 27], [0.1343, 18], [0.2032, 22.5], [0.2497, 28], [0.3186, 34], [0.4071, 40], [0.4501, 42.5], [0.5146, 44.5], [0.5855, 47], [0.6585, 51], [0.7215, 58.4], [0.8094, 53], [0.9, 47], [0.95, 43]];

let track = null;
const course = () => (track ??= lay('suzuka', {
  heights: HEIGHTS, rise: 0.0125, base: 0.22, bridge: [0.834, 0.862],
  // 橋の所だけ、下をくぐれる高さまで持ち上げる
  lift: (u) => 0.2 * smooth(0.79, 0.836, u) * smooth(0.905, 0.859, u),
  shape: (x, z, y, d) => y - 0.04 + fbm3(x * 0.5, 3, z * 0.5, 3) * 0.14 * smooth(0.3, 1.1, d),
}));
const PARK = [[-0.15, -4.15], [0.75, -4.55], [1.55, -4.5], [-0.95, -3.85], [-1.55, -4.15]];
const WHEEL = [0.2, -4.35];
const inPark = (x, z) => z < -3.35 && x > -2.2 && x < 2.1 && Math.hypot(x, z) < 5.5;

// 南に広がる田んぼと茶畑、駐車場。[x, z, 幅, 奥行き, 向き, 色, 畝の色, 畝の数]
const PADDY = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) PADDY.push([1.35 + i * 0.66 - j * 0.1, 1.3 + j * 0.56 + i * 0.1, 0.6, 0.49, -0.12, ['#7d9a52', '#6f8f4a', '#8aa35a'][(i + j * 2) % 3], ['#88ab55', '#7a9f4b', '#99b560'][(i + j) % 3], 7]);
const TEA = [[-0.55, 3.1, 1.05, 0.72, 0.5, '#5d5a3c', '#3f6a34', 8], [0.45, 3.65, 0.95, 0.7, 0.35, '#5d5a3c', '#477339', 8], [-1.35, 3.85, 0.9, 0.6, 0.6, '#5d5a3c', '#3f6a34', 7]];
const LOTS = [[1.9, -0.05, 1.1, 0.7, 0.5, '#6d6f70', '', 0, 'stone'], [-2.9, -2.9, 1.0, 0.7, 0.9, '#6d6f70', '', 0, 'stone'], [-2.2, -3.55, 0.8, 0.6, 0.9, '#6d6f70', '', 0, 'stone']];
const PLOTS = [...PADDY, ...TEA, ...LOTS];
const inPlot = onPlots(PLOTS);

// ---- 立体交差 ----
function crossover() {
  const { course: c, half } = course();
  const g = group();
  const rods = [];
  const walls = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const u = OVER[0] + ((OVER[1] - OVER[0]) * i) / n;
    const p = c.at(u);
    const len = ((OVER[1] - OVER[0]) * c.length) / n;
    walls.push({ position: [p.x, p.y - 0.075, p.z], rotation: [0, p.turn, 0], scale: [half * 2 + 0.07, 0.05, len * 1.06] });
    for (const s of [-1, 1]) {
      const q = c.at(u, s * (half + 0.028));
      walls.push({ position: [q.x, q.y + 0.005, q.z], rotation: [0, q.turn, 0], scale: [0.016, 0.1, len * 1.06] });
      rods.push([[q.x, q.y + 0.05, q.z], [q.x, q.y + 0.12, q.z], 0.006]);
    }
  }
  // 両はしの橋台
  for (const u of [OVER[0] - 0.001, OVER[1] + 0.001]) {
    const p = c.at(u);
    const low = course().land(p.x, p.z) - 0.1;
    walls.push({ position: [p.x, (p.y - 0.06 + low) / 2, p.z], rotation: [0, p.turn, 0], scale: [half * 2 + 0.1, p.y - 0.06 - low, 0.07] });
  }
  g.add(instanced(unit, mat('#bdbab2', { surface: 'stone' }), walls), lattice3(rods, mat('#8f9498')));
  return g;
}

// ---- 遊園地 ----
// 大観覧車。中の輪（wheel）だけが回り、ゴンドラはいつも下を向く
const CABINS = 24;
const WR = 0.72;
function ferris() {
  const y = course().land(...WHEEL);
  const g = place(group(), WHEEL[0], y, WHEEL[1], 0.5);
  const white = mat('#eeece6');
  const axis = WR + 0.2;
  const legs = [];
  for (const s of [-1, 1]) for (const k of [-1, 1]) legs.push([[k * 0.4, 0, s * 0.17], [0, axis, s * 0.075], 0.032]);
  g.add(lattice3([...legs, [[0, axis, -0.1], [0, axis, 0.1], 0.07], [[-0.2, axis * 0.5, 0.122], [0.2, axis * 0.5, 0.122], 0.016], [[-0.2, axis * 0.5, -0.122], [0.2, axis * 0.5, -0.122], 0.016]], white));
  g.add(box(1.0, 0.045, 0.5, mat('#c9c6be', { surface: 'stone' })), box(0.34, 0.12, 0.2, mat('#d8453a'), -0.42, 0.045, 0.3));
  const wheel = group(0, axis, 0);
  const [rods, spokes, lights] = [[], [], []];
  const on = (i, r, z) => [Math.cos((i / CABINS) * Math.PI * 2) * r, Math.sin((i / CABINS) * Math.PI * 2) * r, z];
  for (let i = 0; i < CABINS; i++) {
    for (const z of [-0.055, 0.055]) {
      rods.push([on(i, WR, z), on(i + 1, WR, z), 0.016], [on(i, WR * 0.86, z), on(i + 1, WR * 0.86, z), 0.01], [on(i, WR * 0.86, z), on(i + 0.5, WR * 0.995, z), 0.008], [on(i + 1, WR * 0.86, z), on(i + 0.5, WR * 0.995, z), 0.008]);
      spokes.push([[0, 0, z * 1.1], on(i, WR * 0.86, z), 0.008]);
    }
    rods.push([on(i, WR, -0.055), on(i, WR, 0.055), 0.01]);
    for (const z of [-0.066, 0.066]) lights.push({ position: on(i, WR, z), scale: 0.011 }, { position: on(i + 0.5, WR, z), scale: 0.011 });
  }
  wheel.add(lattice3(rods, white), lattice3(spokes, mat('#d8453a')), instanced(new THREE.SphereGeometry(1, 6, 5), neon, lights));
  g.add(wheel);
  const colors = ['#d8453a', '#f1c23e', '#3f8fc4', '#e98a3a', '#4fa36a', '#d9729a'];
  const cabins = instanced(new THREE.CapsuleGeometry(0.036, 0.035, 3, 10), mat('#fffaff', { roughness: 0.4 }), Array.from({ length: CABINS }, (_, i) => ({ color: colors[i % 6] })));
  cabins.frustumCulled = false;
  g.add(cabins);
  g.userData = { wheel, cabins, axis };
  spin(g, 0);
  return g;
}
const hang = new THREE.Object3D();
function spin(g, time) {
  const { wheel, cabins, axis } = g.userData;
  const a = time * 0.07;
  wheel.rotation.z = a;
  for (let i = 0; i < CABINS; i++) {
    const t = a + (i / CABINS) * Math.PI * 2;
    hang.position.set(Math.cos(t) * WR, axis + Math.sin(t) * WR - 0.045, 0);
    hang.updateMatrix();
    cabins.setMatrixAt(i, hang.matrix);
  }
  cabins.instanceMatrix.needsUpdate = true;
}
// 乗り物・売店・ジェットコースター
function funfair() {
  const g = group();
  const { land } = course();
  const colors = ['#d8453a', '#f1c23e', '#3f8fc4', '#4fa36a', '#e98a3a', '#d9729a'];
  PARK.slice(1).forEach(([x, z], i) => {
    const h = place(group(), x, land(x, z) - 0.02, z, i);
    if (i === 0) {
      // 回転木馬
      h.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 20), mat('#e8dcc2'), 0, 0.03, 0), mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10), mat('#f1c23e'), 0, 0.18, 0));
      const roof = new THREE.ConeGeometry(0.32, 0.15, 20);
      h.add(mesh(roof, mat('#d8453a'), 0, 0.39, 0), mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 20), mat('#f4efe2'), 0, 0.31, 0));
      const poles = [];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        poles.push({ position: [Math.cos(a) * 0.2, 0.17, Math.sin(a) * 0.2], scale: [0.008, 0.26, 0.008], color: '#f1c23e' }, { position: [Math.cos(a) * 0.2, 0.13, Math.sin(a) * 0.2], rotation: [0, -a, 0], scale: [0.025, 0.04, 0.07], color: k % 2 ? '#f4efe2' : '#8a5f42' });
      }
      h.add(instanced(unit, mat('#fffafe'), poles));
      return;
    }
    // とがった屋根の売店が並ぶ
    for (let k = 0; k < 4; k++) {
      const s = place(group(), (k - 1.5) * 0.19, 0, (k % 2) * 0.12);
      s.add(box(0.15, 0.1, 0.13, mat('#f1ece0')), box(0.13, 0.045, 0.006, mat('#4a545c'), 0, 0.035, 0.067));
      const top = mesh(new THREE.ConeGeometry(0.125, 0.09, 4), mat(colors[(i + k) % 6]), 0, 0.145, 0);
      top.rotation.y = Math.PI / 4;
      s.add(top);
      h.add(s);
    }
  });
  // コースターのレール
  const loop = new THREE.CatmullRomCurve3([[-2.0, 0.22, -3.75], [-1.75, 0.7, -4.3], [-1.2, 0.2, -4.75], [-0.75, 0.52, -4.5], [-0.95, 0.16, -4.15], [-1.35, 0.4, -3.75], [-1.7, 0.14, -3.5]].map(([x, y, z]) => new THREE.Vector3(x, y + land(x, z), z)), true);
  const line = loop.getPoints(110);
  const [railsList, posts] = [[], []];
  for (let i = 0; i < 110; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(-(b.z - a.z) / d) * 0.022, ((b.x - a.x) / d) * 0.022];
    for (const s of [-1, 1]) railsList.push([[a.x + nx * s, a.y, a.z + nz * s], [b.x + nx * s, b.y, b.z + nz * s], 0.009]);
    if (i % 4 === 0) posts.push([[a.x, land(a.x, a.z) - 0.03, a.z], [a.x, a.y, a.z], 0.012]);
  }
  g.add(lattice3(railsList, mat('#2f78c8')), lattice3(posts, mat('#e9e7e0')));
  const r = rng(17);
  const visitors = [];
  for (let i = 0; i < 46; i++) {
    const [x, z] = [-1.9 + r() * 3.7, -4.9 + r() * 1.1];
    if (Math.hypot(x, z) < 5.3) visitors.push([x, land(x, z), z, colors[Math.floor(r() * 6)]]);
  }
  g.add(people(visitors, { s: 0.36 }));
  return pack(g);
}

// スタンド：[コース上の位置, 横の位置, 幅, 段, 形]
const SEATS_A = [
  [0.012, -0.34, 1.45, 15, { seat: '#c23a30' }],
  [0.05, -0.34, 1.0, 12, { seat: '#3f6fa8' }],
  [0.078, -0.34, 0.7, 10, { seat: '#3f6fa8', roof: false }],
  [0.984, -0.36, 0.6, 10, { seat: '#d8a13a', roof: false }],
];
const SEATS_B = [
  [0.1, -0.5, 0.8, 9, { roof: false }],
  [0.145, -0.62, 0.9, 9, { roof: false, seat: '#4fa36a' }],
  [0.232, -0.5, 0.75, 8, { roof: false }],
  [0.27, 0.42, 0.6, 7, { roof: false, seat: '#c23a30' }],
  [0.503, -0.55, 0.75, 9, { roof: false, seat: '#d8a13a' }],
  [0.68, -0.64, 0.8, 8, { roof: false }],
  [0.935, -0.48, 0.75, 11, { seat: '#4fa36a', roof: false }],
];

export default class Suzuka extends CircuitWorld {
  static staticParts = ['island', 'road', 'gravel', 'crossover', 'start', 'pits', 'funfair', 'fields'];
  constructor(scene) {
    const t = course();
    const onStand = onPlots(standPlots(t, [...SEATS_A, ...SEATS_B]));
    const { half, land, away, map } = t;
    const clear = (gap) => (x, z) => away(x, z) > half + gap && !inPark(x, z) && !inPlot(x, z) && !onStand(x, z);
    const busy = [[0.03, 0.55, 1.4], [0.03, -0.75, 1.5], [0.97, -0.4, 0.5]].map(([u, s, r]) => { const p = t.at(u, s); return [p.x, p.z, r]; });
    const open = (x, z) => clear(0.28)(x, z) && busy.every(([a, b, r]) => Math.hypot(x - a, z - b) > r * 0.75);
    const ring = [0.02, 0.06, 0.1, 0.15, 0.22, 0.3, 0.38, 0.5, 0.57, 0.66, 0.72, 0.78, 0.9, 0.94, 0.98];
    const flagColors = ['#d8342c', '#f4f2ea', '#27509c', '#e2b63c'];
    super(scene, getWorld('suzuka').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#857d72' }),
      ground: meadow(t, { seed: SEED, base: SOIL, colors: ['#71873f', '#5a7436', '#8a9650'] }),
      road: surfaceOf(t),
      crossover: pack(crossover()),
      gravel: gravelOf(t, { wide: 0.34, skip: [[0.81, 0.915], [0.41, 0.46]] }),
      kerbs: kerbsOf(t, { skip: [[0.832, 0.863]] }),
      woods: trees(scatter(260, { seed: 103, radius: 5.5, size: [0.12, 0.21], y: (x, z) => land(x, z) - 0.02, ok: open }), { seed: 4, colors: ['#4f7035', '#5f8040', '#43612f', '#6d8a45'] }),
      start: group(0, 0, 0, grid(t), gantry(t)),
      pits: pits(t, { side: 1, build: [-0.012, 0.062], floors: 2 }),
      mainStand: stands(t, SEATS_A),
      barriers: rails(t, [[0.105, 0.2, -0.52], [0.2, 0.33, -0.36], [0.34, 0.42, -0.3], [0.48, 0.52, -0.4], [0.53, 0.63, 0.3], [0.63, 0.72, -0.5], [0.73, 0.825, -0.24], [0.87, 0.92, -0.24]]),
      boards: boards(t, [[0.004, 0.1, -0.16], [0.16, 0.19, 0.16], [0.345, 0.385, -0.2], [0.56, 0.62, -0.18], [0.755, 0.8, 0.18], [0.895, 0.925, -0.17]]),
      stands: stands(t, SEATS_B),
      screens: bigScreens(t, [[0.025, 0.72], [0.12, 0.45], [0.25, 0.45], [0.49, 0.3], [0.915, 0.3]]),
      fields: group(0, 0, 0, fields(t, PLOTS), parked(t, LOTS)),
      wheel: ferris(),
      funfair: funfair(),
      sakura: (() => {
        const spots = scatter(46, { seed: 107, radius: 5.45, size: [0.13, 0.2], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => away(x, z) > half + 0.22 && away(x, z) < 1.1 && Math.hypot(x - 0.3, z + 2.6) < 2.6 && !onStand(x, z) && !inPark(x, z) && busy.slice(0, 2).every(([a, b, r]) => Math.hypot(x - a, z - b) > r * 0.6) });
        const r = rng(3);
        return group(
          0, 0, 0,
          instanced(new THREE.CylinderGeometry(0.07, 0.11, 1, 6), mat('#4e3b33'), spots.map(([x, y, z, s]) => ({ position: [x, y + s * 0.5, z], scale: [s, s * 1.3, s] }))),
          instanced(clumpGeometry('blossom', 46), leafMat('blossom'), spots.flatMap(([x, y, z, s]) => [[0, 1.5, 0, 0.95], [0.5, 1.3, 0.3, 0.65], [-0.45, 1.35, -0.35, 0.65]].map(([a, b, c, k]) => ({ position: [x + a * s, y + b * s, z + c * s], rotation: [r() * 2, r() * 6, 0], scale: [s * k * 1.15, s * k * 0.85, s * k * 1.15], color: ['#f6c9d6', '#fbdde6', '#f2b6c8'][Math.floor(r() * 3)] })))),
        );
      })(),
      lawn: grass(roundOutline(SEED), { seed: SEED, count: 1700, height: 0.07, heightAt: land, colors: ['#7d9144', '#69813b', '#929c55'], avoid: (x, z) => Math.hypot(x, z) > 5.35 || away(x, z) < half + 0.2 || inPark(x, z) || inPlot(x, z) }),
      flags: flags([...Array.from({ length: 9 }, (_, i) => { const p = t.at(0.0 + i * 0.011, -0.98); return [p.x, land(p.x, p.z), p.z, flagColors[i % 4]]; }), ...[0.1, 0.14, 0.24, 0.51, 0.67, 0.93].map((u, i) => { const p = t.at(u, -0.9); return [p.x, land(p.x, p.z), p.z, flagColors[i % 4]]; })]),
      cars: race(t),
      fans: onlookers(t, [[0.19, -0.45, 24, 0.9], [0.3, -0.42, 26, 0.9], [0.4, -0.38, 20, 0.7], [0.56, 0.36, 18, 0.8], [0.8, -0.34, 24, 1.1], [0.89, -0.32, 16, 0.5]]),
      lamps: lampposts(ring.map((u, i) => { const p = t.at(u, (i % 2 ? 1 : -1) * 0.25); return [p.x, land(p.x, p.z), p.z, 0.3]; }), lamp, { size: 0.8 }),
      complete: group(0, 0, 0, birds(8, [0.5, 3, 0], { color: '#f4f2ec', size: 0.45 }), fireworks([[-1.2, 2.9, -3.6, '#ffd27a'], [0.6, 3.5, -3.9, '#ff8a7a'], [1.8, 3, -3.2, '#9fd0ff']])),
    });
    void map;
  }

  tick(minutes, time, moving) {
    super.tick(minutes, time, moving);
    const night = ambience.night;
    light(lamp, night && minutes >= this.unlockedAt('lamps'), '#ffdf9f', 1);
    light(neon, night, '#ffd6ef', 1.5);
    spin(this.parts.wheel, time);
    const [flying, show] = this.parts.complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
  }
}

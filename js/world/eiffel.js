// エッフェル塔：鉄骨の塔と、セーヌ川、シャン・ド・マルス公園
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh } from './kit.js';
import { clumpGeometry, grass, leafMat, roundOutline } from './nature.js';
import { box, scatter, trees, water } from './monument-kit.js';
import { birds, flock, hull, people, place, unit } from './scenery-kit.js';
import { cone, cottages, lampposts, glow, lattice3, light, oval, pack, ribbon, riverland, slab } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#66823f', '#4b6a33'];
const LEVEL = 0.15;
const iron = new THREE.MeshStandardMaterial({ color: '#9a7553', roughness: 0.62, metalness: 0.25 }); // 夜は金色に光る
const lamp = glow('#e6dfcc', 0.6);
const pane = glow('#46525c', 0.35);
const path = () => mat('#cdbb98', { surface: 'sand' });
const stone = () => mat('#cfc4ae', { surface: 'stone' });

const river = riverland([[-6.6, 3.1], [-3, 3.35], [0, 3.45], [3, 3.3], [6.6, 2.6]], 0.85, { level: LEVEL, high: 0.25, soil: SOIL, seed: 61, color: '#4a6f74' });
const TOWER = [0, -0.35];
const G = 0.25; // 地面の高さ

// ---- 塔 ----
const H = 6.3;
const LEVELS = { first: H * 0.18, second: H * 0.355, top: H * 0.86 };
// 高さ y での、中心から脚の外側と内側までの距離
const outer = (y) => {
  const t = y / H;
  if (t < 0.18) return 1.24 - (t / 0.18) * 0.52;
  if (t < 0.355) return 0.72 - ((t - 0.18) / 0.175) * 0.33;
  return 0.055 + 0.31 * (1 - (t - 0.355) / 0.645) ** 2.15;
};
const legWidth = (y) => 0.5 - (y / LEVELS.second) * 0.24;

function footings() {
  const g = group(TOWER[0], G, TOWER[1]);
  g.add(slab(oval(1.75, 1.75, 64), 0.03, path(), -0.01));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const c = 1.24 - 0.25;
    g.add(box(0.72, 0.13, 0.72, stone(), sx * c, 0, sz * c), box(0.62, 0.08, 0.62, mat('#b9ad95', { surface: 'stone' }), sx * c, 0.12, sz * c));
  }
  return g;
}

// 脚：4本の柱を、交差する鉄骨でつなぐ
function legs(y0, y1, panels, thick) {
  const rods = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const corners = (y) => {
      const [o, w] = [outer(y), legWidth(y)];
      return [[o, o], [o - w, o], [o - w, o - w], [o, o - w]].map(([x, z]) => [x * sx, y, z * sz]);
    };
    for (let k = 0; k < panels; k++) {
      const [ya, yb] = [y0 + ((y1 - y0) * k) / panels, y0 + ((y1 - y0) * (k + 1)) / panels];
      const [a, b] = [corners(ya), corners(yb)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        rods.push([a[i], b[i], thick * 2.1], [a[i], b[j], thick], [a[j], b[i], thick], [b[i], b[j], thick * 1.2]);
        // 面のまんなかを通る細い柱
        const mid = (p, q) => p.map((v, n) => (v + q[n]) / 2);
        rods.push([mid(a[i], a[j]), mid(b[i], b[j]), thick * 0.9]);
      }
    }
  }
  return group(TOWER[0], G, TOWER[1], lattice3(rods, iron));
}
// 1階の下の大きなアーチ
function arches() {
  const g = group(TOWER[0], G, TOWER[1]);
  const rods = [];
  const spring = 0.42;
  for (let s = 0; s < 4; s++) {
    const [c, n] = [Math.cos((s * Math.PI) / 2), Math.sin((s * Math.PI) / 2)];
    const at = (u, r) => {
      const a = u * Math.PI;
      const y = spring + Math.sin(a) * (LEVELS.first - spring - 0.14) * r;
      const x = Math.cos(a) * 0.66 * r;
      const z = outer(y) - 0.02;
      return [x * c + z * n, y, -x * n + z * c];
    };
    const N = 26;
    for (let i = 0; i < N; i++) {
      const [u, v] = [i / N, (i + 1) / N];
      rods.push([at(u, 1), at(v, 1), 0.034], [at(u, 0.86), at(v, 0.86), 0.028], [at(u, 1), at(v, 0.86), 0.014], [at(u, 0.86), at(v, 1), 0.014]);
    }
  }
  g.add(lattice3(rods, iron));
  return g;
}
// 展望台：張り出した床、手すり、飾りの帯
function platform(y, half, thick) {
  const g = group(TOWER[0], G + y, TOWER[1]);
  const inner = half * 0.42;
  const deck = (w, h, dy, material) => g.add(slab([[-w, w], [w, w], [w, -w], [-w, -w]], h, material, dy, [[[-inner, inner], [inner, inner], [inner, -inner], [-inner, -inner]]]));
  deck(half, thick, -thick, iron);
  deck(half + 0.05, 0.03, -0.018, mat('#75563c'));
  deck(half + 0.03, 0.022, -thick - 0.012, mat('#75563c'));
  const posts = [];
  const ribs = [];
  const n = Math.round(half * 34);
  for (let s = 0; s < 4; s++) for (let i = 0; i <= n; i++) {
    const [c, q] = [Math.cos((s * Math.PI) / 2), Math.sin((s * Math.PI) / 2)];
    const u = (i / n - 0.5) * 2 * half;
    const put = (list, away, py, sy) => list.push({ position: [u * c + away * q, py, -u * q + away * c], rotation: [0, (s * Math.PI) / 2, 0], scale: [0.01, sy, 0.01] });
    put(posts, half + 0.035, 0.045, 0.07);
    put(ribs, half + 0.004, -thick / 2, thick);
  }
  g.add(instanced(unit, iron, posts), instanced(unit, mat('#6b4e36'), ribs));
  for (let s = 0; s < 4; s++) {
    const rail = box((half + 0.035) * 2, 0.012, 0.012, iron, 0, 0.078, half + 0.035);
    const side = group();
    side.rotation.y = (s * Math.PI) / 2;
    side.add(rail);
    g.add(side);
  }
  return g;
}
function pavilions(y, half) {
  const g = group(TOWER[0], G + y, TOWER[1]);
  for (let s = 0; s < 4; s++) {
    const side = group();
    side.rotation.y = (s * Math.PI) / 2;
    side.add(box(half * 1.1, 0.12, 0.13, pane, 0, 0.012, half * 0.78), box(half * 1.16, 0.022, 0.18, iron, 0, 0.13, half * 0.78));
    g.add(side);
  }
  return g;
}
// 2階から上の、1本にまとまった塔
function shaft() {
  const rods = [];
  const N = 25;
  const ys = Array.from({ length: N + 1 }, (_, i) => LEVELS.second + (LEVELS.top - LEVELS.second) * (1 - (1 - i / N) ** 1.18));
  const corners = (y) => {
    const o = outer(y);
    return [[o, o], [-o, o], [-o, -o], [o, -o]].map(([x, z]) => [x, y, z]);
  };
  for (let k = 0; k < N; k++) {
    const [a, b] = [corners(ys[k]), corners(ys[k + 1])];
    const t = 0.017 - 0.006 * (k / N);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const part = (p, q, u) => p.map((v, n) => v + (q[n] - v) * u);
      rods.push([a[i], b[i], t * 2.4], [b[i], b[j], t]);
      // 角の柱は2本1組。そのあいだに筋かい
      for (const [u, v] of [[0, 0.36], [0.64, 1]]) rods.push([part(a[i], a[j], u), part(b[i], b[j], v), t], [part(a[i], a[j], v), part(b[i], b[j], u), t]);
      rods.push([part(a[i], a[j], 0.36), part(b[i], b[j], 0.36), t], [part(a[i], a[j], 0.64), part(b[i], b[j], 0.64), t]);
    }
  }
  // エレベーターの通る芯
  return group(TOWER[0], G, TOWER[1], lattice3(rods, iron), box(0.09, LEVELS.top - LEVELS.second, 0.09, mat('#6b4e36'), 0, LEVELS.second, 0));
}
function summit() {
  const g = group(TOWER[0], G + LEVELS.top, TOWER[1]);
  const dark = mat('#75563c');
  g.add(box(0.36, 0.04, 0.36, iron, 0, -0.03, 0), box(0.3, 0.12, 0.3, pane, 0, 0.01, 0), box(0.4, 0.03, 0.4, dark, 0, 0.13, 0), box(0.24, 0.1, 0.24, iron, 0, 0.16, 0), box(0.29, 0.02, 0.29, dark, 0, 0.255, 0));
  g.add(mesh(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron, 0, 0.275, 0), mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.12, 10), dark, 0, 0.4, 0));
  g.add(beam([0, 0.44, 0], [0, 0.98, 0], 0.017, mat('#a7a39a'), 0.007, 8));
  for (const y of [0.55, 0.65, 0.74]) g.add(box(0.075, 0.014, 0.014, dark, 0, y, 0), box(0.014, 0.014, 0.075, dark, 0, y, 0));
  g.add(lattice3([0, 1, 2, 3].map((i) => [[Math.cos(i * 1.571 + 0.785) * 0.21, -0.03, Math.sin(i * 1.571 + 0.785) * 0.21], [Math.cos(i * 1.571 + 0.785) * 0.12, -0.3, Math.sin(i * 1.571 + 0.785) * 0.12], 0.015]), iron));
  return g;
}

// ---- 公園と川岸 ----
function park() {
  const g = group();
  const lawn = mat('#7fa04a', { surface: 'grass' });
  for (const s of [-1, 1]) g.add(ribbon([[s * 0.62, -2.05], [s * 0.62, -5.35]], 0.22, path(), G + 0.02, { curve: false }), ribbon([[s * 1.7, -2.2], [s * 1.7, -5.1]], 0.2, path(), G + 0.018, { curve: false }));
  g.add(ribbon([[-3.6, -2.05], [3.6, -2.05]], 0.26, path(), G + 0.034, { curve: false }), ribbon([[-2.4, -3.8], [2.4, -3.8]], 0.22, path(), G + 0.036, { curve: false }));
  for (const [z, d] of [[-2.95, 1.32], [-4.6, 1.2]]) g.add(box(0.94, 0.045, d, lawn, 0, G - 0.02, z));
  // 両わきの池
  for (const s of [-1, 1]) {
    const [x, z] = [s * 2.35, -1.0];
    g.add(slab(oval(0.52, 0.36, 40, x, z), 0.045, stone(), G - 0.005, [oval(0.46, 0.3, 40, x, z)]), slab(oval(0.47, 0.31, 40, x, z), 0.02, water('#4a7d74'), G, []));
  }
  return g;
}
function quay() {
  const g = group();
  // 岸の石積み
  const wall = (s) => river.path.filter((p) => Math.hypot(p.x, p.z) < 5.5).map((p, i, all) => {
    const q = all[Math.min(all.length - 1, i + 1)];
    const o = all[Math.max(0, i - 1)];
    const len = Math.hypot(q.x - o.x, q.z - o.z);
    return [p.x - ((q.z - o.z) / len) * s, p.z + ((q.x - o.x) / len) * s];
  });
  for (const s of [-0.9, 0.9]) g.add(ribbon(wall(s), 0.09, stone(), 0.34, { curve: false, thick: 0.36 }));
  g.add(ribbon(wall(-1.16).filter(([x]) => Math.abs(x) < 4.95), 0.34, mat('#8d8a84', { surface: 'stone' }), G + 0.03, { curve: false }));
  return g;
}
// イエナ橋：5つのアーチ
function bridge() {
  const g = group(TOWER[0], 0, 3.45);
  const [L, W] = [2.3, 0.62];
  const shape = new THREE.Shape([[-L / 2, 0], [L / 2, 0], [L / 2, 0.31], [-L / 2, 0.31]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (let i = -2; i <= 2; i++) shape.holes.push(new THREE.Shape(Array.from({ length: 13 }, (_, k) => new THREE.Vector2(i * 0.37 + Math.cos((k / 12) * Math.PI) * 0.155, 0.04 + Math.sin((k / 12) * Math.PI) * 0.17))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false });
  geo.translate(0, 0, -W / 2);
  geo.rotateY(Math.PI / 2);
  g.add(mesh(geo, stone(), 0, 0.06, 0), box(W - 0.12, 0.012, L + 0.3, mat('#8d8a84', { surface: 'stone' }), 0, 0.368, 0));
  for (const s of [-1, 1]) {
    g.add(box(0.035, 0.07, L, stone(), s * (W / 2 - 0.02), 0.36, 0));
    for (const e of [-1, 1]) g.add(box(0.13, 0.26, 0.13, stone(), s * (W / 2 + 0.03), 0.2, e * (L / 2 + 0.02)), box(0.17, 0.03, 0.17, mat('#b9ad95', { surface: 'stone' }), s * (W / 2 + 0.03), 0.46, e * (L / 2 + 0.02)));
    // 橋脚の水切り
    for (let i = -1; i <= 2; i++) g.add(place(box(0.1, 0.2, 0.1, stone()), s * (W / 2), 0.03, (i - 0.5) * 0.37, Math.PI / 4));
  }
  return g;
}

const WALLS = ['#e6dac0', '#ddcfb2', '#eae0ca'];
const quarter = (list) => cottages(list.map(([x, z, w, d, h, turn], i) => [x, z, w, d, h, turn, WALLS[i % 3], '#5d6872', G]), { pane, style: 'mansard', dormers: true, trim: '#f0e8d6', floors: 0.2 });
const WEST = [[-3.35, -2.95, 1.0, 0.62, 0.85, Math.PI / 2], [-3.4, -4.05, 1.0, 0.62, 0.95, Math.PI / 2], [-4.35, -2.55, 0.95, 0.6, 0.8, Math.PI / 2], [-4.2, -0.35, 0.9, 0.6, 0.85, 0.25], [-4.35, -1.35, 0.95, 0.55, 0.9, 0.05]];
const EAST = [[3.35, -2.95, 1.0, 0.62, 0.9, Math.PI / 2], [3.3, -4.05, 1.0, 0.62, 0.82, Math.PI / 2], [4.35, -2.45, 0.95, 0.6, 0.88, Math.PI / 2], [4.4, -1.25, 0.95, 0.58, 0.82, -0.05], [4.3, -0.15, 0.9, 0.58, 0.9, -0.2]];

// 回転木馬
function carousel() {
  const g = group(1.95, G, 1.55);
  const gold = mat('#c79a3f', { metalness: 0.6, roughness: 0.4 });
  const turning = group();
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.06, 32), mat('#a33b33'), 0, 0.03, 0));
  turning.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 16), mat('#efe3c8'), 0, 0.23, 0));
  const spots = [];
  for (let i = 0; i < 12; i++) {
    const gore = new THREE.ConeGeometry(0.47, 0.2, 2, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6);
    turning.add(mesh(gore, mat(i % 2 ? '#b8423a' : '#f4ead2', { side: THREE.DoubleSide }), 0, 0.53, 0));
    const a = (i / 12) * Math.PI * 2;
    if (i % 2 === 0) turning.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), gold, Math.cos(a) * 0.32, 0.24, Math.sin(a) * 0.32));
    if (i % 2 === 0) spots.push({ position: [Math.cos(a) * 0.32, 0.17 + (i % 4) * 0.02, Math.sin(a) * 0.32], rotation: [0, -a - Math.PI / 2, 0], scale: [0.07, 0.034, 0.026], color: ['#f3efe6', '#8a5a3a', '#d8c8a8'][(i / 2) % 3] }, { position: [Math.cos(a + 0.2) * 0.32, 0.215 + (i % 4) * 0.02, Math.sin(a + 0.2) * 0.32], rotation: [0, -a - Math.PI / 2, 0.9], scale: [0.036, 0.018, 0.016], color: ['#f3efe6', '#8a5a3a', '#d8c8a8'][(i / 2) % 3] });
  }
  turning.add(instanced(new THREE.SphereGeometry(1, 10, 8), mat('#fefefe'), spots), mesh(new THREE.TorusGeometry(0.46, 0.014, 6, 40).rotateX(Math.PI / 2), lamp, 0, 0.43, 0), place(cone(0.03, 0.12, gold, 0, 8), 0, 0.62, 0));
  mergeStatic(turning);
  g.add(turning);
  g.userData = { turning };
  return g;
}

function boats() {
  const g = group();
  for (const [x, dir, color] of [[-3, 1, '#f1eee6'], [2, -1, '#e9e4d6']]) {
    const b = group();
    b.add(hull(1.15, 0.3, 0.11, mat(color)), box(0.74, 0.1, 0.22, mat('#8fb1ba', { roughness: 0.15, metalness: 0.2 }), -0.04, 0.09, 0), box(0.78, 0.016, 0.25, lamp, -0.04, 0.19, 0));
    b.userData = { x, dir };
    mergeStatic(b);
    g.add(b);
  }
  return g;
}

function flowers() {
  const beds = [];
  const colors = ['#d8476a', '#f0c84e', '#f6f0e6', '#8a5fb8', '#e2683c'];
  for (const s of [-1, 1]) for (const [x, z] of [[1.15, -2.5], [1.15, -3.2], [1.15, -4.3], [1.15, -4.9]]) for (let i = 0; i < 20; i++) beds.push({ position: [s * x + ((i % 5) - 2) * 0.1, G + 0.05, z + (Math.floor(i / 5) - 1.5) * 0.12], scale: 0.065, rotation: [i, i * 2, 0], color: colors[(i + Math.round(z * 2) + 20) % 5] });
  const g = group(0, 0, 0, instanced(clumpGeometry('blossom', 30), leafMat('blossom'), beds));
  g.add(people([[0.2, G + 0.03, 1.6, '#c8452e'], [-0.25, G + 0.03, 1.5, '#3f6f9a'], [0.62, G + 0.04, -2.6, '#e0b04a'], [-0.62, G + 0.04, -3.3, '#7d4a7a'], [-0.6, G + 0.04, -4.2, '#4f7a4a'], [1.35, G + 0.03, 1.5, '#e8e2d2'], [1.4, G + 0.03, 1.75, '#3f5f8a'], [0.1, 0.38, 3.1, '#e8e2d2'], [-0.12, 0.38, 3.6, '#c8452e'], [0.3, G + 0.03, 0.4, '#3f6f9a'], [-0.35, G + 0.03, -0.9, '#e0b04a']], { s: 0.85 }));
  return g;
}

export default class EiffelTower extends StagedWorld {
  static staticParts = ['island', 'quay', 'footings', 'firstFloor', 'secondFloor', 'summit', 'park', 'bridge', 'west', 'east'];
  constructor(scene) {
    const built = [...WEST, ...EAST];
    const free = (x, z, gap = 0) => river.bank(x, z) > 0.55 + gap && Math.hypot(x, z - TOWER[1]) > 1.95 + gap && !(z < -1.8 && Math.abs(x) < 1.95 + gap) && Math.hypot(Math.abs(x) - 2.35, z + 1) > 0.62 + gap && Math.hypot(x - 1.95, z - 1.55) > 0.6 && !built.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 0.72 + gap) && !(Math.abs(x) < 0.45 && z > 0) && !(z < -1.8 && z > -2.3 && Math.abs(x) < 3.7);
    const rows = [];
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) if (Math.abs(i * 0.36 - 1.45) > 0.2) rows.push([s * 1.98, G - 0.02, -2.35 - i * 0.36, 0.3], [s * 1.42, G - 0.02, -2.35 - i * 0.36, 0.28]);
    super(scene, getWorld('eiffel').stages, {
      island: islandBase({ seed: 61, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8a8376' }),
      ground: river.ground(),
      river: river.flow(),
      lawn: grass(roundOutline(61), { seed: 61, count: 2000, height: 0.09, y: G - 0.02, avoid: (x, z) => !free(x, z) }),
      quay: quay(),
      footings: footings(),
      park: park(),
      legs: legs(0.15, LEVELS.first - 0.14, 7, 0.02),
      bridge: bridge(),
      firstFloor: pack(group(0, 0, 0, platform(LEVELS.first, 0.86, 0.15), pavilions(LEVELS.first, 0.86), arches())),
      west: quarter(WEST),
      upperLegs: legs(LEVELS.first, LEVELS.second - 0.08, 7, 0.016),
      trees: trees([...rows, ...scatter(34, { seed: 62, radius: 5.5, size: [0.26, 0.38], y: () => G - 0.03, ok: (x, z) => free(x, z, 0.12) })], { seed: 63, colors: ['#5f8238', '#4f7230', '#6f9140'] }),
      secondFloor: pack(group(0, 0, 0, platform(LEVELS.second, 0.5, 0.11), pavilions(LEVELS.second, 0.5))),
      east: quarter(EAST),
      shaft: shaft(),
      carousel: carousel(),
      boats: boats(),
      flowers: flowers(),
      summit: summit(),
      lamps: lampposts([...[-4, -3.2, -2.4, -1.6, -0.8, 0.8, 1.6, 2.4, 3.2, 4].map((x) => [x, G + 0.02, 2.02 + (Math.abs(x) > 3 ? -0.12 : 0.05)]), ...[-1, 1].flatMap((s) => [-2.5, -3.4, -4.3, -5.1].map((z) => [s * 0.8, G + 0.02, z])), ...[-1, 1].flatMap((s) => [-0.8, 0, 0.8].map((z) => [s * 0.29, 0.42, 3.45 + z, 0.24]))], lamp),
      complete: group(0, 0, 0, birds(9, [0, 4.2, -0.4]), searchlight(), sparkles()),
    });
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1);
    light(pane, lit);
    iron.emissive.set(night ? '#ff9a2e' : '#000000');
    iron.emissiveIntensity = 0.7;
    this.parts.carousel.userData.turning.rotation.y = time * 0.35;
    for (const b of this.parts.boats.children) {
      const t = (((b.userData.x + b.userData.dir * time * 0.16 + 4.6) % 9.2) + 9.2) % 9.2;
      const k = Math.min(89, Math.max(0, ((t + 1.95) / 13.1) * 90));
      const i = Math.floor(k);
      const [p, q] = [river.path[i], river.path[i + 1]];
      const s = b.userData.dir * 0.36;
      const edge = Math.min(1, Math.min(t, 9.2 - t) * 2.2); // 島の端では小さくなって消える
      b.scale.setScalar(Math.max(0.001, edge));
      b.position.set(p.x + (q.x - p.x) * (k - i), LEVEL - 0.03 + Math.sin(time * 1.3 + s) * 0.005, p.z + (q.z - p.z) * (k - i) + s);
      b.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x) + (b.userData.dir < 0 ? Math.PI : 0);
    }
    const [gulls, ray, glitter] = this.parts.complete.children;
    flock(gulls, time);
    ray.visible = night;
    ray.rotation.y = time * 0.35;
    glitter.visible = night;
    glitter.children.forEach((p, i) => { p.material.opacity = Math.max(0, Math.sin(time * 5 + i * 2.1)) ** 2; });
  }
}

// 夜：頂からのびる光と、塔のきらめき
function searchlight() {
  const g = group(TOWER[0], G + LEVELS.top + 0.4, TOWER[1]);
  for (const s of [0, 1]) {
    const geo = new THREE.CylinderGeometry(0.26, 0.015, 7, 14, 1, true);
    geo.translate(0, 3.5, 0);
    geo.rotateZ(Math.PI / 2 - 0.06);
    geo.rotateY(s * Math.PI);
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  }
  return g;
}
function sparkles() {
  const g = group(TOWER[0], G, TOWER[1]);
  for (let k = 0; k < 3; k++) {
    const pos = [];
    for (let i = 0; i < 90; i++) {
      const y = ((i * 0.618 + k * 0.21) % 1) ** 1.3 * LEVELS.top;
      const o = outer(y) + 0.02;
      const side = (i * 7 + k) % 4;
      const w = y < LEVELS.second ? legWidth(y) : o * 2;
      const u = (o - ((i * 0.37) % 1) * w) * (i % 2 ? 1 : -1);
      pos.push(...[[u, y, o], [o, y, u], [u, y, -o], [-o, y, u]][side]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff6dc', size: 0.075, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
  }
  return g;
}

// マチュ・ピチュ：雲の上の尾根に築かれた、インカの空中都市
import { THREE, StagedWorld, ambience, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, noise3, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, v2, water } from './monument-kit.js';
import { birds, drift, flock, mist, people, place, unit } from './scenery-kit.js';
import { glow, light, pack, ribbon, windows } from './europe-kit.js';
import { canopy, carriage, course, flag, follow, llama, railway, relief, terrace, wave } from './america-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#6c8440', '#4f6a33'];
const SEED = 161;
const lamp = glow('#e6d8b8');
const pane = glow('#3d4750', 0.3);
const granite = () => mat('#b3ac9c', { surface: 'stone' });
const granite2 = () => mat('#968f80', { surface: 'stone' });
const dark = () => mat('#3b372f');
const straw = () => mat('#a68f5c', { surface: 'thatch' });

// ---- 尾根の座標 ----（u：手前へ、v：右へ）
const K = Math.SQRT1_2;
const at = (u, v) => [(u + v) * K, (u - v) * K];
const toUV = (x, z) => [(x + z) * K, (x - z) * K];
const TURN = Math.PI / 4; // +z が手前を向く
const CITY = 1.78; // 街の高さ

// ---- 地形 ----
const PEAKS = [[-3.25, -0.35, 4.75, 1.62], [-2.55, -2.0, 2.75, 1.15]]; // ワイナピチュと、となりの小さな峰 [u, v, 高さ, 半径]
const { path: RIVER, away: toRiver } = course([[-6.8, -1.9], [-5.5, -0.5], [-4.6, 1.1], [-3.4, 2.95], [-1.3, 4.2], [1.1, 4.35], [3.2, 3.45], [4.5, 1.7], [5.6, 0.3], [6.8, -0.9]], 100);
const RAIL = [[5.25, 1.55], [4.3, 3.2], [3.0, 4.42], [1.3, 5.22]];
const { away: toRail } = course(RAIL, 50);
// 尾根からの離れ方
const spread = (u, v) => {
  const n = fbm3(u * 0.55 + 4, 2, v * 0.55, 3) * 0.5;
  const du = Math.max(0, u - 0.95, -u - 2.6);
  const dv = Math.max(0, Math.abs(v + 0.05) - 1.02 + Math.max(0, -u - 1.2) * 0.32);
  return Math.hypot(du, dv) + n * smooth(0, 0.6, Math.hypot(du, dv));
};
const terraced = (u, v) => smooth(0.45, 0.95, u) * smooth(2.5, 2.1, Math.abs(v - 0.2)) + smooth(-1.7, -1.3, u) * smooth(0.98, 1.05, v) * smooth(2.2, 1.9, v);
const slope = (u, v) => {
  const d = spread(u, v);
  const fall = Math.max(0, u) > 0.95 ? 2.75 : 1.9;
  return 0.3 + (CITY - 0.3) * (1 - smooth(0, 1, Math.min(1, d / fall)) * 0.35 - Math.min(1, d / fall) * 0.65);
};
const land = (x, z) => {
  const [u, v] = toUV(x, z);
  let y = slope(u, v);
  const steps = Math.min(1, terraced(u, v)) * smooth(0.42, 0.55, y);
  y = y * (1 - steps) + terrace(y, 0.145, 0.86) * steps + fbm3(x * 1.4, 6, z * 1.4, 3) * 0.3 * (1 - steps) * smooth(0.05, 0.6, spread(u, v));
  // 街の中の高低：左の神殿の丘
  y += 0.34 * smooth(0.6, 0.22, Math.hypot((u + 1.15) * 0.85, v + 0.98));
  for (const [pu, pv, h, r] of PEAKS) {
    const [du, dv] = [u - pu, v - pv];
    const a = Math.atan2(dv, du);
    const d = Math.hypot(du, dv) / (r * (1 + fbm3(Math.cos(a) * 1.7 + pu, 3, Math.sin(a) * 1.7, 3) * 0.7));
    if (d > 1.25) continue;
    const spur = 1 - Math.abs(fbm3(Math.cos(a) * 2.4 + pu, d * 1.4, Math.sin(a) * 2.4, 3)) * 1.7;
    const p = h * (1 - Math.min(1.25, d) ** 1.18 * 0.86) + (spur - 0.4) * 0.6 * smooth(0, 0.4, d) + fbm3(x * 2.4, 1, z * 2.4, 3) * 0.35 * smooth(0.02, 0.2, d);
    y = Math.max(y, p);
  }
  const bank = Math.min(toRiver(x, z), toRail(x, z) + 0.12);
  y = 0.26 + (y - 0.26) * smooth(0.34, 0.95, bank);
  y -= smooth(0.3, 0.16, toRiver(x, z)) * 0.24;
  return 0.1 + (y - 0.1) * smooth(6.1, 5.0, Math.hypot(x, z));
};
const ground = () => {
  const [lush, deep, lawn, wall, rock, stain, bed] = ['#5b7a38', '#3f5f2c', '#86a04e', '#8c8675', '#8d897e', '#5f5d54', '#6f7360'].map((c) => new THREE.Color(c));
  return relief(land, (c, x, y, z, ny) => {
    const [u, v] = toUV(x, z);
    const patch = fbm3(x * 1.6, y, z * 1.6, 3);
    c.copy(lush).lerp(deep, smooth(-0.2, 0.25, patch));
    const steps = Math.min(1, terraced(u, v)) * smooth(0.4, 0.5, y) * smooth(1.95, 1.85, y);
    const flat = Math.max(steps, smooth(0.12, 0, spread(u, v)) * smooth(-2.5, -2.1, u));
    c.lerp(lawn, flat * 0.85).lerp(wall, steps * smooth(0.88, 0.66, ny));
    const high = smooth(1.9, 2.5, y);
    const cliff = smooth(0.62 - high * 0.24, 0.42 - high * 0.3, ny + patch * (0.35 + high * 0.5)) * (1 - steps);
    c.lerp(rock, cliff).lerp(stain, cliff * smooth(0.0, 0.35, noise3(x * 5, y * 0.8, z * 5)) * 0.7);
    c.lerp(bed, smooth(0.24, 0.12, y) * smooth(0.5, 0.3, toRiver(x, z)));
  }, { seed: SEED, n: 190, surface: 'soil', base: SOIL });
};
const river = () => {
  const m = ribbon(RIVER, 0.46, water('#6f8f86'), 0.17, { curve: false, thick: 0.02 });
  const pos = m.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = Math.min(1, 5.9 / Math.hypot(pos.getX(i), pos.getZ(i)));
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
  }
  m.castShadow = false;
  return m;
};
function rapids() {
  const r = rng(12);
  const list = [];
  const white = [];
  for (let i = 0; i < 130; i++) {
    const [x, z] = RIVER[6 + Math.floor(r() * 88)];
    const a = r() * 6.3;
    const s = 0.03 + r() ** 2 * 0.09;
    const [px, pz] = [x + Math.cos(a) * (0.08 + r() * 0.2), z + Math.sin(a) * (0.08 + r() * 0.2)];
    list.push({ position: [px, 0.16, pz], rotation: [r() * 6, r() * 6, 0], scale: s, color: ['#a39d90', '#8a857a', '#bab4a6'][i % 3] });
    white.push({ position: [px + 0.03, 0.176, pz + 0.02], rotation: [0, r() * 6, 0], scale: [s * 1.3, 0.006, s * 0.6] });
  }
  const foam = instanced(new THREE.SphereGeometry(1, 8, 5), mat('#f4f6f2', { transparent: true, opacity: 0.55, depthWrite: false }), white);
  foam.castShadow = false;
  return group(0, 0, 0, instanced(rockGeometry(46, 2), rockMat(), list), foam);
}

// ---- 石の家 ----
const gableShape = (() => {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-0.5, 0), v2(0.5, 0), v2(0.06, 1), v2(-0.06, 1)]), { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  return geo;
})();
const thatch = (() => {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-0.6, -0.08), v2(-0.5, -0.08), v2(0, 0.88), v2(0.5, -0.08), v2(0.6, -0.08), v2(0, 1.1)]), { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  return geo;
})();
// list：[u, v, 横, 奥行き, 向き, 屋根があるか]。棟は横（local x）の向き。まとめて描く
function houses(list, seed = 1) {
  const r = rng(seed);
  const [walls, gables, doors, roofs] = [[], [], [], []];
  const tints = ['#ffffff', '#ece5d6', '#d8d0c0', '#c9c2b2'];
  for (const [u, v, w, d, turn = 0, roof] of list) {
    const [x, z] = at(u, v);
    const y = land(x, z) - 0.05;
    const a = TURN + turn;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const h = 0.145 + r() * 0.025;
    const color = tints[Math.floor(r() * 4)];
    const spot = (lx, ly, lz, sx, sy, sz, more = 0) => ({ position: [x + lx * c + lz * s, y + ly, z - lx * s + lz * c], rotation: [0, a + more, 0], scale: [sx, sy, sz], color });
    const t = 0.036;
    for (const k of [-1, 1]) {
      const low = roof ? 1 : 0.72 + r() * 0.28; // 崩れて低くなった壁
      walls.push(spot(0, (h * low) / 2, k * (d / 2 - t / 2), w, h * low, t), spot(k * (w / 2 - t / 2), h / 2, 0, t, h, d));
      gables.push(spot(k * (w / 2 - t / 2), h, 0, d, d * 0.44, t, Math.PI / 2));
      if (k > 0) for (const q of w > 0.3 ? [-0.25, 0.25] : [0]) doors.push(spot(q * w, 0.068, d / 2, 0.042, 0.095, 0.008));
      doors.push(spot(k * (w / 2), h * 0.72, 0, 0.008, 0.036, 0.03));
    }
    if (roof) roofs.push({ ...spot(0, h, 0, d, d * 0.62, w + 0.05, Math.PI / 2), color: ['#ffffff', '#e8dcc0'][Math.floor(r() * 2)] });
  }
  const g = group(0, 0, 0, instanced(unit, granite(), walls), instanced(gableShape, granite(), gables), instanced(unit, dark(), doors));
  if (roofs.length) g.add(instanced(thatch, straw(), roofs));
  return g;
}
// 右の住まいの区画
const EAST = [];
for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) if (!(i === 2 && j === 1) && !(i === 0 && j === 2)) EAST.push([-1.98 + i * 0.52 + (j % 2) * 0.06, 0.42 + j * 0.29, 0.24, 0.17, 0, false]);
// 左の、王と神官の区画
const WEST = [[0.6, -0.42, 0.26, 0.17, 0, false], [0.55, -0.74, 0.24, 0.17, 0, false], [0.12, -0.4, 0.25, 0.17, 0, false], [0.05, -0.72, 0.24, 0.17, 0.05, false], [-0.38, -0.42, 0.25, 0.17, 0, false], [-0.05, -1.03, 0.22, 0.16, 0, false], [-0.85, -0.42, 0.24, 0.17, 0, false]];
const STORE = [[0.72, 0.52, 0.34, 0.21, 0, true], [0.72, 0.9, 0.28, 0.21, 0, true], [1.2, -0.95, 0.34, 0.22, 0.1, true]];
// 農地の段にたつ番小屋
const GUARD = [[1.62, -1.42, 0.34, 0.2, 0.25, true], [2.35, 1.35, 0.26, 0.17, -0.1, true], [2.75, -0.35, 0.26, 0.17, 0, true]];

// 太陽の神殿：丸く曲がった、みごとな石積み
const SUN = [0.42, -1.12];
function sunTemple() {
  const [x, z] = at(...SUN);
  const g = place(group(), x, land(x, z) - 0.04, z, TURN);
  const list = [];
  const r = rng(5);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 22; i++) {
    const a = -0.5 + ((i + (j % 2) * 0.5) / 22) * 4.2;
    list.push({ position: [Math.cos(a) * (0.23 - j * 0.003), 0.17 + j * 0.036, Math.sin(a) * (0.23 - j * 0.003)], rotation: [0, -a, 0], scale: [0.045, 0.034, 0.05], color: ['#ffffff', '#efe8da', '#dcd4c4'][Math.floor(r() * 3)] });
  }
  g.add(instanced(unit, granite(), list), mesh(rockGeometry(47, 2), rockMat(), 0.02, 0.05, 0));
  g.children.at(-1).scale.set(0.27, 0.16, 0.25);
  g.add(box(0.05, 0.075, 0.03, dark(), 0.0, 0.3, 0.222), box(0.03, 0.075, 0.05, dark(), 0.222, 0.3, 0.0), box(0.34, 0.3, 0.036, granite(), -0.1, 0.14, -0.2));
  return g;
}
// インティワタナ：太陽をつなぎとめる石
function sunStone() {
  const [x, z] = at(-1.15, -0.98);
  const g = place(group(), x, land(x, z) - 0.02, z, TURN + 0.2);
  for (const [w, h, d, y] of [[0.42, 0.06, 0.36, 0], [0.3, 0.06, 0.25, 0.06], [0.2, 0.05, 0.16, 0.12]]) g.add(box(w, h, d, granite(), 0, y, 0));
  const post = mesh(new THREE.CylinderGeometry(0.026, 0.042, 0.17, 4).rotateY(Math.PI / 4), granite2(), 0.02, 0.25, 0);
  post.rotation.z = 0.06;
  g.add(post);
  // 丘をのぼる石段
  for (let i = 0; i < 9; i++) {
    const [sx, sz] = at(-0.52 - i * 0.052, -0.98);
    const m = box(0.2, 0.05, 0.06, granite2(), 0, 0, 0);
    const p = new THREE.Vector3(sx - x, land(sx, sz) - land(x, z) + 0.01, sz - z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -(TURN + 0.2));
    m.position.copy(p);
    g.add(m);
  }
  return g;
}
// 3つの窓の神殿と、大きな石の神殿
function mainTemples() {
  const [x, z] = at(-1.72, -0.62);
  const g = place(group(), x, land(x, z) - 0.03, z, TURN);
  const wall = (lx, lz, w, turn, holes) => {
    const p = place(group(), lx, 0, lz, turn);
    const r = rng(8);
    const list = [];
    for (let j = 0; j < 4; j++) {
      let u = -w / 2;
      while (u < w / 2 - 0.02) {
        const s = Math.min(w / 2 - u, 0.07 + r() * 0.07);
        const mid = u + s / 2;
        if (!(holes && (j === 1 || j === 2) && holes.some((h) => Math.abs(h - mid) < 0.05))) list.push({ position: [mid, 0.036 + j * 0.068, 0], scale: [s - 0.004, 0.064, 0.055], color: ['#ffffff', '#efe8da', '#dcd4c4'][Math.floor(r() * 3)] });
        u += s;
      }
    }
    p.add(instanced(unit, granite(), list));
    if (holes) for (const h of holes) p.add(box(0.062, 0.12, 0.02, dark(), h, 0.075, -0.012));
    g.add(p);
  };
  wall(0, -0.24, 0.62, 0);
  wall(-0.3, -0.02, 0.44, Math.PI / 2);
  wall(0.3, -0.02, 0.44, Math.PI / 2, [-0.13, 0, 0.13]);
  g.add(box(0.3, 0.07, 0.1, granite2(), 0, 0, -0.12));
  return g;
}
// 段々畑をまっすぐ下りる石段と、水汲み場の並ぶ水路
function stairway() {
  const steps = [];
  for (const [v, u0, u1, wide] of [[0.12, 0.6, 3.5, 0.2], [-0.62, 0.72, 1.35, 0.14]]) for (let u = u0; u < u1; u += 0.045) {
    const [x, z] = at(u, v);
    const y = Math.max(land(x, z), land(...at(u + 0.04, v)) + 0.018);
    steps.push({ position: [x, y - 0.02, z], rotation: [0, TURN, 0], scale: [wide, 0.075, 0.05], color: steps.length % 2 ? '#ffffff' : '#ddd5c6' });
  }
  return instanced(unit, granite(), steps);
}
function fountains() {
  const g = group();
  const flowing = mat('#a9d0d6', { roughness: 0.1, metalness: 0.2 });
  for (let i = 0; i < 6; i++) {
    const [x, z] = at(0.86 + i * 0.19, -0.28);
    const y = land(x, z);
    g.add(place(group(0, 0, 0, box(0.15, 0.09, 0.028, granite(), 0, 0, -0.055), box(0.028, 0.06, 0.12, granite2(), -0.07, 0, 0), box(0.028, 0.06, 0.12, granite2(), 0.07, 0, 0), box(0.11, 0.012, 0.1, flowing, 0, 0.012, 0), box(0.016, 0.07, 0.008, flowing, 0, 0.018, -0.038)), x, y - 0.012, z, TURN));
  }
  return g;
}
// 太陽の門：尾根の先の、石の門
const GATE = [0.1, 2.85];
function sunGate() {
  const [x, z] = at(...GATE);
  const g = place(group(), x, land(x, z) - 0.04, z, TURN - 0.7);
  for (const s of [-0.24, -0.08, 0.08, 0.24]) g.add(box(0.07, 0.34, 0.1, granite(), s, 0, 0));
  g.add(box(0.56, 0.05, 0.12, granite2(), 0, 0.33, 0), box(0.8, 0.12, 0.22, granite2(), 0, -0.04, 0));
  return g;
}

// ---- 谷の鉄道 ----
const RAILS = railway(RAIL.map(([x, z]) => {
  const k = Math.min(1, 5.55 / Math.hypot(x, z));
  return [x * k, 0.27, z * k];
}));
const STATION = [3.28, 3.93];
function station() {
  const g = place(group(), STATION[0], 0.25, STATION[1], Math.atan2(1.22, 1.3));
  g.add(box(0.8, 0.045, 0.22, mat('#b0a794', { surface: 'stone' })), box(0.42, 0.17, 0.14, mat('#e2d6bd'), 0, 0.045, 0.02));
  const roof = mesh(thatch, mat('#8c4a38', { surface: 'thatch' }), 0, 0.215, 0.02);
  roof.scale.set(0.2, 0.12, 0.52);
  roof.rotation.y = Math.PI / 2;
  g.add(roof, windows([-0.13, 0, 0.13].flatMap((x) => [[x, 0.09, 0.091, 0, 0.05, 0.07], [x, 0.09, -0.051, Math.PI, 0.05, 0.07]]), { pane, frame: mat('#7a5a40'), kind: 'square', deep: 0.012 }));
  return g;
}

// ---- 花とケチュアの旗 ----
const rainbow = (u, v) => ['#c8443a', '#e08a3c', '#e6c84a', '#6fa65a', '#7fc3cf', '#3f6aa8', '#7b4f94'][Math.min(6, Math.floor(v * 7))];

const LLAMAS = [[1.35, 0.62, 0.4, false], [1.62, 1.0, 2.4, true], [2.05, 0.55, -0.6, false], [-0.35, 0.02, 1.0, true], [-1.0, -0.05, 2.8, false], [2.3, -0.7, 0.2, true], [1.5, -0.35, -2.2, false], [0.1, 0.08, -0.9, false]];
const HERDS = ['#efe6d4', '#b98f62', '#f3eee2', '#8a6549', '#e2d3b8', '#d2b48c', '#efe6d4', '#a37b56'];

export default class MachuPicchu extends StagedWorld {
  static staticParts = ['island', 'sunTemple', 'sunStone', 'mainTemples', 'fountains', 'sunGate', 'station'];
  constructor(scene) {
    const city = (u, v) => u > -2.45 && u < 1.0 && Math.abs(v) < 1.3;
    const wild = (x, z) => {
      const [u, v] = toUV(x, z);
      if (city(u, v) || terraced(u, v) > 0.06 && land(x, z) > 0.45) return false;
      if (toRiver(x, z) < 0.34 || toRail(x, z) < 0.25 || Math.hypot(x - STATION[0], z - STATION[1]) < 0.5) return false;
      if (Math.hypot(u - GATE[0], v - GATE[1]) < 0.4) return false;
      const steep = Math.hypot(land(x + 0.08, z) - land(x - 0.08, z), land(x, z + 0.08) - land(x, z - 0.08)) / 0.16;
      return steep < 2.1 && Math.hypot(x, z) < 5.7;
    };
    const lawn = (x, z) => {
      const [u, v] = toUV(x, z);
      return (Math.abs(v) < 0.24 && u > -2.0 && u < 0.6) || (terraced(u, v) > 0.6 && land(x, z) > 0.45);
    };
    const flowers = scatter(150, { seed: 166, radius: 4.6, size: [0.03, 0.05], y: (x, z) => land(x, z) + 0.02, ok: (x, z) => terraced(...toUV(x, z)) > 0.6 && land(x, z) > 0.5 });
    const cars = [0, 1, 2].map(() => carriage('#27518a', pane, { len: 0.42, roof: '#e6ddc6', stripe: '#d9b04a' }));
    const [px, pz] = at(0.95, 0.42);
    const pole = group(px, land(px, pz), pz, mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.6, 7), mat('#d9d2c2'), 0, 0.3, 0));
    const banner = flag(0.24, 0.16, rainbow, [18, 14]);
    banner.position.set(0.005, 0.51, 0);
    pole.add(banner);
    super(scene, getWorld('machupicchu').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#837e74' }),
      ground: ground(),
      river: river(),
      jungle: canopy([...scatter(420, { seed: 162, radius: 5.65, size: [0.2, 0.42], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => land(x, z) < 1.9 && wild(x, z) }), ...scatter(150, { seed: 167, radius: 4.6, size: [0.06, 0.13], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => land(x, z) > 1.95 && !city(...toUV(x, z)) })], { seed: 163, leaves: 54, colors: ['#3f6a2c', '#4d7a33', '#355c28', '#5b8839', '#2f5226', '#6b8f3e'] }),
      rapids: rapids(),
      terraces: grass(roundOutline(SEED), { seed: 164, count: 1500, height: 0.055, colors: ['#9ab058', '#86a04e', '#a9b865', '#758f42'], heightAt: (x, z) => land(x, z) - 0.008, avoid: (x, z) => !lawn(x, z) }),
      stairway: stairway(),
      east: houses(EAST, 3),
      west: houses(WEST, 4),
      sunTemple: sunTemple(),
      fountains: fountains(),
      mainTemples: mainTemples(),
      sunStone: sunStone(),
      storehouses: houses(STORE, 5),
      guardhouse: houses(GUARD, 6),
      sunGate: sunGate(),
      flowers: instanced(clumpGeometry('blossom', 14), leafMat('blossom'), flowers.map(([x, y, z, s], i) => ({ position: [x, y, z], rotation: [0, i, 0], scale: s, color: ['#e0a53a', '#c25f8a', '#f1e6c0', '#d9602f', '#8a5fb0'][i % 5] }))),
      railway: RAILS.track,
      station: station(),
      train: group(0, 0, 0, ...cars),
      llamas: group(0, 0, 0, ...LLAMAS.map(([u, v, turn, low], i) => {
        const [x, z] = at(u, v);
        return place(llama(0.72, HERDS[i], { low }), x, land(x, z) - 0.004, z, turn);
      })),
      flag: pole,
      condors: birds(4, [0.4, 3.6, 0.2], { color: '#2a2522', size: 1.05 }),
      visitors: people([[0.35, 0.02, '#c9584a'], [0.5, -0.12, '#3f6a8a'], [-0.7, 0.1, '#d9a441'], [-1.4, 0.05, '#ece4d3'], [1.3, 0.12, '#c9584a'], [1.75, 0.13, '#4f7a5a'], [1.42, -1.15, '#d9a441'], [1.5, -1.05, '#7b5a8c'], [0.9, 0.05, '#ece4d3'], [-0.98, -0.72, '#3f6a8a']].map(([u, v, c]) => { const [x, z] = at(u, v); return [x, land(x, z) + 0.01, z, c]; }), { s: 0.85, hats: true }),
      clouds: mist([[...at(-1.6, 1.9), 1.2, 1.1], [...at(-2.6, 1.2), 1.5, 1.1], [...at(-2.9, -2.6), 1.3, 1.2], [...at(0.6, -2.7), 1.0, 1.3], [...at(0.9, 3.0), 0.8, 1.2], [...at(-3.9, 0.6), 1.9, 1.2], [...at(2.9, -2.4), 0.75, 1.1], [...at(-0.6, -2.4), 1.25, 0.9]].map(([x, z, y, s]) => [x, y, z, s]), { opacity: 0.05 }),
      complete: (() => {
        const r = rng(19);
        const lights = [];
        for (let i = 0; i < 4000 && lights.length < 230; i++) {
          const [u, v] = [-2.1 + r() * 5.0, -1.9 + r() * 3.9];
          const [x, z] = at(u, v);
          if ((!city(u, v) && terraced(u, v) < 0.6) || land(x, z) < 0.5) continue;
          lights.push({ position: [x, land(x, z) + 0.02, z], scale: [0.013, 0.02, 0.013] });
        }
        return instanced(new THREE.SphereGeometry(1, 7, 5), lamp, lights);
      })(),
    });
    for (const car of cars) mergeStatic(car);
    for (const l of this.parts.llamas.children) mergeStatic(l);
    pack(this.parts.fountains);
    this.banner = banner;
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    light(lamp, night, '#ffbf5e', 1.9);
    light(pane, night, '#ffcf80', 1);
    // 山が大地からせり上がる
    this.parts.ground.scale.y = 0.1 + 0.9 * growth(minutes, 5, 200);
    const { train } = this.parts;
    const L = RAILS.curve.getLength();
    const t = 0.24 + 0.72 * (0.5 - 0.5 * Math.cos(time * 0.07 + 1.9));
    train.children.forEach((car, i) => {
      follow(car, RAILS.curve, t - (i * 0.445) / L);
      car.position.y += 0.026;
    });
    this.parts.llamas.children.forEach((l, i) => { l.rotation.z = Math.sin(time * 0.6 + i * 2) * 0.02; });
    wave(this.banner, time);
    flock(this.parts.condors, time * 0.5);
    drift(this.parts.clouds, time);
  }
}

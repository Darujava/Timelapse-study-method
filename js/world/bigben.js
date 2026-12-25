// ビッグ・ベン：時計塔とウェストミンスター宮殿、テムズ川にかかる橋
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh } from './kit.js';
import { grass, roundOutline } from './nature.js';
import { box, merlons, ring, scatter, trees, v2 } from './monument-kit.js';
import { birds, drift, flock, hull, mist, people, place, unit } from './scenery-kit.js';
import { cone, gable, glow, hip, lampposts, light, pack, prism, ribbon, riverland, slab, wallRow, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#5f7f3d', '#476731'];
const G = 0.25;
const LEVEL = 0.15;
const lamp = glow('#e9e2cf', 0.6);
const pane = glow('#4c4a44', 0.4);
const dial = glow('#f4efe0'); // 文字盤
const stone = () => mat('#cfb584', { surface: 'stone' });
const pale = () => mat('#dcc79c', { surface: 'stone' });
const shade = () => mat('#ab9164', { surface: 'stone' });
const slate = () => mat('#59605f', { surface: 'stone' });
const gold = () => mat('#cda243', { metalness: 0.65, roughness: 0.36 });
const asphalt = () => mat('#62645f', { surface: 'stone' });

const spike = new THREE.ConeGeometry(1, 1, 4);

const river = riverland([[-6.6, 3.5], [-3, 3.62], [0, 3.6], [3, 3.45], [6.6, 2.9]], 0.98, { level: LEVEL, high: 0.25, soil: SOIL, seed: 71, color: '#5b7270' });
const TOWER = [2.0, 0.85];
const ROAD = 3.05;

// ---- ゴシックの棟 ----
// たての細い柱が並び、その上に小さな尖塔が立つ建物。c：中心、w：横、d：奥行き、h：高さ
function gothic({ x, z, w, d, h, y = G, turn = 0, floors = 3, step = 0.2, roof = 0.24, peak = 1 }) {
  const g = group();
  const block = place(group(), x, y, z, turn);
  block.add(box(w, h, d, stone()), box(w + 0.07, 0.09, d + 0.07, shade()));
  for (let k = 1; k <= floors; k++) block.add(box(w + 0.03, 0.022, d + 0.03, pale(), 0, (h * k) / floors - 0.034, 0));
  if (roof) block.add(place(hip(w - 0.14, d - 0.14, roof, slate(), d * 0.32, 0), 0, h - 0.005, 0));
  g.add(block);
  const glass = [];
  for (let k = 0; k < floors; k++) glass.push(...wallRow({ x, y: y + (h * (k + 0.2)) / floors + 0.012, z, w, d, turn }, { step, width: step * 0.44, height: (h / floors) * 0.62, margin: step * 0.3 }));
  g.add(windows(glass, { pane, frame: pale(), deep: 0.018 }));
  // 柱と小尖塔
  const ribs = [];
  const tips = [];
  const caps = [];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (let side = 0; side < 4; side++) {
    const [run, away] = side % 2 ? [d, w] : [w, d];
    const n = Math.max(1, Math.floor((run - step * 0.6) / step));
    const gap = (run - step * 0.6) / n;
    const a = (side * Math.PI) / 2;
    for (let i = 0; i <= n; i++) {
      const u = (i - n / 2) * gap;
      const [lx, lz] = [u * Math.cos(a) + (away / 2) * Math.sin(a), -u * Math.sin(a) + (away / 2) * Math.cos(a)];
      const at = (py) => [x + lx * c + lz * s, py, z - lx * s + lz * c];
      const big = i === 0 || i === n ? 1.35 : 1;
      ribs.push({ position: at(y + h * 0.52), rotation: [0, a + turn, 0], scale: [0.034 * big, h * 1.04, 0.05 * big] });
      tips.push({ position: at(y + h * 1.04 + 0.075 * peak * big), rotation: [0, a + turn + Math.PI / 4, 0], scale: [0.03 * big, 0.15 * peak * big, 0.03 * big] });
      caps.push({ position: at(y + h * 1.04), rotation: [0, a + turn, 0], scale: [0.05 * big, 0.018, 0.062 * big] });
    }
  }
  g.add(instanced(unit, stone(), ribs), instanced(spike, pale(), tips), instanced(unit, shade(), caps));
  return g;
}

// ---- 時計塔（エリザベス・タワー） ----
const W = 0.62;
const SHAFT = 2.72;
function towerShaft() {
  const g = place(group(), TOWER[0], G, TOWER[1]);
  g.add(box(W + 0.12, 0.16, W + 0.12, shade()), box(W + 0.07, 0.07, W + 0.07, pale(), 0, 0.16, 0), box(W, SHAFT, W, stone()));
  const ribs = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i <= 7; i++) {
    const a = (s * Math.PI) / 2;
    const u = (i / 7 - 0.5) * W;
    const wide = i === 0 || i === 7 ? 0.075 : 0.03;
    ribs.push({ position: [u * Math.cos(a) + (W / 2) * Math.sin(a), SHAFT / 2 + 0.1, -u * Math.sin(a) + (W / 2) * Math.cos(a)], rotation: [0, a, 0], scale: [wide, SHAFT - 0.2, wide * 1.1] });
  }
  g.add(instanced(unit, pale(), ribs));
  const slots = [];
  for (let k = 0; k < 6; k++) {
    g.add(box(W + 0.085, 0.04, W + 0.085, pale(), 0, 0.5 + k * 0.43, 0));
    slots.push(...wallRow({ x: 0, y: 0.58 + k * 0.43, z: 0, w: W, d: W }, { step: 0.0775, width: 0.033, height: 0.27, margin: 0.03, out: 0.002 }));
  }
  g.add(windows(slots, { pane }));
  return g;
}
const CLOCK = G + SHAFT;
function clockStage() {
  const g = place(group(), TOWER[0], CLOCK, TOWER[1]);
  const w = W + 0.14;
  g.add(prism((w / 2) * Math.SQRT2, (W / 2) * Math.SQRT2 + 0.03, 0.1, 4, pale(), -0.06), box(w, 0.8, w, stone(), 0, 0.03, 0));
  for (const y of [0.05, 0.75]) g.add(box(w + 0.05, 0.045, w + 0.05, pale(), 0, y, 0));
  g.add(box(w + 0.09, 0.04, w + 0.09, gold(), 0, 0.812, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * (w / 2), sz * (w / 2)];
    g.add(box(0.1, 0.92, 0.1, pale(), x, 0.0, z), place(cone(0.066, 0.26, slate(), 0, 4), x, 0.92 + 0.13, z), mesh(new THREE.SphereGeometry(0.018, 8, 6), gold(), x, 1.19, z));
  }
  for (let s = 0; s < 4; s++) {
    const side = group();
    side.rotation.y = (s * Math.PI) / 2;
    const face = group(0, 0.43, w / 2);
    // 金の額ぶちと、角の飾り
    face.add(box(0.64, 0.64, 0.02, mat('#2f4a63'), 0, -0.32, 0.005));
    for (const [x, y, ww, hh] of [[0, 0.32, 0.68, 0.028], [0, -0.32, 0.68, 0.028], [-0.325, 0, 0.028, 0.64], [0.325, 0, 0.028, 0.64]]) face.add(box(ww, hh, 0.04, gold(), x, y - hh / 2, 0.012));
    face.add(mesh(new THREE.TorusGeometry(0.29, 0.02, 8, 48), gold(), 0, 0, 0.02), mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.02, 48).rotateX(Math.PI / 2), dial, 0, 0, 0.014));
    face.add(mesh(new THREE.TorusGeometry(0.205, 0.005, 5, 40), mat('#2f4a63'), 0, 0, 0.026));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mark = box(0.016, 0.06, 0.006, mat('#26313c'), 0, -0.03, 0);
      const hold = group(Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0.027, mark);
      hold.rotation.z = -a;
      face.add(hold);
    }
    side.add(face);
    g.add(side);
  }
  return g;
}
// 時計の針（いまの時刻を指す）
function hands() {
  const g = place(group(), TOWER[0], CLOCK + 0.43, TOWER[1]);
  const w = (W + 0.14) / 2;
  const black = mat('#1f2a35');
  const pairs = [];
  for (let s = 0; s < 4; s++) {
    const side = group();
    side.rotation.y = (s * Math.PI) / 2;
    const long = group(0, 0, w + 0.043, box(0.016, 0.29, 0.006, black, 0, -0.05, 0));
    const short = group(0, 0, w + 0.034, box(0.026, 0.19, 0.006, black, 0, -0.04, 0));
    side.add(long, short, mesh(new THREE.SphereGeometry(0.017, 8, 6), gold(), 0, 0, w + 0.045));
    pairs.push([long, short]);
    g.add(side);
  }
  g.userData = { pairs };
  return g;
}
function spire() {
  const g = place(group(), TOWER[0], CLOCK + 0.85, TOWER[1]);
  const iron = mat('#4a5558', { roughness: 0.5 });
  const r = Math.SQRT1_2;
  // 鐘楼のアーチ
  g.add(box(0.6, 0.34, 0.6, mat('#5b4d36')));
  for (let s = 0; s < 4; s++) for (let i = 0; i <= 5; i++) {
    const a = (s * Math.PI) / 2;
    const u = (i / 5 - 0.5) * 0.66;
    g.add(place(box(0.035, 0.34, 0.045, pale()), u * Math.cos(a) + 0.32 * Math.sin(a), 0, -u * Math.sin(a) + 0.32 * Math.cos(a), a));
  }
  g.add(windows(wallRow({ x: 0, y: 0.04, z: 0, w: 0.605, d: 0.605 }, { step: 0.12, width: 0.075, height: 0.25, margin: 0.02 }), { pane: lamp, frame: pale(), deep: 0.02 }));
  g.add(box(0.76, 0.045, 0.76, gold(), 0, 0.34, 0));
  // 鉄の屋根：下の段、明かりの間、上の段
  g.add(prism(0.42 * r, 0.76 * r, 0.52, 4, iron, 0.385), box(0.45, 0.035, 0.45, gold(), 0, 0.9, 0), box(0.3, 0.2, 0.3, lamp, 0, 0.935, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.035, 0.21, 0.035, gold(), sx * 0.165, 0.93, sz * 0.165));
  for (const u of [-0.055, 0.055]) g.add(box(0.016, 0.2, 0.325, iron, u, 0.935, 0), box(0.325, 0.2, 0.016, iron, 0, 0.935, u));
  g.add(box(0.42, 0.03, 0.42, gold(), 0, 1.135, 0), prism(0.012, 0.4 * r, 0.86, 4, iron, 1.165));
  g.add(mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.34, 8), gold(), 0, 2.16, 0), mesh(new THREE.SphereGeometry(0.036, 12, 8), gold(), 0, 2.06, 0), box(0.11, 0.014, 0.014, gold(), 0, 2.24, 0), box(0.014, 0.014, 0.11, gold(), 0, 2.24, 0));
  // 屋根の小窓
  for (let s = 0; s < 4; s++) for (const [y, off, us] of [[0.45, 0.335, [-0.18, 0, 0.18]], [0.62, 0.285, [-0.09, 0.09]]]) for (const u of us) {
    const a = (s * Math.PI) / 2;
    const dormer = place(group(), u * Math.cos(a) + off * Math.sin(a), y, -u * Math.sin(a) + off * Math.cos(a), a);
    dormer.add(box(0.06, 0.07, 0.07, gold()), place(prism(0, 0.05, 0.07, 4, iron), 0, 0.07, 0));
    g.add(dormer);
  }
  return g;
}

// ---- 宮殿 ----
const palace = {
  south: () => group(0, 0, 0, gothic({ x: -2.3, z: 1.75, w: 2.0, d: 0.75, h: 0.85 }), gothic({ x: -1.15, z: 1.8, w: 0.42, d: 0.95, h: 1.15, roof: 0.3, peak: 1.4 }), gothic({ x: -2.3, z: 0.8, w: 1.5, d: 0.7, h: 0.72, step: 0.24 })),
  north: () => group(0, 0, 0, gothic({ x: 0.0, z: 1.75, w: 1.95, d: 0.75, h: 0.85 }), gothic({ x: 1.12, z: 1.8, w: 0.42, d: 0.95, h: 1.15, roof: 0.3, peak: 1.4 }), gothic({ x: 0.95, z: 0.85, w: 1.35, d: 0.62, h: 0.75, step: 0.22 })),
};
function centralTower() {
  const g = group(-0.65, G, 0.85);
  g.add(gothic({ x: 0, z: 0, w: 0.95, d: 0.95, h: 0.95, y: 0, roof: 0.1, step: 0.24 }), prism(0.32, 0.36, 0.75, 8, stone(), 0.95), prism(0.37, 0.37, 0.05, 8, pale(), 1.68), prism(0.008, 0.31, 1.25, 8, shade(), 1.73));
  const list = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    list.push([Math.sin(a) * 0.319, 1.12, Math.cos(a) * 0.319, a, 0.11, 0.42]);
    const b = a + Math.PI / 8;
    g.add(place(cone(0.032, 0.36, pale(), 0, 4), Math.sin(b) * 0.36, 1.68 + 0.18, Math.cos(b) * 0.36));
  }
  g.add(windows(list, { pane, frame: pale() }));
  return g;
}
// 大きな屋根の、古いホール
function hall() {
  const g = place(group(), 0.55, G, -0.15);
  g.add(box(1.7, 0.6, 0.62, stone()), place(gable(1.7, 0.62, 0.5, slate(), 0.04), 0, 0.6, 0));
  g.add(windows(wallRow({ x: 0, y: 0.17, z: 0, w: 1.7, d: 0.62 }, { step: 0.26, width: 0.12, height: 0.32, sides: [0, 2] }), { pane, frame: pale() }), windows([[0.86, 0.16, 0, Math.PI / 2, 0.3, 0.6]], { pane, frame: pale(), deep: 0.03 }));
  for (const s of [-1, 1]) g.add(box(0.12, 0.98, 0.12, pale(), 0.86, 0, s * 0.31), place(cone(0.08, 0.2, slate(), 0, 4), 0.86, 1.08, s * 0.31));
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) g.add(box(0.05, 0.5, 0.12, shade(), i * 0.265, 0, s * 0.34));
  return g;
}
// 南の端の、旗のひるがえる四角い塔
function victoriaTower() {
  const [x, z] = [-3.55, 1.15];
  const h = 2.75;
  const g = group(0, 0, 0, gothic({ x, z, w: 0.86, d: 0.86, h, floors: 5, step: 0.27, roof: 0.12, peak: 1 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const t = place(group(), x + sx * 0.42, G, z + sz * 0.42);
    t.add(prism(0.115, 0.125, h + 0.34, 8, pale()), prism(0.14, 0.14, 0.035, 8, shade(), h + 0.05), prism(0.14, 0.14, 0.035, 8, shade(), h + 0.33), prism(0.006, 0.115, 0.36, 8, slate(), h + 0.36), mesh(new THREE.SphereGeometry(0.022, 8, 6), gold(), 0, h + 0.73, 0));
    g.add(t);
  }
  g.add(windows([0, 1, 2, 3].map((s) => [x + Math.sin((s * Math.PI) / 2) * 0.432, G + 0.02, z + Math.cos((s * Math.PI) / 2) * 0.432, (s * Math.PI) / 2, 0.36, 0.62]), { pane, frame: pale(), deep: 0.05 }), mesh(new THREE.CylinderGeometry(0.012, 0.018, 1.1, 8), mat('#d8d4c8'), x, G + h + 0.6, z));
  return g;
}
function flagOn() {
  const g = group(-3.55, G + 2.75 + 1.0, 1.15);
  const cloth = group();
  const layer = (w, h, x, y, color, zz) => {
    for (const s of [-1, 1]) cloth.add(box(w, h, 0.004, mat(color), x, y - h / 2, s * zz));
  };
  layer(0.46, 0.27, 0.24, 0, '#24407a', 0.004);
  layer(0.46, 0.085, 0.24, 0, '#f4f1ea', 0.012);
  layer(0.09, 0.27, 0.24, 0, '#f4f1ea', 0.012);
  layer(0.46, 0.05, 0.24, 0, '#c2323a', 0.02);
  layer(0.052, 0.27, 0.24, 0, '#c2323a', 0.02);
  g.add(cloth);
  g.userData = { cloth };
  mergeStatic(cloth);
  return g;
}

// ---- ウェストミンスター寺院 ----
function abbey() {
  const g = place(group(), -1.9, G, -2.35);
  const white = mat('#d9d1bf', { surface: 'stone' });
  const dim = mat('#b9b09c', { surface: 'stone' });
  g.add(box(2.9, 0.62, 0.92, white), box(2.9, 0.98, 0.5, white), place(gable(2.9, 0.5, 0.26, slate()), 0, 0.98, 0), box(0.52, 0.98, 1.6, white, 0.62, 0, 0));
  const cross = place(gable(1.6, 0.52, 0.26, slate()), 0.62, 0.98, 0, Math.PI / 2);
  g.add(cross, box(2.96, 0.03, 0.98, dim, 0, 0.6, 0));
  const list = [...wallRow({ x: 0, y: 0.15, z: 0, w: 2.9, d: 0.92 }, { step: 0.26, width: 0.11, height: 0.34, sides: [0, 2] }).filter(([x]) => Math.abs(x - 0.62) > 0.3), ...wallRow({ x: 0, y: 0.68, z: 0, w: 2.9, d: 0.5 }, { step: 0.26, width: 0.1, height: 0.25, sides: [0, 2] }).filter(([x]) => Math.abs(x - 0.62) > 0.3)];
  for (const s of [0, Math.PI]) list.push([0.62, 0.12, Math.cos(s) * 0.8, s, 0.24, 0.42], [0.62, 0.6, Math.cos(s) * 0.8, s, 0.24, 0.34]);
  // 飛び梁
  for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) {
    const x = i * 0.255;
    if (Math.abs(x - 0.62) < 0.32) continue;
    const arm = box(0.03, 0.035, 0.3, dim, 0, 0, 0);
    arm.position.set(x, 0.82, s * 0.37);
    arm.rotation.x = s * 0.62;
    g.add(arm, box(0.045, 0.72, 0.08, dim, x, 0, s * 0.49), place(cone(0.034, 0.13, white, 0, 4), x, 0.785, s * 0.49));
  }
  // 西の2つの塔
  for (const s of [-1, 1]) {
    g.add(box(0.4, 1.65, 0.4, white, -1.42, 0, s * 0.27));
    for (const y of [0.6, 1.0, 1.4, 1.63]) g.add(box(0.44, 0.03, 0.44, dim, -1.42, y, s * 0.27));
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(place(cone(0.045, 0.28, white, 0, 4), -1.42 + a * 0.17, 1.66 + 0.14, s * 0.27 + b * 0.17));
    list.push(...wallRow({ x: -1.42, y: 1.08, z: s * 0.27, w: 0.4, d: 0.4 }, { step: 0.4, width: 0.12, height: 0.27, margin: 0 }), [-1.62, 0.7, s * 0.27, -Math.PI / 2, 0.12, 0.25]);
  }
  list.push([-1.51, 0.06, 0, -Math.PI / 2, 0.16, 0.34], [-1.46, 0.5, 0, -Math.PI / 2, 0.15, 0.44]);
  g.add(windows(list, { pane, frame: dim, deep: 0.02 }));
  return g;
}

// ---- 橋と道 ----
function bridge() {
  const g = group(ROAD, 0, 3.42);
  const [L, w] = [2.6, 0.72];
  const green = mat('#5f7f62');
  const light = mat('#86a081');
  const shape = new THREE.Shape([[-L / 2, 0], [L / 2, 0], [L / 2, 0.36], [-L / 2, 0.36]].map(([x, y]) => v2(x, y)));
  for (let i = -2; i <= 2; i++) shape.holes.push(new THREE.Shape(Array.from({ length: 15 }, (_, k) => v2(i * 0.42 + Math.cos((k / 14) * Math.PI) * 0.18, 0.03 + Math.sin((k / 14) * Math.PI) * 0.23))));
  const side = (x, m, d) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    geo.translate(0, 0, -d / 2);
    geo.rotateY(Math.PI / 2);
    g.add(mesh(geo, m, x, 0.05, 0));
  };
  side(0, stone(), w - 0.1);
  for (const s of [-1, 1]) {
    side(s * (w / 2 - 0.03), green, 0.05);
    g.add(box(0.03, 0.022, L, light, s * (w / 2 - 0.02), 0.49, 0));
    for (let i = -2; i <= 1; i++) g.add(box(0.12, 0.34, 0.075, stone(), s * (w / 2 - 0.02), 0.03, i * 0.42 + 0.21));
    const posts = Array.from({ length: 40 }, (_, i) => ({ position: [s * (w / 2 - 0.02), 0.45, (i / 39 - 0.5) * L], scale: [0.012, 0.09, 0.016] }));
    g.add(instanced(unit, green, posts));
  }
  g.add(box(w - 0.09, 0.014, L + 0.2, asphalt(), 0, 0.408, 0));
  return g;
}
const line = (list) => instanced(unit, mat('#e6e2d4'), list);
function roads() {
  const g = group();
  const flat = (w, d, x, z, m = asphalt(), y = G) => g.add(box(w, 0.03, d, m, x, y - 0.005, z));
  flat(0.86, 6.9, ROAD, -1.25);
  flat(4.4, 0.62, 0.4, -1.15, asphalt(), G - 0.012);
  flat(0.86, 0.95, ROAD, 2.03, asphalt(), G + 0.06);
  // 歩道
  for (const s of [-1, 1]) flat(0.14, 6.8, ROAD + s * 0.5, -1.3, mat('#b8b0a0', { surface: 'stone' }), G + 0.012);
  const dashes = [];
  for (let i = 0; i < 15; i++) dashes.push({ position: [ROAD, G + 0.028, -4.4 + i * 0.42], scale: [0.018, 0.006, 0.2] });
  for (let i = 0; i < 9; i++) dashes.push({ position: [-1.6 + i * 0.45, G + 0.016, -1.15], scale: [0.2, 0.006, 0.018] });
  for (let i = 0; i < 6; i++) dashes.push({ position: [ROAD - 0.3 + i * 0.12, G + 0.028, 0.75], scale: [0.06, 0.006, 0.3] });
  g.add(line(dashes));
  return g;
}
function embankment() {
  const g = group();
  const offset = (s) => river.path.filter((p) => Math.hypot(p.x, p.z) < 5.5).map((p, i, all) => {
    const q = all[Math.min(all.length - 1, i + 1)];
    const o = all[Math.max(0, i - 1)];
    const len = Math.hypot(q.x - o.x, q.z - o.z);
    return [p.x - ((q.z - o.z) / len) * s, p.z + ((q.x - o.x) / len) * s];
  });
  for (const s of [-1.02, 1.02]) g.add(ribbon(offset(s), 0.09, mat('#b9ae97', { surface: 'stone' }), 0.35, { curve: false, thick: 0.38 }));
  // 宮殿のテラス
  g.add(slab([[-3.35, 2.16], [1.5, 2.16], [1.5, 2.52], [-3.35, 2.52]], 0.05, pale(), G));
  return g;
}

// ---- 街のにぎわい ----
// 赤い2階建てバスと、黒いタクシー（+z が前）
function bus() {
  const b = group();
  const red = mat('#c3262d', { roughness: 0.4 });
  const glass = mat('#2f3b44', { roughness: 0.2 });
  b.add(box(0.17, 0.27, 0.46, red, 0, 0.03, 0), box(0.174, 0.062, 0.4, glass, 0, 0.09, 0.01), box(0.174, 0.058, 0.42, glass, 0, 0.205, 0), box(0.14, 0.07, 0.466, glass, 0, 0.085, 0), box(0.14, 0.058, 0.468, glass, 0, 0.205, 0), box(0.16, 0.012, 0.44, mat('#e9e4d8'), 0, 0.298, 0), box(0.1, 0.022, 0.47, lamp, 0, 0.172, 0));
  for (const x of [-0.075, 0.075]) for (const z of [-0.14, 0.14]) b.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12).rotateZ(Math.PI / 2), mat('#22211f'), x, 0.036, z));
  return b;
}
function taxi() {
  const b = group();
  const black = mat('#23262a', { roughness: 0.3 });
  b.add(box(0.13, 0.07, 0.31, black, 0, 0.025, 0), box(0.12, 0.065, 0.18, mat('#3f4b54', { roughness: 0.2 }), 0, 0.09, -0.02), box(0.122, 0.012, 0.17, black, 0, 0.152, -0.02), box(0.05, 0.016, 0.022, lamp, 0, 0.163, 0.03));
  for (const x of [-0.06, 0.06]) for (const z of [-0.095, 0.1]) b.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 12).rotateZ(Math.PI / 2), mat('#151413'), x, 0.03, z));
  return b;
}
function traffic() {
  const g = group();
  for (const [make, lane, from] of [[bus, -1, 0], [taxi, -1, 3.1], [bus, -1, 6.0], [taxi, 1, 1.4], [bus, 1, 4.6], [taxi, 1, 7.2]]) {
    const car = make();
    car.userData = { lane, from };
    mergeStatic(car);
    g.add(car);
  }
  return g;
}
function boats() {
  const g = group();
  for (const [x, s, color] of [[-2.6, 1, '#f1eee6'], [1.0, -1, '#2f4a6a']]) {
    const b = group();
    b.add(hull(1.0, 0.28, 0.11, mat(color)), box(0.6, 0.11, 0.2, mat('#b9c9cc', { roughness: 0.2 }), -0.05, 0.09, 0), box(0.64, 0.018, 0.23, mat('#c3262d'), -0.05, 0.2, 0), box(0.4, 0.012, 0.012, lamp, -0.05, 0.19, 0.115));
    b.userData = { x, s };
    mergeStatic(b);
    g.add(b);
  }
  return g;
}
function square() {
  const g = group();
  const booth = (x, z, turn) => {
    const b = place(group(), x, G + 0.01, z, turn);
    b.add(box(0.13, 0.32, 0.13, mat('#c3262d', { roughness: 0.4 })), box(0.09, 0.2, 0.134, mat('#cfe0e4', { roughness: 0.2 }), 0, 0.06, 0), box(0.134, 0.2, 0.09, mat('#cfe0e4', { roughness: 0.2 }), 0, 0.06, 0), box(0.12, 0.022, 0.138, lamp, 0, 0.278, 0), box(0.11, 0.03, 0.11, mat('#c3262d', { roughness: 0.4 }), 0, 0.32, 0));
    g.add(b);
  };
  booth(2.38, 0.02, 0);
  booth(2.38, -0.2, 0);
  // 広場の芝と、台座の上の像
  g.add(slab([[0.35, -3.6], [2.3, -3.6], [2.3, -1.75], [0.35, -1.75]], 0.04, mat('#b8b0a0', { surface: 'stone' }), G - 0.01), slab([[0.52, -3.43], [2.13, -3.43], [2.13, -1.92], [0.52, -1.92]], 0.03, mat('#7a9c48', { surface: 'grass' }), G + 0.02));
  for (const [x, z] of [[0.75, -2.15], [1.9, -2.15], [1.9, -3.2], [0.75, -3.2]]) g.add(box(0.15, 0.2, 0.15, pale(), x, G + 0.04, z), place(mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 10), mat('#4a5a50')), x, G + 0.34, z), place(mesh(new THREE.SphereGeometry(0.026, 10, 8), mat('#4a5a50')), x, G + 0.45, z));
  g.add(people([[2.45, G + 0.02, 0.45, '#c8452e'], [2.42, G + 0.02, -0.55, '#3f6f9a'], [2.5, G + 0.03, -1.7, '#e0b04a'], [3.62, G + 0.03, 0.2, '#7d4a7a'], [3.6, G + 0.03, -1.6, '#4f7a4a'], [1.3, G + 0.06, -2.6, '#e8e2d2'], [1.45, G + 0.06, -2.7, '#c8452e'], [-2.6, G + 0.05, 2.34, '#3f5f8a'], [-0.6, G + 0.05, 2.34, '#7d5a48'], [-0.45, G + 0.05, 2.36, '#e0b04a']], { s: 0.85 }));
  return g;
}

export default class BigBen extends StagedWorld {
  static staticParts = ['island', 'embankment', 'roads', 'bridge', 'palaceSouth', 'palaceNorth', 'hall', 'central', 'victoria', 'shaft', 'clock', 'spire', 'abbey', 'square'];
  constructor(scene) {
    const free = (x, z, gap = 0) => river.bank(x, z) > 0.2 + gap && !(z > -0.65 - gap && z < 2.65 && x > -4.15 - gap && x < 2.55 + gap) && !(Math.abs(x - ROAD) < 0.64 + gap) && !(Math.abs(z + 1.15) < 0.36 + gap && x > -1.9 && x < 3) && !(x > -3.7 - gap && x < -0.25 + gap && Math.abs(z + 2.35) < 0.95 + gap) && !(x > 0.3 - gap && x < 2.4 + gap && z > -3.65 - gap && z < -1.6);
    const spots = [[0.62, G + 0.02, -2.68, 0.26], [2.03, G + 0.02, -2.68, 0.26], [1.32, G + 0.02, -3.3, 0.28], ...scatter(52, { seed: 72, radius: 5.5, size: [0.24, 0.38], y: () => G - 0.03, ok: (x, z) => free(x, z, 0.16) })];
    super(scene, getWorld('bigben').stages, {
      island: islandBase({ seed: 71, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#87837a' }),
      ground: river.ground(),
      river: river.flow(),
      lawn: grass(roundOutline(71), { seed: 71, count: 1900, height: 0.085, y: G - 0.02, avoid: (x, z) => !free(x, z) }),
      embankment: embankment(),
      roads: roads(),
      bridge: pack(bridge()),
      palaceSouth: pack(palace.south()),
      trees: trees(spots, { seed: 73, colors: ['#55783a', '#456831', '#668a42'] }),
      hall: hall(),
      palaceNorth: pack(palace.north()),
      victoria: pack(victoriaTower()),
      central: pack(centralTower()),
      shaft: pack(towerShaft()),
      abbey: pack(abbey()),
      clock: group(0, 0, 0, clockStage()),
      square: square(),
      traffic: traffic(),
      spire: pack(spire()),
      boats: boats(),
      lamps: lampposts([...[-3, -2, -1, 0, 1].map((x) => [x, G + 0.05, 2.47, 0.26]), ...[-3.9, -2.7, -0.5, 1.5].flatMap((z) => [-1, 1].map((s) => [ROAD + s * 0.5, G + 0.02, z])), ...[-0.9, 0, 0.9].flatMap((z) => [-1, 1].map((s) => [ROAD + s * 0.34, 0.45, 3.42 + z, 0.24]))], lamp),
      complete: group(0, 0, 0, birds(8, [0.5, 4.4, 1]), mist([[-2.5, 0.42, 3.6, 0.9], [0.8, 0.4, 3.7, 1.0]], { opacity: 0.05 }), hands(), flagOn()),
    });
  }

  tick(minutes, time) {
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9a', 1);
    light(pane, lit);
    light(dial, lit, '#fff0c0', 0.85);
    this.parts.traffic.children.forEach((car) => {
      const { lane, from } = car.userData;
      const t = (from + time * 0.32) % 9.4;
      const z = 4.65 - t; // 左側通行：奥へ行く車線
      const at = lane < 0 ? z : -z - 0.1;
      const ramp = Math.min(1, Math.max(0, (at - 1.5) / 0.6));
      car.position.set(ROAD + lane * 0.2, G + 0.026 + ramp * 0.145, at);
      car.rotation.y = lane < 0 ? Math.PI : 0;
      car.scale.setScalar(Math.max(0.001, Math.min(1, Math.min(t, 9.4 - t) * 3)));
    });
    for (const b of this.parts.boats.children) {
      const { x, s } = b.userData;
      const a = time * 0.09 + x;
      b.position.set(x + Math.sin(a) * 0.9, LEVEL - 0.03 + Math.sin(time * 1.2 + x) * 0.005, 3.6 + s * 0.4);
      b.rotation.y = s > 0 ? 0 : Math.PI;
    }
    const [gulls, fog, clock, flag] = this.parts.complete.children;
    flock(gulls, time);
    drift(fog, time);
    flag.userData.cloth.rotation.y = -0.5 + Math.sin(time * 1.7) * 0.16;
    const now = new Date();
    const m = now.getMinutes() + now.getSeconds() / 60;
    for (const [long, short] of clock.userData.pairs) {
      long.rotation.z = (-m / 60) * Math.PI * 2;
      short.rotation.z = (-((now.getHours() % 12) + m / 60) / 12) * Math.PI * 2;
    }
  }
}

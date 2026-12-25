// サグラダ・ファミリア：18の塔が立つ教会と、バルセロナの碁盤の目の街
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { grass, roundOutline } from './nature.js';
import { archWall, box, lathe, scatter, sugarPalms, trees, v2, water } from './monument-kit.js';
import { birds, flock, people, place, unit } from './scenery-kit.js';
import { cone, gable, glow, lampposts, lattice3, light, pack, ribbon, slab, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#6f8442', '#536b36'];
const G = 0.15;
const sand = () => mat('#c9ad7c', { surface: 'stone' });
const pale = () => mat('#dccba6', { surface: 'stone' });
const shade = () => mat('#a98d61', { surface: 'stone' });
const white = () => mat('#efeae0', { roughness: 0.5 });
const lamp = glow('#e8dfc8', 0.6);
const dark = glow('#4a3d2e', 0.9); // 塔のすき間
const star = glow('#f2efe6', 0.3); // 塔の頂の星と十字架
const pane = glow('#4a5259', 0.35); // 街の窓
const GLASS = [['#2f7fae', '#4fb0ff'], ['#3f9a6a', '#5fe08a'], ['#d8a02f', '#ffc23f'], ['#c4472f', '#ff6a3f']].map(([color, night]) => ({ m: glow(color, 0.25), night }));

const CROSS = -0.35; // 中央の塔の z
const petal = new THREE.SphereGeometry(1, 10, 8);

// ---- 塔 ----
// とうもろこしのような、すき間のある塔。r：根元の半径、h：高さ
function tower(x, z, r, h, { y = G, from = 0.3, ribs = 12, tip = 'mitre', color = '#c4472f', twist = 0.06 } = {}) {
  const g = group(x, y, z);
  const at = (t) => r * (1 - 0.1 * t - 0.62 * t ** 2.6);
  const profile = Array.from({ length: 25 }, (_, i) => [at(i / 24), (i / 24) * h]);
  g.add(lathe([...profile, [0, h]], sand(), 24));
  const [bars, slots, rings] = [[], [], []];
  const LEVELS = Math.round((h * (1 - from)) / 0.115);
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    for (let k = 0; k < 8; k++) {
      const [p, q] = [k / 8, (k + 1) / 8];
      const [rp, rq] = [at(p), at(q)];
      const len = Math.hypot((q - p) * h, rp - rq);
      bars.push({ position: [Math.cos(a) * ((rp + rq) / 2), ((p + q) / 2) * h, Math.sin(a) * ((rp + rq) / 2)], rotation: [0, -a, Math.atan2(rp - rq, (q - p) * h)], scale: [r * 0.16, len * 1.01, r * 0.13] });
    }
    // らせんに並ぶすき間
    for (let k = 0; k < LEVELS; k++) {
      const t = from + ((1 - from) * (k + 0.5 + ((i * 0.25) % 1))) / (LEVELS + 0.6);
      if (t > 0.97) continue;
      const b = a + Math.PI / ribs;
      slots.push({ position: [Math.cos(b) * at(t) * 0.985, t * h, Math.sin(b) * at(t) * 0.985], rotation: [0, -b, 0.1], scale: [0.02, 0.066, at(t) * 0.29] });
    }
  }
  for (const t of [from - 0.03, 0.62, 0.86]) rings.push([t, at(t) * 1.07]);
  for (const [t, rr] of rings) g.add(mesh(new THREE.CylinderGeometry(rr, rr, 0.025, 24), pale(), 0, t * h, 0));
  g.add(instanced(unit, pale(), bars), instanced(unit, dark, slots));
  const top = at(1);
  if (tip === 'mitre') {
    // 色とりどりのガラスの飾り
    const m = mat(color, { roughness: 0.35 });
    const gold = mat('#d9a83a', { roughness: 0.35 });
    g.add(lathe([[top * 0.95, h], [top * 1.15, h + 0.05], [top * 0.55, h + 0.12], [top * 0.45, h + 0.24], [top * 0.8, h + 0.29], [0, h + 0.31]], gold, 14));
    const disc = place(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 18).rotateX(Math.PI / 2), m), 0, h + 0.37, 0, Math.atan2(x, z - CROSS));
    g.add(disc);
    const balls = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const turn = Math.atan2(x, z - CROSS);
      balls.push({ position: [Math.cos(a) * 0.092 * Math.cos(turn), h + 0.37 + Math.sin(a) * 0.092, -Math.cos(a) * 0.092 * Math.sin(turn)], scale: 0.02 });
    }
    g.add(instanced(petal, white(), balls));
  }
  return g;
}

const FRONTS = {
  nativity: { x: 1.42, z: CROSS, turn: Math.PI / 2, color: '#c4472f' },
  passion: { x: -1.42, z: CROSS, turn: -Math.PI / 2, color: '#d8a02f' },
  glory: { x: 0, z: 2.12, turn: 0, color: '#3f7fa8' },
};
// ファサードの4本の塔（まんなかの2本が高い）
function fourTowers({ x, z, turn, color }) {
  const g = group();
  for (const [u, h] of [[-0.68, 2.35], [-0.235, 2.75], [0.235, 2.75], [0.68, 2.35]]) g.add(tower(x + Math.cos(turn) * u, z - Math.sin(turn) * u, 0.205, h, { color, from: 0.36 }));
  return pack(g);
}

// ---- 教会の本体 ----
const NAVE = { w: 1.55, z0: -1.75, z1: 1.95, h: 1.15 };
function stained(list) {
  const g = group();
  GLASS.forEach(({ m }, k) => g.add(windows(list.filter((_, i) => i % 4 === k), { pane: m, frame: pale(), deep: 0.03 })));
  return g;
}
function crypt() {
  const g = group();
  g.add(box(2.35, 0.1, 4.7, shade(), 0, G - 0.04, 0.2), box(3.3, 0.095, 1.95, shade(), 0, G - 0.045, CROSS));
  g.add(box(NAVE.w + 0.1, 0.24, NAVE.z1 - NAVE.z0, sand(), 0, G, (NAVE.z0 + NAVE.z1) / 2), box(2.72, 0.24, 1.55, sand(), 0, G + 0.004, CROSS));
  // 後ろの半円の礼拝堂
  g.add(mesh(new THREE.CylinderGeometry(0.88, 0.92, 0.3, 32), sand(), 0, G + 0.13, NAVE.z0));
  for (let i = 0; i < 4; i++) g.add(box(2.0 - i * 0.04, 0.035, 0.14, pale(), 0, G + 0.09 - i * 0.03, 2.62 + i * 0.12));
  return g;
}
function nave() {
  const g = group();
  const len = NAVE.z1 - NAVE.z0;
  const mid = (NAVE.z0 + NAVE.z1) / 2;
  g.add(box(NAVE.w, 0.62, len, sand(), 0, G + 0.24, mid), box(0.95, NAVE.h, len, sand(), 0, G + 0.24, mid), box(2.6, NAVE.h - 0.12, 1.15, sand(), 0, G + 0.24, CROSS));
  const list = [];
  // 側面：窓の上に三角の破風が並ぶ
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = NAVE.z1 - 0.32 - i * 0.44;
    if (Math.abs(z - CROSS) < 0.75) continue;
    list.push([s * (NAVE.w / 2), G + 0.32, z, (s * Math.PI) / 2, 0.24, 0.44], [s * 0.476, G + 1.1, z, (s * Math.PI) / 2, 0.22, 0.27]);
    const top = place(gable(0.09, 0.42, 0.34, pale(), 0), s * (NAVE.w / 2 - 0.04), G + 0.86, z);
    const top2 = place(gable(0.09, 0.42, 0.36, pale(), 0), s * 0.44, G + 1.38, z);
    g.add(top, top2, box(0.09, 0.98, 0.06, pale(), s * (NAVE.w / 2 + 0.015), G + 0.1, z + 0.22), place(cone(0.05, 0.2, pale(), 0, 6), s * (NAVE.w / 2 + 0.015), G + 1.18, z + 0.22));
    for (const [x, y, k] of [[NAVE.w / 2 - 0.04, 1.22, 0], [0.44, 1.76, 1]]) {
      // 果物の形の飾り
      const fruit = [['#d8a02f', '#c4472f', '#7a9a3a'], ['#c4472f', '#e2c23f', '#8a4a7a']][k][i % 3];
      g.add(mesh(petal, mat(fruit, { roughness: 0.35 }), s * x, G + y, z));
      g.children.at(-1).scale.set(0.05, 0.07, 0.05);
    }
  }
  g.add(place(gable(len, 0.95, 0.3, shade(), 0), 0, G + 0.24 + NAVE.h - 0.01, mid, Math.PI / 2));
  // 後陣の窓と小尖塔
  g.add(mesh(new THREE.CylinderGeometry(0.7, 0.78, 0.92, 28), sand(), 0, G + 0.7, NAVE.z0), mesh(new THREE.ConeGeometry(0.72, 0.4, 28), shade(), 0, G + 1.35, NAVE.z0));
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI + ((i - 3) / 6) * Math.PI * 0.95;
    list.push([Math.sin(a) * 0.735, G + 0.5, NAVE.z0 + Math.cos(a) * 0.735, a, 0.2, 0.5]);
    const b = a + Math.PI / 12.6;
    if (i < 6) g.add(place(box(0.1, 1.15, 0.12, pale()), Math.sin(b) * 0.8, G, NAVE.z0 + Math.cos(b) * 0.8, b), place(cone(0.07, 0.42, pale(), 0, 6), Math.sin(b) * 0.8, G + 1.36, NAVE.z0 + Math.cos(b) * 0.8));
  }
  g.add(stained(list));
  return pack(g);
}

// 生誕のファサード：彫刻におおわれた3つの門と、糸杉の飾り
function nativity() {
  const { x, z, turn } = FRONTS.nativity;
  const g = place(group(), x + 0.2, G, z, turn);
  const r = rng(8);
  const lumps = [];
  for (const [u, w, h] of [[0, 0.62, 1.05], [-0.56, 0.46, 0.8], [0.56, 0.46, 0.8]]) {
    g.add(place(archWall({ w, h: h * 0.78, d: 0.22, archW: w * 0.58, archH: h * 0.6, material: shade(), inner: mat('#4a3a28') }), u, 0, 0.12));
    g.add(place(gable(0.2, w * 1.02, h * 0.95, shade(), 0), u, h * 0.76, 0.02, Math.PI / 2));
    // つららや花のような彫刻
    for (let i = 0; i < 52; i++) {
      const t = r();
      const edge = (1 - t) * w * 0.52;
      const side = r() < 0.5 ? -1 : 1;
      const v = i < 24 ? side * edge * (0.9 + r() * 0.12) : (r() * 2 - 1) * edge * 0.8;
      const s = 0.02 + r() * 0.026;
      lumps.push({ position: [u + v, h * 0.76 + t * h * 0.93, 0.125], scale: [s, s * 1.5, s], color: ['#c9ad7c', '#dccba6', '#b79b6c'][i % 3] });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 11) * Math.PI;
      lumps.push({ position: [u + Math.cos(a) * w * 0.34, h * 0.42 + Math.sin(a) * h * 0.23, 0.135], scale: [0.024, 0.036, 0.024], color: '#dccba6' });
    }
  }
  g.add(instanced(petal, mat('#fefefe', { surface: 'stone' }), lumps));
  // 生命の木：緑の糸杉と白い鳩
  g.add(place(cone(0.13, 0.56, mat('#3f7a4a'), 0, 12), 0, 2.02, 0.02), mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 10), sand(), 0, 1.78, 0.02), box(0.1, 0.022, 0.022, mat('#c4472f'), 0, 2.37, 0.02), box(0.022, 0.13, 0.022, mat('#c4472f'), 0, 2.3, 0.02));
  g.add(instanced(petal, white(), Array.from({ length: 11 }, (_, i) => ({ position: [Math.cos(i * 2.4) * (0.115 - i * 0.008), 1.84 + i * 0.04, 0.02 + Math.sin(i * 2.4) * (0.115 - i * 0.008)], scale: [0.024, 0.014, 0.014] }))));
  return g;
}
// 受難のファサード：骨のように傾いた柱と、大きなひさし
function passion() {
  const { x, z, turn } = FRONTS.passion;
  const g = place(group(), x - 0.2, G, z, turn);
  g.add(box(1.75, 0.95, 0.12, pale(), 0, 0, -0.06));
  for (const [u, w] of [[0, 0.36], [-0.5, 0.26], [0.5, 0.26]]) g.add(box(w, 0.52, 0.02, mat('#5a4a36'), u, 0, 0.005), box(w + 0.08, 0.06, 0.05, shade(), u, 0.52, 0.01));
  for (const u of [-0.88, -0.54, -0.2, 0.2, 0.54, 0.88]) g.add(beam([u * 1.12, 0, 0.55], [u * 0.82, 0.94, 0.1], 0.055, pale(), 0.035, 7));
  // 上の列の細い柱と、三角のひさし
  for (let i = -8; i <= 8; i++) g.add(beam([i * 0.105, 0.98, 0.3], [i * 0.09, 1.02 + 0.42 * (1 - Math.abs(i) / 9), 0.14], 0.016, pale(), 0.012, 5));
  const roof = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-1.05, 0), v2(1.05, 0), v2(0.95, 0.06), v2(0, 0.5), v2(-0.95, 0.06)]), { depth: 0.07, bevelEnabled: false });
  g.add(place(box(2.05, 0.06, 0.46, pale()), 0, 0.93, 0.17), mesh(roof, pale(), 0, 1.0, 0.03));
  g.add(people([[0.1, 0.02, 0.25, '#b9a27a'], [-0.4, 0.02, 0.25, '#b9a27a'], [0.45, 0.02, 0.25, '#b9a27a'], [0, 0.99, 0.32, '#b9a27a']], { s: 1.1 }));
  return g;
}
// 栄光のファサード：正面の大きな入り口
function glory() {
  const g = group(0, G, 2.12);
  g.add(box(1.9, 1.0, 0.36, sand(), 0, 0, -0.1), box(1.98, 0.05, 0.44, pale(), 0, 1.0, -0.1));
  for (const u of [-0.72, -0.36, 0, 0.36, 0.72]) {
    const w = u ? 0.3 : 0.38;
    g.add(place(archWall({ w: w + 0.05, h: u ? 0.72 : 0.92, d: 0.14, archW: w * 0.75, archH: u ? 0.58 : 0.74, material: pale(), inner: mat('#6a5030') }), u, 0, 0.22), place(gable(0.1, w, 0.36, pale(), 0), u, u ? 0.71 : 0.91, 0.15, Math.PI / 2));
  }
  for (const u of [-0.54, -0.18, 0.18, 0.54]) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.75, 8), white(), u, 0.38, 0.3), place(cone(0.045, 0.24, pale(), 0, 8), u, 0.87, 0.3));
  return g;
}

// ---- 高い塔 ----
const ROOF = G + 1.2;
function evangelists() {
  const g = group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * 0.44, CROSS + sz * 0.44];
    g.add(tower(x, z, 0.205, 2.2, { y: ROOF - 0.1, tip: null, from: 0.16 }));
    // 頂の、羽を広げた像
    const top = place(group(), x, ROOF + 2.1, z, Math.atan2(sx, sz));
    top.add(lathe([[0.075, 0], [0.09, 0.05], [0.05, 0.12], [0.03, 0.2], [0, 0.21]], white(), 12), mesh(petal, white(), 0, 0.26, 0));
    top.children.at(-1).scale.set(0.045, 0.065, 0.045);
    for (const s of [-1, 1]) {
      const wing = mesh(petal, white(), s * 0.09, 0.3, -0.01);
      wing.scale.set(0.028, 0.12, 0.05);
      wing.rotation.z = -s * 0.55;
      top.add(wing);
    }
    g.add(top);
  }
  return pack(g);
}
function maryTower() {
  const g = group();
  g.add(tower(0, NAVE.z0 + 0.35, 0.3, 2.35, { y: ROOF - 0.1, tip: null, from: 0.14, ribs: 14 }));
  const top = group(0, ROOF + 2.25, NAVE.z0 + 0.35);
  top.add(lathe([[0.1, 0], [0.12, 0.06], [0.055, 0.14], [0.03, 0.42], [0, 0.42]], mat('#7fb0c8', { roughness: 0.35 }), 14));
  // 12の角を持つ星
  const spikes = [];
  for (const [a, b, c] of [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1], [1.6, 0, 0], [-1.6, 0, 0], [0, 1.6, 0], [0, 0, 1.6], [0, 0, -1.6]]) {
    const d = new THREE.Vector3(a, b, c).normalize();
    const m = mesh(new THREE.ConeGeometry(0.042, 0.17, 5), star, d.x * 0.09, 0.5 + d.y * 0.09, d.z * 0.09);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    spikes.push(m);
  }
  top.add(mesh(petal, star, 0, 0.5, 0), ...spikes);
  top.children[1].scale.setScalar(0.062);
  g.add(top);
  return pack(g);
}
const JESUS = 3.15;
function jesusTower() {
  const g = group();
  g.add(tower(0, CROSS, 0.4, JESUS, { y: ROOF, tip: null, from: 0.12, ribs: 16 }));
  return pack(g);
}
// 4本の腕の十字架
function crossTop() {
  const g = group(0, ROOF + JESUS, CROSS);
  g.add(lathe([[0.125, -0.02], [0.15, 0.05], [0.08, 0.14], [0.055, 0.25], [0.075, 0.3], [0, 0.3]], pale(), 16));
  const arm = (dx, dy, dz) => {
    const m = mesh(new THREE.CylinderGeometry(0.062, 0.034, 0.17, 8), star, dx * 0.1, 0.45 + dy * 0.1, dz * 0.1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz));
    g.add(m);
  };
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) arm(...d);
  return g;
}
// 建設用のクレーン（完成すると片づけられる）
function crane() {
  const g = group(-0.98, G, 1.15);
  const yellow = mat('#d9a02f');
  const rods = [];
  const H = 5.3;
  const w = 0.055;
  for (let k = 0; k < 40; k++) {
    const [a, b] = [(k / 40) * H, ((k + 1) / 40) * H];
    for (const [p, q] of [[[-w, -w], [w, -w]], [[w, -w], [w, w]], [[w, w], [-w, w]], [[-w, w], [-w, -w]]]) rods.push([[p[0], a, p[1]], [p[0], b, p[1]], 0.012], [[p[0], a, p[1]], [q[0], b, q[1]], 0.007]);
  }
  g.add(lattice3(rods, yellow), box(0.24, 0.08, 0.24, mat('#8d8a84')));
  const jib = group(0, H, 0);
  const span = [];
  for (let k = 0; k < 26; k++) {
    const [a, b] = [-0.6 + k * 0.11, -0.6 + (k + 1) * 0.11];
    for (const s of [-0.045, 0.045]) span.push([[a, 0, s], [b, 0, s], 0.01], [[a, 0, s], [(a + b) / 2, 0.09, 0], 0.006], [[(a + b) / 2, 0.09, 0], [b, 0, s], 0.006]);
    span.push([[a, 0.09, 0], [b, 0.09, 0], 0.01]);
  }
  span.push([[0, 0, 0], [0, 0.42, 0], 0.02], [[0, 0.42, 0], [1.5, 0.09, 0], 0.006], [[0, 0.42, 0], [-0.55, 0.09, 0], 0.006], [[1.7, 0, 0], [1.7, -0.75, 0], 0.005]);
  jib.add(lattice3(span, yellow), box(0.2, 0.15, 0.12, mat('#8d8a84'), -0.5, -0.13, 0), box(0.11, 0.12, 0.1, mat('#e9e4d8'), 0.06, -0.12, 0.09), box(0.12, 0.1, 0.12, sand(), 1.7, -0.85, 0));
  g.add(jib);
  g.userData = { jib };
  return g;
}

// ---- 碁盤の目の街 ----
// 角を切り落とした八角形の街区。まんなかは中庭
function cityBlock(x, z, hw, hd, h, wall, roof) {
  const g = group(x, G, z);
  const ringOf = (k, cut) => [[hw - k, hd - k - cut], [hw - k - cut, hd - k], [-hw + k + cut, hd - k], [-hw + k, hd - k - cut], [-hw + k, -hd + k + cut], [-hw + k + cut, -hd + k], [hw - k - cut, -hd + k], [hw - k, -hd + k + cut]];
  const [outer, inner] = [ringOf(0, 0.26), ringOf(0.36, 0.14)];
  g.add(slab(ringOf(-0.12, 0.3), 0.035, mat('#b9b2a4', { surface: 'stone' }), -0.01), slab(outer, h, mat(wall), 0, [inner]), slab(ringOf(-0.025, 0.265), 0.035, mat('#e6dcc6'), h - 0.012, [ringOf(0.385, 0.14)]), slab(ringOf(0.05, 0.25), 0.03, mat(roof, { surface: 'stone' }), h + 0.012, [ringOf(0.31, 0.14)]), slab(inner, 0.02, mat('#7a9350', { surface: 'grass' }), 0.03));
  const list = [];
  const rails = [];
  for (let i = 0; i < 8; i++) {
    const [a, b] = [outer[i], outer[(i + 1) % 8]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let turn = Math.atan2(b[1] - a[1], -(b[0] - a[0]));
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (Math.sin(turn) * mid[0] + Math.cos(turn) * mid[1] < 0) turn += Math.PI;
    const n = Math.max(1, Math.floor(len / 0.16));
    for (let k = 0; k < n; k++) for (let f = 0; f < Math.round(h / 0.19); f++) {
      const t = (k + 0.5) / n;
      const [px, pz] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const y = 0.05 + f * 0.185;
      list.push([px, y, pz, turn, f ? 0.06 : 0.09, 0.115]);
      if (f) rails.push({ position: [px + Math.sin(turn) * 0.018, y + 0.012, pz + Math.cos(turn) * 0.018], rotation: [0, turn, 0], scale: [0.095, 0.034, 0.034] });
    }
  }
  g.add(windows(list, { pane, frame: mat('#efe6d2'), kind: 'square', deep: 0.012 }), instanced(unit, mat('#4d4a45'), rails));
  return g;
}
const BLOCKS = [[-3.95, -1.95, 0.88, 0.98, 0.78, '#e2c79c', '#a8694a'], [3.75, -2.5, 0.9, 0.92, 0.82, '#dcb58a', '#a8694a'], [-3.95, 1.55, 0.82, 0.9, 0.7, '#e9d6b4', '#9c6248'], [0.1, -4.3, 1.55, 0.6, 0.66, '#e6cda4', '#a8694a']];
function streets() {
  const g = group();
  const road = mat('#6b6b67', { surface: 'stone' });
  const strip = (a, b, w, y) => g.add(ribbon([a, b], w, road, y, { curve: false }));
  strip([-2.55, -5.0], [-2.55, 5.0], 0.5, G);
  strip([2.35, -5.1], [2.35, 5.1], 0.5, G);
  strip([-4.9, -3.35], [4.75, -3.35], 0.42, G + 0.012);
  strip([-4.85, 3.35], [4.85, 3.35], 0.5, G + 0.012);
  // 教会のまわりの敷石
  g.add(slab([[-2.28, -3.1], [2.08, -3.1], [2.08, 3.08], [-2.28, 3.08]], 0.03, mat('#cdc2ac', { surface: 'stone' }), G - 0.02));
  const marks = [];
  for (let i = 0; i < 22; i++) for (const x of [-2.55, 2.35]) if (Math.abs(-4.6 + i * 0.44 - 3.35) > 0.45 && Math.abs(-4.6 + i * 0.44 + 3.35) > 0.4) marks.push({ position: [x, G + 0.004, -4.6 + i * 0.44], scale: [0.02, 0.006, 0.18] });
  for (let i = 0; i < 20; i++) if (Math.abs(-4.3 + i * 0.45 + 2.55) > 0.4 && Math.abs(-4.3 + i * 0.45 - 2.35) > 0.4) marks.push({ position: [-4.3 + i * 0.45, G + 0.016, 3.35], scale: [0.18, 0.006, 0.02] });
  for (const x of [-2.55, 2.35]) for (let i = -2; i <= 2; i++) marks.push({ position: [x + i * 0.085, G + 0.005, 2.93], scale: [0.045, 0.006, 0.16] });
  g.add(instanced(unit, mat('#e9e5d8'), marks));
  return g;
}
// 池のある公園（ガウディ広場）
const POND = [3.75, 0.55];
function pond() {
  const g = group();
  const shape = (k) => Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const d = 1 + Math.sin(a * 2 + 0.6) * 0.14 + Math.sin(a * 3) * 0.07;
    return [POND[0] + Math.cos(a) * 0.82 * d * k, POND[1] + Math.sin(a) * 1.05 * d * k];
  });
  g.add(slab(shape(1.13), 0.05, mat('#bfb4a0', { surface: 'stone' }), G - 0.02, [shape(1)]), slab(shape(1.02), 0.02, water('#3f7a78'), G - 0.01));
  g.add(ribbon([[2.72, 2.5], [2.75, 1.4], [2.72, 0.2], [2.8, -1.1]], 0.2, mat('#cdb98f', { surface: 'sand' }), G));
  return g;
}

export default class Sagrada extends StagedWorld {
  static staticParts = ['island', 'streets', 'crypt', 'pond', 'nave', 'nativity', 'nativityTowers', 'passion', 'passionTowers', 'glory', 'gloryTowers', 'evangelists', 'mary', 'jesus', 'blocksWest', 'blocksEast'];
  constructor(scene) {
    const built = [...BLOCKS.map(([x, z, w, d]) => [x, z, w + 0.14, d + 0.14]), [-0.1, 0, 2.2, 3.1], [-2.55, 0, 0.28, 9], [2.35, 0, 0.28, 9], [0, -3.35, 9, 0.24], [0, 3.35, 9, 0.28], [POND[0], POND[1], 0.95, 1.2]];
    const free = (x, z, gap = 0) => !built.some(([bx, bz, w, d]) => Math.abs(x - bx) < w + gap && Math.abs(z - bz) < d + gap);
    const street = [];
    for (let i = 0; i < 7; i++) street.push([-2.02, G, -2.75 + i * 0.88, 0.25], [1.9, G, -2.75 + i * 0.88, 0.25]);
    super(scene, getWorld('sagrada').stages, {
      island: islandBase({ seed: 91, top: SOIL[0], top2: SOIL[1], rock: '#8f8472' }),
      lawn: grass(roundOutline(91), { seed: 91, count: 1500, height: 0.085, y: 0.08, avoid: (x, z) => !free(x, z) }),
      streets: streets(),
      crypt: crypt(),
      blocksWest: pack(group(0, 0, 0, cityBlock(...BLOCKS[0]), cityBlock(...BLOCKS[2]))),
      nave: nave(),
      crane: crane(),
      pond: pond(),
      nativity: nativity(),
      nativityTowers: fourTowers(FRONTS.nativity),
      trees: group(0, 0, 0, trees([...street, ...scatter(34, { seed: 92, radius: 5.5, size: [0.22, 0.34], y: () => 0.08, ok: (x, z) => free(x, z, 0.14) })], { seed: 93, colors: ['#66853c', '#577534', '#789648'] }), sugarPalms([[2.85, 0.1, 1.9, 0.36], [4.95, 0.1, 0.0, 0.34], [4.75, 0.1, 1.7, 0.38], [3.1, 0.1, -0.85, 0.34], [4.4, 0.1, -0.95, 0.36]], { seed: 4 })),
      passion: passion(),
      passionTowers: fourTowers(FRONTS.passion),
      blocksEast: pack(group(0, 0, 0, cityBlock(...BLOCKS[1]), cityBlock(...BLOCKS[3]))),
      evangelists: evangelists(),
      glory: glory(),
      gloryTowers: fourTowers(FRONTS.glory),
      mary: maryTower(),
      visitors: people([[0.3, G + 0.02, 2.95, '#c8452e'], [-0.2, G + 0.02, 2.98, '#3f6f9a'], [0.9, G + 0.02, 2.9, '#e0b04a'], [-1.3, G + 0.02, 2.75, '#e8e2d2'], [1.95, G + 0.02, 0.2, '#7d4a7a'], [1.92, G + 0.02, -0.2, '#4f7a4a'], [2.05, G + 0.02, 0.35, '#c8452e'], [2.75, G + 0.02, 1.0, '#3f5f8a'], [2.76, G + 0.02, 0.6, '#e0b04a'], [-1.95, G + 0.02, 0.1, '#e8e2d2'], [2.74, G + 0.02, -0.5, '#c8452e']], { s: 0.85 }),
      jesus: jesusTower(),
      lamps: lampposts([-1, 1].flatMap((s) => [-2.3, -1.4, 0.8, 1.7, 2.6].map((z) => [s < 0 ? -2.2 : 2.02, G, z])).concat([[-0.9, G, 3.0], [0.9, G, 3.0], [2.85, G, 0.9], [2.85, G, -0.2]]), lamp),
      complete: group(0, 0, 0, crossTop(), birds(10, [0, 4.6, 0])),
    });
    mergeStatic(this.parts.complete.children[0]);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1);
    light(pane, lit);
    for (const { m, night: color } of GLASS) light(m, ambience.night, color, 0.9);
    light(dark, night, '#ff9d45', 0.95);
    light(star, night || (ambience.night && minutes >= this.unlockedAt('mary')), '#fff3d0', 1.2);
    const { crane: works } = this.parts;
    works.visible = minutes < 600;
    works.userData.jib.rotation.y = 0.9 + Math.sin(time * 0.12) * 1.1;
    flock(this.parts.complete.children[1], time);
  }
}

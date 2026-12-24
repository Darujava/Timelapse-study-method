// 景福宮：北岳山を背にした、ソウルの王宮（正面は +z）
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { archPoints, box, scatter, trees, v2, water } from './monument-kit.js';
import { birds, flock, people, place, terrain, tiledRoof, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#6d8040', '#526a34'];
const granite = () => mat('#b5aea2', { surface: 'stone' });
const paleStone = () => mat('#cfc8ba', { surface: 'stone' });
const tile = () => mat('#4a4f52', { surface: 'stone' });
const ridge = () => mat('#d8d4ca');
const red = () => mat('#8f3325');
const teal = () => mat('#2f7468');
const lamp = new THREE.MeshStandardMaterial({ color: '#c9b98f', roughness: 0.9 }); // 障子の窓
const lantern = new THREE.MeshStandardMaterial({ color: '#b83a2e', roughness: 0.8 }); // 赤と青の提灯

const HALL = -1.25; // 勤政殿
const POND = [-4.15, -0.75]; // 慶会楼
const HEX = [3.95, -2.35]; // 香遠亭
const COURT = { x: 2.72, front: 2.15, back: -3.2 };

const inCourt = (x, z, gap = 0) => Math.abs(x) < COURT.x + 0.3 + gap && z > COURT.back - 0.3 - gap && z < 4.4 + gap;
const land = (x, z) => {
  // 後ろの北岳山
  const [dx, dz] = [x * 0.62, z + 4.9];
  const hill = 2.5 * Math.max(0, 1 - Math.hypot(dx, dz) / 2.2) ** 1.15;
  const rough = fbm3(x * 1.1, 4, z * 1.1, 4) * 0.7 * smooth(0, 0.9, hill);
  const built = inCourt(x, z, 0.1) || Math.hypot(x - POND[0], z - POND[1]) < 1.75 || Math.hypot(x - HEX[0], z - HEX[1]) < 1.35;
  return 0.1 + (Math.max(0, hill + rough) + (built ? 0 : Math.max(0, fbm3(x * 0.6, 3, z * 0.6, 3)) * 0.22)) * smooth(6.0, 5.3, Math.hypot(x, z));
};
function ground() {
  const [a, b, rock, sand] = [...SOIL, '#a39a8b', '#c9b48c'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z, ny) => {
    const n = fbm3(x * 1.2, y, z * 1.2, 4);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, n));
    c.lerp(rock, smooth(0.5, 1.6, y) * smooth(0.0, 0.25, n + (0.75 - ny) * 0.6));
    if (y < 0.35) c.lerp(sand, smooth(0.9, 0.5, Math.abs(x)) * smooth(3.9, 4.3, z) * 0.9);
  }, { seed: 45, base: SOIL });
}

// 御門の内の広場：粗い花崗岩の敷石と、三つに分かれた御道
function court() {
  const g = group();
  const r = rng(7);
  const slabs = [];
  const [w, d] = [COURT.x * 2, COURT.front - COURT.back];
  for (let i = 0; i < 30; i++) for (let k = 0; k < 29; k++) {
    const x = (i / 29 - 0.5) * (w - 0.18) + (k % 2) * 0.05;
    if (Math.abs(x) < 0.42) continue;
    slabs.push({ position: [x, 0.13 + r() * 0.008, COURT.back + ((k + 0.5) / 29) * d], rotation: [0, (r() - 0.5) * 0.05, 0], scale: [0.172, 0.04, 0.175], color: ['#ffffff', '#e9e3d7', '#d9d2c5', '#f3eee4'][Math.floor(r() * 4)] });
  }
  g.add(box(w, 0.05, d, mat('#9c9484', { surface: 'stone' }), 0, 0.08, (COURT.front + COURT.back) / 2), instanced(unit, mat('#b9b09f', { surface: 'stone' }), slabs));
  for (const [x, wide, h] of [[0, 0.32, 0.075], [-0.29, 0.22, 0.06], [0.29, 0.22, 0.06]]) g.add(box(wide, h, 3.6, paleStone(), x, 0.1, 2.35));
  // 位を記した品階石
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) g.add(box(0.05, 0.13, 0.035, granite(), s * 0.6, 0.13, 1.75 - i * 0.2));
  // 門の前の広場
  g.add(box(3.6, 0.04, 1.6, mat('#c3b699', { surface: 'sand' }), 0, 0.09, 3.1));
  return g;
}

// 木造の殿舎：朱の柱、格子の窓、青緑の組物、反った瓦屋根
function pavilion({ w, d, h, bays, deep = 2, open = false, roofH, over = 0.32, gable = 0.4, top = true, lift = 0.15 }) {
  const g = group();
  const posts = [];
  const spots = [];
  for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) posts.push([(i / bays - 0.5) * w, (s * d) / 2]);
  for (let i = 1; i < deep; i++) for (const s of [-1, 1]) posts.push([(s * w) / 2, (i / deep - 0.5) * d]);
  for (const [x, z] of posts) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.033, h, 10), red(), x, h / 2, z), box(0.085, 0.03, 0.085, granite(), x, -0.005, z));
  if (!open) {
    g.add(box(w - 0.05, h, d - 0.05, mat('#7d3426')));
    for (let q = 0; q < 4; q++) {
      const [len, off, n] = q % 2 ? [d, w / 2, deep] : [w, d / 2, bays];
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * len;
        const cell = len / n - 0.085;
        const a = (q * Math.PI) / 2;
        const p = group();
        p.add(box(cell, h * 0.66, 0.012, lamp, 0, h * 0.16, off - 0.018), box(cell, h * 0.16, 0.02, teal(), 0, 0, off - 0.018));
        for (let k = 0; k <= 6; k++) p.add(box(0.008, h * 0.66, 0.02, teal(), (k / 6 - 0.5) * cell, h * 0.16, off - 0.014));
        for (let k = 0; k <= 5; k++) p.add(box(cell, 0.008, 0.02, teal(), 0, h * (0.16 + (k / 5) * 0.65), off - 0.014));
        p.position.set(Math.cos(a) * u, 0, -Math.sin(a) * u);
        p.rotation.y = a;
        g.add(p);
      }
    }
  }
  // 丹青の色どりの桁と組物
  g.add(box(w + 0.07, 0.05, d + 0.07, teal(), 0, h - 0.05, 0), box(w + 0.09, 0.02, d + 0.09, mat('#c9793a'), 0, h, 0), box(w + 0.12, 0.09, d + 0.12, mat('#26584f'), 0, h + 0.02, 0));
  const step = 0.095;
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    const [len, off] = q % 2 ? [d, w / 2] : [w, d / 2];
    for (let i = 0; i <= len / step; i++) {
      const u = -len / 2 + i * step;
      for (const [k, out] of [[0, 0.075], [1, 0.11]]) spots.push({ position: [Math.cos(a) * u + Math.sin(a) * (off + out), h + 0.045 + k * 0.045, -Math.sin(a) * u + Math.cos(a) * (off + out)], rotation: [0, a, 0], scale: [0.045, 0.035, 0.1], color: ['#c9793a', '#4f9a8a', '#d8c08a'][(i + k) % 3] });
    }
  }
  g.add(instanced(unit, mat('#fefdfe'), spots));
  g.add(place(tiledRoof(w + over * 2, d + over * 2, roofH ?? h * 0.95, tile(), { ridge: top ? 0.66 : 0.8, lift, gable, trim: ridge() }), 0, h + 0.1, 0));
  return g;
}

// 石の欄干のある月台
function terrace(w, d, h, y, z) {
  const g = group(0, y, z);
  g.add(box(w, h, d, granite()), box(w + 0.05, 0.03, d + 0.05, paleStone(), 0, h - 0.025, 0));
  const posts = [];
  const rails = [];
  const animals = [];
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    const [len, off] = q % 2 ? [d, w / 2] : [w, d / 2];
    const n = Math.round(len / 0.26);
    for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * (len - 0.06);
      const at = (v) => [Math.cos(a) * v + Math.sin(a) * (off - 0.03), -Math.sin(a) * v + Math.cos(a) * (off - 0.03)];
      if (Math.abs(u) < 0.32) continue;
      const [x, zz] = at(u);
      posts.push({ position: [x, h + 0.07, zz], scale: [0.035, 0.14, 0.035] });
      if (Math.abs(u) < 0.6 || i === 0) animals.push({ position: [x, h + 0.17, zz], scale: [0.03, 0.04, 0.03] });
      const v = u + len / n / 2;
      if (i < n && Math.abs(v) > 0.4) {
        const [rx, rz] = at(v);
        rails.push({ position: [rx, h + 0.11, rz], rotation: [0, a, 0], scale: [len / n, 0.022, 0.022] });
      }
    }
    for (let i = 0; i < 4; i++) {
      const s = place(box(0.56, h * (1 - i / 4), 0.07, paleStone()), Math.sin(a) * (off + 0.035 + i * 0.065), 0, Math.cos(a) * (off + 0.035 + i * 0.065), a);
      g.add(s);
    }
    for (const s of [-1, 1]) g.add(place(box(0.045, h * 0.75, 0.24, granite()), Math.sin(a) * (off + 0.12) + Math.cos(a) * s * 0.31, 0, Math.cos(a) * (off + 0.12) - Math.sin(a) * s * 0.31, a));
  }
  g.add(instanced(unit, paleStone(), [...posts, ...rails]), instanced(new THREE.SphereGeometry(1, 8, 6), paleStone(), animals));
  return g;
}
const DECK = 0.13 + 0.26 + 0.24;
const terraces = () => group(0, 0, 0, terrace(3.35, 2.75, 0.26, 0.13, HALL), terrace(2.75, 2.2, 0.24, 0.39, HALL));
// 勤政殿：2層の屋根をもつ正殿
const hallLower = () => place(pavilion({ w: 1.95, d: 1.36, h: 0.56, bays: 5, deep: 5, roofH: 0.34, over: 0.36, gable: 0, top: false }), 0, DECK, HALL);
const hallUpper = () => place(pavilion({ w: 1.62, d: 1.03, h: 0.36, bays: 5, deep: 5, roofH: 0.62, over: 0.4, gable: 0.42, lift: 0.17 }), 0, DECK + 0.86, HALL);

// 回廊：広場を囲む
function corridors() {
  const g = group();
  const wall = mat('#b4573d');
  const run = (len, x, z, turn) => {
    const c = place(group(), x, 0.1, z, turn);
    c.add(box(len, 0.06, 0.42, granite()), box(len, 0.36, 0.04, wall, 0, 0.06, -0.13), box(len, 0.1, 0.05, mat('#d8cfbb'), 0, 0.32, -0.13), box(len, 0.035, 0.05, teal(), 0, 0.4, 0.15));
    const n = Math.round(len / 0.24);
    for (let i = 0; i <= n; i++) c.add(mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.36, 7), red(), (i / n - 0.5) * (len - 0.04), 0.24, 0.15));
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.3, 0], [-0.14, 0.07], [0, 0.18], [0.14, 0.07], [0.3, 0], [0.3, 0.025], [0.14, 0.1], [0, 0.215], [-0.14, 0.1], [-0.3, 0.025]].map(([a, b]) => v2(a, b))), { depth: len + 0.1, bevelEnabled: false });
    roof.translate(0, 0, -(len + 0.1) / 2);
    roof.rotateY(Math.PI / 2);
    c.add(mesh(roof, tile(), 0, 0.43, 0), box(len + 0.1, 0.035, 0.04, ridge(), 0, 0.635, 0));
    for (let i = 0; i < len / 0.09; i++) for (const s of [-1, 1]) {
      const rib = box(0.018, 0.018, 0.3, tile(), -len / 2 + i * 0.09, 0.53, s * 0.15);
      rib.rotation.x = s * 0.58;
      c.add(rib);
    }
    g.add(c);
  };
  const long = COURT.front - COURT.back;
  const mid = (COURT.front + COURT.back) / 2;
  run(long, -COURT.x, mid, Math.PI / 2);
  run(long, COURT.x, mid, -Math.PI / 2);
  run(COURT.x * 2 - 0.4, 0, COURT.back, 0);
  for (const s of [-1, 1]) run(COURT.x - 0.95, s * (COURT.x / 2 + 0.42), COURT.front, Math.PI);
  return g;
}
const innerGate = () => group(0, 0.1, COURT.front, box(1.9, 0.12, 0.95, granite()), place(pavilion({ w: 1.5, d: 0.62, h: 0.44, bays: 3, deep: 2, open: true, roofH: 0.22, over: 0.24, gable: 0, top: false }), 0, 0.12, 0), place(pavilion({ w: 1.25, d: 0.42, h: 0.18, bays: 3, deep: 2, roofH: 0.38, over: 0.27, gable: 0.4 }), 0, 0.72, 0));

// 光化門：石積みの台に3つのアーチ、上に2層の楼閣
function mainGate() {
  const g = group(0, 0.08, 3.95);
  const shape = new THREE.Shape([v2(-1.5, 0), v2(1.5, 0), v2(1.42, 0.86), v2(-1.42, 0.86)]);
  for (const [x, w, h] of [[-0.82, 0.38, 0.52], [0, 0.48, 0.64], [0.82, 0.38, 0.52]]) shape.holes.push(new THREE.Shape(archPoints(w, h, true).map((p) => v2(p.x + x, p.y + 0.001))));
  g.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.8, bevelEnabled: false }), granite(), 0, 0, -0.4));
  const joints = [];
  for (let k = 1; k < 7; k++) for (const s of [-1, 1]) for (const [x0, x1] of k < 5 ? [[-1.46, -1.03], [-0.6, -0.27], [0.27, 0.6], [1.03, 1.46]] : [[-1.44, 1.44]]) joints.push({ position: [(x0 + x1) / 2, k * 0.123, s * 0.402], scale: [x1 - x0, 0.007, 0.004] });
  g.add(instanced(unit, mat('#857e72'), joints));
  // 胸壁と、東西へのびる宮壁
  for (const s of [-1, 1]) g.add(box(2.86, 0.14, 0.05, mat('#9a7b62', { surface: 'stone' }), 0, 0.86, s * 0.37));
  for (const s of [-1, 1]) g.add(box(0.05, 0.14, 0.78, mat('#9a7b62', { surface: 'stone' }), s * 1.4, 0.86, 0), place(box(1.5, 0.42, 0.14, granite()), s * 2.18, 0, 0.02, 0), box(1.52, 0.05, 0.24, tile(), s * 2.18, 0.42, 0.02));
  g.add(place(pavilion({ w: 1.95, d: 0.5, h: 0.32, bays: 3, deep: 2, roofH: 0.2, over: 0.22, gable: 0, top: false }), 0, 0.86, 0), place(pavilion({ w: 1.72, d: 0.34, h: 0.18, bays: 3, deep: 2, roofH: 0.38, over: 0.26, gable: 0.42, lift: 0.17 }), 0, 1.34, 0));
  // 獬豸（ヘチ）の石像
  for (const s of [-1, 1]) {
    const h = group(s * 1.25, 0, 0.72);
    const body = mesh(new THREE.SphereGeometry(0.1, 12, 9), paleStone(), 0, 0.25, 0);
    body.scale.set(0.85, 1.1, 1);
    h.add(box(0.26, 0.13, 0.32, granite()), body, mesh(new THREE.SphereGeometry(0.075, 12, 9), paleStone(), 0, 0.39, 0.05), box(0.05, 0.1, 0.05, paleStone(), -0.05, 0.13, 0.08), box(0.05, 0.1, 0.05, paleStone(), 0.05, 0.13, 0.08));
    g.add(h);
  }
  return g;
}

// 慶会楼：池に浮かぶ、石柱の並ぶ楼閣
function pondWest() {
  const g = group(POND[0], 0, POND[1]);
  g.add(box(2.3, 0.1, 2.75, granite(), 0, 0.06, 0), box(2.14, 0.03, 2.59, water('#4b7a72'), 0, 0.145, 0), box(1.42, 0.17, 1.72, granite(), 0.12, 0.06, 0));
  for (const z of [-0.45, 0.45]) g.add(box(0.5, 0.05, 0.2, paleStone(), 0.95, 0.19, z));
  return g;
}
function gyeonghoeru() {
  const g = place(group(), POND[0] + 0.12, 0.23, POND[1], Math.PI / 2);
  for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) g.add(box(0.05, 0.42, 0.05, paleStone(), (i / 5 - 0.5) * 1.42, 0, (k / 4 - 0.5) * 1.12));
  g.add(box(1.6, 0.05, 1.3, mat('#7d3426'), 0, 0.42, 0));
  const rail = [];
  for (const s of [-1, 1]) rail.push({ position: [0, 0.54, s * 0.63], scale: [1.58, 0.02, 0.02] }, { position: [s * 0.78, 0.54, 0], scale: [0.02, 0.02, 1.28] });
  g.add(instanced(unit, teal(), rail), place(pavilion({ w: 1.42, d: 1.12, h: 0.4, bays: 6, deep: 5, open: true, roofH: 0.66, over: 0.36, gable: 0.42, lift: 0.16 }), 0, 0.47, 0));
  return g;
}

// 香遠亭：丸い池の小島に立つ、六角の楼閣と橋
function hexagon() {
  const g = group(HEX[0], 0, HEX[1]);
  g.add(mesh(new THREE.CylinderGeometry(1.15, 1.2, 0.1, 48), granite(), 0, 0.11, 0), mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.03, 48), water('#4b7a72'), 0, 0.155, 0), mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.16, 24), mat('#6d8040', { surface: 'grass' }), 0, 0.16, 0));
  const tier = (r, h, y, roof) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 8), red(), Math.cos(a) * r, y + h / 2, Math.sin(a) * r));
    }
    g.add(mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.88, h * 0.9, 6), lamp, 0, y + h * 0.45, 0), mesh(new THREE.CylinderGeometry(r * 1.1, r * 1.04, 0.06, 6), teal(), 0, y + h, 0));
    // 6枚の反った屋根
    const pos = [];
    const at = (k, u, t) => {
      const [a0, a1] = [(k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2];
      const R = r * 1.62 * (1 - t) + 0.02;
      const m = (u + 1) / 2;
      return [(Math.cos(a0) * (1 - m) + Math.cos(a1) * m) * R, roof * (t * 0.45 + t * t * 0.55) + 0.09 * Math.abs(u) ** 3 * (1 - t) ** 2, (Math.sin(a0) * (1 - m) + Math.sin(a1) * m) * R];
    };
    for (let k = 0; k < 6; k++) for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) {
      const [u0, u1, t0, t1] = [i / 5 - 1, (i + 1) / 5 - 1, j / 8, (j + 1) / 8];
      pos.push(...at(k, u0, t0), ...at(k, u1, t1), ...at(k, u1, t0), ...at(k, u0, t0), ...at(k, u0, t1), ...at(k, u1, t1));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    geo.computeVertexNormals();
    g.add(mesh(geo, mat('#4a4f53', { surface: 'stone', side: THREE.DoubleSide }), 0, y + h + 0.02, 0));
  };
  tier(0.28, 0.3, 0.24, 0.16);
  tier(0.22, 0.24, 0.66, 0.32);
  g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), granite(), 0, 1.24, 0));
  for (let i = 0; i < 9; i++) g.add(box(0.2, 0.02, 0.1, mat('#d8cfbb'), 0, 0.22 + Math.sin(((i + 0.5) / 9) * Math.PI) * 0.09, 0.42 + i * 0.085));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.add(box(0.015, 0.1, 0.015, mat('#d8cfbb'), s * 0.095, 0.24 + Math.sin(((i * 2 + 0.5) / 9) * Math.PI) * 0.09, 0.44 + i * 0.165));
  return g;
}

function blossoms() {
  const free = (x, z) => !inCourt(x, z, 0.35) && Math.hypot((x - POND[0]) / 1.35, (z - POND[1]) / 1.65) > 1 && Math.hypot(x - HEX[0], z - HEX[1]) > 1.4 && land(x, z) < 0.7;
  const spots = scatter(24, { seed: 72, radius: 5.5, size: [0.3, 0.44], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => free(x, z) && z > -3.2 });
  const r = rng(73);
  const crowns = spots.flatMap(([x, y, z, s]) => Array.from({ length: 4 }, (_, i) => ({ position: [x + (r() - 0.5) * s * 1.2, y + s * (1.35 + (i % 2) * 0.5), z + (r() - 0.5) * s * 1.2], scale: s * (0.62 + r() * 0.25), rotation: [r(), r() * 6, 0], color: ['#f3c9d3', '#f7dfe2', '#eab3c2'][Math.floor(r() * 3)] })));
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.06, 0.1, 1, 6), mat('#5a443a'), spots.map(([x, y, z, s]) => ({ position: [x, y + s * 0.6, z], scale: [s, s * 1.4, s] }))), instanced(clumpGeometry('blossom', 90), leafMat('blossom'), crowns));
}

// 守門将の列と、韓服の人たち
function guards() {
  const line = [];
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) line.push([s * (0.5 + i * 0.16), 0.11, 4.72, i % 2 ? '#2f5f9a' : '#b8352b']);
  const g = group(0, 0, 0, people(line, { s: 1.15 }), people([[0.9, 0.17, 1.3, '#d9688f'], [1.05, 0.17, 1.2, '#4f9a8a'], [-1.2, 0.17, 0.75, '#e2b83c'], [-1.35, 0.17, 0.9, '#8f5fa0'], [0.75, 0.17, 0.4, '#e4ddca']], { s: 1.05 }));
  const cloths = [];
  for (const [i, x] of [-1.5, -1.32, 1.32, 1.5].entries()) {
    g.add(mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.72, 5), mat('#5d4330'), x, 0.45, 4.72));
    cloths.push(box(0.16, 0.2, 0.006, mat(['#b8352b', '#e2b83c', '#2f5f9a', '#e8e2d2'][i]), x + 0.085, 0.6, 4.72));
  }
  g.add(...cloths);
  return g;
}

function lanterns() {
  const g = group();
  const lights = [];
  const cords = [];
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = 1.65 - i * 0.24;
    if (z < 0.35) continue;
    lights.push({ position: [s * 0.95, 0.52, z], scale: [0.045, 0.06, 0.045] });
    cords.push({ position: [s * 0.95, 0.33, z], scale: [0.012, 0.42, 0.012] });
  }
  for (let i = 0; i < 12; i++) lights.push({ position: [(i / 11 - 0.5) * 2.2, 0.98 + 0.08 * Math.abs(i / 5.5 - 1), 4.42], scale: [0.032, 0.042, 0.032] });
  g.add(instanced(new THREE.SphereGeometry(1, 12, 9), lantern, lights), instanced(unit, mat('#5d4330'), cords), birds(7, [0, 3.6, -0.8]));
  return g;
}

export default class Gyeongbokgung extends StagedWorld {
  static staticParts = ['island', 'court', 'terraces', 'hallLower', 'hallUpper', 'corridors', 'innerGate', 'mainGate', 'pond', 'gyeonghoeru', 'hexagon', 'guards'];
  constructor(scene) {
    const wild = (x, z) => !inCourt(x, z, 0.2) && Math.hypot((x - POND[0]) / 1.25, (z - POND[1]) / 1.5) > 1 && Math.hypot(x - HEX[0], z - HEX[1]) > 1.3;
    super(scene, getWorld('gyeongbok').stages, {
      island: islandBase({ seed: 45, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8f877b' }),
      mountain: ground(),
      grass: grass(roundOutline(45), { seed: 45, count: 2400, height: 0.1, heightAt: land, avoid: (x, z) => !wild(x, z) }),
      pines: trees(scatter(70, { seed: 71, radius: 5.6, size: [0.16, 0.32], y: (x, z) => land(x, z) - 0.05, ok: (x, z) => wild(x, z) && z < -2.6 }), { colors: ['#3f6034', '#4d6d3a', '#365430', '#5a7540'], seed: 74 }),
      court: court(),
      terraces: terraces(),
      hallLower: hallLower(),
      innerGate: innerGate(),
      corridors: corridors(),
      hallUpper: hallUpper(),
      pond: pondWest(),
      gyeonghoeru: gyeonghoeru(),
      mainGate: mainGate(),
      hexagon: hexagon(),
      blossoms: blossoms(),
      guards: guards(),
      complete: lanterns(),
    });
  }

  tick(minutes, time) {
    const lit = minutes >= 600 && ambience.night;
    lamp.emissive.set(lit ? '#c98a3a' : '#000000');
    lantern.emissive.set(lit ? '#ff5a32' : '#000000');
    flock(this.parts.complete.children[2], time);
  }
}

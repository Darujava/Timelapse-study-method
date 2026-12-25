// ギザのピラミッド：石を一段ずつ積んだ3つの大ピラミッドと、スフィンクス
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, lattice, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, datePalms, scatter } from './monument-kit.js';
import { camel, hull, lake, painted, people, place, terrain, unit } from './scenery-kit.js';
import { surfaceMaterial } from './surface.js';
import { getWorld } from './worlds.js';

const SOIL = ['#d0ad78', '#b8925f'];
const lime = () => mat('#c8ac7e', { surface: 'stone' });
const pale = () => mat('#d8c096', { surface: 'stone' });
const dark = () => mat('#9c8058', { surface: 'stone' });
const block = surfaceMaterial('stone', { color: '#ffffff', vertexColors: true }); // ピラミッドの石。夜は下から照らす
const lamp = new THREE.MeshStandardMaterial({ color: '#cbb48c', roughness: 0.8 }); // 投光器

const KHUFU = { x: 2.2, z: -2.4, half: 1.55, h: 2.0 };
const KHAFRE = { x: -1.2, z: -1.4, half: 1.5, h: 2.06 };
const MENKAURE = { x: -3.6, z: 1.25, half: 0.82, h: 1.02 };
const QUEENS = [[-4.15, 2.72], [-3.47, 2.89], [-2.79, 3.06]];
const SPHINX = [1.75, 1.3];
const TEMPLE = [2.75, 0.02];

// 手前の角に、ナイル川の水辺
const WATER = 0.13;
const river = (x, z) => {
  const n = (x + z) / Math.SQRT2 - 4.35;
  const t = (x - z) / Math.SQRT2;
  return 1 - Math.hypot(n / 0.62, t / 2.35); // 正：川の中
};
const PITS = [[KHUFU, 0.35], [KHAFRE, 0.35], [MENKAURE, 0.3]];
const land = (x, z) => {
  const flat = PITS.reduce((k, [p, gap]) => Math.min(k, smooth(p.half, p.half + gap + 0.5, Math.max(Math.abs(x - p.x), Math.abs(z - p.z)))), 1) * smooth(0.5, 1.2, Math.hypot((x - SPHINX[0]) * 0.55, z - SPHINX[1])) * smooth(0.6, 1.3, Math.hypot(x - TEMPLE[0], z - TEMPLE[1]));
  const wet = smooth(-0.9, -0.1, river(x, z));
  const dune = Math.max(0, fbm3(x * 0.4, 7, z * 0.4, 3) + 0.12) * 0.75 + (1 - Math.abs(Math.sin(x * 0.9 + z * 0.5 + fbm3(x * 0.5, 2, z * 0.5, 2) * 3))) * 0.1;
  return 0.17 + dune * flat * (1 - wet) * smooth(5.9, 4.9, Math.hypot(x, z)) - smooth(-0.08, 0.28, river(x, z)) * 0.42;
};
function sand() {
  const [a, b, c, green, mud] = [...SOIL, '#dfc293', '#6f8040', '#6d5a3c'].map((v) => new THREE.Color(v));
  return terrain(land, (col, x, y, z) => {
    col.copy(a).lerp(b, smooth(-0.15, 0.3, fbm3(x * 0.7, 2, z * 0.7, 4))).lerp(c, smooth(0.22, 0.5, y));
    const k = river(x, z);
    col.lerp(green, smooth(-0.62, -0.3, k + fbm3(x * 2, 4, z * 2, 3) * 0.3)).lerp(mud, smooth(-0.1, 0.02, k));
  }, { seed: 71, base: SOIL, surface: 'sand' });
}

// ---- ピラミッド ----
// 石の段を from〜to（0〜1）の高さまで積む。casing：その高さより上に、なめらかな化粧石が残る
function pyramid({ half, h }, { rows, from = 0, to = 1, casing = 2, seed = 1, size = 0.085, tint = '#c4a677' }) {
  const r = rng(seed);
  const pos = [];
  const col = [];
  const [base, light, deep, cap] = [tint, '#dcc59a', '#94784f', '#e2d3b4'].map((v) => new THREE.Color(v));
  const c = new THREE.Color();
  const step = h / rows;
  const i0 = Math.round(from * rows);
  const i1 = Math.round(to * rows);
  const quad = (q, p, low, high) => {
    const [cs, sn] = [Math.cos((q * Math.PI) / 2), Math.sin((q * Math.PI) / 2)];
    const v = p.map(([x, y, z]) => [x * cs + z * sn, y, -x * sn + z * cs]);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...v[k]);
      const m = k < 2 ? low : high;
      col.push(c.r * m, c.g * m, c.b * m);
    }
  };
  for (let i = i0; i < i1; i++) {
    const s = half * (1 - i / rows);
    const s2 = half * (1 - (i + 1) / rows);
    const [y0, y1] = [i * step, (i + 1) * step];
    for (let q = 0; q < 4; q++) {
      const n = Math.max(1, Math.round((2 * s) / (size * (0.85 + r() * 0.4))));
      for (let k = 0; k < n; k++) {
        const [a, b] = [-s + (2 * s * k) / n, -s + (2 * s * (k + 1)) / n];
        const mid = (a + b) / 2;
        c.copy(base).lerp(light, r() * 0.7).lerp(deep, r() ** 3 * 0.7);
        const smoothPart = i / rows > casing + noise3(mid * 2.4 + q * 7, 3, seed) * 0.12;
        if (smoothPart) {
          c.lerp(cap, 0.75);
          const o = 0.028;
          const [w0, w1] = [(s + o) / s, s2 > 0 ? (s2 + o) / s : o / s];
          quad(q, [[a * w0, y0, s + o], [b * w0, y0, s + o], [b * w1, y1, s2 + o], [a * w1, y1, s2 + o]], 0.95, 1);
          continue;
        }
        const worn = r() < 0.07 ? 0.022 : 0;
        const z = s - r() * 0.012 - worn;
        const top = y1 - r() * step * 0.12;
        quad(q, [[a, y0, z], [b, y0, z], [b, top, z], [a, top, z]], 0.66, 1);
        quad(q, [[a, top, z], [b, top, z], [b, top, s2 - 0.04], [a, top, s2 - 0.04]], 1.05, 0.8);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.computeVertexNormals();
  const skin = mesh(geo, block);
  skin.userData.noMerge = true;
  // 石のすき間から向こうが見えないように、中に芯を入れる
  const inner = (y) => Math.max(0.001, half * (1 - y / h) - 0.045) * Math.SQRT2;
  const [y0, y1] = [i0 * step, Math.min(i1 * step - step * 0.3, h - 0.08)];
  const core = mesh(new THREE.CylinderGeometry(inner(y1), inner(y0), y1 - y0, 4, 1).rotateY(Math.PI / 4), dark(), 0, (y0 + y1) / 2, 0);
  return group(0, 0, 0, skin, core);
}
const at = (p, options) => group(p.x, 0.15, p.z, pyramid(p, options));

// ふもとに崩れ落ちた石と、敷石
function rubble() {
  const r = rng(5);
  const rocks = [];
  const slabs = [];
  for (const [p, n] of [[KHUFU, 90], [KHAFRE, 90], [MENKAURE, 50]]) {
    for (let i = 0; i < n; i++) {
      const [q, u] = [Math.floor(r() * 4) * (Math.PI / 2), (r() - 0.5) * 2 * p.half];
      const d = p.half + 0.03 + r() ** 2 * 0.28;
      const s = 0.018 + r() * 0.035;
      rocks.push({ position: [p.x + u * Math.cos(q) + d * Math.sin(q), 0.17 + s * 0.3, p.z - u * Math.sin(q) + d * Math.cos(q)], rotation: [r() * 0.5, r() * 3, r() * 0.5], scale: [s * 1.6, s * 1.1, s * 1.3], color: ['#ffffff', '#e6d8c0', '#cdbb9c'][i % 3] });
    }
    for (let i = 0; i < 40; i++) slabs.push({ position: [p.x + p.half + 0.12 + (i % 2) * 0.15, 0.175, p.z - p.half + (Math.floor(i / 2) + 0.5) * (p.half / 10)], scale: [0.14, 0.03, p.half / 10 - 0.01], color: r() > 0.5 ? '#ffffff' : '#e4d6bd' });
  }
  return group(0, 0, 0, instanced(unit, lime(), rocks), instanced(unit, pale(), slabs));
}
const queens = () => group(0, 0, 0, ...QUEENS.map(([x, z], i) => at({ x, z, half: 0.27, h: [0.24, 0.27, 0.33][i] }, { rows: [7, 8, 11][i], seed: 30 + i, size: 0.06 })));

// ---- スフィンクス（+x を向く） ----
// 断面 [x, y, 幅の半分, 高さの半分] を前から後ろへつなぐ
const pow = (v, p) => Math.sign(v) * Math.abs(v) ** p;
function strata(c, x, y, z) {
  const layer = noise3(1, y * 13 + fbm3(x, 2, z, 2) * 0.7, 4);
  c.set('#c9a974').lerp(new THREE.Color('#a07f52'), smooth(0.05, 0.45, layer) * 0.8).lerp(new THREE.Color('#dcc498'), smooth(-0.1, -0.45, layer) * 0.6);
}
function loft(sections, square = 0.75, worn = 1) {
  const rows = [];
  const STEPS = 5;
  const curve = new THREE.CatmullRomCurve3(sections.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const sizes = new THREE.CatmullRomCurve3(sections.map(([, , w, h]) => new THREE.Vector3(w, h, 0)));
  const n = (sections.length - 1) * STEPS;
  for (let j = 0; j <= n; j++) {
    const [p, s] = [curve.getPoint(j / n), sizes.getPoint(j / n)];
    rows.push(Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      const y = p.y + pow(Math.sin(a), square) * s.y;
      const k = 1 + noise3(1, y * 13, 4) * 0.13 * worn + fbm3(p.x * 4, y * 4, Math.cos(a) * 2, 3) * 0.1 * worn;
      return [p.x, y, pow(Math.cos(a), square) * s.x * k];
    }));
  }
  return painted(paint(lattice(rows, null), strata), 'sand');
}
// 高さごとの輪 [y, 前後, 左右, まんなかの x] を上から下へつなぐ
function rings(list, colorAt = strata) {
  const rows = list.map(([y, rx, rz, cx]) => Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2;
    return [cx + pow(Math.cos(a), 0.85) * rx, y, pow(Math.sin(a), 0.85) * rz];
  }));
  return painted(paint(lattice(rows, null), colorAt), 'sand');
}
function sphinxBody() {
  const g = group(SPHINX[0], 0.15, SPHINX[1]);
  g.add(loft([[0.56, 0.24, 0.02, 0.05], [0.53, 0.24, 0.15, 0.2], [0.4, 0.25, 0.19, 0.26], [0.1, 0.22, 0.185, 0.23], [-0.3, 0.2, 0.19, 0.21], [-0.66, 0.21, 0.235, 0.23], [-0.86, 0.18, 0.2, 0.19], [-0.95, 0.15, 0.03, 0.04]]));
  for (const s of [-1, 1]) {
    const paw = loft([[1.14, 0.07, 0.02, 0.03], [1.1, 0.08, 0.07, 0.075], [0.98, 0.075, 0.072, 0.075], [0.7, 0.075, 0.066, 0.08], [0.4, 0.09, 0.07, 0.1]], 0.6, 0.6);
    paw.position.z = s * 0.15;
    const haunch = loft([[-0.25, 0.1, 0.02, 0.05], [-0.36, 0.13, 0.07, 0.13], [-0.6, 0.16, 0.09, 0.17], [-0.82, 0.12, 0.07, 0.12], [-0.9, 0.1, 0.02, 0.05]], 0.9);
    haunch.position.z = s * 0.23;
    const foot = loft([[0.02, 0.05, 0.02, 0.03], [-0.03, 0.055, 0.05, 0.05], [-0.4, 0.05, 0.05, 0.055]], 0.6, 0.5);
    foot.position.z = s * 0.29;
    g.add(paw, haunch, foot);
  }
  // 前足の間の石碑と、まわりの囲い
  g.add(box(0.03, 0.17, 0.1, dark(), 0.72, 0, 0));
  for (const [x, z, w, d] of [[0.0, -0.72, 2.3, 0.1], [-1.13, -0.02, 0.1, 1.3], [-0.2, 0.68, 1.9, 0.1]]) g.add(box(w, 0.1, d, lime(), x, 0, z));
  return g;
}
function sphinxHead() {
  const g = group(SPHINX[0] + 0.4, 0.15, SPHINX[1]);
  const [cloth, line, tan] = ['#c9aa74', '#a08152', '#bf9b66'].map((v) => new THREE.Color(v));
  const striped = (c, x, y, z) => {
    strata(c, x, y, z);
    c.lerp(cloth, 0.85).lerp(line, smooth(0.2, 0.7, Math.sin(y * 150 + Math.abs(z) * 60)) * 0.55);
  };
  // 頭巾：頭のてっぺんから、両わきへ広がって肩へ
  g.add(rings([[0.965, 0.01, 0.01, -0.02], [0.96, 0.07, 0.08, -0.02], [0.935, 0.115, 0.125, -0.015], [0.88, 0.14, 0.155, -0.015], [0.8, 0.14, 0.185, -0.025], [0.7, 0.125, 0.215, -0.04], [0.6, 0.11, 0.235, -0.05], [0.52, 0.11, 0.23, -0.05], [0.47, 0.13, 0.19, -0.04], [0.38, 0.16, 0.16, -0.03]], striped));
  // 顔と首
  const face = [[0.9, 0.05, 0.06, 0.07], [0.875, 0.078, 0.098, 0.072], [0.82, 0.092, 0.112, 0.075], [0.75, 0.098, 0.116, 0.078], [0.68, 0.095, 0.106, 0.075], [0.63, 0.085, 0.08, 0.068], [0.6, 0.06, 0.058, 0.05], [0.52, 0.06, 0.07, 0.03], [0.42, 0.09, 0.11, 0.03]];
  g.add(rings(face, (c, x, y, z) => { strata(c, x, y, z); c.lerp(tan, 0.7); }));

  const [skin, shadow] = [mat('#c2a06a', { surface: 'sand' }), mat('#7d6340')];
  const part = (material, x, y, z, sx, sy, sz) => {
    const m = mesh(new THREE.SphereGeometry(1, 12, 9), material, x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
  };
  for (const s of [-1, 1]) {
    part(shadow, 0.152, 0.79, s * 0.047, 0.012, 0.011, 0.024); // 目
    part(skin, 0.15, 0.812, s * 0.047, 0.018, 0.009, 0.034); // 眉
    part(skin, 0.145, 0.735, s * 0.05, 0.022, 0.026, 0.028); // ほお
    part(skin, 0.075, 0.77, s * 0.124, 0.02, 0.036, 0.012); // 耳
  }
  part(shadow, 0.173, 0.752, 0, 0.007, 0.02, 0.016); // 欠けた鼻
  part(skin, 0.166, 0.705, 0, 0.012, 0.008, 0.032); // 口
  part(skin, 0.163, 0.69, 0, 0.012, 0.008, 0.026);
  part(skin, 0.142, 0.655, 0, 0.022, 0.02, 0.03); // あご
  return g;
}

// 河岸神殿と、ピラミッドへ続く参道
function temple() {
  const g = group();
  const r = rng(11);
  const stones = [];
  const add = (x, y, z, sx, sy, sz) => stones.push({ position: [x, y + sy / 2, z], scale: [sx, sy, sz], color: ['#ffffff', '#e9dcc6', '#d6c5a8'][Math.floor(r() * 3)] });
  const wall = (x0, z0, x1, z1, h, thick) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 0.19);
    for (let j = 0; j * 0.11 < h; j++) for (let i = 0; i < n; i++) {
      if ((j + 1) * 0.11 > h - 0.01 && r() < 0.35) continue; // 上の段は、ところどころ崩れている
      const t = (i + 0.5) / n;
      const along = x0 === x1;
      add(x0 + (x1 - x0) * t, j * 0.11, z0 + (z1 - z0) * t, along ? thick - r() * 0.02 : len / n - 0.008, 0.106, along ? len / n - 0.008 : thick - r() * 0.02);
    }
  };
  const [cx, cz] = TEMPLE;
  wall(cx - 0.55, cz - 0.5, cx + 0.55, cz - 0.5, 0.44, 0.14);
  wall(cx - 0.55, cz + 0.5, cx + 0.55, cz + 0.5, 0.44, 0.14);
  wall(cx - 0.55, cz - 0.43, cx - 0.55, cz + 0.43, 0.44, 0.14);
  wall(cx + 0.55, cz - 0.43, cx + 0.55, cz - 0.1, 0.44, 0.14);
  wall(cx + 0.55, cz + 0.1, cx + 0.55, cz + 0.43, 0.44, 0.14);
  for (const x of [-0.3, -0.05, 0.2]) {
    for (const z of [-0.2, 0.2]) add(cx + x, 0, cz + z, 0.075, 0.34, 0.075);
    add(cx + x, 0.34, cz, 0.08, 0.07, 0.5);
  }
  // スフィンクスの前の、低い神殿跡
  const [sx, sz] = [SPHINX[0] + 1.75, SPHINX[1]];
  wall(sx - 0.35, sz - 0.42, sx + 0.35, sz - 0.42, 0.22, 0.11);
  wall(sx - 0.35, sz + 0.42, sx + 0.35, sz + 0.42, 0.22, 0.11);
  wall(sx + 0.35, sz - 0.36, sx + 0.35, sz + 0.36, 0.22, 0.11);
  for (const x of [-0.18, 0.1]) for (const z of [-0.22, 0, 0.22]) add(sx + x, 0, sz + z, 0.08, 0.16 + r() * 0.08, 0.08);
  const all = instanced(unit, mat('#c8ac7e', { surface: 'sand' }), stones);
  all.position.y = 0.16;
  g.add(all);
  return g;
}
function causeway() {
  const slabs = [];
  const edges = [];
  const r = rng(3);
  const [a, b] = [[KHAFRE.x + KHAFRE.half + 0.1, KHAFRE.z + 0.5], [TEMPLE[0] - 0.65, TEMPLE[1]]];
  const turn = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  const N = 14;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const y = Math.max(0.17, land(x, z));
    for (const k of [-1, 0, 1]) slabs.push({ position: [x + Math.sin(turn) * k * 0.1, y, z + Math.cos(turn) * k * 0.1], rotation: [0, turn, 0], scale: [0.135, 0.06, 0.095], color: r() > 0.5 ? '#ffffff' : '#e2d3ba' });
    for (const s of [-1, 1]) if (r() > 0.18) edges.push({ position: [x + Math.sin(turn) * s * 0.185, y + 0.03, z + Math.cos(turn) * s * 0.185], rotation: [0, turn, 0], scale: [0.13, 0.08 + r() * 0.06, 0.06] });
  }
  return group(0, 0, 0, instanced(unit, pale(), slabs), instanced(unit, lime(), edges));
}
// 貴族の墓（マスタバ）が並ぶ
function mastabas() {
  const g = group();
  const doors = [];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) {
    const [x, z] = [4.05 + i * 0.42, -1.75 + k * 0.62];
    if (Math.hypot(x, z) > 5.25) continue;
    const m = mesh(new THREE.CylinderGeometry(0.2, 0.235, 0.17, 4, 1).rotateY(Math.PI / 4), (i + k) % 2 ? lime() : pale(), x, land(x, z) + 0.06, z);
    m.scale.z = 1.5;
    g.add(m);
    doors.push({ position: [x + 0.156, land(x, z) + 0.045, z], rotation: [0, 0, 0.14], scale: [0.02, 0.1, 0.06] });
  }
  g.add(instanced(unit, mat('#5d4830'), doors));
  return g;
}

// ナイル川と、帆かけ舟（ファルーカ）
const nile = () => {
  const m = lake((u, v) => land((4.35 + u * 0.62 - v * 2.35) / Math.SQRT2, (4.35 + u * 0.62 + v * 2.35) / Math.SQRT2), WATER, { radius: 1.08, deep: '#2f6a70', shallow: '#7fa58c', depth: 0.3 });
  m.scale.set(0.62, 1, 2.35);
  return place(m, 4.35 / Math.SQRT2, 0, 4.35 / Math.SQRT2, -Math.PI / 4);
};
function felucca(s, sailColor) {
  const g = group();
  g.add(hull(0.72 * s, 0.2 * s, 0.09 * s, mat('#e9e2d2')));
  const wood = mat('#7a5534', { surface: 'wood' });
  g.add(beam([0.1 * s, 0.05 * s, 0], [0.1 * s, 0.62 * s, 0], 0.011 * s, wood), beam([0.3 * s, 0.2 * s, 0], [-0.12 * s, 1.12 * s, 0.02 * s], 0.009 * s, wood));
  // 風をはらんだ三角の帆
  const [A, B, C] = [[0.3, 0.2], [-0.12, 1.12], [-0.36, 0.22]];
  const pos = [];
  const N = 8;
  const p = (u, v) => {
    const [x, y] = [0, 1].map((k) => (A[k] + (B[k] - A[k]) * u) * (1 - v) + (A[k] + (B[k] - A[k]) * u + (C[k] - A[k]) * (1 - u)) * v);
    return [x * s, y * s, Math.sin(Math.PI * u) * Math.sin(Math.PI * v * 0.9) * 0.13 * s];
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const [a, b, c, d] = [p(i / N, j / N), p((i + 1) / N, j / N), p((i + 1) / N, (j + 1) / N), p(i / N, (j + 1) / N)];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  g.add(mesh(geo, mat(sailColor, { side: THREE.DoubleSide })), people([[-0.2 * s, 0.05 * s, 0, '#e8e4da']], { s: 0.8 * s }));
  return g;
}

const dry = (x, z) => PITS.every(([p, gap]) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) > p.half + gap) && river(x, z) < -0.7 && Math.hypot((x - SPHINX[0] - 0.4) * 0.5, z - SPHINX[1]) > 0.95 && Math.hypot(x - TEMPLE[0], z - TEMPLE[1]) > 0.95 && !(x > 3.6 && z < 0) && !QUEENS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.55);
const bank = (x, z) => river(x, z) < -0.06 && river(x, z) > -0.6;

// 見学者と、投光器
function visitors() {
  const g = group();
  const list = [[0.75, -0.55], [0.95, -0.6], [3.1, 0.72], [3.0, 0.85], [2.2, 2.3], [2.4, 2.35], [1.5, 2.35], [-0.6, 0.6], [-0.4, 0.55], [0.3, 0.9]];
  g.add(people(list.map(([x, z], i) => [x, land(x, z), z, ['#3f6a8a', '#c9584a', '#ece4d3', '#d9a441', '#4f7a5a'][i % 5]])));
  return g;
}
function floodlights() {
  const spots = [];
  for (const [p] of PITS) for (const u of [-0.7, 0, 0.7]) spots.push([p.x + p.half + 0.42, p.z + u * p.half], [p.x + u * p.half, p.z + p.half + 0.42]);
  for (const x of [-0.6, 0, 0.6]) spots.push([SPHINX[0] + x, SPHINX[1] + 0.86]);
  return instanced(unit, lamp, spots.map(([x, z]) => ({ position: [x, land(x, z) + 0.035, z], rotation: [0.4, 0.7, 0], scale: [0.06, 0.05, 0.05] })));
}

export default class Giza extends StagedWorld {
  static staticParts = ['island', 'khufuLow', 'khufuMid', 'khufuTop', 'khafreLow', 'khafreTop', 'menkaure', 'queens', 'sphinxBody', 'sphinxHead', 'mastabas'];
  constructor(scene) {
    const r = rng(72);
    super(scene, getWorld('giza').stages, {
      island: islandBase({ seed: 71, top: SOIL[0], top2: SOIL[1], surface: 'sand', rock: '#a88a62', soil: '#a07c50', moss: '#b39668' }),
      sand: sand(),
      stones: instanced(rockGeometry(43, 3), rockMat(), scatter(70, { seed: 74, radius: 5.6, size: [0.02, 0.09], ok: dry }).map(([x, , z, s]) => ({ position: [x, land(x, z), z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.3, s * 0.8, s], color: ['#c3a474', '#a98a5e', '#d5bb8e'][Math.floor(r() * 3)] }))),
      khufuLow: at(KHUFU, { rows: 46, to: 0.3, seed: 21 }),
      nile: group(0, 0, 0, nile(), grass(roundOutline(71), { seed: 71, count: 1500, height: 0.13, colors: ['#7c8f42', '#647c36', '#93a050'], heightAt: land, avoid: (x, z) => !bank(x, z) })),
      khufuMid: at(KHUFU, { rows: 46, from: 0.3, to: 0.65, seed: 22 }),
      khufuTop: at(KHUFU, { rows: 46, from: 0.65, to: 0.97, seed: 23 }),
      palms: datePalms(scatter(26, { seed: 75, radius: 5.5, size: [0.28, 0.44], y: land, ok: (x, z) => bank(x, z) && Math.abs(x - z) > 1.9 })),
      khafreLow: at(KHAFRE, { rows: 46, to: 0.45, seed: 24, tint: '#bf9f6f' }),
      khafreTop: at(KHAFRE, { rows: 46, from: 0.45, seed: 25, casing: 0.76, tint: '#bf9f6f' }),
      rubble: rubble(),
      sphinxBody: sphinxBody(),
      sphinxHead: sphinxHead(),
      menkaure: at(MENKAURE, { rows: 26, seed: 26, size: 0.075, tint: '#b99a6c' }),
      temple: temple(),
      causeway: causeway(),
      queens: queens(),
      mastabas: mastabas(),
      camels: group(0, 0, 0, camel(-0.9, land(-0.9, 1.6) - 0.05, 1.6, 0.3, null, true), ...['#a3352c', '#2f5f7a', '#b9822f'].map((c) => camel(0, 0, 0, 0, c))),
      felucca: group(0, 0, 0, felucca(1, '#f4eee0'), felucca(0.8, '#ead9bd')),
      visitors: visitors(),
      complete: floodlights(),
    });
    for (const c of [...this.parts.camels.children, ...this.parts.felucca.children]) mergeStatic(c);
  }

  tick(minutes, time) {
    const lit = minutes >= 600 && ambience.night;
    lamp.emissive.set(lit ? '#ffd08a' : '#000000');
    block.emissive.set(lit ? '#7a4c14' : '#000000');
    // 隊商は、砂丘の上を輪になって歩く
    this.parts.camels.children.slice(1).forEach((c, i) => {
      const a = time * 0.05 - i * 0.24;
      const [x, z] = [-0.9 + Math.cos(a) * 1.35, 2.75 + Math.sin(a) * 1.05];
      c.position.set(x, land(x, z) + Math.abs(Math.sin(time * 2 + i)) * 0.01, z);
      c.rotation.y = -Math.atan2(Math.cos(a) * 1.05, -Math.sin(a) * 1.35);
    });
    this.parts.felucca.children.forEach((b, i) => {
      const t = Math.sin(time * 0.06 + i * 2.6) * 1.25;
      const n = 4.35 + (i ? -0.17 : 0.14);
      b.position.set((n + t) / Math.SQRT2, WATER - 0.02 + Math.sin(time * 0.9 + i) * 0.006, (n - t) / Math.SQRT2);
      b.rotation.set(Math.sin(time * 0.7 + i) * 0.03, Math.PI / 4 + (Math.cos(time * 0.06 + i * 2.6) > 0 ? 0 : Math.PI), 0);
    });
  }
}

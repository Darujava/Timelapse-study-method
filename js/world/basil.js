// 聖ワシリイ大聖堂：赤の広場に立つ、色とりどりの玉ねぎ屋根の聖堂
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, burst, fireworks, flock, hull, people, place, terrain, unit } from './scenery-kit.js';
import { cone, firs, gable, glow, hip, lampposts, light, openWater, pack, prism, slab, wallRow, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#6f8a45', '#54713a'];
const brick = glow('#a8503a', 0.85);
const lamp = glow('#f0e4c8', 0.6);
const pane = glow('#3d3a3c', 0.4);
const star = glow('#c2202a', 0.35);
const dial = glow('#23262b', 0.5);
const trim = () => mat('#efe6d6', { surface: 'plain' });
const green = () => mat('#3f7a5c', { roughness: 0.6 });
const gold = () => mat('#d9a83a', { metalness: 0.75, roughness: 0.28 });
const wallRed = () => mat('#94402f', { surface: 'stone' });

// ---- 広場と川 ----
// u：手前へ向かう向き、v：左へ向かう向き。奥にクレムリンの城壁、手前にモスクワ川
const axis = (x, z) => [(x + z) * Math.SQRT1_2, (z - x) * Math.SQRT1_2];
const at = (u, v) => [(u - v) * Math.SQRT1_2, (u + v) * Math.SQRT1_2];
const FACE = Math.PI / 4; // +z の正面を手前へ向ける角度
const WALL = -1.95;
const BANK = 4.15;
const GROUND = 0.26;
const RIVER = 0.17;
function land(x, z) {
  const [u] = axis(x, z);
  const hill = smooth(WALL + 0.1, WALL - 0.7, u) * (0.22 + fbm3(x * 0.8, 3, z * 0.8, 3) * 0.12) * smooth(5.8, 4.9, Math.hypot(x, z));
  return u > BANK ? GROUND - 0.6 * smooth(BANK, BANK + 0.25, u) : GROUND + hill;
}
function ground() {
  const [a, b, soil] = [...SOIL, '#8d8468'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8);
    c.lerp(soil, smooth(0.25, 0.1, y));
  }, { seed: 151, base: SOIL, surface: 'grass' });
}
// 石だたみの広場
const chord = (u, r) => Math.sqrt(r * r - u * u);
function plaza() {
  const g = group();
  const [r, top] = [5.45, BANK - 0.5];
  const edge = [];
  for (let i = 0; i <= 14; i++) { const u = WALL + 0.32 + ((top - WALL - 0.32) * i) / 14; edge.push([u, chord(u, r)]); }
  const outline = [...edge.map(([u, v]) => at(u, v)), ...edge.reverse().map(([u, v]) => at(u, -v))];
  g.add(slab(outline, 0.1, mat('#86807a', { surface: 'stone' }), GROUND - 0.06));
  const list = [];
  for (let u = WALL + 0.7; u < top; u += 0.52) list.push([u, 0, 0.022, chord(u, r) * 1.98]);
  for (let v = -4.8; v <= 4.8; v += 0.8) {
    const far = Math.min(top, Math.sqrt(Math.max(0, r * r - v * v)));
    if (far > WALL + 0.6) list.push([(far + WALL + 0.32) / 2, v, far - WALL - 0.34, 0.022]);
  }
  list.forEach(([u, v, du, dv], i) => { const [x, z] = at(u, v); g.add(place(box(dv, 0.004, du, mat('#a8a199', { surface: 'stone' })), x, GROUND + 0.04 + (du < dv ? 0 : 0.0012), z, FACE)); });
  return pack(g);
}
const FLOOR = GROUND + 0.045;
function river() {
  const g = group(0, 0, 0, openWater(land, RIVER, { seed: 151, deep: '#2f5a66', shallow: '#5b8c8e', depth: 0.4, only: (x, z) => axis(x, z)[0] > BANK - 0.25 }));
  const stone = mat('#b3a896', { surface: 'stone' });
  const len = chord(BANK, 5.62) * 2;
  const [x, z] = at(BANK - 0.02, 0);
  g.add(place(box(len, 0.36, 0.13, stone), x, 0, z, FACE), place(box(len, 0.03, 0.18, mat('#cbc1ae', { surface: 'stone' })), x, 0.36, z, FACE));
  return g;
}

// ---- 玉ねぎ形の屋根 ----
// style：うずまき、たて縞、ぎざぎざ、うろこ。色は面ごとに塗るので、境目がくっきりする
const onionMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 });
const PROFILE = [[0.8, 0], [0.98, 0.05], [1.13, 0.14], [1.19, 0.25], [1.15, 0.37], [1.0, 0.49], [0.78, 0.6], [0.53, 0.7], [0.32, 0.79], [0.17, 0.87], [0.07, 0.94], [0.012, 1]];
const curve = new THREE.CatmullRomCurve3(PROFILE.map(([r, y]) => new THREE.Vector3(r, y, 0)));
function onion(x, y, z, r, h, { style, colors, n = 12, turns = 0.8, rows = 10 }) {
  // 網目を模様の境目に合わせて、色の縁をなめらかにする
  const woven = style === 'scales' || style === 'zigzag';
  const [A, B] = woven ? [n * 6, rows * 6] : [n * (n > 20 ? 4 : 6), r > 0.2 ? 36 : 24];
  const twist = style === 'swirl' ? (turns * 4 * Math.PI) / n : 0;
  const pal = colors.map((c) => new THREE.Color(c));
  const shape = (a, t) => {
    const p = curve.getPoint(Math.min(1, t));
    let bump = 0;
    if (style === 'swirl') bump = Math.abs(Math.sin((a * n) / 2 + t * turns * Math.PI * 2)) * 0.09;
    if (style === 'ribs') bump = Math.abs(Math.sin((a * n) / 2)) * 0.08;
    if (style === 'scales') {
      const [u, w] = [(a / (Math.PI * 2)) * n, t * rows];
      const [f, e] = [Math.abs(((u + w) % 1) - 0.5), Math.abs((((u - w) % 1) + 1) % 1 - 0.5)];
      bump = (0.5 - Math.max(f, e)) * 0.24;
    }
    if (style === 'zigzag') bump = Math.abs(((t * rows + Math.abs((((a / (Math.PI * 2)) * n) % 1) - 0.5)) % 1) - 0.5) * 0.06;
    const d = r * p.x * (1 + bump * smooth(1, 0.8, t) * smooth(0, 0.08, t));
    return [Math.cos(a) * d, p.y * h, Math.sin(a) * d];
  };
  const tone = (a, t) => {
    const u = (a / (Math.PI * 2)) * n;
    if (style === 'swirl') return Math.floor((((u + t * turns * 2) % pal.length) + pal.length) % pal.length);
    if (style === 'ribs') return ((Math.floor(u) % pal.length) + pal.length) % pal.length;
    if (style === 'scales') return ((Math.floor(u + t * rows) + Math.floor(u - t * rows + 100)) % pal.length + pal.length) % pal.length;
    return Math.floor(t * rows + Math.abs((u % 1) - 0.5)) % pal.length;
  };
  const grid = [];
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) grid.push(shape(((i % A) / A) * Math.PI * 2 - (j / B) * twist, j / B));
  const index = [];
  const hues = [];
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) {
    const p = j * (A + 1) + i;
    // 四角を、色の境目に沿うほうの対角線で2つに分ける
    const hue = (di, dj) => tone(((i + di) / A) * Math.PI * 2 - ((j + dj) / B) * twist, (j + dj) / B);
    if (!woven || (hue(0.1, 0.5) === hue(0.5, 0.1) && hue(0.9, 0.5) === hue(0.5, 0.9))) {
      index.push(p, p + A + 1, p + 1, p + 1, p + A + 1, p + A + 2);
      hues.push(hue(0.3, 0.3), hue(0.7, 0.7));
    } else {
      index.push(p, p + A + 1, p + A + 2, p, p + A + 2, p + 1);
      hues.push(hue(0.3, 0.7), hue(0.7, 0.3));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(grid.flat()), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const flat = geo.toNonIndexed();
  const col = new Float32Array(flat.attributes.position.count * 3);
  hues.forEach((hue, i) => {
    const c = pal[hue];
    for (let v = 0; v < 3; v++) col.set([c.r, c.g, c.b], (i * 3 + v) * 3);
  });
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dome = mesh(flat, onionMat);
  dome.userData.noMerge = true;
  const g = group(x, y, z, dome);
  // 金の玉と十字架
  g.add(place(cone(r * 0.13, h * 0.12, gold(), 0, 10), 0, h * 1.0, 0), mesh(new THREE.SphereGeometry(r * 0.1, 12, 9), gold(), 0, h * 1.08, 0));
  const s = r * 0.62;
  g.add(place(box(0.011, s, 0.011, gold()), 0, h * 1.1, 0), place(box(s * 0.48, 0.011, 0.011, gold()), 0, h * 1.1 + s * 0.68, 0), place(box(s * 0.26, 0.01, 0.01, gold()), 0, h * 1.1 + s * 0.84, 0));
  return g;
}

// 1つの部品の中の玉ねぎ屋根を、色を残したまま1つの形にまとめる（描く回数を減らす）
function mergeOnions(root) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const domes = [];
  root.traverse((o) => o.material === onionMat && domes.push(o));
  if (domes.length < 2) return root;
  const parts = { position: [], normal: [], color: [] };
  for (const o of domes) {
    const geo = o.geometry.applyMatrix4(toRoot.clone().multiply(o.matrixWorld));
    for (const key of Object.keys(parts)) parts[key].push(geo.attributes[key].array);
    o.parent.remove(o);
  }
  const geo = new THREE.BufferGeometry();
  for (const [key, arrays] of Object.entries(parts)) {
    const all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    arrays.reduce((n, a) => { all.set(a, n); return n + a.length; }, 0);
    geo.setAttribute(key, new THREE.BufferAttribute(all, 3));
  }
  const m = mesh(geo, onionMat);
  m.userData.noMerge = true;
  root.add(m);
  return root;
}

// ---- 聖堂 ----
const C = at(1.0, 0); // 聖堂の中心
const church = (...parts) => place(group(0, 0, 0, ...parts), C[0], FLOOR, C[1], FACE);
// 丸い破風（ココシニク）を輪に並べる
const arcShape = (() => {
  const s = new THREE.Shape();
  s.moveTo(-1, 0);
  s.absarc(0, 0, 1, Math.PI, 0, true);
  s.lineTo(-1, 0);
  return s;
})();
const kokoGeo = new THREE.ExtrudeGeometry(arcShape, { depth: 0.55, bevelEnabled: false, curveSegments: 8 });
const kokoInner = new THREE.ExtrudeGeometry(arcShape, { depth: 0.6, bevelEnabled: false, curveSegments: 8 }).scale(0.68, 0.68, 1);
function kokoshniks(r, y, n, s, turn = 0, back = brick, front = trim()) {
  const list = Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return { position: [Math.sin(a) * r, y, Math.cos(a) * r], rotation: [0, a, 0], scale: [s, s * 1.15, s] };
  });
  return group(0, 0, 0, instanced(kokoGeo, front, list), instanced(kokoInner, back, list));
}
const octagon = (r, h, y, m) => prism(r, r, h, 8, m, y, Math.PI / 8);
// 八角の面に並ぶ窓やくぼみ
const faces = (r, y, w, h, n = 8) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r, (i / n) * Math.PI * 2, w, h]);
// 1つの礼拝堂の塔
function chapel(x, z, { r, h, dome, tall }) {
  const g = group(x, 0, z);
  const flat = r * Math.cos(Math.PI / 8); // 八角形の、中心から面までの長さ
  const base = 0.5;
  g.add(octagon(r, h, base, brick));
  for (const t of [0.0, 0.33, 0.62, 0.985]) g.add(octagon(r * 1.05, 0.03, base + h * t, trim()));
  g.add(windows(faces(flat, base + h * 0.08, r * 0.3, h * 0.2), { pane, frame: trim(), kind: 'round', deep: 0.02 }));
  g.add(windows(faces(flat, base + h * 0.39, r * 0.22, h * 0.17), { pane, frame: trim(), kind: 'round', deep: 0.018 }));
  g.add(instanced(unit, trim(), Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * Math.PI * 2; return { position: [Math.sin(a) * r, base + h / 2, Math.cos(a) * r], rotation: [0, a, 0], scale: [0.03, h, 0.022] }; })));
  g.add(instanced(unit, green(), faces(flat, base + h * 0.72, 0, 0).map(([a, b, c, t]) => ({ position: [a, b + h * 0.05, c], rotation: [0, t, 0], scale: [r * 0.42, h * 0.1, 0.018] }))));
  const top = base + h;
  g.add(kokoshniks(flat * 0.88, top + 0.02, 8, r * 0.36), kokoshniks(flat * 0.7, top + r * 0.3, 8, r * 0.29, Math.PI / 8, green()));
  const dr = r * 0.64;
  const dy = top + r * 0.3;
  g.add(prism(dr, dr, tall, 28, brick, dy), prism(dr * 1.1, dr * 1.02, 0.04, 28, trim(), dy + tall * 0.94), prism(dr * 1.05, dr * 1.05, 0.02, 28, trim(), dy + tall * 0.45));
  g.add(windows(faces(dr, dy + tall * 0.52, dr * 0.24, tall * 0.34), { pane, frame: trim(), kind: 'round', deep: 0.014 }));
  g.add(onion(0, dy + tall + 0.02, 0, dr * 1.12, dr * 2.75, dome));
  return pack(g);
}
const BIG = 0.92; // 中心から、四方の大きな塔まで
const DIAG = 0.66;
const TOWERS = {
  front: [0, BIG, { r: 0.36, h: 0.86, tall: 0.34, dome: { style: 'swirl', colors: ['#c8372c', '#f1ead6'], n: 16, turns: 1.5 } }],
  left: [-BIG, 0, { r: 0.36, h: 0.86, tall: 0.34, dome: { style: 'swirl', colors: ['#2f7a4e', '#e6bd45'], n: 16, turns: -1.4 } }],
  right: [BIG, 0, { r: 0.36, h: 0.86, tall: 0.34, dome: { style: 'ribs', colors: ['#2f62b0', '#f3efe4'], n: 24 } }],
  back: [0, -BIG, { r: 0.36, h: 0.86, tall: 0.34, dome: { style: 'zigzag', colors: ['#2f62b0', '#f3efe4'], n: 12, rows: 9 } }],
  frontLeft: [-DIAG, DIAG, { r: 0.24, h: 0.5, tall: 0.26, dome: { style: 'scales', colors: ['#2f7a4e', '#c8372c'], n: 11, rows: 7 } }],
  frontRight: [DIAG, DIAG, { r: 0.24, h: 0.5, tall: 0.26, dome: { style: 'zigzag', colors: ['#e6bd45', '#2f7a4e'], n: 10, rows: 7 } }],
  backLeft: [-DIAG, -DIAG, { r: 0.24, h: 0.5, tall: 0.26, dome: { style: 'scales', colors: ['#c8372c', '#f1ead6'], n: 11, rows: 7 } }],
  backRight: [DIAG, -DIAG, { r: 0.24, h: 0.5, tall: 0.26, dome: { style: 'swirl', colors: ['#7a3b8f', '#e6bd45'], n: 14, turns: 1.1 } }],
};
const towers = (...names) => church(...names.map((k) => chapel(...TOWERS[k])));

// 土台：アーチの並ぶ回廊と、屋根つきの階段
const HALF = 1.28;
function podium() {
  const g = group();
  const cut = HALF * 0.42;
  const outline = [[-cut, HALF], [cut, HALF], [HALF, cut], [HALF, -cut], [cut, -HALF], [-cut, -HALF], [-HALF, -cut], [-HALF, cut]];
  g.add(slab(outline.map(([x, z]) => [x * 1.08, z * 1.08]), 0.07, mat('#b7aa95', { surface: 'stone' }), -0.02), slab(outline, 0.36, brick, 0.05), slab(outline.map(([x, z]) => [x * 1.02, z * 1.02]), 0.03, trim(), 0.4));
  const arches = [];
  const upper = [];
  const posts = [];
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % 8];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    const [nx, nz] = [(x0 + x1) / 2 / Math.hypot((x0 + x1) / 2, (z0 + z1) / 2), (z0 + z1) / 2 / Math.hypot((x0 + x1) / 2, (z0 + z1) / 2)];
    const n = Math.round(len / 0.2);
    const face = Math.atan2(nx, nz);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      arches.push([x, 0.08, z, face, 0.12, 0.25]);
      upper.push([x - nx * 0.05, 0.47, z - nz * 0.05, face, 0.09, 0.15]);
      posts.push({ position: [x0 + ((x1 - x0) * k) / n + nx * 0.008, 0.22, z0 + ((z1 - z0) * k) / n + nz * 0.008], rotation: [0, turn, 0], scale: [0.028, 0.36, 0.02] });
    }
  });
  // 回廊の上の階：色を塗った壁と緑の屋根
  g.add(slab(outline.map(([x, z]) => [x * 0.955, z * 0.955]), 0.24, mat('#b4553c', { surface: 'plain' }), 0.42), slab(outline.map(([x, z]) => [x * 0.99, z * 0.99]), 0.025, trim(), 0.655), slab(outline.map(([x, z]) => [x * 0.97, z * 0.97]), 0.035, green(), 0.678));
  g.add(windows(arches, { pane, frame: trim(), kind: 'round', deep: 0.02 }), windows(upper, { pane, frame: trim(), kind: 'round', deep: 0.012 }), instanced(unit, trim(), posts));
  // 斜め前の2つの階段と、とんがり屋根の玄関
  for (const s of [-1, 1]) {
    const porch = place(group(), s * 1.08, 0, 1.08, (s * Math.PI) / 4);
    for (let i = 0; i < 7; i++) porch.add(box(0.36, 0.055 * (7 - i), 0.07, mat('#c9bda8', { surface: 'stone' }), 0, 0, 0.09 + i * 0.07));
    for (const [px, pz, py] of [[-0.19, 0.06, 0.4], [0.19, 0.06, 0.4], [-0.19, 0.56, 0.04], [0.19, 0.56, 0.04]]) porch.add(place(prism(0.035, 0.04, 0.46 - py * 0.12, 10, trim()), px, py + 0.21, pz));
    for (const px of [-0.2, 0.2]) porch.add(box(0.05, 0.16, 0.5, brick, px, 0.0, 0.31));
    porch.add(place(gable(0.62, 0.42, 0.14, green(), 0.02), 0, 0.72, 0.32, Math.PI / 2), box(0.46, 0.045, 0.62, trim(), 0, 0.68, 0.32), place(prism(0.001, 0.28, 0.5, 4, green(), 0, Math.PI / 4), 0, 1.1, 0.32), mesh(new THREE.SphereGeometry(0.03, 10, 8), gold(), 0, 1.38, 0.32));
    g.add(porch);
  }
  return pack(church(g));
}
// まん中の、いちばん高いとんがり屋根の塔
function centre() {
  const g = group();
  const [r, base] = [0.42, 0.6];
  const flat = r * Math.cos(Math.PI / 8);
  g.add(octagon(r * 1.12, 0.9, base, brick), octagon(r * 1.17, 0.035, base + 0.88, trim()), octagon(r, 0.62, base + 0.9, brick), octagon(r * 1.07, 0.035, base + 1.2, trim()), octagon(r * 1.08, 0.04, base + 1.5, trim()));
  g.add(windows([...faces(flat, base + 0.98, 0.11, 0.18), ...faces(flat, base + 1.27, 0.09, 0.17)], { pane, frame: trim(), kind: 'round', deep: 0.02 }));
  g.add(kokoshniks(flat * 1.03, base + 0.92, 8, 0.15, Math.PI / 8, green()), kokoshniks(flat * 0.92, base + 1.54, 8, 0.155), kokoshniks(flat * 0.8, base + 1.66, 8, 0.125, Math.PI / 8, green()), kokoshniks(flat * 0.7, base + 1.78, 8, 0.12));
  // テント形の屋根：稜線と、色つきのひし形
  const [y0, h, low, top] = [base + 1.7, 1.0, r * 0.86, 0.1];
  g.add(prism(top, low, h, 8, brick, y0, Math.PI / 8));
  const slope = Math.atan2((low - top) * Math.cos(Math.PI / 8), h);
  const ribs = [];
  const gems = [[], []];
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    ribs.push({ position: [Math.sin(a) * (low + top) / 2, y0 + h / 2, Math.cos(a) * (low + top) / 2], rotation: [-Math.atan2(low - top, h), a, 0], scale: [0.022, h * 1.045, 0.022] });
    const b = (i / 8) * Math.PI * 2;
    for (let k = 0; k < 6; k++) {
      const t = 0.1 + k * 0.145;
      const d = (low + (top - low) * t) * Math.cos(Math.PI / 8) + 0.003;
      gems[k % 2].push({ position: [Math.sin(b) * d, y0 + h * t, Math.cos(b) * d], rotation: [-slope, b, 0], scale: [0.085 * (1 - t * 0.75), 0.075, 0.014] });
    }
  }
  g.add(tilted(unit, trim(), ribs), tilted(unit, green(), gems[0]), tilted(unit, mat('#e0b045'), gems[1]));
  const y1 = y0 + h;
  g.add(prism(0.135, 0.12, 0.05, 20, trim(), y1 - 0.01), prism(0.105, 0.105, 0.24, 20, brick, y1 + 0.03), prism(0.125, 0.11, 0.035, 20, trim(), y1 + 0.26), windows(faces(0.105, y1 + 0.08, 0.035, 0.13), { pane, frame: trim(), kind: 'round', deep: 0.01 }));
  g.add(onion(0, y1 + 0.29, 0, 0.145, 0.4, { style: 'ribs', colors: ['#e2b545', '#c9942c'], n: 16 }));
  return pack(church(g));
}
// 傾きの順番（Y のあとに X）を指定して並べる
function tilted(geometry, material, list) {
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const im = new THREE.InstancedMesh(geometry, material, list.length);
  list.forEach((p, i) => {
    o.position.set(...p.position);
    o.rotation.set(...p.rotation);
    o.scale.set(...p.scale);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  });
  im.castShadow = im.receiveShadow = true;
  return im;
}
// 右奥の鐘楼
function belfry() {
  const g = group(1.62, 0, -0.75);
  g.add(box(0.5, 0.75, 0.5, brick), box(0.54, 0.035, 0.54, trim(), 0, 0.73, 0), octagon(0.24, 0.4, 0.76, brick), octagon(0.26, 0.03, 1.15, trim()));
  g.add(instanced(unit, brick, Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * Math.PI * 2; return { position: [Math.sin(a) * 0.2, 1.29, Math.cos(a) * 0.2], rotation: [0, a, 0], scale: [0.055, 0.24, 0.055] }; })));
  g.add(mesh(new THREE.ConeGeometry(0.09, 0.13, 14), mat('#a88438', { metalness: 0.6, roughness: 0.4 }), 0, 1.3, 0), octagon(0.27, 0.035, 1.4, trim()), kokoshniks(0.2, 1.42, 8, 0.075), prism(0.03, 0.235, 0.72, 8, green(), 1.43, Math.PI / 8), onion(0, 2.13, 0, 0.065, 0.17, { style: 'ribs', colors: ['#e2b545', '#c9942c'], n: 12 }));
  g.add(windows([...wallRow({ x: 0, y: 0.3, z: 0, w: 0.5, d: 0.5 }, { step: 0.2, width: 0.08, height: 0.2 }), ...faces(0.24 * Math.cos(Math.PI / 8), 0.85, 0.07, 0.17)], { pane, frame: trim(), kind: 'round', deep: 0.016 }));
  // 小さな礼拝堂
  const s = group(-1.55, 0, -0.95);
  s.add(box(0.5, 0.42, 0.46, brick), box(0.54, 0.03, 0.5, trim(), 0, 0.41, 0), kokoshniks(0.17, 0.43, 4, 0.13), prism(0.1, 0.1, 0.24, 18, brick, 0.52), prism(0.115, 0.105, 0.025, 18, trim(), 0.75), onion(0, 0.77, 0, 0.13, 0.32, { style: 'scales', colors: ['#2f7a4e', '#e6bd45'], n: 10, rows: 6 }), windows(wallRow({ x: 0, y: 0.12, z: 0, w: 0.5, d: 0.46 }, { step: 0.2, width: 0.08, height: 0.17 }), { pane, frame: trim(), kind: 'round', deep: 0.014 }));
  return pack(church(g, s));
}

// ---- クレムリン ----
const inKremlin = (u, v, ...parts) => { const [x, z] = at(u, v); return place(group(0, 0, 0, ...parts), x, GROUND - 0.02, z, FACE); };
// つばめの尾の形の胸壁
const swallow = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.04, 0], [0.04, 0], [0.04, 0.11], [0.015, 0.1], [0, 0.07], [-0.015, 0.1], [-0.04, 0.11]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.04, bevelEnabled: false });
const SPASS = 2.75; // 時計塔の位置（v）
const WALLS = [[-4.55, SPASS - 0.3], [SPASS + 0.3, 4.75]];
function wall() {
  const g = group();
  for (const [a, b] of WALLS) {
    const [len, mid] = [b - a, (a + b) / 2];
    const teeth = [];
    for (let v = -len / 2 + 0.06; v < len / 2 - 0.03; v += 0.115) teeth.push({ position: [v, 0.62, 0.06] });
    const slits = Array.from({ length: Math.floor(len / 0.42) }, (_, i) => ({ position: [-len / 2 + 0.25 + i * 0.42, 0.3, 0.117], scale: [0.2, 0.3, 0.012] }));
    g.add(inKremlin(WALL, mid, box(len, 0.62, 0.22, wallRed()), box(len, 0.025, 0.25, mat('#b98a72', { surface: 'stone' }), 0, 0.55, 0), instanced(swallow, wallRed(), teeth), instanced(unit, mat('#7f3527', { surface: 'stone' }), slits)));
  }
  return pack(g);
}
function starTop(y, s) {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const d = i % 2 ? s * 0.42 : s; return new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d); });
  return group(0, y, 0, mesh(new THREE.CylinderGeometry(0.007, 0.012, s * 1.6, 6), gold(), 0, -s * 1.1, 0), mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.022, bevelEnabled: false }), star, 0, 0.0, -0.011));
}
const Kred = () => mat('#a34b37', { surface: 'stone' });
function clockTower() {
  const g = inKremlin(WALL, SPASS);
  g.add(box(0.6, 1.35, 0.56, Kred()), box(0.65, 0.04, 0.61, trim(), 0, 0.68, 0), box(0.66, 0.05, 0.62, trim(), 0, 1.33, 0), windows([[0, 0, 0.285, 0, 0.24, 0.42]], { pane, frame: trim(), kind: 'round', deep: 0.03 }));
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add(place(prism(0.006, 0.05, 0.26, 4, trim(), 0, Math.PI / 4), sx * 0.29, 1.5, sz * 0.27), box(0.075, 1.32, 0.07, trim(), sx * 0.285, 0, sz * 0.265));
  g.add(box(0.44, 0.5, 0.42, Kred(), 0, 1.37, 0), box(0.48, 0.035, 0.46, trim(), 0, 1.86, 0));
  g.add(windows(wallRow({ x: 0, y: 0.84, z: 0, w: 0.6, d: 0.56 }, { step: 0.17, width: 0.07, height: 0.32, margin: 0.06 }), { pane, frame: trim(), kind: 'arch', deep: 0.018 }));
  for (let i = 0; i < 4; i++) {
    const f = place(group(), Math.sin((i * Math.PI) / 2) * 0.225, 1.62, Math.cos((i * Math.PI) / 2) * 0.225, (i * Math.PI) / 2);
    const z = i % 2 ? 0 : -0.01;
    f.add(mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.02, 32).rotateX(Math.PI / 2), gold(), 0, 0, z), mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.022, 32).rotateX(Math.PI / 2), dial, 0, 0, z + 0.006));
    f.add(instanced(unit, gold(), Array.from({ length: 12 }, (_, k) => ({ position: [Math.sin((k / 12) * Math.PI * 2) * 0.12, Math.cos((k / 12) * Math.PI * 2) * 0.12, z + 0.02], rotation: [0, 0, (-k / 12) * Math.PI * 2], scale: [0.01, 0.028, 0.008] }))));
    g.add(f);
  }
  g.add(octagon(0.19, 0.24, 1.88, Kred()), octagon(0.21, 0.025, 2.11, trim()), windows(faces(0.176, 1.92, 0.05, 0.13), { pane, frame: trim(), kind: 'round', deep: 0.012 }), prism(0.03, 0.2, 0.68, 8, green(), 2.13, Math.PI / 8), starTop(3.0, 0.095));
  // 文字盤の針。tick で時間に合わせて回す
  g.userData.hands = [];
  for (const i of [0, 1]) for (const [len, w] of [[0.075, 0.014], [0.115, 0.01]]) {
    const hand = place(group(), Math.sin((i * Math.PI) / 2) * 0.253, 1.62, Math.cos((i * Math.PI) / 2) * 0.253, (i * Math.PI) / 2);
    const arm = group(0, 0, 0, box(w, len, 0.006, gold()));
    hand.add(arm);
    g.userData.hands.push(arm);
    g.add(hand);
  }
  return g;
}
function wallTowers() {
  const g = group();
  for (const [v, h, k] of [[-0.2, 0.95, 0], [-2.35, 1.15, 1], [-4.5, 0.95, 0], [4.7, 0.85, 0]]) {
    const t = inKremlin(WALL, v);
    t.add(box(0.44, h, 0.42, Kred()), box(0.48, 0.035, 0.46, trim(), 0, h - 0.03, 0), box(0.32, 0.26, 0.3, Kred(), 0, h, 0), box(0.35, 0.025, 0.33, trim(), 0, h + 0.25, 0), place(prism(0.03, 0.235, 0.6, 4, green(), 0, Math.PI / 4), 0, h + 0.57, 0));
    t.add(windows([...wallRow({ x: 0, y: h * 0.5, z: 0, w: 0.44, d: 0.42 }, { step: 0.18, width: 0.06, height: 0.16 }), ...wallRow({ x: 0, y: h + 0.05, z: 0, w: 0.32, d: 0.3 }, { step: 0.13, width: 0.055, height: 0.14, margin: 0.03 })], { pane, frame: trim(), kind: 'round', deep: 0.014 }));
    t.add(k ? starTop(h + 1.04, 0.085) : place(mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.2, 6), gold()), 0, h + 0.95, 0));
    g.add(t);
  }
  return pack(g);
}
// 白い鐘楼と、金の屋根の聖堂
function whiteTowers() {
  const g = group();
  const white = mat('#f1ece0', { surface: 'plain' });
  const [bx, bz] = at(-3.75, -1.35);
  const bell = place(group(), bx, land(bx, bz) - 0.05, bz, FACE);
  let y = 0;
  for (const [r, h] of [[0.32, 0.95], [0.25, 0.7], [0.18, 0.42]]) {
    bell.add(octagon(r, h, y, white), octagon(r * 1.09, 0.035, y + h - 0.03, white), windows(faces(r * Math.cos(Math.PI / 8), y + h * 0.5, r * 0.28, h * 0.32), { pane, kind: 'round', deep: 0.01 }));
    y += h;
  }
  bell.add(prism(0.14, 0.14, 0.24, 20, white, y), prism(0.155, 0.155, 0.03, 20, mat('#2f4f8a'), y + 0.2), onion(0, y + 0.24, 0, 0.19, 0.48, { style: 'ribs', colors: ['#e2b545', '#d3a035'], n: 20 }));
  g.add(bell);
  const [cx, cz] = at(-3.55, -3.0);
  const hall = place(group(), cx, land(cx, cz) - 0.05, cz, FACE);
  hall.add(box(0.95, 0.85, 0.75, white), box(1.0, 0.035, 0.8, white, 0, 0.83, 0), windows(wallRow({ x: 0, y: 0.36, z: 0, w: 0.95, d: 0.75 }, { step: 0.19, width: 0.05, height: 0.27 }), { pane, kind: 'round', deep: 0.012 }));
  for (const [x, z, s] of [[0, 0, 1.35], [-0.28, 0.2, 0.85], [0.28, 0.2, 0.85], [-0.28, -0.2, 0.85], [0.28, -0.2, 0.85]]) hall.add(place(prism(0.1 * s, 0.1 * s, 0.28 * s, 18, white), x, 0.86 + 0.14 * s, z), onion(x, 0.86 + 0.28 * s, z, 0.125 * s, 0.3 * s, { style: 'ribs', colors: ['#e2b545', '#d3a035'], n: 16 }));
  g.add(hall);
  return pack(g);
}
// 黄色い元老院。緑の丸屋根
function senate() {
  const [x, z] = at(-3.35, 1.05);
  const g = place(group(), x, land(x, z) - 0.05, z, FACE);
  const yellow = mat('#e3c06a', { surface: 'plain' });
  g.add(box(2.1, 0.85, 0.6, yellow), box(2.16, 0.045, 0.66, trim(), 0, 0.82, 0), place(hip(2.1, 0.6, 0.16, green(), 0.28), 0, 0.865, 0));
  g.add(windows([0.14, 0.5].flatMap((y) => wallRow({ x: 0, y, z: 0, w: 2.1, d: 0.6 }, { step: 0.16, width: 0.065, height: 0.17, margin: 0.06 })), { pane, frame: trim(), kind: 'square', deep: 0.012 }));
  g.add(prism(0.36, 0.36, 0.4, 28, yellow, 0.9), prism(0.385, 0.385, 0.035, 28, trim(), 1.27), windows(faces(0.36, 1.0, 0.07, 0.19, 12), { pane, frame: trim(), kind: 'round', deep: 0.012 }), place(mesh(new THREE.SphereGeometry(0.36, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), green()), 0, 1.3, 0), mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 6), gold(), 0, 1.85, 0), box(0.2, 0.12, 0.006, mat('#e8e6e0'), 0.1, 1.92, 0));
  return pack(g);
}
function mausoleum() {
  const g = inKremlin(WALL + 0.72, -2.55);
  const [red, black] = [mat('#7c332c', { roughness: 0.4 }), mat('#35302f', { roughness: 0.35 })];
  let y = 0.05;
  for (const [w, d, h, m] of [[1.12, 0.62, 0.06, black], [1.02, 0.56, 0.2, red], [0.86, 0.47, 0.09, red], [0.7, 0.39, 0.09, red], [0.54, 0.31, 0.08, red]]) {
    g.add(box(w, h, d, m, 0, y, 0), box(w * 0.98, 0.018, d + 0.012, black, 0, y + h * 0.5, 0));
    y += h;
  }
  g.add(instanced(unit, black, Array.from({ length: 6 }, (_, i) => ({ position: [(i - 2.5) * 0.085, y + 0.05, 0.1], scale: [0.02, 0.1, 0.02] }))), box(0.48, 0.05, 0.27, red, 0, y + 0.1, 0), box(0.13, 0.19, 0.012, mat('#1d1a1a'), 0, 0.12, 0.283));
  return pack(g);
}
// 広場の銅像（ミーニンとポジャルスキー）
function statue() {
  const [x, z] = at(3.0, 0);
  const g = place(group(), x, FLOOR, z, FACE);
  const bronze = mat('#5f7f6c', { metalness: 0.35, roughness: 0.5 });
  const granite = mat('#8f5a4c', { surface: 'stone' });
  g.add(box(0.5, 0.05, 0.34, granite), box(0.4, 0.22, 0.24, granite, 0, 0.05, 0), box(0.43, 0.025, 0.27, granite, 0, 0.27, 0), box(0.26, 0.1, 0.006, bronze, 0, 0.11, 0.122));
  const ball = new THREE.SphereGeometry(1, 10, 8);
  const parts = [];
  // 立つ人：体、頭、上げた腕／座る人：体、頭、ひざ、盾
  const limb = (px, py, pz, sx, sy, sz, rx = 0, rz = 0) => parts.push({ position: [px, py, pz], rotation: [rx, 0, rz], scale: [sx, sy, sz] });
  limb(-0.06, 0.42, 0, 0.035, 0.075, 0.028); limb(-0.06, 0.52, 0, 0.018, 0.022, 0.018);
  limb(-0.075, 0.34, 0.012, 0.016, 0.06, 0.018); limb(-0.045, 0.34, -0.01, 0.016, 0.06, 0.018);
  limb(0.0, 0.5, 0.01, 0.012, 0.055, 0.012, 0, -0.9); limb(-0.1, 0.42, 0.02, 0.012, 0.05, 0.012, 0, 0.3);
  limb(0.09, 0.375, -0.01, 0.034, 0.058, 0.03); limb(0.09, 0.455, 0, 0.018, 0.022, 0.018); limb(0.09, 0.335, 0.035, 0.03, 0.017, 0.045);
  g.add(instanced(ball, bronze, parts), mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 18).rotateX(1.2), bronze, 0.14, 0.35, 0.05));
  const fence = Array.from({ length: 18 }, (_, i) => ({ position: [Math.cos((i / 18) * Math.PI * 2) * 0.42, 0.06, Math.sin((i / 18) * Math.PI * 2) * 0.32], scale: [0.014, 0.12, 0.014] }));
  g.add(instanced(unit, mat('#2f2f33'), fence), mesh(new THREE.TorusGeometry(0.42, 0.006, 5, 40).rotateX(Math.PI / 2).scale(1, 1, 0.762), mat('#2f2f33'), 0, 0.11, 0));
  return pack(g);
}
function beds(spots) {
  const r = rng(157);
  const list = [];
  const g = group();
  for (const [u, v, w, d] of spots) {
    const [x, z] = at(u, v);
    g.add(place(box(w, 0.05, d, mat('#6a4f3a', { surface: 'soil' })), x, FLOOR - 0.01, z, FACE), ...[-1, 1].flatMap((s) => [place(box(w + 0.05, 0.06, 0.025, mat('#c4b9a6', { surface: 'stone' })), ...swing(x, z, 0, s * (d / 2 + 0.012)), FACE), place(box(0.025, 0.058, d, mat('#c4b9a6', { surface: 'stone' })), ...swing(x, z, s * (w / 2 + 0.012), 0), FACE)]));
    for (let i = 0; i < w * d * 150; i++) {
      const [px, , pz] = swing(x, z, (r() - 0.5) * w * 0.92, (r() - 0.5) * d * 0.9);
      list.push({ position: [px, FLOOR + 0.07, pz], scale: 0.05 + r() * 0.02, rotation: [r() * 6, r() * 6, 0], color: ['#d8342c', '#f0c23e', '#f4efe4', '#d8342c'][Math.floor(r() * 4)] });
    }
  }
  g.add(instanced(clumpGeometry('blossom', 30), leafMat('blossom'), list));
  return pack(g);
}
function swing(x, z, a, b) {
  return [x + Math.cos(FACE) * a + Math.sin(FACE) * b, FLOOR - 0.01, z - Math.sin(FACE) * a + Math.cos(FACE) * b];
}
function boat() {
  const g = group(0, 0, 0, hull(0.95, 0.24, 0.1, mat('#f2efe8')), box(0.6, 0.075, 0.18, mat('#f2efe8'), -0.03, 0.09, 0), box(0.64, 0.012, 0.21, mat('#b8372c'), -0.03, 0.165, 0));
  g.add(windows([-1, 1].flatMap((s) => Array.from({ length: 7 }, (_, i) => [(i - 3) * 0.08 - 0.03, 0.105, s * 0.091, s > 0 ? 0 : Math.PI, 0.055, 0.045])), { pane, kind: 'square', deep: 0.006 }), people([[-0.2, 0.17, 0, '#c8452e'], [-0.05, 0.17, 0.04, '#3f6f9a'], [0.1, 0.17, -0.03, '#e0b04a']], { s: 0.6 }));
  return pack(g);
}

const BEDS = [[2.55, -2.1, 0.9, 0.3], [2.55, 2.1, 0.9, 0.3], [0.2, 3.35, 0.35, 1.3], [0.2, -3.35, 0.35, 1.3]];
const LAMPS = [[3.4, -3.2], [3.4, -1.9], [3.4, -0.7], [3.4, 0.7], [3.4, 1.9], [3.4, 3.2], [2.1, 2.9], [2.1, -2.9], [0.9, 2.55], [0.9, -2.75], [-0.6, 2.4], [-0.6, -1.8], [-0.75, 3.9], [-0.75, -4.1]];

export default class Basil extends StagedWorld {
  static staticParts = ['island', 'plaza', 'wall', 'podium', 'centre', 'bigTowers', 'sideTowers', 'smallFront', 'smallBack', 'belfry', 'wallTowers', 'mausoleum', 'senate', 'whiteTowers', 'statue'];
  constructor(scene) {
    const garden = (x, z, gap = 0) => {
      const [u, v] = axis(x, z);
      return u < WALL - 0.32 - gap && !(Math.abs(u + 3.35) < 0.45 + gap && Math.abs(v - 1.05) < 1.2 + gap) && Math.hypot(u + 3.75, v + 1.35) > 0.45 + gap && !(Math.abs(u + 3.55) < 0.5 + gap && Math.abs(v + 3.0) < 0.6 + gap);
    };
    const y = (x, z) => land(x, z) - 0.03;
    const fir = scatter(60, { seed: 153, radius: 5.4, size: [0.5, 0.85], y, ok: (x, z) => garden(x, z, 0.08) });
    const row = [];
    for (let v = -4.1; v <= 4.2; v += 0.36) if (Math.abs(v - SPASS) > 0.55 && Math.abs(v + 2.55) > 0.7) { const [x, z] = at(WALL + 0.36, v); row.push([x, FLOOR - 0.02, z, 0.42 + ((v * 7.3) % 1) * 0.05]); }
    const lime = [-3.7, -3.1, -2.5, -1.4, -0.95, 0.95, 1.4, 2.5, 3.1, 3.7].map((v, i) => { const [x, z] = at(BANK - 0.28, v); return [x, y(x, z), z, 0.23 + (i % 3) * 0.02]; });
    const r = rng(159);
    const crowd = Array.from({ length: 46 }, () => [WALL + 1.0 + r() * 4.3, (r() - 0.5) * 8.2]).filter(([u, v]) => u < BANK - 0.6 && Math.hypot(u, v) < 5.1 && !(Math.abs(u - 1.0) < 1.75 && Math.abs(v) < 2.1) && !(Math.abs(u - 3) < 0.45 && Math.abs(v) < 0.6) && !(Math.abs(u + 1.23) < 0.5 && Math.abs(v + 2.55) < 0.8) && !BEDS.some(([a, b, w, d]) => Math.abs(u - a) < d / 2 + 0.1 && Math.abs(v - b) < w / 2 + 0.1)).map(([u, v], i) => { const [x, z] = at(u, v); return [x, FLOOR, z, ['#c8452e', '#3f6f9a', '#e0b04a', '#e8e2d2', '#7d4a7a', '#4f7a4a', '#d98a3a', '#4a4f5c'][i % 8]]; });
    super(scene, getWorld('basil').stages, {
      island: islandBase({ seed: 151, top: SOIL[0], top2: SOIL[1], rock: '#857a70' }),
      ground: ground(),
      grass: grass(roundOutline(151), { seed: 151, count: 1100, height: 0.085, heightAt: land, avoid: (x, z) => !garden(x, z) }),
      river: river(),
      plaza: plaza(),
      wall: wall(),
      podium: podium(),
      firs: firs(fir),
      centre: centre(),
      clockTower: clockTower(),
      bigTowers: pack(towers('front', 'back')),
      senate: senate(),
      sideTowers: pack(towers('left', 'right')),
      wallTowers: wallTowers(),
      smallBack: pack(towers('backLeft', 'backRight')),
      whiteTowers: whiteTowers(),
      smallFront: pack(towers('frontLeft', 'frontRight')),
      belfry: belfry(),
      mausoleum: mausoleum(),
      trees: group(0, 0, 0, firs(row, { colors: ['#4f6f73', '#5a7a7a', '#466468'], seed: 11 }), trees(lime, { seed: 154, colors: ['#6f8a3c', '#7f9a44', '#5c7a35'] })),
      statue: statue(),
      flowers: beds(BEDS),
      boat: group(0, 0, 0, boat()),
      people: people(crowd, { s: 0.8 }),
      lamps: lampposts(LAMPS.map(([u, v]) => { const [x, z] = at(u, v); return [x, FLOOR - 0.01, z, 0.36]; }), lamp, { size: 1.15 }),
      complete: group(0, 0, 0, birds(12, [0.6, 3.9, 0.6], { color: '#d8d8dc' }), fireworks([[-3.0, 4.6, 0.6, '#ffcf6a'], [0.6, 4.9, -3.0, '#ff7a6a'], [-1.8, 5.8, -1.8, '#9fe0ff'], [-3.9, 5.4, -0.6, '#f0a8ff']])),
    });
    for (const key of ['bigTowers', 'sideTowers', 'smallFront', 'smallBack', 'belfry', 'whiteTowers']) mergeOnions(this.parts[key]);
    this.hands = this.parts.clockTower.userData.hands;
    mergeStatic(this.parts.clockTower, this.hands);
  }

  tick(minutes, time) {
    const night = ambience.night;
    const lit = night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1.4);
    light(pane, lit, '#ffb45a', 1.1);
    light(brick, lit, '#b0562c', 0.42);
    light(star, night, '#ff2a30', 1.4);
    light(dial, lit, '#3a3324', 0.6);
    onionMat.emissive.set(lit ? '#5a4630' : '#000000');
    this.hands.forEach((arm, i) => { arm.rotation.z = -(i % 2 ? time * 0.12 : time * 0.01) - 0.9; });
    const { boat: ship, complete } = this.parts;
    const v = ((time * 0.07) % 6) - 3;
    const [x, z] = at(BANK + 0.62, v);
    ship.children[0].position.set(x, RIVER - 0.02, z);
    ship.children[0].rotation.y = -Math.PI * 0.75;
    ship.children[0].scale.setScalar(Math.max(0.001, smooth(3, 2.5, Math.abs(v))));
    const [flying, show] = complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
  }
}

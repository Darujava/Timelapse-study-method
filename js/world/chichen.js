// チチェン・イッツァ：密林にうかぶ、マヤの階段ピラミッド
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { box, scatter, sugarPalms, trees, v2, water } from './monument-kit.js';
import { flock, birds, people, place, unit } from './scenery-kit.js';
import { glow, light, oval, pack, ribbon, slab } from './europe-kit.js';
import { canopy, relief } from './america-kit.js';
import { hut } from './savanna-kit.js';
import { surfaceMaterial } from './surface.js';
import { getWorld } from './worlds.js';

const SOIL = ['#7d8c45', '#5f7436'];
const SEED = 151;
const G = 0.5; // 広場の高さ
const flame = glow('#e08a3c');
const beamOfLight = glow('#efe2b8', 0.7);
// 夜の光のショーで色が変わる、ピラミッドの石
const show = [['#c2b18f', 'stone'], ['#a89775', 'stone'], ['#d2c4a4', 'stone']].map(([color, s]) => surfaceMaterial(s, { color }));
const [stone, stoneDark, stoneLight] = show;
const old = () => mat('#c4b797', { surface: 'stone' });
const old2 = () => mat('#ab9d7e', { surface: 'stone' });
const dark = () => mat('#3a332a');

// ---- 大地 ----
const PYR = [-0.55, -0.55];
const CENOTE = [3.35, 2.05];
const COURT = [-3.55, 2.0];
const WAR = [3.15, -2.0];
const ROUND = [0.9, -4.25];
const VENUS = [0.35, 3.25];
const toCenote = (x, z) => Math.hypot(x - CENOTE[0], z - CENOTE[1]) - 0.82 - fbm3(x * 1.3, 2, z * 1.3, 3) * 0.3;
const SACBE = [[0.75, 1.35], [1.5, 1.75], [2.1, 1.85], [2.5, 1.95]]; // 白い道
const land = (x, z) => {
  const d = Math.hypot(x, z);
  const y = 0.12 + (G - 0.12) * smooth(5.75, 5.0, d) + Math.max(0, fbm3(x * 0.6, 4, z * 0.6, 3)) * 0.35 * smooth(4.5, 5.0, d) * smooth(5.8, 5.3, d);
  return Math.min(y, 0.05 + (y - 0.05) * smooth(-0.1, 0.03, toCenote(x, z)));
};
const ground = () => {
  const [a, b, dry, rock, moss] = [...SOIL, '#a89c62', '#b7ab90', '#6f7a4a'].map((c) => new THREE.Color(c));
  return relief(land, (c, x, y, z, ny) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8).lerp(dry, smooth(-0.05, 0.3, fbm3(x * 0.7, 6, z * 0.7, 3)) * 0.55 * smooth(4.8, 4.0, Math.hypot(x, z)));
    const wall = smooth(0.2, 0.0, toCenote(x, z));
    c.lerp(rock, wall * 0.9).lerp(moss, wall * smooth(-0.1, 0.25, fbm3(x * 3, y * 1.2, z * 3, 3)) * 0.8);
  }, { seed: SEED, n: 170, surface: 'soil', base: SOIL });
};
function cenote() {
  const m = slab(oval(1.05, 1.05, 60, ...CENOTE), 0.02, water('#2f7f78'), 0.17);
  m.castShadow = false;
  return m;
}
// 岸からたれる、つると根
function vines() {
  const r = rng(6);
  const strands = [];
  const leaves = [];
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2;
    let d = 0.4;
    while (toCenote(CENOTE[0] + Math.cos(a) * d, CENOTE[1] + Math.sin(a) * d) < -0.03 && d < 1.5) d += 0.02;
    const [x, z] = [CENOTE[0] + Math.cos(a) * d, CENOTE[1] + Math.sin(a) * d];
    const h = 0.1 + r() * 0.22;
    strands.push({ position: [x - Math.cos(a) * 0.03, G - h / 2, z - Math.sin(a) * 0.03], rotation: [0, r(), 0], scale: [0.008, h, 0.008] });
    if (i % 2) leaves.push({ position: [x, G + 0.015, z], rotation: [r(), r() * 6, 0], scale: [0.11, 0.07, 0.11], color: ['#4f7a34', '#5f8a3c', '#3f682c'][i % 3] });
  }
  return group(0, 0, 0, instanced(unit, mat('#5d7340'), strands), instanced(clumpGeometry('leaf', 40), leafMat('leaf'), leaves));
}

// ---- ククルカンのピラミッド ----
const HALF = 1.86; // 底辺の半分
const TIERS = 9;
const UP = 0.215; // 1段の高さ
const STEP = 0.142; // 1段ごとの引っこみ
const round = (r, out = 0, k = 0.14) => {
  // 角の丸い四角
  const p = [];
  for (let c = 0; c < 4; c++) for (let i = 0; i <= 5; i++) {
    const a = (c + i / 5) * (Math.PI / 2);
    const [sx, sz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][c];
    p.push([sx * (r + out - k) + Math.cos(a) * k, sz * (r + out - k) + Math.sin(a) * k]);
  }
  return p;
};
function tier(i) {
  const g = group(PYR[0], G - 0.03 + i * UP, PYR[1]);
  const r = HALF - i * STEP;
  // すこし内へ傾いた壁
  const [low, high] = [round(r), round(r - 0.045)];
  const pos = [];
  const n = low.length;
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [low[k], low[(k + 1) % n], high[(k + 1) % n], high[k]];
    pos.push(a[0], 0, a[1], d[0], UP, d[1], c[0], UP, c[1], a[0], 0, a[1], c[0], UP, c[1], b[0], 0, b[1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  g.add(mesh(geo, stoneDark), slab(round(r - 0.02), 0.028, stoneLight, UP - 0.026));
  // 壁に浮き出した長方形の飾り
  const panels = [];
  const m = Math.max(1, Math.round((r - 0.42) / 0.23));
  for (let s = 0; s < 4; s++) for (const side of [-1, 1]) for (let k = 0; k < m; k++) {
    const u = side * (0.36 + ((k + 0.5) / m) * (r - 0.5));
    const a = (s * Math.PI) / 2;
    const w = (r - 0.5) / m - 0.045;
    panels.push({ position: [u * Math.cos(a) + (r - 0.018) * Math.sin(a), 0.078, -u * Math.sin(a) + (r - 0.018) * Math.cos(a)], rotation: [0, a, 0], scale: [w, 0.1, 0.03], color: ['#ffffff', '#efe6d4', '#ddd2bb'][(k + s + i) % 3] });
  }
  g.add(instanced(unit, stone, panels));
  mergeStatic(g);
  return g;
}
const pyramid = () => group(0, 0, 0, ...Array.from({ length: TIERS }, (_, i) => tier(i)));
const TOP = G - 0.03 + TIERS * UP;
function stairs() {
  const g = group(PYR[0], G - 0.03, PYR[1]);
  const N = 45;
  const H = TIERS * UP;
  const [out, inn] = [HALF + 0.24, HALF - TIERS * STEP + 0.09];
  const steps = [];
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    for (let k = 0; k < N; k++) {
      const d = out + (inn - out) * ((k + 0.5) / N);
      const y = ((k + 1) / N) * H;
      steps.push({ position: [d * Math.sin(a), y - 0.06, d * Math.cos(a)], rotation: [0, a, 0], scale: [0.56, 0.12, (out - inn) / N + 0.004], color: k % 2 ? '#ffffff' : '#e3d9c4' });
    }
    // 両わきの手すり壁
    const rail = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-out - 0.02, 0), v2(-inn, H), v2(-inn, H + 0.045), v2(-inn - 0.02, H + 0.045), v2(-out - 0.05, 0.06), v2(-out - 0.05, 0)]), { depth: 0.075, bevelEnabled: false });
    rail.rotateY(Math.PI / 2);
    for (const u of [-0.32, 0.32]) {
      const wall = place(group(), 0, 0, 0, a);
      const m = mesh(rail, stoneLight, u - 0.0375, 0, 0);
      wall.add(m);
      g.add(wall);
    }
  }
  g.add(instanced(unit, stone, steps));
  return g;
}
// 北の階段のふもとで口を開ける、羽のあるヘビ
function serpents() {
  const g = group();
  for (const turn of [0, Math.PI / 2]) for (const u of [-0.32, 0.32]) {
    const h = group();
    const [skin, red] = [old(), mat('#8a4a38')];
    // +z が鼻先
    h.add(box(0.13, 0.055, 0.26, skin, 0, 0.0, 0.13), box(0.12, 0.018, 0.2, red, 0, 0.056, 0.13));
    const jaw = box(0.13, 0.075, 0.25, skin, 0, 0, 0);
    jaw.position.set(0, 0.135, 0.125);
    jaw.rotation.x = -0.28;
    h.add(jaw, box(0.14, 0.12, 0.1, skin, 0, 0.05, -0.03), box(0.1, 0.05, 0.08, skin, 0, 0.165, 0.03));
    for (const s of [-1, 1]) {
      h.add(mesh(new THREE.SphereGeometry(0.019, 10, 8), mat('#efe8d6'), s * 0.062, 0.168, 0.07), mesh(new THREE.SphereGeometry(0.01, 8, 6), dark(), s * 0.074, 0.168, 0.075));
      for (let k = 0; k < 4; k++) h.add(mesh(new THREE.ConeGeometry(0.009, 0.032, 6), mat('#efe8d6'), s * 0.05, 0.075, 0.1 + k * 0.042));
      for (let k = 0; k < 4; k++) h.add(box(0.012, 0.09 - k * 0.012, 0.03, old2(), s * 0.074, 0.05 + k * 0.01, -0.05 - k * 0.035));
    }
    const at = place(group(0, 0, 0), PYR[0], G - 0.02, PYR[1], turn);
    h.position.set(u, 0, HALF + 0.27);
    at.add(h);
    g.add(at);
  }
  return g;
}
function temple() {
  const g = group(PYR[0], TOP, PYR[1]);
  const w = 0.92;
  g.add(slab(round(w / 2 + 0.05, 0, 0.03), 0.035, stoneLight, 0));
  g.add(box(w, 0.3, w, stone, 0, 0.03, 0), box(w + 0.05, 0.03, w + 0.05, stoneLight, 0, 0.2, 0), box(w + 0.02, 0.13, w + 0.02, stoneDark, 0, 0.23, 0), box(w + 0.07, 0.03, w + 0.07, stoneLight, 0, 0.355, 0));
  for (let s = 0; s < 4; s++) {
    const side = place(group(), 0, 0, 0, (s * Math.PI) / 2);
    const wide = s === 0 ? 0.44 : 0.14;
    side.add(box(wide, 0.155, 0.012, dark(), 0, 0.035, w / 2));
    if (s === 0) for (const x of [-0.075, 0.075]) side.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 12), stoneLight, x, 0.115, w / 2 + 0.012));
    // 雨の神の面をかたどった飾り
    for (const x of [-0.33, 0, 0.33]) side.add(box(0.13, 0.085, 0.02, stoneLight, x, 0.25, w / 2 + 0.014), box(0.018, 0.055, 0.045, stone, x, 0.262, w / 2 + 0.03), box(0.03, 0.022, 0.012, dark(), x - 0.036, 0.3, w / 2 + 0.024), box(0.03, 0.022, 0.012, dark(), x + 0.036, 0.3, w / 2 + 0.024));
    for (let x = -4; x <= 4; x++) side.add(box(0.04, 0.05, 0.03, stone, x * 0.112, 0.385, w / 2 + 0.005));
    g.add(side);
  }
  return g;
}
// 春分と秋分の夕方、階段の手すりをはう光のヘビ
function serpentOfLight() {
  const g = place(group(), PYR[0], G - 0.03, PYR[1]);
  const H = TIERS * UP;
  const [out, inn] = [HALF + 0.24, HALF - TIERS * STEP + 0.09];
  const pos = [];
  for (let k = 0; k < 8; k++) {
    // 手すりの上の面に、三角の光が並ぶ
    const p = (t, u) => [u, t * H + 0.066, out + 0.022 + (inn - out) * t];
    const [t0, t1] = [0.05 + k * 0.112, 0.05 + k * 0.112 + 0.098];
    pos.push(...p(t0, 0.286), ...p(t0, 0.354), ...p(t1, 0.32));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.computeVertexNormals();
  for (const turn of [0, Math.PI / 2]) {
    const m = mesh(geo, beamOfLight);
    m.castShadow = false;
    m.rotation.y = turn;
    g.add(m);
  }
  return g;
}

// ---- まわりの遺跡 ----
const blocks = (list, material) => instanced(unit, material, list);
// 戦士の神殿：柱の林と、チャクモール
function warriors() {
  const g = place(group(), WAR[0], G - 0.02, WAR[1], 0.35);
  [[1.55, 1.25, 0.17], [1.36, 1.06, 0.16], [1.18, 0.88, 0.16], [1.0, 0.7, 0.15]].forEach(([w, d, h], i) => {
    const y = [0, 0.17, 0.33, 0.49][i];
    g.add(box(w, h, d, i % 2 ? old() : old2(), 0, y, -0.45), box(w + 0.03, 0.022, d + 0.03, mat('#d8ccb0', { surface: 'stone' }), 0, y + h - 0.016, -0.45));
    const p = [];
    for (let k = 0; k < Math.floor(w / 0.16); k++) if (Math.abs((k + 0.5) * 0.16 - w / 2) > 0.24) p.push({ position: [(k + 0.5) * 0.16 - w / 2, y + 0.075, -0.45 + d / 2], scale: [0.11, 0.09, 0.024] });
    g.add(blocks(p, old()));
  });
  const steps = Array.from({ length: 16 }, (_, k) => ({ position: [0, ((k + 1) * 0.04) / 2, 0.42 - k * 0.028], scale: [0.36, (k + 1) * 0.04, 0.03], color: k % 2 ? '#ffffff' : '#e3d9c4' }));
  g.add(blocks(steps, old()));
  // 頂の四角い柱と、寝そべる石像
  const posts = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) posts.push({ position: [-0.32 + i * 0.16, 0.77, -0.32 - j * 0.24], scale: [0.045, 0.28, 0.045] });
  g.add(blocks(posts, old()), box(0.84, 0.24, 0.05, old2(), 0, 0.64, -0.72));
  g.add(box(0.12, 0.025, 0.05, old2(), 0, 0.64, -0.18), beam([-0.04, 0.68, -0.18], [0.045, 0.68, -0.18], 0.018, old(), 0.018, 8), mesh(new THREE.SphereGeometry(0.017, 8, 6), old(), -0.06, 0.715, -0.18));
  // 千本柱の広場
  const cols = [];
  const caps = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) {
    if (Math.abs(i - 4.5) < 1 && j < 3) continue;
    const h = 0.26 + ((i * 7 + j * 5) % 4) * 0.015;
    cols.push({ position: [-0.86 + i * 0.19, h / 2, 0.6 + j * 0.19], scale: [0.034, h, 0.034], color: ['#ffffff', '#eadfca', '#d8ccb4'][(i + j) % 3] });
    if ((i + j) % 3) caps.push({ position: [-0.86 + i * 0.19, h + 0.014, 0.6 + j * 0.19], scale: [0.09, 0.028, 0.09] });
  }
  g.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 12), old(), cols), blocks(caps, old2()));
  return g;
}
// 球戯場：向かい合う壁と、高い所の石の輪
function ballcourt() {
  const g = place(group(), COURT[0], G - 0.02, COURT[1], Math.PI / 4 + 0.35);
  for (const s of [-1, 1]) {
    g.add(box(2.1, 0.17, 0.46, old2(), 0, 0, s * 0.62), box(2.0, 0.4, 0.24, old(), 0, 0.16, s * 0.68), box(2.06, 0.03, 0.29, mat('#d8ccb0', { surface: 'stone' }), 0, 0.55, s * 0.68), box(2.12, 0.022, 0.48, mat('#d8ccb0', { surface: 'stone' }), 0, 0.16, s * 0.62));
    g.add(mesh(new THREE.TorusGeometry(0.052, 0.02, 8, 20).rotateY(Math.PI / 2), old2(), 0, 0.44, s * 0.545));
    const carve = Array.from({ length: 12 }, (_, i) => ({ position: [-0.9 + i * 0.163, 0.085, s * 0.388], scale: [0.11, 0.1, 0.014] }));
    g.add(blocks(carve, old()));
    // 壁の上の小さな神殿
    if (s > 0) g.add(box(0.4, 0.2, 0.2, old(), -0.72, 0.57, s * 0.68), box(0.44, 0.03, 0.24, old2(), -0.72, 0.77, s * 0.68), box(0.12, 0.13, 0.01, dark(), -0.72, 0.58, s * 0.68 - 0.102));
  }
  for (const s of [-1, 1]) g.add(box(0.2, 0.22, 0.9, old2(), s * 1.18, 0, 0), box(0.16, 0.16, 0.36, old(), s * 1.18, 0.22, 0), box(0.01, 0.11, 0.1, dark(), s * 1.18 - s * 0.082, 0.23, 0));
  return g;
}
// 天文台：四角い基壇の上の丸い塔
function observatory() {
  const g = place(group(), ROUND[0], G - 0.02, ROUND[1], 0.2);
  g.add(box(1.5, 0.2, 1.1, old2()), box(1.54, 0.025, 1.14, mat('#d8ccb0', { surface: 'stone' }), 0, 0.18, 0), mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.12, 32), old(), 0, 0.26, 0), mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.36, 32), old(), 0, 0.48, 0), mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.035, 32), mat('#d8ccb0', { surface: 'stone' }), 0, 0.665, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.23, 0.26, 0.2, 28), old2(), -0.02, 0.77, 0), mesh(new THREE.SphereGeometry(0.235, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), old2(), -0.02, 0.86, 0));
  for (const a of [0.3, 1.87, 3.44, 5.0]) g.add(place(group(0, 0, 0, box(0.1, 0.18, 0.02, dark(), 0, 0.34, 0.338)), 0, 0, 0, a), place(group(0, 0, 0, box(0.05, 0.06, 0.02, dark(), 0, 0.78, 0.236)), -0.02, 0, 0, a + 0.3));
  g.add(blocks(Array.from({ length: 6 }, (_, k) => ({ position: [0, ((k + 1) * 0.033) / 2, 0.68 - k * 0.026], scale: [0.4, (k + 1) * 0.033, 0.028] })), old()));
  return g;
}
// 金星の台座：四方に階段のある低い台
function venus() {
  const g = place(group(), VENUS[0], G - 0.02, VENUS[1], 0);
  g.add(box(0.78, 0.2, 0.78, old()), box(0.82, 0.03, 0.82, mat('#d8ccb0', { surface: 'stone' }), 0, 0.19, 0), box(0.8, 0.03, 0.8, old2(), 0, 0.09, 0));
  for (let s = 0; s < 4; s++) {
    const side = place(group(), 0, 0, 0, (s * Math.PI) / 2);
    side.add(blocks(Array.from({ length: 6 }, (_, k) => ({ position: [0, ((k + 1) * 0.036) / 2, 0.53 - k * 0.028], scale: [0.26, (k + 1) * 0.036, 0.03] })), old()));
    for (const x of [-0.155, 0.155]) side.add(box(0.045, 0.23, 0.15, old2(), x, 0, 0.45), box(0.05, 0.055, 0.09, old(), x, 0.2, 0.52));
    for (const x of [-0.29, 0.29]) side.add(box(0.12, 0.06, 0.012, old2(), x, 0.125, 0.392));
    g.add(side);
  }
  return g;
}
const sacbe = () => ribbon(SACBE, 0.42, mat('#dcd2ba', { surface: 'sand' }), (x, z) => land(x, z) + 0.028, { steps: 30 });
// くずれた石と、いにしえの石柱
function ruins() {
  const r = rng(17);
  const stones = [];
  for (const [cx, cz, n, wide] of [[-3.4, -2.2, 26, 0.8], [2.0, 3.9, 14, 0.5], [-1.9, 4.2, 12, 0.5], [4.4, -0.2, 16, 0.5]]) for (let i = 0; i < n; i++) {
    const s = 0.05 + r() * 0.08;
    const [x, z] = [cx + (r() - 0.5) * wide * 2, cz + (r() - 0.5) * wide * 2];
    stones.push({ position: [x, land(x, z) + s * 0.3, z], rotation: [r() * 0.5, r() * 3, r() * 0.5], scale: [s * 1.5, s, s], color: ['#ffffff', '#e3d9c4', '#c9bd9f'][i % 3] });
  }
  return blocks(stones, old2());
}

// ---- 村と市 ----
function village() {
  const g = group();
  for (const [x, z, s, turn] of [[-3.3, -2.9, 1, 1.0], [-3.95, -2.3, 0.85, 1.3], [-2.7, -3.55, 0.9, 0.8]]) {
    const h = place(hut(0.2, 0.2, dark(), '#d8c8a4'), x, land(x, z) - 0.01, z, turn);
    h.scale.set(s * 1.35, s, s);
    g.add(h);
  }
  return g;
}
const STALLS = [[1.35, 4.25, -0.2], [1.85, 4.05, 0.0], [2.32, 3.78, 0.2], [-0.95, 4.3, 0.1], [-1.45, 4.1, 0.4]];
function market() {
  const g = group();
  const wood = mat('#8a6a48', { surface: 'wood' });
  const wares = [];
  const r = rng(31);
  const cloth = ['#c8443a', '#e0a53a', '#3f8a84', '#c25f8a', '#4f6fa8'];
  STALLS.forEach(([x, z, turn], i) => {
    const s = place(group(), x, land(x, z) - 0.01, z, turn);
    for (const a of [-0.17, 0.17]) for (const b of [-0.09, 0.09]) s.add(box(0.013, 0.28, 0.013, wood, a, 0, b));
    s.add(box(0.36, 0.014, 0.18, wood, 0, 0.12, 0.01));
    for (let k = 0; k < 6; k++) {
      const strip = box(0.068, 0.008, 0.28, mat(k % 2 ? '#efe6d2' : cloth[i]), -0.17 + k * 0.068, 0, 0);
      strip.position.set(-0.17 + k * 0.068, 0.29, 0);
      strip.rotation.x = 0.16;
      s.add(strip);
    }
    for (let k = 0; k < 14; k++) wares.push({ position: [x + Math.cos(turn) * (-0.15 + (k % 7) * 0.05) + Math.sin(turn) * (k < 7 ? -0.03 : 0.05), land(x, z) + 0.137, z - Math.sin(turn) * (-0.15 + (k % 7) * 0.05) + Math.cos(turn) * (k < 7 ? -0.03 : 0.05)], rotation: [0, r() * 3, 0], scale: 0.013 + r() * 0.008, color: cloth[Math.floor(r() * 5)] });
    g.add(s);
  });
  g.add(instanced(new THREE.SphereGeometry(1, 8, 6), mat('#ffffff'), wares));
  return g;
}
// 石の上で日を浴びるイグアナ
function iguanas() {
  const g = group();
  const [skin, crest] = [mat('#6f7a55'), mat('#8f8a5c')];
  for (const [x, z, y, turn] of [[2.05, 3.7, 0.06, 0.4], [VENUS[0] + 0.25, VENUS[1] + 0.22, 0.2, 2.2], [2.35, 2.75, 0.02, 1.1], [4.3, 0.2, 0.05, 3.6]]) {
    const i = place(group(), x, land(x, z) + y, z, turn);
    const body = mesh(new THREE.SphereGeometry(1, 12, 9), skin, 0, 0.034, 0);
    body.scale.set(0.08, 0.026, 0.03);
    const head = mesh(new THREE.SphereGeometry(1, 10, 8), skin, 0.1, 0.055, 0);
    head.scale.set(0.034, 0.019, 0.02);
    i.add(body, head, beam([0.055, 0.04, 0], [0.09, 0.055, 0], 0.02, skin, 0.015, 8), beam([-0.06, 0.032, 0], [-0.25, 0.012, 0.05], 0.018, skin, 0.003, 7));
    for (let k = 0; k < 9; k++) i.add(mesh(new THREE.ConeGeometry(0.004, 0.018, 4), crest, 0.06 - k * 0.017, 0.064 - Math.abs(k - 3) * 0.002, 0));
    for (const s of [-1, 1]) for (const a of [0.045, -0.045]) i.add(beam([a, 0.03, s * 0.02], [a + 0.02, 0.003, s * 0.052], 0.009, skin, 0.006, 6));
    i.scale.setScalar(0.72);
    g.add(i);
  }
  return g;
}
const TORCHES = [[-0.35, 1.72], [-0.95, 1.72], [1.72, -0.35], [1.72, -0.95], [1.35, 1.35], [2.05, 1.5], [1.55, 2.12], [2.35, -0.95], [-2.35, 2.35], [-3.2, 3.35]];
function torches() {
  const g = group();
  for (const [x, z] of TORCHES) {
    const y = land(x, z);
    g.add(beam([x, y - 0.02, z], [x, y + 0.26, z], 0.012, mat('#6b4a32', { surface: 'wood' }), 0.014, 6), mesh(new THREE.CylinderGeometry(0.032, 0.016, 0.045, 8), mat('#4a3a2c'), x, y + 0.275, z), mesh(new THREE.ConeGeometry(0.022, 0.08, 7), flame, x, y + 0.33, z));
  }
  return g;
}

export default class ChichenItza extends StagedWorld {
  static staticParts = ['island', 'stairs', 'serpents', 'temple', 'warriors', 'ballcourt', 'observatory', 'venus', 'village', 'market', 'iguanas', 'torches'];
  constructor(scene) {
    const open = (x, z) => Math.max(Math.abs(x - PYR[0]), Math.abs(z - PYR[1])) > HALF + 0.42 && toCenote(x, z) > 0.12 && Math.hypot(x - COURT[0], z - COURT[1]) > 1.45 && Math.hypot(x - WAR[0], z - WAR[1]) > 1.28 && Math.hypot(x - ROUND[0], z - ROUND[1]) > 0.95 && Math.hypot(x - VENUS[0], z - VENUS[1]) > 0.72 && !STALLS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.3) && !SACBE.some(([a, b]) => Math.hypot(a - x, b - z) < 0.45);
    // 密林は、広場の外側とうしろに茂る
    const jungle = (x, z) => open(x, z) && Math.hypot(x, z) < 5.55 && (Math.hypot(x, z) > 4.75 || (x + z < -2.6 && Math.hypot(x, z) > 3.4) || fbm3(x * 0.7, 9, z * 0.7, 2) > 0.24) && !(x + z > 5.2 && Math.abs(x - z) < 3.4) && Math.hypot(x + 3.3, z + 2.9) > 0.95;
    super(scene, getWorld('chichen').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#a3987f' }),
      ground: ground(),
      grass: grass(roundOutline(SEED), { seed: SEED, count: 1500, height: 0.075, colors: ['#8f9650', '#758a42', '#a09a58', '#657d39'], heightAt: (x, z) => land(x, z) - 0.01, avoid: (x, z) => !open(x, z) || Math.hypot(x, z) > 5.7 }),
      pyramid: pyramid(),
      cenote: cenote(),
      jungle: group(0, 0, 0, canopy(scatter(300, { seed: 152, radius: 5.55, size: [0.3, 0.58], y: (x, z) => land(x, z) - 0.03, ok: jungle }), { seed: 153 }), canopy(scatter(90, { seed: 156, radius: 5.65, size: [0.12, 0.22], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => open(x, z) && Math.hypot(x, z) > 4.3 }), { seed: 157, colors: ['#6f8f3f', '#5d7f38', '#82a04a'] }), trees(scatter(26, { seed: 154, radius: 5.4, size: [0.36, 0.5], y: (x, z) => land(x, z) - 0.02, ok: jungle }), { seed: 155, colors: ['#4d7a33', '#5b8839', '#3f6a2c'], trunk: '#8a7a66' })),
      stairs: stairs(),
      temple: temple(),
      serpents: serpents(),
      vines: vines(),
      sacbe: sacbe(),
      warriors: warriors(),
      venus: venus(),
      ballcourt: ballcourt(),
      observatory: observatory(),
      ruins: ruins(),
      palms: sugarPalms([[4.35, 1.2, 0.5], [2.55, 2.9, 0.42], [4.3, 2.75, 0.46], [-4.85, 0.35, 0.5], [-2.2, 3.35, 0.44]].map(([x, z, s]) => [x, land(x, z) - 0.02, z, s]), { seed: 7 }),
      village: village(),
      market: market(),
      iguanas: iguanas(),
      macaws: group(0, 0, 0, birds(5, [0.6, 2.6, 1.0], { color: '#d2402f', size: 1.05 }), birds(3, [-1.4, 3.3, 0.4], { color: '#2f78b8', size: 1.05 })),
      visitors: people([[0.2, 2.1, '#c9584a'], [0.55, 1.95, '#ece4d3'], [1.5, 0.5, '#3f6a8a'], [1.2, 2.5, '#d9a441'], [1.95, 1.65, '#4f7a5a'], [1.25, 3.95, '#c9584a'], [1.9, 3.75, '#3f6a8a'], [-1.2, 3.95, '#ece4d3'], [2.1, -0.4, '#d9a441'], [-2.1, 2.4, '#c9584a'], [-0.7, 2.6, '#7b5a8c']].map(([x, z, c]) => [x, land(x, z), z, c])),
      torches: torches(),
      complete: serpentOfLight(),
    });
    pack(this.parts.warriors);
    pack(this.parts.venus);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    // ピラミッドは、下から1段ずつ積み上がる
    this.parts.pyramid.children.forEach((t, i) => { t.visible = minutes >= 40 + i * 24; });
    light(flame, true, '#ff7a1e', night ? 1.8 + Math.sin(time * 9) * 0.3 : 0.5);
    light(beamOfLight, true, '#ffd98a', night ? 1.6 : 0.35);
    // 夜は、石の色がゆっくり変わる光のショー
    const hue = new THREE.Color().setHSL((time * 0.02 + 0.06) % 1, 0.75, 0.5);
    show.forEach((m, i) => light(m, night, hue, 0.36 + i * 0.1));
    for (const flocking of this.parts.macaws.children) flock(flocking, time);
  }
}

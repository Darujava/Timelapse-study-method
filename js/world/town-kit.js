// 町の家の部品：瓦ぶきの切妻屋根、窓、戸口、煙突、街灯、石畳
import { THREE, beam, group, mat, mesh, rng } from './kit.js';
import { box } from './monument-kit.js';

const timber = () => mat('#5f4532', { surface: 'wood' });
const stone = () => mat('#a59b8b', { surface: 'stone' });
const darker = (color, k) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;

// 瓦を1枚ずつふいた片側の屋根。w：棟の長さ、run：水平の奥行き、rise：高さ
function tiles(w, run, rise, seed) {
  const r = rng(seed);
  const slope = Math.hypot(run, rise);
  const [rows, cols] = [Math.max(4, Math.round(slope / 0.085)), Math.max(6, Math.round(w / 0.075))];
  const [out, up] = [run / slope, rise / slope]; // 斜面を下る向き (out, -up)、外向きの法線 (up, out)
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const step = slope / rows;
  const wide = w / cols;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x0 = -w / 2 + i * wide;
      const x1 = x0 + wide;
      const lift = 0.02 + r() * 0.007;
      const slip = (r() - 0.5) * 0.01;
      const at = (x, d, h) => [x, rise - up * d + out * h, out * d + up * h];
      const [s0, s1] = [j * step - 0.01, (j + 1) * step + 0.008 + slip];
      const mid = (x0 + x1) / 2;
      // まんなかがふくらんだ瓦（左右2面と、手前の小口）
      quad(at(x0, s0, 0.004), at(x0, s1, lift - 0.006), at(mid, s1, lift + 0.008), at(mid, s0, 0.012));
      quad(at(mid, s0, 0.012), at(mid, s1, lift + 0.008), at(x1, s1, lift - 0.006), at(x1, s0, 0.004));
      quad(at(x0, s1, lift - 0.006), at(x0, s1, 0), at(mid, s1, 0), at(mid, s1, lift + 0.008));
      quad(at(mid, s1, lift + 0.008), at(mid, s1, 0), at(x1, s1, 0), at(x1, s1, lift - 0.006));
    }
  }
  // 瓦のすき間から壁が見えないように、下地を1枚敷く
  const under = (x, d) => [x, rise - up * d - 0.002, out * d];
  quad(under(-w / 2, 0), under(-w / 2, slope), under(w / 2, slope), under(w / 2, 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

// 切妻屋根：棟は x 方向。軒は壁から over だけ出す
export function gableRoof(w, d, rise, color, { over = 0.09, side = 0.07, wall, seed = 1 } = {}) {
  const g = group();
  const k = (d / 2 + over) / (d / 2); // 軒先は壁の上端より少し下がる
  const run = d / 2 + over;
  const roof = mat(color, { surface: 'stone' });
  const board = mat('#efe9dc');
  for (const s of [0, Math.PI]) {
    const half = mesh(tiles(w + side * 2, run, rise * k, seed + s), roof, 0, rise - rise * k, 0);
    half.rotation.y = s;
    g.add(half);
  }
  // 棟瓦
  const n = Math.round((w + side * 2) / 0.1);
  for (let i = 0; i < n; i++) {
    const cap = mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.108, 8).rotateZ(Math.PI / 2), roof, -(w + side * 2) / 2 + (i + 0.5) * ((w + side * 2) / n), rise + 0.012, 0);
    g.add(cap);
  }
  // 三角の壁と、屋根裏・破風板
  const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise - 0.025)]), { depth: w, bevelEnabled: false });
  gable.translate(0, 0, -w / 2).rotateY(Math.PI / 2);
  g.add(mesh(gable, wall));
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const rail = beam([x * (w / 2 + side - 0.012), rise - 0.012, 0], [x * (w / 2 + side - 0.012), rise - rise * k - 0.012, z * (run - 0.02)], 0.014, board, 0.014, 4);
    g.add(rail);
  }
  for (const z of [-1, 1]) g.add(beam([-(w / 2 + side), rise - rise * k - 0.004, z * (run + 0.018)], [w / 2 + side, rise - rise * k - 0.004, z * (run + 0.018)], 0.017, mat('#6d7276', { metalness: 0.4, roughness: 0.5 }), 0.017, 8));
  return g;
}

// 窓：枠・桟・窓台・よろい戸。まんなか下が原点で、+z を向く
export function windowUnit(w, h, glass, { shutter, box: flowers } = {}) {
  const g = group();
  const frame = mat('#f3efe6');
  const t = 0.018;
  g.add(mesh(new THREE.BoxGeometry(w, h, 0.012), glass, 0, h / 2, 0.004));
  for (const s of [-1, 1]) g.add(box(t, h + t, 0.03, frame, s * (w / 2 + t / 2), -t / 2, 0.01));
  g.add(box(w, t, 0.03, frame, 0, h, 0.01), box(w, t, 0.03, frame, 0, -t, 0.01), box(0.009, h, 0.02, frame, 0, 0, 0.01), box(w, 0.009, 0.02, frame, 0, h * 0.62, 0.01));
  g.add(box(w + 0.08, 0.018, 0.06, stone(), 0, -0.036, 0.022), box(w + 0.07, 0.026, 0.035, stone(), 0, h + t, 0.012));
  if (shutter) {
    const leaf = mat(shutter, { surface: 'wood' });
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + t + w * 0.26);
      g.add(box(w * 0.46, h + 0.01, 0.012, leaf, x, -0.005, 0.008));
      for (let i = 0; i < 7; i++) g.add(box(w * 0.36, 0.011, 0.012, leaf, x, h * (0.08 + i * 0.125), 0.017));
    }
  }
  if (flowers) {
    g.add(box(w + 0.03, 0.035, 0.05, timber(), 0, -0.02, 0.055));
    const r = rng(Math.round(w * 1000) + flowers.length);
    for (let i = 0; i < 9; i++) g.add(mesh(new THREE.IcosahedronGeometry(0.015 + r() * 0.007, 0), mat(i % 3 ? flowers : '#4f7a38'), -w / 2 + (i / 8) * w, 0.022 + r() * 0.012, 0.055 + (r() - 0.5) * 0.03));
  }
  return g;
}

export function doorUnit(w, h, color) {
  const g = group();
  const leaf = mat(color, { surface: 'wood' });
  g.add(box(w, h, 0.02, leaf, 0, 0, 0.004));
  for (const x of [-0.24, 0.24]) for (const [y, k] of [[0.08, 0.34], [0.52, 0.2]]) g.add(box(w * 0.34, h * k, 0.012, mat(darker(color, 0.78), { surface: 'wood' }), x * w, h * y, 0.012));
  g.add(box(w * 0.8, h * 0.13, 0.012, mat('#26313a', { roughness: 0.25 }), 0, h * 0.8, 0.012));
  for (const s of [-1, 1]) g.add(box(0.035, h + 0.03, 0.045, stone(), s * (w / 2 + 0.018), 0, 0.012));
  g.add(box(w + 0.11, 0.04, 0.055, stone(), 0, h, 0.014), box(w + 0.12, 0.035, 0.14, stone(), 0, -0.03, 0.07), box(w + 0.2, 0.03, 0.22, stone(), 0, -0.05, 0.1));
  g.add(mesh(new THREE.SphereGeometry(0.011, 8, 6), mat('#c9a04a', { metalness: 0.7, roughness: 0.35 }), w * 0.38, h * 0.46, 0.024));
  return g;
}

export function chimneyStack(h) {
  const g = group();
  const brick = mat('#96604c', { surface: 'stone' });
  const n = Math.round(h / 0.034);
  // れんがの段ごとに、少しだけ出入りさせる
  for (let i = 0; i < n; i++) g.add(box(0.13 + (i % 2) * 0.006, 0.031, 0.13 + (i % 2) * 0.006, brick, 0, (i * h) / n, 0));
  g.add(box(0.165, 0.028, 0.165, stone(), 0, h, 0));
  for (const x of [-0.034, 0.034]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.075, 10), mat('#b4694a'), x, h + 0.064, 0));
  return g;
}

const SHUTTERS = ['#4c6b5a', '#48617c', '#8a4a3c', '#6c6a4a', '#5a5f78'];
// 港町の家。大きさと色は、これまでの家と同じ
export function townHouse({ w, d, h, wall, roof, windowMat, x = 0, z = 0, rotation = 0, seed = 1 }) {
  const g = group(x, 0, z);
  g.rotation.y = rotation;
  const r = rng(seed * 57 + 3);
  const plaster = mat(wall, { surface: 'sand' });
  const rise = d * 0.55;
  g.add(mesh(new THREE.BoxGeometry(w, h, d), plaster, 0, h / 2, 0), box(w + 0.035, 0.12, d + 0.035, stone(), 0, 0, 0));
  // 角の石（1段ごとに向きを変えて積む）
  for (let i = 0; i < Math.floor((h - 0.14) / 0.085); i++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [a, b] = i % 2 ? [0.11, 0.07] : [0.07, 0.11];
    g.add(box(a, 0.075, b, stone(), sx * (w / 2 - a / 2 + 0.01), 0.125 + i * 0.085, sz * (d / 2 - b / 2 + 0.01)));
  }
  const top = gableRoof(w, d, rise, roof, { wall: plaster, seed });
  top.position.y = h;
  g.add(top);
  const put = (part, px, py, side) => {
    const [a, off] = [[0, d / 2], [Math.PI, d / 2], [Math.PI / 2, w / 2], [-Math.PI / 2, w / 2]][side];
    part.position.set(Math.sin(a) * off + Math.cos(a) * px, py, Math.cos(a) * off - Math.sin(a) * px);
    part.rotation.y = a;
    g.add(part);
  };
  const shutter = SHUTTERS[Math.floor(r() * SHUTTERS.length)];
  const bloom = ['#d9485a', '#e8a63a', '#c95a9a', '#f0ece0'][Math.floor(r() * 4)];
  const two = h > 1.0; // 高い家は、上の階にも窓を並べる
  const [ww, wh] = [w * 0.15, two ? 0.2 : 0.23];
  const low = two ? 0.24 : h * 0.62 - 0.11;
  for (const sx of [-1, 1]) put(windowUnit(ww, wh, windowMat, { shutter, box: bloom }), sx * w * 0.31, low, 0);
  if (two) for (const sx of [-1, 0, 1]) put(windowUnit(ww, wh, windowMat, { shutter }), sx * w * 0.31, h - 0.33, 0);
  put(doorUnit(w * 0.17, two ? 0.4 : 0.38, darker(shutter, 0.75)), 0, 0.06, 0);
  for (const side of [2, 3]) {
    put(windowUnit(ww, wh, windowMat, { shutter }), d * 0.02, low, side);
    if (two) put(windowUnit(ww, wh, windowMat, { shutter }), d * 0.02, h - 0.33, side);
    put(windowUnit(0.09, 0.1, windowMat), 0, h + rise * 0.3, side);
  }
  for (const sx of [-1, 1]) put(windowUnit(ww, wh, windowMat, {}), sx * w * 0.24, low, 1);
  const stack = chimneyStack(0.4 + rise * 0.35);
  stack.position.set(w * 0.28, h + rise * 0.3, -d * 0.18);
  g.add(stack);
  // 戸口のランプ
  put(group(0, 0, 0, beam([0, 0, 0], [0, 0.015, 0.05], 0.005, mat('#24272b')), box(0.03, 0.045, 0.03, windowMat, 0, -0.03, 0.055), mesh(new THREE.ConeGeometry(0.028, 0.02, 4).rotateY(Math.PI / 4), mat('#24272b'), 0, 0.026, 0.055)), w * 0.15, 0.4, 0);
  return g;
}

// 街灯：台座のある鋳物の柱に、四角い灯り
export function streetLamp(x, z, glow, h = 1.2) {
  const iron = mat('#2c2f33', { roughness: 0.5 });
  const g = group(x, 0, z);
  g.add(mesh(new THREE.LatheGeometry([[0, 0.08], [0.075, 0.08], [0.075, 0.12], [0.05, 0.15], [0.04, 0.26], [0.05, 0.28], [0.026, 0.31], [0.019, h - 0.12], [0.032, h - 0.1], [0.018, h - 0.07], [0.03, h - 0.02], [0, h - 0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 14), iron));
  g.add(beam([-0.13, h - 0.16, 0], [0.13, h - 0.16, 0], 0.009, iron, 0.009, 8));
  g.add(mesh(new THREE.CylinderGeometry(0.075, 0.048, 0.15, 6), glow, 0, h + 0.06, 0));
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    g.add(beam([Math.sin(a) * 0.05, h - 0.015, Math.cos(a) * 0.05], [Math.sin(a) * 0.078, h + 0.135, Math.cos(a) * 0.078], 0.006, iron, 0.006, 5));
  }
  g.add(mesh(new THREE.ConeGeometry(0.1, 0.075, 6), iron, 0, h + 0.17, 0), mesh(new THREE.SphereGeometry(0.014, 8, 6), iron, 0, h + 0.215, 0));
  return g;
}

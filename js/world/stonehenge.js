// ストーンヘンジ：ソールズベリー平原の環状列石
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, noise3, paint, roundOutline, smooth } from './nature.js';
import { scatter, trees } from './monument-kit.js';
import { birds, drift, flock, mist, painted, people, rise, smoke, terrain, unit } from './scenery-kit.js';
import { glow, light, pack, ribbon, sheep } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#7f8f48', '#5f7638'];
const lamp = glow('#efe3c4', 0.6);
const WAY = Math.PI / 4; // 夏至の朝日がのぼる方向（手前）
const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
// 道の向きを軸にした座標：u＝入り口へ向かう距離、v＝横
const axis = (x, z) => [x * Math.cos(WAY) + z * Math.sin(WAY), -x * Math.sin(WAY) + z * Math.cos(WAY)];
const onAxis = (u, v = 0) => [u * Math.cos(WAY) - v * Math.sin(WAY), u * Math.sin(WAY) + v * Math.cos(WAY)];

// ---- 平原 ----
const DITCH = 3.75;
const BARROWS = [[-4.75, 0.55, 0.62, 0.34], [-4.35, -1.95, 0.72, 0.4], [-3.2, -3.6, 0.66, 0.36], [-1.45, -4.75, 0.55, 0.3]];
function land(x, z) {
  const d = Math.hypot(x, z);
  const outside = smooth(3.9, 5.2, d);
  const roll = 0.18 + (fbm3(x * 0.35, 3, z * 0.35, 3) + 0.25) * 0.42 * outside * smooth(0.2, 1.1, Math.abs(axis(x, z)[1]) + (axis(x, z)[0] < 0 ? 2 : 0));
  return Math.max(0.125, roll) + fbm3(x * 1.1, 5, z * 1.1, 3) * 0.02;
}
function ground() {
  const [a, b, dry, worn, chalk] = [...SOIL, '#a8a05e', '#a59868', '#d9d3bd'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    const d = Math.hypot(x, z);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.7, 1, z * 0.7, 4)) * 0.75);
    c.lerp(dry, smooth(0.0, 0.3, fbm3(x * 1.5, 8, z * 1.5, 4)) * 0.55);
    // 石のまわりは、踏まれて土が見える
    c.lerp(worn, smooth(2.75, 1.7, d + fbm3(x * 2, 2, z * 2, 3) * 0.7) * 0.6);
    c.lerp(chalk, smooth(0.28, 0.4, fbm3(x * 2.4, 12, z * 2.4, 3)) * 0.2);
  }, { seed: 131, base: SOIL, surface: 'grass' });
}
// 円い土手と堀。入り口（手前）だけ切れている
function bank() {
  const rows = [];
  const N = 22;
  const gap = 0.16;
  const M = 150;
  for (let j = 0; j <= N; j++) {
    const t = j / N;
    const r = DITCH - 0.52 + t * 1.04;
    rows.push(Array.from({ length: M + 1 }, (_, i) => {
      const f = i / M;
      const a = WAY + gap + f * (Math.PI * 2 - gap * 2);
      const end = smooth(0, 0.02, f) * smooth(1, 0.98, f);
      const [x, z] = polar(r + fbm3(Math.cos(a) * 3, 1, Math.sin(a) * 3, 2) * 0.12, a);
      const lift = 0.17 * Math.exp(-(((t - 0.3) / 0.13) ** 2)) + 0.1 * Math.exp(-(((t - 0.83) / 0.09) ** 2)) + 0.014 * smooth(0, 0.12, t) * smooth(1, 0.9, t);
      return [x, land(x, z) - 0.006 + (lift + 0.012) * end * (0.85 + noise3(x * 2, 0, z * 2) * 0.3), z];
    }));
  }
  const [green, dry, chalk] = ['#7c8f45', '#a09a5a', '#d8d1ba'].map((c) => new THREE.Color(c));
  // 帯の形なので、輪のつなぎ目は閉じない
  const pos = rows.flat(2);
  const index = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) {
    const p = j * (M + 1) + i;
    index.push(p, p + 1, p + M + 1, p + 1, p + M + 2, p + M + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.filter((_, i) => i % 3 !== 1)), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return painted(paint(geo, (c, x, y, z) => {
    const t = (Math.hypot(x, z) - DITCH + 0.52) / 1.04;
    c.copy(green).lerp(dry, smooth(-0.1, 0.3, fbm3(x * 2, 4, z * 2, 3)) * 0.6);
    c.lerp(chalk, smooth(0.13, 0.03, Math.abs(t - 0.58)) * (0.42 + fbm3(x * 3, 6, z * 3, 3)));
  }), 'grass');
}
// 入り口からのびる参道（アヴェニュー）：低い土手が2本
function avenue() {
  const g = group();
  for (const s of [-1, 1]) g.add(ribbon([3.95, 4.5, 5.0, 5.55].map((u) => onAxis(u, s * 0.78)), 0.2, mat('#8a9a4e', { surface: 'grass' }), (x, z) => land(x, z) + 0.05, { steps: 16, thick: 0.1 }));
  g.add(ribbon([1.95, 3.0, 4.4, 5.72].map((u) => onAxis(u, 0)), 0.62, mat('#9aa058', { surface: 'grass' }), (x, z) => land(x, z) + 0.012, { steps: 40, thick: 0.03 }));
  return g;
}
function barrows() {
  const g = group();
  const m = mat('#7b8e44', { surface: 'grass' });
  for (const [x, z, r, h] of BARROWS) {
    g.add(mesh(new THREE.LatheGeometry(Array.from({ length: 15 }, (_, i) => {
      const t = 1 - i / 14;
      return new THREE.Vector2(Math.max(0.001, t * r * 1.35), t > 0.74 ? 0.035 * Math.sin(((t - 0.74) / 0.26) * Math.PI) : h * (Math.cos((t / 0.74) * Math.PI) * 0.5 + 0.5));
    }), 36).translate(x, land(x, z) - 0.015, z), m));
  }
  return g;
}

// ---- 石 ----
// 風雨で丸くなった石の柱や梁。1つの部品の石は、まとめて1つの形にする
const stoneMat = {};
const SIDE = 26;
function stones(list, tone = 'sarsen') {
  const [pos, col, index] = [[], [], []];
  const palette = { sarsen: ['#a39d8d', '#77736a', '#c3bca6', '#a09a4e'], blue: ['#86857d', '#605f5b', '#a3a197', '#8b8c52'] }[tone].map((c) => new THREE.Color(c));
  const c = new THREE.Color();
  const v = new THREE.Vector3();
  for (const { x, z, y = null, w, d, h, turn = 0, lean = 0, toward = 0, lie = false, seed = 1, taper = 0.1 } of list) {
    const base = y ?? land(x, z) - (lie ? 0.03 : 0.1);
    const lying = new THREE.Object3D(); // 向きを変えてから、toward の方へ傾ける
    const tilt = new THREE.Object3D();
    lying.rotation.y = turn - toward;
    tilt.position.set(x, base, z);
    tilt.rotation.order = 'YXZ';
    tilt.rotation.set(lean, toward, 0);
    tilt.add(lying);
    tilt.updateMatrixWorld(true);
    const start = pos.length / 3;
    const n = Math.max(5, Math.round(h / 0.075));
    const levels = [[0, 0.02], [0, 0.93], ...Array.from({ length: n }, (_, i) => [(0.05 + ((i + 0.5) / n) * 0.88), 1]), [0.985, 0.93], [1, 0.72], [1.004, 0.02]];
    levels.forEach(([t, s]) => {
      for (let i = 0; i < SIDE; i++) {
        const a = (i / SIDE) * Math.PI * 2;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const k = 1 / (Math.abs(ca) ** 5 + Math.abs(sa) ** 5) ** 0.2;
        const slim = 1 - taper * t;
        const n1 = fbm3(ca * 1.3 + seed * 7.1, t * h * 2.6, sa * 1.3 + seed * 3.3, 3);
        const n2 = noise3(ca * 4 + seed, t * h * 9, sa * 4);
        const swell = s * slim * (1 + n1 * 0.32 + n2 * 0.05);
        v.set((ca * k * w * swell) / 2, h * (t + (t > 0.9 ? n1 * 0.07 * s : 0)), (sa * k * d * swell) / 2);
        // 色：うすい灰色に、雨だれの筋と地衣類
        const [px, py, pz] = [v.x + seed * 2.3, v.y, v.z + seed];
        c.copy(palette[0]).lerp(palette[1], smooth(-0.05, 0.3, fbm3(px * 9, py * 2, pz * 9, 3)) * 0.85);
        c.lerp(palette[2], smooth(0.05, 0.3, fbm3(px * 5, py * 5 + 9, pz * 5, 3)) * 0.8);
        c.lerp(palette[3], smooth(0.16, 0.34, fbm3(px * 6, py * 6 + 30, pz * 6, 3)) * 0.55 + smooth(0.25, 0, t) * (lie ? 0 : 0.18));
        v.applyMatrix4(lying.matrixWorld);
        pos.push(v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
      }
    });
    for (let j = 0; j < levels.length - 1; j++) for (let i = 0; i < SIDE; i++) {
      const [p, q] = [start + j * SIDE + i, start + j * SIDE + ((i + 1) % SIDE)];
      index.push(p, p + SIDE, q, q, p + SIDE, q + SIDE);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = painted(geo, 'rock');
  stoneMat[tone] ??= m.material.clone();
  m.material = stoneMat[tone];
  return m;
}
const R = 2.15;
const N = 30;
const TOP = 1.0; // 柱の、地面からの高さ
const angle = (i) => WAY + ((i - 0.5) / N) * Math.PI * 2; // 1番と30番のあいだが入り口
// いまも立っている柱と、残っている梁
const STANDING = [1, 2, 3, 4, 5, 6, 7, 10, 11, 16, 21, 22, 23, 27, 28, 29, 30];
const LINTELS = [30, 1, 2, 4, 5, 6, 21, 22, 27, 28, 29];
const upright = (i) => {
  const [x, z] = polar(R, angle(i));
  return { x, z, y: land(0, 0) - 0.1, w: 0.31, d: 0.17, h: i === 11 ? 0.72 : TOP + 0.1, turn: -angle(i) + Math.PI / 2, seed: i, lean: [3, 10, 16].includes(i) ? 0.05 : 0, toward: i };
};
const sarsens = (from, to) => stones(STANDING.filter((i) => i >= from && i < to).map(upright));
const lintels = () => stones(LINTELS.filter((i) => STANDING.includes(i) && STANDING.includes((i % N) + 1)).map((i) => {
  const a = WAY + (i / N) * Math.PI * 2;
  const [x, z] = polar(R * 0.995, a);
  return { x, z, y: land(0, 0) + TOP - 0.02, w: 0.475, d: 0.19, h: 0.155, turn: -a + Math.PI / 2, seed: 60 + i, taper: 0, lie: true };
}));
// 馬のひづめの形に並ぶ、大きな三石塔。開いた側が入り口に向く
const TRI = [[Math.PI, 1.02, 1.62], [Math.PI * 0.66, 1.06, 1.45], [-Math.PI * 0.66, 1.06, 1.45], [Math.PI * 0.34, 1.2, 1.3], [-Math.PI * 0.34, 1.2, 1.3]];
const trilithons = (picks) => stones(picks.flatMap((k) => {
  const [a, r, h] = TRI[k];
  const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
  const face = WAY + a;
  const list = [-1, 1].map((s) => {
    const [x, z] = onAxis(u - Math.sin(a) * s * 0.24, v + Math.cos(a) * s * 0.24);
    return { x, z, y: land(0, 0) - 0.1, w: 0.36, d: 0.22, h: h + 0.1, turn: -face + Math.PI / 2, seed: 20 + k * 3 + s, taper: 0.14 };
  });
  const [x, z] = onAxis(u, v);
  return [...list, { x, z, y: land(0, 0) + h - 0.02, w: 0.9, d: 0.26, h: 0.2, turn: -face + Math.PI / 2, seed: 80 + k, taper: -0.05, lie: true }];
}));
function bluestones() {
  const r = rng(137);
  const list = [];
  for (let i = 0; i < 40; i++) {
    const a = WAY + ((i + 0.5) / 40) * Math.PI * 2;
    if (r() < 0.34 || i === 0 || i === 39) continue;
    const [x, z] = polar(1.68 + (r() - 0.5) * 0.06, a);
    list.push({ x, z, w: 0.12 + r() * 0.05, d: 0.09 + r() * 0.03, h: 0.3 + r() * 0.24, turn: -a + r(), seed: i + 100, lean: r() * 0.16, toward: r() * 6, taper: 0.25 });
  }
  for (let i = 0; i < 11; i++) {
    const a = WAY + Math.PI + (i / 10 - 0.5) * Math.PI * 1.2;
    const [x, z] = polar(0.66, a);
    list.push({ x, z, w: 0.13, d: 0.1, h: 0.36 + 0.24 * Math.cos((i / 10 - 0.5) * Math.PI), turn: -a, seed: i + 150, taper: 0.22 });
  }
  return stones(list, 'blue');
}
const fallen = () => stones([
  { x: onAxis(-0.28)[0], z: onAxis(-0.28)[1], w: 0.7, d: 0.19, h: 0.11, turn: -WAY + Math.PI / 2, seed: 201, lie: true }, // 祭壇石
  { x: onAxis(3.05, 0.42)[0], z: onAxis(3.05, 0.42)[1], w: 0.85, d: 0.3, h: 0.12, turn: -WAY + 0.35, seed: 202, lie: true }, // 倒れた石
  ...[[8.3, 1.98, 0.8], [13.2, 2.3, 0.7], [14.5, 1.95, 0.95], [18.5, 2.05, 0.85], [19.6, 2.45, 0.5], [25, 2.05, 0.8], [12.2, 1.55, 0.5]].map(([i, r, w], k) => {
    const [x, z] = polar(r, angle(i));
    return { x, z, w, d: 0.27, h: 0.14, turn: k * 1.3 + 0.4, seed: 210 + k, lie: true, lean: k % 3 ? 0 : 0.1, toward: k };
  }),
]);
const heel = () => stones([{ x: onAxis(4.75, 0.1)[0], z: onAxis(4.75, 0.1)[1], w: 0.42, d: 0.36, h: 1.02, turn: 0.5, seed: 230, lean: -0.24, toward: WAY, taper: 0.42 }]);
const stations = () => stones([[2.6, 1.95], [2.6, -1.95], [-2.6, 1.95], [-2.6, -1.95]].map(([u, v], k) => ({ x: onAxis(u, v)[0], z: onAxis(u, v)[1], w: 0.22, d: 0.18, h: k % 2 ? 0.34 : 0.48, turn: k, seed: 240 + k, taper: 0.35, lean: 0.1, toward: k })));

// ---- 石を造った人びとの村 ----
const HUTS = [[-1.05, 4.75, 0.42], [-2.1, 4.55, 0.38], [-1.75, 5.2, 0.32]];
function hut(x, z, r) {
  const y = land(x, z);
  const g = group(x, y - 0.02, z);
  const thatch = mat('#b39a62', { surface: 'thatch' });
  g.add(mesh(new THREE.CylinderGeometry(r, r * 1.03, 0.3, 20), mat('#d8cbae', { surface: 'plain' }), 0, 0.15, 0));
  for (let k = 0; k < 4; k++) {
    const [a, b] = [r * 1.28 * (1 - k * 0.235), r * 1.28 * (1 - (k + 1) * 0.235) + 0.02];
    g.add(mesh(new THREE.CylinderGeometry(b, a, r * 0.29, 24), thatch, 0, 0.3 + r * 0.29 * (k + 0.42), 0));
  }
  const door = group(0, 0, 0, mesh(new THREE.BoxGeometry(0.14, 0.23, 0.05), mat('#3b2d22'), 0, 0.12, r), mesh(new THREE.BoxGeometry(0.19, 0.025, 0.07), mat('#7d6040', { surface: 'wood' }), 0, 0.245, r));
  door.rotation.y = 0.55;
  g.add(door);
  return g;
}
const FIRE = [-1.42, 4.2];
function camp() {
  const g = group(0, 0, 0, ...HUTS.map((h) => hut(...h)));
  const wood = mat('#6d5238', { surface: 'wood' });
  const [fx, fz] = FIRE;
  const y = land(fx, fz);
  for (let i = 0; i < 6; i++) {
    const log = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.17, 6), wood, fx + Math.cos(i) * 0.03, y + 0.05, fz + Math.sin(i) * 0.03);
    log.rotation.set(Math.sin(i) * 0.9, 0, -Math.cos(i) * 0.9);
    g.add(log);
  }
  return g;
}
const flame = glow('#f0a040', 0.5);
const fire = () => group(0, 0, 0, mesh(new THREE.ConeGeometry(0.04, 0.12, 8), flame, FIRE[0], land(...FIRE) + 0.09, FIRE[1]), smoke([[FIRE[0], land(...FIRE) + 0.15, FIRE[1]]], { size: 0.65, opacity: 0.1 }));
// 丸太の上をすべらせて、大きな石を運ぶ
function hauling() {
  const [u0, v0] = [3.05, -2.75];
  const [x, z] = onAxis(u0, v0);
  const y = land(x, z);
  const g = group(x, y, z);
  g.rotation.y = 1.0;
  const wood = mat('#8a6a48', { surface: 'wood' });
  for (let i = 0; i < 8; i++) g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8).rotateX(Math.PI / 2), wood, -0.5 + i * 0.16, 0.025, 0));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(1.0, 0.035, 0.045), wood, 0, 0.066, s * 0.11));
  const block = stones([{ x: 0, z: 0, y: 0.085, w: 0.95, d: 0.27, h: 0.17, seed: 260, taper: 0, lie: true }]);
  g.add(block);
  const spots = Array.from({ length: 8 }, (_, i) => [0.95 + (i >> 1) * 0.17, 0, (i % 2 ? 1 : -1) * 0.1, ['#9b7a54', '#7d5f42', '#b59a70', '#8a7256'][i % 4]]);
  g.add(people(spots), people([[-0.62, 0, 0.08, '#7d5f42'], [-0.62, 0, -0.08, '#a88c60']]));
  for (const s of [-1, 1]) {
    const rope = mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.1, 5).rotateZ(Math.PI / 2), mat('#c9b37e'), 0.98, 0.1, s * 0.07);
    g.add(rope);
  }
  return g;
}

const VISIT = [[5.2, -1.5], [4.1, -1.75], [3.0, -1.45], [2.55, -0.55], [2.75, 0.3], [2.9, 0.95]];
const toVisit = (x, z) => VISIT.reduce((d, [a, b]) => Math.min(d, Math.hypot(a - x, b - z)), 99);
function visitors() {
  const g = group(0, 0, 0, ribbon(VISIT, 0.26, mat('#b7ad8e', { surface: 'sand' }), (x, z) => land(x, z) + 0.02 + 0.2 * Math.exp(-(((Math.hypot(x, z) - DITCH + 0.2) / 0.2) ** 2)), { steps: 60, thick: 0.05 }));
  const curve = new THREE.CatmullRomCurve3(VISIT.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const colors = ['#c8452e', '#3f6f9a', '#e0b04a', '#e8e2d2', '#7d4a7a', '#4f7a4a', '#d98a3a', '#5a5f8a'];
  const lift = (x, z) => land(x, z) + 0.03 + 0.2 * Math.exp(-(((Math.hypot(x, z) - DITCH + 0.2) / 0.2) ** 2));
  g.add(people([0.08, 0.2, 0.23, 0.45, 0.5, 0.62, 0.8, 0.96].map((t, i) => {
    const p = curve.getPoint(t);
    const [x, z] = [p.x + (i % 2 ? 0.05 : -0.05), p.z + (i % 3) * 0.03];
    return [x, lift(x, z), z, colors[i]];
  }), { s: 0.85 }));
  return g;
}
const LAMPS = [...Array.from({ length: 14 }, (_, i) => polar(1.35, WAY + ((i + 0.5) / 14) * Math.PI * 2)), ...[2.6, 3.3, 4.0].flatMap((u) => [onAxis(u, 0.34), onAxis(u, -0.34)])];
const lanterns = () => group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.022, 0.026, 0.07, 10), lamp, LAMPS.map(([x, z]) => ({ position: [x, land(x, z) + 0.05, z] }))), instanced(unit, mat('#3a342c'), LAMPS.map(([x, z]) => ({ position: [x, land(x, z) + 0.092, z], scale: [0.05, 0.014, 0.05] }))));

export default class Stonehenge extends StagedWorld {
  static staticParts = ['island', 'avenue', 'barrows', 'camp', 'visitors'];
  constructor(scene) {
    const clear = (x, z, gap = 0) => {
      const [u, v] = axis(x, z);
      return toVisit(x, z) > 0.32 + gap && !(u > 2 && Math.abs(v) < 0.62 + gap) && !HUTS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 0.12 + gap) && !BARROWS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + gap) && Math.hypot(x - onAxis(3.05, -2.75)[0], z - onAxis(3.05, -2.75)[1]) > 1.1 && Math.hypot(x - FIRE[0], z - FIRE[1]) > 0.3 + gap;
    };
    const copse = scatter(38, { seed: 133, radius: 5.4, size: [0.2, 0.33], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => Math.hypot(x, z) > 4.55 && clear(x, z, 0.2) && (axis(x, z)[0] < 1.2 || Math.abs(axis(x, z)[1]) > 3.4) && fbm3(x * 0.6, 21, z * 0.6, 2) > -0.08 });
    const blooms = scatter(210, { seed: 135, radius: 5.6, size: [0.04, 0.07], y: (x, z) => land(x, z) + 0.05, ok: (x, z) => Math.hypot(x, z) > 4.35 && clear(x, z) && fbm3(x * 0.8, 31, z * 0.8, 2) > 0.0 });
    const flock1 = scatter(17, { seed: 139, radius: 5.2, size: [0, 6.28], y: land, ok: (x, z) => Math.hypot(x, z) > 4.45 && clear(x, z, 0.1) && copse.every((p) => Math.hypot(p[0] - x, p[2] - z) > 0.35) });
    const reed = { seed: 131, heightAt: land };
    super(scene, getWorld('stonehenge').stages, {
      island: islandBase({ seed: 131, top: SOIL[0], top2: SOIL[1], rock: '#b9b4a2' }),
      ground: ground(),
      grass: grass(roundOutline(131), { ...reed, count: 2300, height: 0.085, colors: ['#8b9a4c', '#74863e', '#a59f5a', '#647a38'], avoid: (x, z) => !clear(x, z) || Math.hypot(x, z) < 2.6 || Math.abs(Math.hypot(x, z) - DITCH) < 0.6 }),
      bank: bank(),
      camp: camp(),
      barrows: barrows(),
      avenue: avenue(),
      fire: fire(),
      bluestones: bluestones(),
      heel: heel(),
      hauling: hauling(),
      sarsenEast: sarsens(1, 11),
      sarsenWest: sarsens(11, 31),
      trees: trees(copse, { seed: 134, colors: ['#5c7a35', '#6f8a3c', '#4f6d30', '#83934a'] }),
      trilithonSide: trilithons([1, 2, 3, 4]),
      trilithonGreat: trilithons([0]),
      sheep: sheep(flock1.map(([x, y, z, t]) => [x, y, z, t]), { s: 0.95 }),
      lintels: lintels(),
      stations: stations(),
      fallen: fallen(),
      flowers: instanced(clumpGeometry('blossom', 30), leafMat('blossom'), blooms.map(([x, y, z, s], i) => ({ position: [x, y, z], scale: s, rotation: [i, i * 2, 0], color: ['#d23a2a', '#e8523a', '#f3efe2', '#5f74c8', '#e8c84a'][i % 5] }))),
      visitors: visitors(),
      lanterns: lanterns(),
      complete: group(0, 0, 0, birds(13, [0, 3.0, 0], { color: '#33302d', size: 0.85 }), mist([[-1.5, 0.42, 2.2, 1.2], [2.3, 0.36, -1.9, 1.2], [-2.6, 0.45, -1.8, 1.3], [0.4, 0.33, 0.2, 1.0]], { opacity: 0.05 })),
    });
    pack(this.parts.hauling);
  }

  tick(minutes, time) {
    const night = ambience.night;
    const lit = night && minutes >= this.unlockedAt('lanterns');
    light(lamp, lit, '#ffd08a', 1.5);
    light(flame, true, '#ff8a30', night ? 1.4 : 0.5);
    light(stoneMat.sarsen, lit, '#8a5a2c', 0.42);
    light(stoneMat.blue, lit, '#7a5030', 0.3);
    const [blaze, fumes] = this.parts.fire.children;
    blaze.scale.set(1, 1 + Math.sin(time * 9) * 0.12 + Math.sin(time * 23) * 0.06, 1);
    rise(fumes, time);
    const [flying, fog] = this.parts.complete.children;
    flock(flying, time);
    drift(fog, time);
  }
}

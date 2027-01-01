// サーキットの部品：コースの帯、縁石、砂地、ガードレール、F1カー、観客席
import { THREE, group, instanced, mat, rng } from './kit.js';
import { unit } from './scenery-kit.js';
import { raw } from './europe-kit.js';

// ---- コースの線 ----
// points：[[x, z], …]（閉じた輪）。height(u, x, z)：路面の高さ。u は 0〜1 の進み具合
// 等しい間隔の点に直し、進む向き・右向き・曲がり具合を求める
export class Course {
  constructor(points, { count = 720, height = () => 0 } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const fine = curve.getPoints(count * 6);
    const len = [0];
    for (let i = 1; i < fine.length; i++) len.push(len[i - 1] + fine[i].distanceTo(fine[i - 1]));
    this.count = count;
    this.length = len[len.length - 1];
    this.nodes = [];
    for (let i = 0, j = 0; i < count; i++) {
      const want = (i / count) * this.length;
      while (len[j + 1] < want) j++;
      const k = (want - len[j]) / (len[j + 1] - len[j] || 1);
      const x = fine[j].x + (fine[j + 1].x - fine[j].x) * k;
      const z = fine[j].z + (fine[j + 1].z - fine[j].z) * k;
      this.nodes.push({ x, z, y: height(i / count, x, z) });
    }
    const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    this.nodes.forEach((n, i) => {
      const [a, b] = [this.node(i - 1), this.node(i + 1)];
      const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      Object.assign(n, { tx: (b.x - a.x) / d, tz: (b.z - a.z) / d, slope: (b.y - a.y) / d });
    });
    const step = this.length / count;
    // 正なら右へ曲がる（上から見て時計回り）
    const bend = this.nodes.map((n, i) => {
      const [a, b] = [this.node(i - 2), this.node(i + 2)];
      return turn(Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx)) / (4 * step);
    });
    this.nodes.forEach((n, i) => { n.bend = [-2, -1, 0, 1, 2].reduce((s, k) => s + bend[(i + k + count) % count], 0) / 5; });
  }

  node(i) {
    return this.nodes[((i % this.count) + this.count) % this.count];
  }

  // u（0〜1）の場所から、右へ side だけずれた点
  at(u, side = 0, up = 0) {
    const f = (((u % 1) + 1) % 1) * this.count;
    const [a, b, k] = [this.node(Math.floor(f)), this.node(Math.floor(f) + 1), f % 1];
    const mix = (p) => a[p] + (b[p] - a[p]) * k;
    const [tx, tz] = [mix('tx'), mix('tz')];
    return { x: mix('x') - tz * side, y: mix('y') + up, z: mix('z') + tx * side, turn: Math.atan2(tx, tz), pitch: -Math.atan(mix('slope')), bend: mix('bend') };
  }

  // いちばん近いコースまでの距離（木や建物をよける用）
  distance(x, z) {
    let best = 1e9;
    for (let i = 0; i < this.count; i += 2) best = Math.min(best, Math.hypot(this.nodes[i].x - x, this.nodes[i].z - z));
    return best;
  }
}

// ground：(x, z) の地面の高さ。渡すと、路面ではなく地面にはわせる
// コースに沿った帯。left・right は中心からの横の位置（数か、節ごとに返す関数）。幅が 0 の所は描かない
export function band(course, left, right, up, material, { from = 0, to = 1, drop = 0, ground } = {}) {
  const pos = [];
  const val = (v, i) => (typeof v === 'function' ? v(course.node(i), i) : v);
  const p = (i, side, dy) => {
    const n = course.node(i);
    const [x, z] = [n.x - n.tz * side, n.z + n.tx * side];
    return [x, (ground ? ground(x, z) : n.y) + dy, z];
  };
  const quad = (a, b, c, d) => pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  const [i0, i1] = [Math.round(from * course.count), Math.round(to * course.count)];
  for (let i = i0; i < i1; i++) {
    const [l0, r0, l1, r1] = [val(left, i), val(right, i), val(left, i + 1), val(right, i + 1)];
    if (Math.abs(r0 - l0) + Math.abs(r1 - l1) < 1e-4) continue;
    quad(p(i, l0, up), p(i + 1, l1, up), p(i + 1, r1, up), p(i, r0, up));
    if (!drop) continue;
    quad(p(i, r0, up), p(i + 1, r1, up), p(i + 1, r1, up - drop), p(i, r0, up - drop));
    quad(p(i, l0, up - drop), p(i + 1, l1, up - drop), p(i + 1, l1, up), p(i, l0, up));
  }
  return raw(pos, material);
}

// 路面：本体、両側の白線
export function roadway(course, half, { asphalt = '#4b4d50', line = '#eeeeea', drop = 0.06 } = {}) {
  const edge = half * 0.1;
  return group(
    0, 0, 0,
    band(course, -half, half, 0, mat(asphalt, { surface: 'stone' }), { drop }),
    band(course, -half * 0.95, -half * 0.95 + edge, 0.011, mat(line)),
    band(course, half * 0.95 - edge, half * 0.95, 0.011, mat(line)),
    // 走るラインに付いた、タイヤのあと
    band(course, (n) => -n.bend * half * 0.1 - half * 0.28, (n) => -n.bend * half * 0.1 + half * 0.28, 0.006, mat('#3a3b3e', { surface: 'stone' })),
  );
}

const inRange = (ranges, u) => ranges.some(([a, b]) => u > a && u < b);
// 曲がり角の縁石。skip：置かない範囲 [[u0, u1], …]。内側の頂点と、外側の出口に、色の違う台形を交互に並べる
export function kerbs(course, half, { tight = 0.5, wide = 0.05, colors = ['#c8322c', '#f1efe9'], block = 0.055, skip = [] } = {}) {
  const list = [];
  const n = Math.round(course.length / block);
  for (let i = 0; i < n; i++) {
    const p = course.at(i / n);
    if (Math.abs(p.bend) < tight || inRange(skip, i / n)) continue;
    for (const side of [1, -1]) {
      const inner = Math.sign(p.bend) === side;
      if (!inner && Math.abs(p.bend) < tight * 1.5) continue;
      const q = course.at(i / n, side * (half + wide * 0.45), 0.004);
      list.push({ position: [q.x, q.y, q.z], rotation: [0, q.turn, 0], scale: [wide, 0.022, block * (1 + Math.abs(p.bend) * (half + wide) * (inner ? -0.4 : 1))], color: colors[i % 2] });
    }
  }
  return instanced(unit, mat('#fffefe'), list);
}

// 曲がり角の外側の砂地
export function gravel(course, half, { tight = 0.6, wide = 0.3, gap = 0.07, up = 0.022, color = '#c9b48c', ground, skip = [] } = {}) {
  const reach = course.nodes.map((n, i) => inRange(skip, i / course.count) ? 0 : Math.max(0, Math.min(1, (Math.abs(n.bend) - tight * 0.6) / tight)) * -Math.sign(n.bend));
  const soft = reach.map((_, i) => { let s = 0; for (let k = -9; k <= 9; k++) s += reach[(i + k + course.count) % course.count]; return s / 19; });
  const v = (i) => soft[((i % course.count) + course.count) % course.count];
  const at = (s) => (_, i) => Math.sign(v(i) || 1) * (half + gap + (Math.abs(v(i)) < 0.04 ? 0 : s * wide * Math.abs(v(i))));
  const sand = mat(color, { surface: 'sand', side: THREE.DoubleSide });
  return group(0, 0, 0, ...[0, 1, 2].map((k) => band(course, at(k / 3), at((k + 1) / 3), up, sand, { ground })));
}

// 柱の付いたガードレール。ranges：[はじめ, おわり, 横の位置]
export function barriers(course, ranges, { color = '#c9ccce', high = 0.05, ground, ok = () => true } = {}) {
  const [rails, posts] = [[], []];
  for (const [from, to, side] of ranges) {
    const n = Math.max(2, Math.round(((to - from) * course.length) / 0.14));
    for (let i = 0; i < n; i++) {
      const [p, q] = [course.at(from + ((to - from) * i) / n, side), course.at(from + ((to - from) * (i + 1)) / n, side)];
      if (!ok(p.x, p.z, side) || !ok(q.x, q.z, side)) continue;
      if (ground) for (const o of [p, q]) o.y = ground(o.x, o.z);
      const long = Math.hypot(q.x - p.x, q.z - p.z);
      rails.push({ position: [(p.x + q.x) / 2, (p.y + q.y) / 2 + high * 0.72, (p.z + q.z) / 2], rotation: [0, Math.atan2(q.x - p.x, q.z - p.z), 0], scale: [0.008, high * 0.55, long * 1.03] });
      posts.push({ position: [p.x, p.y + high * 0.4, p.z], scale: [0.01, high, 0.01] });
    }
  }
  return group(0, 0, 0, instanced(unit, mat(color, { roughness: 0.5 }), rails), instanced(unit, mat('#74787b'), posts));
}

// ---- F1カー ----
// 前が +z。長さ 1（実物の 5.5m）として作り、大きさは並べるときに決める
let shapes = null;
function carShapes() {
  if (shapes) return shapes;
  const clean = (g) => {
    const out = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
    return out;
  };
  const block = (w, h, d, x, y, z, rx = 0) => clean(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z));
  // 断面 [z, 中心の高さ, 半分の幅, 半分の高さ] をつないだ、なめらかな胴
  const loft = (rows, x = 0, sides = 10) => {
    const pos = [];
    const p = ([z, y, w, h], i) => {
      const a = (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return [x + Math.sign(c) * Math.abs(c) ** 0.7 * w, y + Math.sign(s) * Math.abs(s) ** 0.7 * h, z];
    };
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sides; i++) {
      const [a, b, c, d] = [p(rows[j], i), p(rows[j], i + 1), p(rows[j + 1], i + 1), p(rows[j + 1], i)];
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  };
  const join = (...list) => Object.assign(THREE.mergeGeometries(list, false), { userData: { shared: true } });
  const wheel = (s, z, w) => clean(new THREE.CylinderGeometry(0.065, 0.065, w, 14).rotateZ(Math.PI / 2).translate(s * (0.18 - w / 2), 0.065, z));
  const wheels = [[1, 0.315, 0.055], [-1, 0.315, 0.055], [1, -0.335, 0.072], [-1, -0.335, 0.072]];
  shapes = {
    paint: join(
      // 鼻先から操縦席、エンジンの覆い
      loft([[0.5, 0.045, 0.008, 0.006], [0.44, 0.052, 0.02, 0.013], [0.3, 0.072, 0.03, 0.025], [0.17, 0.085, 0.042, 0.036], [0.08, 0.085, 0.052, 0.04]]),
      loft([[0.0, 0.1, 0.03, 0.05], [-0.06, 0.12, 0.032, 0.065], [-0.18, 0.11, 0.026, 0.055], [-0.34, 0.085, 0.014, 0.032], [-0.42, 0.075, 0.006, 0.012]]),
      // 両わきのふくらみ
      ...[1, -1].map((s) => loft([[0.1, 0.075, 0.022, 0.026], [0.06, 0.075, 0.042, 0.032], [-0.08, 0.068, 0.044, 0.03], [-0.24, 0.055, 0.026, 0.018], [-0.34, 0.045, 0.01, 0.008]], s * 0.082)),
      block(0.1, 0.03, 0.2, 0, 0.055, 0.0),
      // 前と後ろの羽根
      block(0.34, 0.006, 0.035, 0, 0.03, 0.475), block(0.33, 0.006, 0.028, 0, 0.042, 0.445, 0.3),
      block(0.006, 0.035, 0.08, 0.17, 0.04, 0.462), block(0.006, 0.035, 0.08, -0.17, 0.04, 0.462),
      block(0.2, 0.007, 0.05, 0, 0.158, -0.47, 0.25), block(0.006, 0.085, 0.085, 0.101, 0.13, -0.468), block(0.006, 0.085, 0.085, -0.101, 0.13, -0.468),
    ),
    black: join(
      ...wheels.map((w) => wheel(...w)),
      block(0.27, 0.008, 0.52, 0, 0.022, -0.06), block(0.19, 0.006, 0.035, 0, 0.143, -0.44), block(0.012, 0.1, 0.03, 0, 0.1, -0.45),
      // 足まわりの腕、頭を守る輪、操縦席の穴
      block(0.26, 0.007, 0.012, 0, 0.075, 0.315), block(0.26, 0.007, 0.012, 0, 0.055, 0.285), block(0.28, 0.007, 0.012, 0, 0.07, -0.335),
      clean(new THREE.TorusGeometry(0.036, 0.005, 5, 12, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI).scale(1, 1, 1.5).translate(0, 0.142, 0.03)), block(0.006, 0.03, 0.008, 0, 0.128, 0.083, -0.5),
      block(0.056, 0.004, 0.09, 0, 0.1185, 0.045),
    ),
    rim: join(...wheels.map(([s, z, w]) => clean(new THREE.CylinderGeometry(0.037, 0.037, 0.004, 12).rotateZ(Math.PI / 2).translate(s * (0.181), 0.065, z)))),
    helmet: join(clean(new THREE.SphereGeometry(0.021, 10, 8).translate(0, 0.135, 0.03))),
  };
  return shapes;
}
// colors：[車体の色, ヘルメットの色]。並び（setMatrixAt）を動かすと、タイヤなども一緒に動く
export function cars(colors) {
  const { paint, black, rim, helmet } = carShapes();
  const body = instanced(paint, mat('#fffcff', { roughness: 0.28 }), colors.map(([color]) => ({ color })));
  const parts = [instanced(black, mat('#1d1e20', { roughness: 0.7 }), colors.map(() => ({}))), instanced(rim, mat('#8d9196', { roughness: 0.4 }), colors.map(() => ({}))), instanced(helmet, mat('#fffbff', { roughness: 0.29 }), colors.map(([, color]) => ({ color })))];
  for (const part of parts) {
    part.instanceMatrix = body.instanceMatrix;
    part.castShadow = false;
    part.frustumCulled = false;
    body.add(part);
  }
  body.frustumCulled = false;
  return body;
}
const spot = new THREE.Object3D();
export function setCar(im, i, x, y, z, turn, size, pitch = 0) {
  spot.position.set(x, y, z);
  spot.rotation.set(pitch, turn, 0, 'YXZ');
  spot.scale.setScalar(size);
  spot.updateMatrix();
  im.setMatrixAt(i, spot.matrix);
}
// 曲がり角の手前でゆっくり、直線で速くなる走り方。秒 → u（0〜1）の表を作っておく
export function pace(course, { top = 1, slow = 0.38, lap = 24 } = {}) {
  const N = course.count;
  const speed = course.nodes.map((n) => Math.max(slow, top / (1 + Math.abs(n.bend) * 0.55)));
  // 急には止まれず、急には速くならない
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < N * 2; i++) speed[(i + 1) % N] = Math.min(speed[(i + 1) % N], speed[i % N] + 0.006);
    for (let i = N * 2; i > 0; i--) speed[(i - 1) % N] = Math.min(speed[(i - 1) % N], speed[i % N] + 0.014);
  }
  const clock = [0];
  for (let i = 0; i < N; i++) clock.push(clock[i] + 1 / speed[i]);
  const all = clock[N];
  return (seconds) => {
    const want = ((((seconds / lap) % 1) + 1) % 1) * all;
    let [lo, hi] = [0, N];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (clock[m] <= want) lo = m; else hi = m; }
    return (lo + (want - clock[lo]) / (clock[hi] - clock[lo])) / N;
  };
}

// ---- 観客席 ----
// 手前が +z。幅 w、段の数 rows。roof：屋根を付ける。戻り値は動かない部品
const WEAR = ['#d8342c', '#f4f2ea', '#f08a24', '#27509c', '#2c2f36', '#37a59a', '#f4f2ea', '#d8342c'];
export function grandstand(w, rows, { roof = true, seat = '#3f6fa8', fill = 0.72, seed = 1, rise = 0.042, run = 0.058 } = {}) {
  const r = rng(seed * 97 + 5);
  const g = group();
  const [steps, legs, seats, fans, heads] = [[], [], [], [], []];
  const [deep, high] = [rows * run, rows * rise];
  for (let j = 0; j < rows; j++) {
    const [y, z] = [0.06 + j * rise, -j * run];
    steps.push({ position: [0, y - 0.012, z], scale: [w, 0.024, run * 1.02] });
    seats.push({ position: [0, y + 0.012, z - run * 0.28], scale: [w * 0.985, 0.022, 0.012] });
    for (let i = 0, n = Math.floor(w / 0.034); i < n; i++) {
      if (r() > fill || i % 17 === 8) continue;
      const x = (i - (n - 1) / 2) * 0.034;
      fans.push({ position: [x, y + 0.019, z], rotation: [0, r() - 0.5, 0], color: WEAR[Math.floor(r() * 8)] });
      heads.push({ position: [x, y + 0.045, z + 0.002], color: ['#d9ab86', '#c4946f', '#8a5c3e'][Math.floor(r() * 3)] });
    }
  }
  const bays = Math.max(2, Math.round(w / 0.45));
  for (let i = 0; i <= bays; i++) {
    const x = (i / bays - 0.5) * w * 0.98;
    for (const k of [0.3, 0.65, 1]) legs.push({ position: [x, (0.06 + high * k) / 2, -deep * k + run * 0.5], scale: [0.018, 0.05 + high * k, 0.018] });
    if (roof) legs.push({ position: [x, high + 0.2, -deep + run * 0.3], scale: [0.02, 0.4, 0.02] });
  }
  g.add(instanced(unit, mat('#b5b4ae'), steps), instanced(unit, mat(seat), seats), instanced(unit, mat('#8b9094'), legs));
  const body = new THREE.CylinderGeometry(0.008, 0.0125, 0.036, 5, 1, true);
  const head = new THREE.SphereGeometry(0.0085, 5, 3);
  const crowdParts = [instanced(body, mat('#fffdfe'), fans), instanced(head, mat('#fffdfd'), heads)];
  for (const im of crowdParts) im.castShadow = false;
  g.add(...crowdParts);
  g.add(instanced(unit, mat('#9fa3a6'), [{ position: [0, (0.05 + high) / 2, -deep + run * 0.35], scale: [w, 0.05 + high, 0.012] }]));
  if (roof) g.add(instanced(unit, mat('#eceae4'), [{ position: [0, high + 0.4, -deep * 0.52], rotation: [-0.1, 0, 0], scale: [w * 1.02, 0.018, deep * 1.15] }]));
  return g;
}

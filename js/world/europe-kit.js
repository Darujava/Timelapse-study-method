// ヨーロッパの名所に共通の部品：川、道、窓の並び、切妻の家、とがった屋根、円柱、街灯、羊、帆船
import { THREE, group, instanced, mat, mesh, rng } from './kit.js';
import { fbm3, lattice, leafMat, paint, roundOutline, smooth } from './nature.js';
import { archPoints, box, v2, water } from './monument-kit.js';
import { hull, place, terrain, unit } from './scenery-kit.js';

const UP = new THREE.Vector3(0, 1, 0);
const helper = new THREE.Object3D();

// ---- 面と道 ----
// 平らな多角形 [[x, z], …] に厚み h を付けた板。y は底の高さ
export function slab(points, h, material, y = 0, holes = []) {
  const shape = new THREE.Shape(points.map(([x, z]) => v2(x, -z)));
  for (const hole of holes) shape.holes.push(new THREE.Shape(hole.map(([x, z]) => v2(x, -z))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return mesh(geo, material, 0, y, 0);
}
export const oval = (a, b = a, n = 72, x = 0, z = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * a, z + Math.sin((i / n) * Math.PI * 2) * b]);

// 点を結ぶなめらかな帯（道・川）。y は数か、(x, z) から高さを返す関数
export function ribbon(points, width, material, y = 0.13, { steps = 60, thick = 0.05, curve = true } = {}) {
  const at3 = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const line = curve ? new THREE.CatmullRomCurve3(at3).getPoints(steps) : at3;
  const high = typeof y === 'function' ? y : () => y;
  const sides = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(-(b.z - a.z) / len) * width * 0.5, ((b.x - a.x) / len) * width * 0.5];
    return [[p.x - nx, p.z - nz], [p.x + nx, p.z + nz]].map(([x, z]) => [x, high(x, z), z]);
  });
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const low = ([x, py, z]) => [x, py - thick, z];
  for (let i = 0; i < sides.length - 1; i++) {
    const [[a, b], [d, c]] = [sides[i], sides[i + 1]];
    quad(a, b, c, d);
    quad(low(a), a, d, low(d));
    quad(b, low(b), low(c), c);
  }
  return raw(pos, material);
}
// 三角形の並びから作る面
export function raw(pos, material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return mesh(geo, material);
}

// 島のふちまで広がる海や大きな川。seed は島の輪郭と同じ値にする。heightAt は水の底の高さ。
// only：水を出す場所（ほかは地面の下に隠す）
export function openWater(heightAt, level, { seed = 1, deep = '#1f6a6a', shallow = '#6fb5a4', depth = 0.4, only = () => true } = {}) {
  const around = roundOutline(seed);
  const rows = Array.from({ length: 45 }, (_, j) => Array.from({ length: 150 }, (_, i) => {
    const [x, z] = around[Math.floor((i / 150) * around.length)];
    const s = Math.max(0.0005, (j / 44) * 0.988);
    return [x * s, only(x * s, z * s) ? level : 0.02, z * s];
  }));
  rows.push(rows.at(-1).map(([x, , z]) => [x, 0.02, z]));
  const [a, b] = [deep, shallow].map((c) => new THREE.Color(c));
  const m = mesh(paint(lattice(rows, null), (c, x, _, z) => c.copy(b).lerp(a, smooth(0, depth, level - heightAt(x, z)))), mat('#fffffc', { roughness: 0.08, metalness: 0.25, vertexColors: true }));
  m.castShadow = false;
  m.userData.noMerge = true;
  return m;
}

// 島を横切る川。line：[[x, z], …]、half：川幅の半分。
// bank(x, z)：岸からの距離（負は水の中）、ground()：地形、flow()：水面
export function riverland(line, half, { level = 0.16, high = 0.26, soil, bed = '#6d6a52', sand = '#a99c78', seed = 1, color = '#4d7480', roll = 0 }) {
  const path = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(90);
  const bank = (x, z) => path.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99) - half;
  const land = (x, z) => {
    const d = bank(x, z);
    return -0.1 + smooth(-0.06, 0.06, d) * (high + 0.1) + (roll ? Math.max(0, fbm3(x * 0.5, seed, z * 0.5, 3)) * roll * smooth(0.6, 1.8, d) : 0);
  };
  const ground = () => {
    const [a, b, s, m] = [...soil, sand, bed].map((c) => new THREE.Color(c));
    return terrain(land, (c, x, y, z) => {
      c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8);
      const d = bank(x, z);
      c.lerp(s, smooth(0.16, 0.03, d) * 0.7).lerp(m, smooth(0.0, -0.08, d));
    }, { seed, base: soil });
  };
  const flow = () => {
    const m = ribbon(path.map((p) => [p.x, p.z]), half * 2 + 0.1, water(color), level, { curve: false, thick: 0.02 });
    // 島の縁の丸みに沿って切る
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const k = Math.min(1, 5.84 / Math.hypot(pos.getX(i), pos.getZ(i)));
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
    }
    m.castShadow = false;
    return m;
  };
  return { bank, land, ground, flow, path };
}

// ---- 窓と扉 ----
// 壁に並ぶアーチや四角の窓。list：[x, y, z, 向き, 幅, 高さ]（y は下の端、向き 0 が +z）。
// 奥の板（pane）と、少し出た枠（frame）を、それぞれまとめて描く
const windowShapes = new Map();
function windowGeometry(kind, part) {
  const key = `${kind}:${part}`;
  if (windowShapes.has(key)) return windowShapes.get(key);
  const outline = (grow) => (kind === 'square' ? [v2(-0.5 - grow, -grow), v2(0.5 + grow, -grow), v2(0.5 + grow, 1 + grow), v2(-0.5 - grow, 1 + grow)] : archPoints(1, 2, kind === 'round').map((p) => v2(p.x * (1 + grow * 2), p.y * (0.5 + grow * 0.5) - grow * 0.4)));
  const shape = new THREE.Shape(outline(part === 'frame' ? 0.16 : 0.02));
  if (part === 'frame') shape.holes.push(new THREE.Shape(outline(0)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.userData.shared = true;
  windowShapes.set(key, geo);
  return geo;
}
export function windows(list, { pane, frame, kind = 'arch', deep = 0.02 } = {}) {
  const g = group();
  const spots = (d) => list.map(([x, y, z, turn = 0, w = 0.1, h = 0.2]) => ({ position: [x, y, z], rotation: [0, turn, 0], scale: [w, h, d] }));
  if (pane) g.add(instanced(windowGeometry(kind, 'pane'), pane, spots(deep * 0.35)));
  if (frame) g.add(instanced(windowGeometry(kind, 'frame'), frame, spots(deep)));
  return g;
}
// 箱の4つの面に、同じ間隔で窓の位置を並べる。box：{ x, y, z, w, d, turn }
export function wallRow({ x = 0, y = 0, z = 0, w, d, turn = 0 }, { step, width, height, sides = [0, 1, 2, 3], margin = 0.08, out = 0 }) {
  const list = [];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (const side of sides) {
    const [run, away] = side % 2 ? [d, w] : [w, d];
    const n = Math.max(1, Math.floor((run - margin * 2) / step));
    const a = (side * Math.PI) / 2;
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * ((run - margin * 2) / n);
      const [lx, lz] = [u * Math.cos(a) + (away / 2 + out) * Math.sin(a), -u * Math.sin(a) + (away / 2 + out) * Math.cos(a)];
      list.push([x + lx * c + lz * s, y, z - lx * s + lz * c, a + turn, width, height]);
    }
  }
  return list;
}

// ---- 屋根 ----
// 切妻屋根。棟は x の向き。w：棟の長さ、d：奥行き、h：高さ
export function gable(w, d, h, material, over = 0.03) {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-d / 2 - over, 0), v2(d / 2 + over, 0), v2(0, h)]), { depth: w + over * 2, bevelEnabled: false });
  geo.translate(0, 0, -w / 2 - over);
  geo.rotateY(Math.PI / 2);
  return mesh(geo, material);
}
// 寄棟やマンサードの屋根。上の面は top（0 でとがる）だけ残る
export function hip(w, d, h, material, inset = d / 2, over = 0.03) {
  const [a, b] = [w / 2 + over, d / 2 + over];
  const [c, e] = [Math.max(0.001, w / 2 - inset), Math.max(0.001, d / 2 - inset)];
  const low = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]];
  const top = [[-c, h, e], [c, h, e], [c, h, -e], [-c, h, -e]];
  const pos = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pos.push(...low[i], ...low[j], ...top[j], ...low[i], ...top[j], ...top[i]);
  }
  pos.push(...top[0], ...top[1], ...top[2], ...top[0], ...top[2], ...top[3], ...low[2], ...low[1], ...low[0], ...low[3], ...low[2], ...low[0]);
  return raw(pos, material);
}
// n 角のとがった屋根や塔の胴。平らな面を保つ
export function prism(rTop, rBottom, h, n, material, y = 0, turn = n === 4 ? Math.PI / 4 : Math.PI / n) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, n).toNonIndexed();
  geo.rotateY(turn);
  geo.computeVertexNormals();
  return mesh(geo, material, 0, y + h / 2, 0);
}
export const cone = (r, h, material, y = 0, segments = 24) => mesh(new THREE.ConeGeometry(r, h, segments), material, 0, y + h / 2, 0);

// ---- 家並み ----
// list：[x, z, 横, 奥行き, 高さ, 向き, 壁の色, 屋根の色, y]。deep：斜面に建てるときの、床下の深さ
export function cottages(list, { pane, trim = '#e8e0d0', style = 'gable', floors = 0.24, pitch = 0.62, chimney = true, dormers = false, deep = 0.1 } = {}) {
  const g = group();
  const glass = [];
  const stacks = [];
  for (const [x, z, w, d, h, turn = 0, wall = '#e6d9c2', roof = '#8a4a38', y = 0.12] of list) {
    const house = place(group(), x, y, z, turn);
    house.add(box(w, h + deep, d, mat(wall), 0, -deep, 0));
    const rise = d * pitch;
    if (style === 'mansard') {
      house.add(box(w + 0.05, 0.035, d + 0.05, mat(trim), 0, h - 0.01, 0), place(hip(w, d, rise * 0.62, mat(roof), d * 0.13, 0.015), 0, h + 0.025, 0));
    } else house.add(place(gable(w, d, rise, mat(roof, { surface: 'thatch' })), 0, h, 0), place(gable(w - 0.02, d - 0.05, rise - 0.05, mat(wall), 0), 0, h - 0.012, 0));
    g.add(house);
    const n = Math.max(1, Math.round(h / floors));
    for (let k = 0; k < n; k++) glass.push(...wallRow({ x, y: y + (k + 0.3) * (h / n), z, w, d, turn }, { step: 0.17, width: 0.062, height: 0.105 }));
    if (style === 'mansard' && dormers) glass.push(...wallRow({ x, y: y + h + 0.05, z, w: w - 0.05, d: d - 0.05, turn }, { step: 0.17, width: 0.06, height: 0.09 }));
    if (chimney) for (const s of [-0.32, 0.32]) stacks.push({ position: [x + Math.cos(turn) * w * s, y + h + rise * (style === 'mansard' ? 0.72 : 0.78), z - Math.sin(turn) * w * s], rotation: [0, turn, 0], scale: [0.05, rise * 0.55, 0.07] });
  }
  if (stacks.length) g.add(instanced(unit, mat('#a5705a', { surface: 'stone' }), stacks));
  g.add(windows(glass, { pane, frame: mat(trim), kind: 'square', deep: 0.016 }));
  return g;
}

// ---- 円柱 ----
// 溝のある円柱の形（半径1、高さ1、下が原点）。instanced で並べる
export function flutedGeometry(flutes = 16, taper = 0.8) {
  const seg = flutes * 2;
  const pos = [];
  const at = (i, t) => {
    const a = (i / seg) * Math.PI * 2;
    const r = (1 - (1 - taper) * t ** 1.4) * (i % 2 ? 0.9 : 1);
    return [Math.cos(a) * r, t, Math.sin(a) * r];
  };
  const ROWS = 4;
  for (let i = 0; i < seg; i++) for (let j = 0; j < ROWS; j++) {
    const [a, b, c, d] = [at(i, j / ROWS), at(i + 1, j / ROWS), at(i + 1, (j + 1) / ROWS), at(i, (j + 1) / ROWS)];
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return geo;
}

// ---- 骨組み ----
// たくさんの棒をまとめて描く。rods：[[a, b, 太さ], …]
export function lattice3(rods, material) {
  return instanced(unit, material, rods.map(([a, b, r = 0.02]) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const d = q.clone().sub(p);
    helper.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    return { position: p.add(q).multiplyScalar(0.5).toArray(), rotation: [helper.rotation.x, helper.rotation.y, helper.rotation.z], scale: [r, d.length(), r] };
  }));
}

// ---- 街の小物 ----
// 街灯。list：[x, y, z, 高さ]。lamp は夜に光る材質
export function lampposts(list, lamp, { color = '#2f3a38', size = 1 } = {}) {
  const posts = list.flatMap(([x, y, z, h = 0.34]) => [
    { position: [x, y + h / 2, z], scale: [0.013 * size, h, 0.013 * size] },
    { position: [x, y + 0.02, z], scale: [0.036 * size, 0.04, 0.036 * size] },
    { position: [x, y + h + 0.055 * size, z], scale: [0.03 * size, 0.012, 0.03 * size] },
  ]);
  const heads = list.map(([x, y, z, h = 0.34]) => ({ position: [x, y + h + 0.025 * size, z], scale: 0.024 * size }));
  return group(0, 0, 0, instanced(unit, mat(color), posts), instanced(new THREE.SphereGeometry(1, 8, 6), lamp, heads));
}

// 羊。list：[x, y, z, 向き]
export function sheep(list, { s = 1, black = false } = {}) {
  const at = (x, z, turn, f, u) => [x + Math.cos(turn) * f * s + Math.sin(turn) * u * s, z - Math.sin(turn) * f * s + Math.cos(turn) * u * s];
  const wool = [];
  const dark = [];
  for (const [x, y, z, turn = 0] of list) {
    wool.push({ position: [x, y + 0.095 * s, z], rotation: [0, turn, 0], scale: [0.085 * s, 0.055 * s, 0.055 * s] });
    for (const f of [-0.045, 0.04]) {
      const [px, pz] = at(x, z, turn, f, 0);
      wool.push({ position: [px, y + 0.107 * s, pz], rotation: [0, turn, 0], scale: [0.048 * s, 0.05 * s, 0.052 * s] });
      for (const u of [-0.028, 0.028]) {
        const [lx, lz] = at(x, z, turn, f, u);
        dark.push({ position: [lx, y + 0.025 * s, lz], scale: [0.009 * s, 0.032 * s, 0.009 * s] });
      }
    }
    const [hx, hz] = at(x, z, turn, 0.103, 0);
    dark.push({ position: [hx, y + 0.108 * s, hz], rotation: [0, turn, -0.5], scale: [0.034 * s, 0.022 * s, 0.021 * s] });
  }
  const ball = new THREE.SphereGeometry(1, 9, 7);
  return group(0, 0, 0, instanced(ball, mat('#e9e3d4', { surface: 'soil' }), wool), instanced(ball, mat(black ? '#2f2a26' : '#4a4038'), dark));
}

// 小さな帆船（+x が舳先）
export function sailboat(s = 1, color = '#f4f1ea', sail = '#fbf8f0') {
  const g = group();
  g.scale.setScalar(s);
  const cloth = mat(sail, { side: THREE.DoubleSide });
  g.add(hull(0.5, 0.16, 0.08, mat(color)), box(0.012, 0.62, 0.012, mat('#7a5534'), 0.02, 0.06, 0), box(0.26, 0.01, 0.01, mat('#7a5534'), -0.11, 0.12, 0));
  g.add(raw([0.005, 0.14, 0, 0.005, 0.66, 0, -0.23, 0.14, 0.03, 0.035, 0.14, 0, 0.24, 0.11, 0.02, 0.035, 0.6, 0], cloth));
  return g;
}

// 花びらや低い茂みを、場所ごとの色でまき散らすための並び
export function sprinkle(count, seed, [x0, x1], [z0, z1], colors, size, y) {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    const [x, z] = [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)];
    return { position: [x, typeof y === 'function' ? y(x, z) : y, z], rotation: [r() * 6, r() * 6, 0], scale: size * (0.7 + r() * 0.6), color: colors[Math.floor(r() * colors.length)] };
  });
}

// ---- 針葉樹 ----
// ぎざぎざの枝が重なる、もみの木。1本を1つの形で描くので、森にしても軽い
let firShape = null;
function firGeometry() {
  if (firShape) return firShape;
  const r = rng(29);
  const [pos, nor, col] = [[], [], []];
  const TIERS = 7;
  for (let k = 0; k < TIERS; k++) {
    const t = k / TIERS;
    const [y, wide, up] = [0.14 + t * 0.8, 0.27 * (1 - t) ** 0.85 + 0.03, 0.26 * (1 - t * 0.35)];
    const n = 10 - Math.floor(k / 2);
    const turn = r() * 6;
    const tip = Array.from({ length: n * 2 }, (_, i) => {
      const a = turn + (i / (n * 2)) * Math.PI * 2;
      const d = wide * (i % 2 ? 0.58 : 0.92 + r() * 0.22);
      return [Math.cos(a) * d, y - (i % 2 ? -0.03 : 0.03 + r() * 0.025), Math.sin(a) * d];
    });
    for (let i = 0; i < n * 2; i++) {
      const [a, b] = [tip[i], tip[(i + 1) % (n * 2)]];
      for (const [p, s] of [[[0, y + up, 0], 0.62], [b, i % 2 ? 1.12 : 0.6], [a, i % 2 ? 0.6 : 1.12]]) {
        pos.push(...p);
        const len = Math.hypot(p[0], p[2]) || 1;
        nor.push((p[0] / len) * 0.8, 0.55, (p[2] / len) * 0.8);
        col.push(s, s, s);
      }
    }
  }
  firShape = new THREE.BufferGeometry();
  for (const [name, data] of [['position', pos], ['normal', nor], ['color', col]]) firShape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), 3));
  firShape.userData.shared = true;
  return firShape;
}
// spots：[x, y, z, 高さ]
export function firs(spots, { colors = ['#3c5a35', '#33502f', '#46663c', '#2f4a2d'], seed = 7 } = {}) {
  const r = rng(seed);
  return group(
    0, 0, 0,
    instanced(new THREE.CylinderGeometry(0.018, 0.03, 0.3, 6), mat('#5f4634'), spots.map(([x, y, z, s]) => ({ position: [x, y + s * 0.12, z], scale: s }))),
    instanced(firGeometry(), leafMat('tree'), spots.map(([x, y, z, s]) => ({ position: [x, y, z], rotation: [0, r() * 6, 0], scale: [s * (0.9 + r() * 0.25), s, s * (0.9 + r() * 0.25)], color: colors[Math.floor(r() * colors.length)] }))),
  );
}

// ---- まとめ ----
// 同じ形・同じ材質の並び（InstancedMesh）を1つにまとめて、描く回数を減らす。動かない部品だけに使う
export function pack(root) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isInstancedMesh || o.userData.noMerge) return;
    const key = `${o.geometry.uuid}:${o.material.uuid}:${Boolean(o.instanceColor)}:${o.castShadow}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const all = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.reduce((n, o) => n + o.count, 0));
    const m = helper.matrix.clone();
    const c = new THREE.Color();
    let k = 0;
    for (const o of list) {
      const move = toRoot.clone().multiply(o.matrixWorld);
      for (let i = 0; i < o.count; i++, k++) {
        o.getMatrixAt(i, m);
        all.setMatrixAt(k, m.premultiply(move));
        if (o.instanceColor) {
          o.getColorAt(i, c);
          all.setColorAt(k, c);
        }
      }
      o.parent.remove(o);
    }
    all.castShadow = list[0].castShadow;
    all.receiveShadow = true;
    root.add(all);
  }
  return root;
}

// 夜だけ光る窓・明かりの材質
export const glow = (color, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });
export function light(material, on, color = '#ffb75e', strength = 1.1) {
  material.emissive.set(on ? color : '#000000');
  material.emissiveIntensity = strength;
}

// 自然の形：島の地形（崖・岩・地面）、岩、草、木の葉のかたまり
import * as THREE from '../../vendor/three.js';
import { SPRAY, THICKET } from './foliage.js';
import { leafMaterial, surfaceMaterial } from './surface.js';

export const SEA_LEVEL = -1.3;

function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- 3次元のなめらかなノイズ（-1〜1） ----
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
const fade = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const row = (j, k) => mix(hash3(xi, yi + j, zi + k), hash3(xi + 1, yi + j, zi + k), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
export function fbm3(x, y, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  for (let o = 0; o < octaves; o++) {
    sum += noise3(x, y, z) * amp;
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
    amp *= 0.5;
  }
  return sum;
}
const ridge3 = (x, y, z, octaves) => 1 - Math.abs(fbm3(x, y, z, octaves)) * 2.4;
export const smooth = (a, b, v) => fade(Math.min(1, Math.max(0, (v - a) / (b - a))));

function meshOf(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---- 島の輪郭 ----
const SEGMENTS = 192;

// 丸い島の輪郭（半径 5.9 より内側には入り込まない。上に置いたものがはみ出さないように）
export function roundOutline(seed = 1, radius = 5.95) {
  return Array.from({ length: SEGMENTS }, (_, i) => {
    const a = (i / SEGMENTS) * Math.PI * 2;
    const n = fbm3(Math.cos(a) * 1.6 + seed * 7.3, Math.sin(a) * 1.6, seed, 4);
    const d = radius + Math.max(0, 0.16 + n * 0.75);
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
}

// 多角形の輪郭を、同じ間隔の点に並べ直す（街の島用）
export function polygonOutline(points) {
  let area = 0;
  points.forEach(([x, z], i) => {
    const [nx, nz] = points[(i + 1) % points.length];
    area += x * nz - nx * z;
  });
  const ring = area < 0 ? [...points].reverse() : points;
  const lengths = ring.map(([x, z], i) => Math.hypot(ring[(i + 1) % ring.length][0] - x, ring[(i + 1) % ring.length][1] - z));
  const total = lengths.reduce((a, b) => a + b, 0);
  const out = [];
  let k = 0;
  let walked = 0;
  for (let i = 0; i < SEGMENTS; i++) {
    const at = (i / SEGMENTS) * total;
    while (k < ring.length - 1 && walked + lengths[k] <= at) walked += lengths[k++];
    const t = lengths[k] ? (at - walked) / lengths[k] : 0;
    const [x, z] = ring[k];
    const [nx, nz] = ring[(k + 1) % ring.length];
    out.push([mix(x, nx, t), mix(z, nz, t)]);
  }
  return out;
}

// 輪郭の外向きの向き（角はなめらかに）
export function outward(outline) {
  const n = outline.length;
  return outline.map((_, i) => {
    let x = 0;
    let z = 0;
    for (let k = -5; k <= 5; k++) {
      const a = outline[(i + k - 1 + n) % n];
      const b = outline[(i + k + 1 + n) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      x += (b[1] - a[1]) / len;
      z -= (b[0] - a[0]) / len;
    }
    const len = Math.hypot(x, z) || 1;
    return [x / len, z / len];
  });
}

const centerOf = (outline) => outline.reduce((c, p) => [c[0] + p[0] / outline.length, c[1] + p[1] / outline.length], [0, 0]);

// 輪を重ねた面（崖・地面・波打ち際）。rows[j][i] = [x, y, z]
export function lattice(rows, closeWith) {
  const n = rows[0].length;
  const pos = [];
  rows.forEach((row) => row.forEach((p) => pos.push(...p)));
  const index = [];
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      index.push(a, b, a + n, b, b + n, a + n);
    }
  }
  if (closeWith) {
    const c = pos.length / 3;
    pos.push(...closeWith);
    const last = (rows.length - 1) * n;
    for (let i = 0; i < n; i++) index.push(last + i, last + ((i + 1) % n), c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function paint(geo, colorAt) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    colorAt(c, pos.getX(i), pos.getY(i), pos.getZ(i), nor.getY(i));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

const surfaceMats = new Map();
export function groundMat(surface) {
  if (!surfaceMats.has(surface)) surfaceMats.set(surface, surfaceMaterial(surface, { color: '#ffffff', vertexColors: true }));
  return surfaceMats.get(surface);
}

// ---- 崖：土の層 → 地層のある岩 → 海の中で細くなる ----
export function cliff(outline, { soil = '#6b4e35', rock = '#857a6d', moss = '#5d7440', seed = 1, rim = 0.02 } = {}) {
  const dirs = outward(outline);
  const [cx, cz] = centerOf(outline);
  const rows = [];
  const ROWS = 36;
  const BOTTOM = -5.9;
  for (let j = 0; j <= ROWS; j++) {
    const t = j / ROWS;
    // 水面より上を細かく分ける
    const y0 = t < 0.62 ? mix(rim, -1.7, t / 0.62) : mix(-1.7, BOTTOM, (t - 0.62) / 0.38);
    const below = Math.max(0, (SEA_LEVEL - y0) / (SEA_LEVEL - BOTTOM));
    const shrink = 1 - 0.95 * below ** 1.35;
    const grip = smooth(0, 0.35, -y0); // 縁の近くは動かさない
    rows.push(
      outline.map(([x, z], i) => {
        const [nx, nz] = dirs[i];
        const px = cx + (x - cx) * shrink;
        const pz = cz + (z - cz) * shrink;
        // 縦に割れた岩と、横にずれた地層
        const column = ridge3(px * 0.85 + seed * 3.1, y0 * 0.32, pz * 0.85, 3);
        const strata = noise3(px * 0.25, y0 * 3.4 + fbm3(px * 0.5, seed, pz * 0.5, 2) * 2.2, pz * 0.25);
        const rough = fbm3(px * 2.4, y0 * 2.8, pz * 2.4 + seed, 4);
        const push = -0.06 + grip * (column * 0.34 - 0.2 + strata * 0.16 + rough * 0.34) + smooth(-0.4, -1.5, y0) * 0.24;
        const y = y0 + (j ? rough * 0.12 * grip : 0) - below * ridge3(px * 0.9, 0, pz * 0.9 + seed, 3) * 0.7;
        return [px + nx * push, y, pz + nz * push];
      }),
    );
  }
  const geo = lattice(rows, [cx, BOTTOM - 0.7, cz]);
  const soilC = new THREE.Color(soil);
  const rockC = new THREE.Color(rock);
  const darkC = rockC.clone().multiplyScalar(0.52);
  const warmC = rockC.clone().lerp(new THREE.Color('#a8835a'), 0.4);
  const mossC = new THREE.Color(moss);
  const algaeC = new THREE.Color('#2f3324');
  paint(geo, (c, x, y, z, ny) => {
    const wobble = fbm3(x * 0.6, 3, z * 0.6, 3);
    const band = noise3(x * 0.2, y * 5 + wobble * 3, z * 0.2) * 0.5 + 0.5;
    c.copy(rockC).lerp(warmC, smooth(0.45, 0.85, band)).lerp(darkC, smooth(0.62, 0.15, band) * 0.6);
    c.lerp(soilC, smooth(-0.62, -0.28, y + wobble * 0.45));
    const patch = fbm3(x * 1.3, y * 1.3, z * 1.3, 3);
    c.lerp(mossC, smooth(0.28, 0.6, ny + patch * 0.5) * smooth(-1.05, -0.8, y) * 0.85);
    // 波に洗われる高さは、濡れて暗い
    c.lerp(algaeC, smooth(-0.92, -1.2, y + patch * 0.25) * 0.72);
  });
  const m = meshOf(geo, groundMat('rock'));
  m.userData.noMerge = true;
  m.userData.outline = outline;
  return m;
}

// ---- 地面：ゆるい起伏があり、縁は崖の上に垂れる ----
// tint(x, z)：場所ごとの色（なければ color のまま）
export function ground(outline, { color = '#5f7a38', color2, y = 0.1, surface = 'grass', tint, seed = 3, hang = 0.3 } = {}) {
  const dirs = outward(outline);
  const [cx, cz] = centerOf(outline);
  const rows = [];
  const RINGS = 20;
  for (let j = 0; j <= RINGS; j++) {
    const s = 1 - (j / RINGS) * 0.9999; // 外から内へ
    rows.unshift(
      outline.map(([x, z]) => {
        const px = cx + (x - cx) * s;
        const pz = cz + (z - cz) * s;
        const edge = smooth(0.94, 1, s) * 0.05;
        return [px, y - 0.025 + fbm3(px * 0.8, seed, pz * 0.8, 3) * 0.045 - edge, pz];
      }),
    );
  }
  // 垂れた縁
  for (const [out, down] of [[0.07, 0.1], [0.1, 0.22], [0.05, 0.36]]) {
    rows.push(
      outline.map(([x, z], i) => {
        const [nx, nz] = dirs[i];
        const n = 0.65 + fbm3(x * 2.6, seed, z * 2.6, 3) * 1.1;
        const o = out * (0.7 + n * 0.5);
        return [x + nx * o, y - down * (hang / 0.3) * Math.max(0.35, n) - 0.04, z + nz * o];
      }),
    );
  }
  const geo = lattice(rows, null);
  const a = new THREE.Color(color);
  const b = new THREE.Color(color2 ?? color).multiplyScalar(color2 ? 1 : 0.74);
  paint(geo, (c, x, _, z) => {
    c.copy(a).lerp(b, smooth(-0.25, 0.3, fbm3(x * 0.55, seed + 5, z * 0.55, 4)));
    tint?.(c, x, z);
  });
  const m = meshOf(geo, groundMat(surface));
  m.userData.noMerge = true;
  return m;
}

// ---- 岩 ----
const rockGeometries = new Map();
// 角の取れた自然の岩（半径およそ1）
export function rockGeometry(seed = 1, detail = 5) {
  const key = `${seed}:${detail}`;
  if (!rockGeometries.has(key)) {
    const base = new THREE.IcosahedronGeometry(1, detail);
    base.deleteAttribute('uv');
    base.deleteAttribute('normal');
    const geo = THREE.mergeVertices(base, 1e-4);
    const pos = geo.attributes.position;
    // いくつかの平面で削って、割れた面を作る
    const r = rng(seed * 97 + 5);
    const planes = Array.from({ length: 11 }, () => {
      const v = new THREE.Vector3(r() - 0.5, (r() - 0.45) * 0.9, r() - 0.5).normalize();
      return [v, 0.66 + r() * 0.24];
    });
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      for (const [v, d] of planes) {
        const over = p.dot(v) - d;
        if (over > 0) p.addScaledVector(v, -over * 0.88);
      }
      const n = fbm3(p.x * 1.7 + seed * 5, p.y * 1.7, p.z * 1.7, 4);
      p.multiplyScalar(1.12 + n * 0.3);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    geo.userData.shared = true; // 島どうしで使い回す（片づけない）
    rockGeometries.set(key, geo);
  }
  return rockGeometries.get(key);
}

// 波打ち際に転がる岩
export function shoreRocks(outline, { rock = '#7d7468', seed = 1, count = 34, avoid } = {}) {
  const r = rng(seed * 31 + 7);
  const dirs = outward(outline);
  const g = new THREE.Group();
  g.userData.shoreRocks = true; // 名所を1つの土地にのせるときに隠す（world-page/archipelago.js）
  const spots = [[], [], []];
  const dummy = new THREE.Object3D();
  for (let k = 0; k < count; k++) {
    // かたまって転がるように、近い場所を選びやすくする
    const i = Math.floor((k % 3 ? Math.floor(k / 3) * 0.618 + r() * 0.045 : r()) * outline.length) % outline.length;
    const size = 0.13 + r() ** 2.2 * 0.52;
    const out = 0.12 + r() * 0.55;
    const x = outline[i][0] + dirs[i][0] * out;
    const z = outline[i][1] + dirs[i][1] * out;
    if (avoid?.(x, z)) continue;
    dummy.position.set(x, SEA_LEVEL + size * (r() * 0.35 - 0.1), z);
    dummy.rotation.set(r() * 6, r() * 6, r() * 6);
    dummy.scale.set(size * (0.8 + r() * 0.5), size * (0.65 + r() * 0.4), size * (0.8 + r() * 0.5));
    dummy.updateMatrix();
    spots[k % 3].push([dummy.matrix.clone(), 0.6 + r() * 0.4]);
  }
  const base = new THREE.Color(rock);
  spots.forEach((list, v) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(rockGeometry(40 + v, 3), rockMat(), list.length);
    list.forEach(([m, shade], i) => {
      im.setMatrixAt(i, m);
      im.setColorAt(i, base.clone().multiplyScalar(shade));
    });
    im.castShadow = im.receiveShadow = true;
    g.add(im);
  });
  return g;
}

let rockMaterial = null;
export function rockMat() {
  rockMaterial ??= surfaceMaterial('rock', { color: '#ffffff' });
  return rockMaterial;
}

// 島の土台ひとそろい（崖・波打ち際の岩・地面）。top が null のときは地面を作らない
export function landform({ outline = roundOutline(), top = '#66793c', top2 = '#4d6032', surface = 'grass', soil, rock, moss, seed = 1, tint, avoidRocks, y = 0.1 } = {}) {
  const g = new THREE.Group();
  g.add(cliff(outline, { soil, rock, moss, seed, rim: y - 0.14 }), shoreRocks(outline, { rock, seed, avoid: avoidRocks }));
  if (top) {
    g.userData.ground = ground(outline, { color: top, color2: top2, surface, tint, y });
    g.add(g.userData.ground);
  }
  return g;
}

// ---- 雪山 ----
// 尾根と谷のある山。高い所と緩い斜面に雪が積もる（snowFrom：雪が始まる高さの割合）
export function peak({ radius = 3, height = 5, seed = 1, rock = '#6d6a68', snow = '#f1f5fa', snowFrom = 0.42 } = {}) {
  const rows = [];
  const RINGS = 48;
  for (let j = 1; j <= RINGS; j++) {
    const t = j / RINGS;
    rows.push(
      Array.from({ length: 120 }, (_, i) => {
        const a = (i / 120) * Math.PI * 2;
        const x = Math.cos(a) * radius * t;
        const z = Math.sin(a) * radius * t;
        const ridges = ridge3(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5, t * 1.1, 3);
        const rough = fbm3(x * 1.1 + seed, 2, z * 1.1, 5);
        const body = (1 - t) ** 1.25;
        const h = height * (body + (ridges - 0.45) * 0.24 * t * (1 - t) * 2.4) + rough * 0.75 * Math.min(1, t * 3) * (1 - t * 0.5);
        const push = 1 + (ridges - 0.5) * 0.18 * t;
        return [x * push, h - t * 0.25, z * push];
      }),
    );
  }
  const geo = lattice(rows, null);
  const top = geo.attributes.position;
  for (let i = 0; i < 120; i++) top.setXYZ(i, top.getX(i) * 0.05, height * 1.0, top.getZ(i) * 0.05);
  geo.computeVertexNormals();
  const rockC = new THREE.Color(rock);
  const darkC = rockC.clone().multiplyScalar(0.6);
  const snowC = new THREE.Color(snow);
  paint(geo, (c, x, y, z, ny) => {
    c.copy(rockC).lerp(darkC, noise3(x * 0.6, y * 3, z * 0.6) * 0.5 + 0.5);
    const n = fbm3(x * 1.4, y * 1.4, z * 1.4 + seed, 4);
    c.lerp(snowC, smooth(-0.1, 0.12, y / height - snowFrom + n * 0.35 + (ny - 0.55) * 0.75));
  });
  const m = meshOf(geo, groundMat('rock'));
  m.userData.noMerge = true;
  return m;
}

// ---- 草の丘（上が平ら） ----
export function knoll({ top, bottom, height, color = '#66793c', color2 = '#4d6032' }) {
  const rows = [];
  const RINGS = 40;
  for (let j = 0; j <= RINGS; j++) {
    const t = Math.max(0.002, j / RINGS);
    const d = t * bottom * 1.12;
    const slope = 1 - smooth(0, 1, (d - top) / (bottom * 1.12 - top)) * 0.5 - Math.min(1, Math.max(0, (d - top) / (bottom - top))) * 0.5;
    rows.push(
      Array.from({ length: 96 }, (_, i) => {
        const a = (i / 96) * Math.PI * 2;
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        const n = fbm3(x * 0.7, 4, z * 0.7, 4) * 0.16 * smooth(top * 0.92, top * 1.3, d);
        return [x, height * slope + n * (1 - t) * 2 - smooth(0.93, 1, t) * 0.12, z];
      }),
    );
  }
  const geo = lattice(rows, null);
  const a = new THREE.Color(color);
  const b = new THREE.Color(color2);
  paint(geo, (c, x, _, z) => c.copy(a).lerp(b, smooth(-0.25, 0.3, fbm3(x * 0.55, 8, z * 0.55, 4))));
  const m = meshOf(geo, groundMat('grass'));
  m.userData.noMerge = true;
  return m;
}

// ---- 草 ----
let tuftGeometry = null;
// 草の絵を貼った板を2枚、向きを変えて交差させた株
function tuft() {
  if (tuftGeometry) return tuftGeometry;
  const r = rng(12);
  const pos = [];
  const uv = [];
  const col = [];
  for (let b = 0; b < 2; b++) {
    const face = (b / 2) * Math.PI + r() * 0.5;
    const [wx, wz] = [Math.cos(face) * 0.62, Math.sin(face) * 0.62];
    const [ox, oz] = [(r() - 0.5) * 0.35, (r() - 0.5) * 0.35];
    const lean = (r() - 0.5) * 0.7;
    const at = (u, t) => [ox + wx * (u * 2 - 1) - wz * lean * t * t, t * 1.12, oz + wz * (u * 2 - 1) + wx * lean * t * t];
    for (const [t0, t1] of [[0, 0.5], [0.5, 1]]) {
      for (const [u, t] of [[0, t0], [1, t0], [1, t1], [0, t0], [1, t1], [0, t1]]) {
        pos.push(...at(u, t));
        uv.push(b % 2 ? 1 - u : u, t);
        col.push(1, 1, 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.userData.shared = true;
  tuftGeometry = geo;
  return geo;
}

let grassMaterial = null;
// 地面に草を生やす。avoid(x, z) が true の場所には生やさない
export function grass(outline, { count = 2600, colors = ['#758a42', '#657d39', '#8f9650', '#566e35'], height = 0.15, y = 0.06, seed = 4, avoid, heightAt } = {}) {
  grassMaterial ??= leafMaterial({ sway: 0.012, translucent: 0.35, picture: 'grass' });
  count = Math.round(count * 1.6); // 1株が軽いので、そのぶん多く生やす
  const r = rng(seed);
  const palette = colors.map((c) => new THREE.Color(c));
  const [cx, cz] = centerOf(outline);
  const im = new THREE.InstancedMesh(tuft(), grassMaterial, count);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; n < count && tries < count * 4; tries++) {
    const p = outline[Math.floor(r() * outline.length)];
    const s = Math.sqrt(r()) * 0.995;
    const x = cx + (p[0] - cx) * s;
    const z = cz + (p[1] - cz) * s;
    if (avoid?.(x, z)) continue;
    const patch = fbm3(x * 0.9, seed, z * 0.9, 3);
    if (patch < -0.22 && r() < 0.7) continue; // まばらな所
    const h = height * (0.55 + r() * 0.6 + Math.max(0, patch) * 0.9);
    dummy.position.set(x, heightAt ? heightAt(x, z) : y, z);
    dummy.rotation.set(0, r() * 6.3, 0);
    dummy.scale.set(0.16 + r() * 0.1, h, 0.16 + r() * 0.1);
    dummy.updateMatrix();
    im.setMatrixAt(n, dummy.matrix);
    im.setColorAt(n, c.copy(palette[Math.floor(r() * palette.length)]).multiplyScalar(0.85 + r() * 0.35));
    n += 1;
  }
  im.count = n;
  im.userData.lodCount = n; // 遠くでは本数を減らす（archipelago.js）
  im.receiveShadow = true;
  im.castShadow = false;
  return im;
}

// ---- 葉のかたまり ----
const clumps = new Map();
// kind：leaf（葉）、tree（遠くから見る木。中に暗い芯がある）、blossom（花）、needle（針葉）
// 葉と花は、小枝の絵（foliage.js）を貼った板を count 枚、でこぼこした球のまわりに散らす
export function clumpGeometry(kind = 'leaf', count = 70, seed = 1) {
  const key = `${kind}:${count}:${seed}`;
  if (clumps.has(key)) return clumps.get(key);
  const r = rng(seed * 13 + count);
  const [pos, nor, col, uv] = [[], [], [], []];
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  const n = new THREE.Vector3();
  // 木は、大きさのちがう枝ぶりがいくつか張り出した、いびつな形にする
  const lobes = Array.from({ length: 7 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 7;
    const a = i * 2.39996 + r();
    return [new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)), 0.16 + r() * 0.38];
  });
  const swell = (d) => (kind === 'tree' ? 0.74 + Math.max(...lobes.map(([l, high]) => high * smooth(0.3, 0.95, l.dot(d)))) : 0.95);
  if (kind === 'tree') {
    const core = new THREE.IcosahedronGeometry(1, count > 90 ? 2 : 1).attributes.position;
    for (let i = 0; i < core.count; i++) {
      n.fromBufferAttribute(core, i).normalize();
      const d = swell(n) * 0.68;
      pos.push(n.x * d, n.y * d, n.z * d);
      nor.push(n.x, n.y, n.z);
      const s = 0.6 + n.y * 0.2;
      col.push(s, s, s);
      const t = (i % 3) * 2.0944 + Math.floor(i / 3) * 1.3;
      uv.push(THICKET[0] + Math.cos(t) * THICKET[2] * 2, THICKET[1] + Math.sin(t) * THICKET[2]);
    }
  }
  const size = { leaf: 3.5, blossom: 3.3, tree: 5.2, needle: 0 }[kind] / Math.sqrt(Math.min(count, 72));
  for (let i = 0; i < count; i++) {
    // 球の表面の近くに、だいたい均等に散らす
    const k = (i + 0.5) / count;
    const a = i * 2.39996 + r() * 0.8;
    const cy = 1 - 2 * k;
    const sy = Math.sqrt(Math.max(0, 1 - cy * cy));
    n.set(Math.cos(a) * sy, cy, Math.sin(a) * sy);
    if (kind === 'needle') {
      // 細い針を外へ向ける
      v.copy(n).multiplyScalar(0.25 + r() * 0.35);
      u.copy(n).add(w.set((r() - 0.5) * 0.9, (r() - 0.2) * 0.9, (r() - 0.5) * 0.9)).normalize().multiplyScalar(0.75);
      w.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(u).normalize().multiplyScalar(0.05);
      const tip = v.clone().add(u);
      pos.push(...v.clone().sub(w).toArray(), ...v.clone().add(w).toArray(), ...tip.toArray());
      for (const s of [0.5, 0.5, 1.15]) {
        nor.push(n.x, n.y * 0.7 + 0.4, n.z);
        col.push(s, s, s);
        uv.push(0, 0);
      }
      continue;
    }
    const deep = r();
    v.copy(n).multiplyScalar(swell(n) * (kind === 'tree' ? 0.56 + deep * 0.22 : 0.45 + deep * 0.45));
    // 板は、外向きに寝かせたものと、立てたものを混ぜる
    u.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize();
    w.copy(n).cross(u).addScaledVector(n, (r() - 0.5) * 2).normalize();
    const s = size * (0.8 + r() * 0.4) * 0.5;
    // 内側と下側ほど暗い（葉どうしの影）
    const shade = 0.72 + deep * 0.3 + n.y * 0.17 + (r() - 0.5) * 0.12;
    const card = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [p, q] of card) {
      const out = v.clone().addScaledVector(u, p * s).addScaledVector(w, q * s);
      pos.push(out.x, out.y, out.z);
      const m = out.normalize().lerp(n, 0.4);
      nor.push(m.x, m.y + 0.15, m.z);
      col.push(shade, shade, shade);
      uv.push(p * 0.5 + 0.5, kind === 'blossom' ? q * 0.5 + 0.5 : SPRAY[q > 0 ? 1 : 0]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.userData.shared = true;
  clumps.set(key, geo);
  return geo;
}

const leafMats = new Map();
export function leafMat(kind = 'leaf') {
  if (!leafMats.has(kind)) {
    const options = {
      leaf: { sway: 0.012, picture: 'leaf' },
      tree: { sway: 0.003, picture: 'leaf' },
      fir: { sway: 0.003, picture: 'fir', translucent: 0.15 },
      blossom: { sway: 0.012, translucent: 0.45, picture: 'blossom' },
      needle: { sway: 0.004, translucent: 0.15 },
    }[kind];
    leafMats.set(kind, leafMaterial(options));
  }
  return leafMats.get(kind);
}

// ---- 針葉樹 ----
// 枝の絵を貼った板が段々に重なる、もみの木。1本を1つの形で描くので、森にしても軽い
let firShape = null;
export function firGeometry() {
  if (firShape) return firShape;
  const r = rng(29);
  const [pos, nor, col, uv] = [[], [], [], []];
  const TIERS = 11;
  const push = (p, n, s, t) => {
    pos.push(...p);
    nor.push(...n);
    col.push(s, s, s);
    uv.push(...t);
  };
  for (let k = 0; k < TIERS; k++) {
    const t = k / TIERS;
    const y = 0.15 + t * 0.8;
    const n = 9 - Math.floor(k * 0.5);
    for (let i = 0; i < n; i++) {
      const a = k * 2.1 + ((i + r() * 0.35) / n) * Math.PI * 2;
      const long = (0.27 * (1 - t) ** 0.85 + 0.045) * (0.88 + r() * 0.24);
      const wide = long * 0.62;
      const drop = 0.1 + (1 - t) * 0.22 + r() * 0.12; // 下の枝ほど垂れる
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const at = (d, side) => [c * long * d - s * wide * side, y + 0.03 - drop * long * d - Math.abs(side) * wide * 0.35, s * long * d + c * wide * side];
      const quads = [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]];
      for (const half of [-1, 1]) {
        for (const tri of quads) {
          for (const [d, e] of tri) push(at(d, half * e), [c * 0.75 - s * half * e * 0.35, 0.6, s * 0.75 + c * half * e * 0.35], 0.5 + d * 0.62 + t * 0.08, [d, 0.535 + half * e * 0.465]);
        }
      }
    }
  }
  // 中がすけて見えないように、暗い芯を入れる
  for (let i = 0; i < 7; i++) {
    const [a, b] = [(i / 7) * Math.PI * 2, ((i + 1) / 7) * Math.PI * 2];
    for (const [p, q] of [[0, 1], [b, 0], [a, 0]]) push([Math.cos(p) * 0.13 * (1 - q), 0.12 + q * 0.8, Math.sin(p) * 0.13 * (1 - q)], [Math.cos(p), 0.4, Math.sin(p)], 0.34, [0.005, 0.005]);
  }
  firShape = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) firShape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
  firShape.userData.shared = true;
  return firShape;
}

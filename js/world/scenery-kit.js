// 世界の名所の景色に共通の部品：起伏のある地形、切り立った岩山、反った瓦屋根、窓の並ぶビル、霧・煙・気球・舟・人・花火
import { THREE, group, instanced, mat, mesh, rng } from './kit.js';
import { fbm3, groundMat, lattice, noise3, outward, paint, polygonOutline, roundOutline, smooth } from './nature.js';
import { box, v2 } from './monument-kit.js';

export const unit = new THREE.BoxGeometry(1, 1, 1);
export const place = (part, x, y, z, turn = 0) => {
  part.position.set(x, y, z);
  part.rotation.y = turn;
  return part;
};

// ---- 地形 ----
// 島いっぱいに広がる起伏。colorAt(c, x, y, z, ny) で塗り、縁は島の地面の色 base につなげる
export function terrain(heightAt, colorAt, { seed = 1, base = ['#66793c', '#4d6032'], surface = 'soil', seg = 150, rings = 64 } = {}) {
  const around = roundOutline(seed);
  const outline = Array.from({ length: seg }, (_, i) => around[Math.floor((i / seg) * around.length)]);
  const rows = [outline.map(() => [0, heightAt(0, 0), 0])];
  for (let j = 1; j <= rings; j++) {
    const s = (j / rings) * 0.992;
    rows.push(outline.map(([x, z]) => {
      const edge = smooth(0.93, 0.992, s);
      return [x * s, heightAt(x * s, z * s) * (1 - edge) + edge * 0.05, z * s];
    }));
  }
  const geo = lattice(rows, null);
  const [a, b] = base.map((c) => new THREE.Color(c));
  const rim = new THREE.Color();
  paint(geo, (c, x, y, z, ny) => {
    colorAt(c, x, y, z, ny);
    // nature.js の ground と同じ色むら
    rim.copy(a).lerp(b, smooth(-0.25, 0.3, fbm3(x * 0.55, 8, z * 0.55, 4)));
    c.lerp(rim, smooth(5.1, 5.75, Math.hypot(x, z)));
  });
  return painted(geo, surface);
}

// 湖や入り江の水面。浅い所ほど明るい色になる。heightAt は水の底の高さ
export function lake(heightAt, level, { radius = 5.75, x = 0, z = 0, deep = '#1f6a6a', shallow = '#6fb5a4', depth = 0.4 } = {}) {
  const rows = [];
  for (let j = 0; j <= 40; j++) rows.push(Array.from({ length: 96 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2;
    const d = Math.max(0.001, (j / 40) * radius);
    return [x + Math.cos(a) * d, level, z + Math.sin(a) * d];
  }));
  const [a, b] = [deep, shallow].map((c) => new THREE.Color(c));
  const m = mesh(paint(lattice(rows, null), (c, px, _, pz) => c.copy(b).lerp(a, smooth(0, depth, level - heightAt(px, pz)))), mat('#fffffc', { roughness: 0.08, metalness: 0.25, vertexColors: true }));
  m.castShadow = false;
  m.userData.noMerge = true;
  return m;
}

// 頂点に色を塗った形のメッシュ
export function painted(geo, surface) {
  const m = mesh(geo, groundMat(surface));
  m.userData.noMerge = true;
  return m;
}

// ---- 切り立った石灰岩の山 ----
// list：[x, z, 半径, 高さ, 種, y]。壁は岩、棚と頂は緑。1つの形にまとめる
export function karsts(list, { rock = '#8d887c', stain = '#5d5a50', green = '#4f6b34', deep = '#36512a', waterline = false, steep = 3.4, lush = 0 } = {}) {
  const [rockC, stainC, greenC, deepC] = [rock, stain, green, deep].map((c) => new THREE.Color(c));
  const salt = new THREE.Color('#c9c2ae');
  const SEG = 54;
  const ROWS = 34;
  const geos = list.map(([x, z, r, h, seed, y = 0]) => {
    const rows = [];
    const lean = [Math.cos(seed * 5) * 0.12 * h, Math.sin(seed * 5) * 0.12 * h];
    for (let j = 0; j <= ROWS; j++) {
      const t = 1 - (j / ROWS) ** 0.9; // 頂から裾へ
      const body = Math.max(0.004, (1 - t ** steep) ** 0.62) * (1 + 0.22 * (1 - t) ** 3);
      rows.push(Array.from({ length: SEG }, (_, i) => {
        const a = (i / SEG) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const lobes = 1 + fbm3(c * 0.9 + seed * 3.7, s * 0.9, t * 0.5 + seed, 3) * 0.62;
        const flutes = fbm3(c * 3.2 + seed, s * 3.2, t * h * 0.8, 4) * 0.3;
        const ledge = noise3(c * 0.8, t * h * 3.2 + seed, s * 0.8) * 0.1;
        const d = r * body * Math.max(0.2, lobes + flutes * (1 - t * 0.5) + ledge);
        // 海の岩は、波に削られて水ぎわが細い
        const notch = waterline ? 1 - 0.13 * Math.exp(-(((t * h - 0.1) / 0.07) ** 2)) : 1;
        const top = fbm3(c * d * 2 + seed, 1, s * d * 2, 3) * 0.22 * r * smooth(0.5, 1, t);
        return [x + lean[0] * t * t + c * d * notch, y + t * h + top - 0.04, z + lean[1] * t * t + s * d * notch];
      }));
    }
    const geo = lattice(rows, null);
    return paint(geo, (c, px, py, pz, ny) => {
      const streak = fbm3(px * 3, py * 0.7, pz * 3, 3);
      const patch = fbm3(px * 1.9 + seed, py * 1.6, pz * 1.9, 4);
      c.copy(rockC).lerp(stainC, smooth(-0.05, 0.3, streak) * 0.75);
      const g = smooth(0.3, 0.62, ny + patch * 1.15 + lush);
      c.lerp(greenC, g);
      c.lerp(deepC, g * smooth(-0.1, 0.25, streak));
      if (waterline) c.lerp(salt, smooth(0.2, 0.1, py - y) * 0.55);
    });
  });
  return painted(THREE.mergeGeometries(geos, false), 'rock');
}

// ---- 東アジアの瓦屋根 ----
// 軒が反った寄棟または入母屋の屋根。w：横、d：奥行き、h：高さ、ridge：棟の長さの割合、lift：軒先の反り
export function tiledRoof(w, d, h, material, { ridge = 0.6, lift = 0.16, gable = 0, trim } = {}) {
  const g = group();
  const STEPS = 9;
  const corner = new THREE.Vector3();
  const half = [w / 2, d / 2];
  const top = (w * ridge) / 2;
  // 斜面の点。side：0〜3、u：-1〜1（横）、t：0（軒）〜1（棟）
  const at = (side, u, t, out) => {
    const long = side % 2 === 0;
    const run = long ? half[0] : half[1];
    const reach = long ? half[1] : half[0];
    const inner = long ? top : 0;
    const across = u * (run + (inner - run) * t);
    const away = reach + ((long ? 0 : top) - reach) * t;
    const y = h * (t * 0.62 + t * t * 0.38) + lift * Math.abs(u) ** 4 * (1 - t) ** 2 + out;
    const s = side < 2 ? 1 : -1;
    return long ? [across * s, y, away * s] : [away * s, y, -across * s];
  };
  const pos = [];
  for (let side = 0; side < 4; side++) {
    const run = (side % 2 ? d : w) / 0.045;
    const n = Math.max(10, Math.round(run / 2) * 2);
    for (let i = 0; i < n; i++) for (let j = 0; j < STEPS; j++) {
      const [u0, u1] = [(i / n) * 2 - 1, ((i + 1) / n) * 2 - 1];
      const [t0, t1] = [j / STEPS, (j + 1) / STEPS];
      const [o0, o1] = [i % 2 ? 0.014 : 0, i % 2 ? 0 : 0.014];
      const [a, b, c, e] = [at(side, u0, t0, o0), at(side, u1, t0, o1), at(side, u1, t1, o1), at(side, u0, t1, o0)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...e);
    }
  }
  // 軒の裏
  for (let side = 0; side < 4; side++) for (let i = 0; i < 12; i++) {
    const [a, b] = [at(side, i / 6 - 1, 0, -0.012), at(side, (i + 1) / 6 - 1, 0, -0.012)];
    pos.push(...b, ...a, 0, 0.02, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  g.add(mesh(geo, material));
  // 棟と隅棟
  const line = trim ?? material;
  g.add(box(top * 2 + 0.08, 0.07, 0.05, line, 0, h - 0.01, 0));
  for (const x of [-1, 1]) g.add(box(0.05, 0.13, 0.06, line, x * (top + 0.03), h, 0));
  for (let side = 0; side < 4; side++) {
    const path = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(...at(side, 1, i / 7, 0.02)));
    corner.copy(path[0]);
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 10, 0.022, 5), line));
  }
  if (gable) for (const s of [-1, 1]) {
    // 入母屋の三角の壁
    const tri = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-d * gable, 0), v2(d * gable, 0), v2(0, h * gable * 1.5)]), { depth: 0.04, bevelEnabled: false });
    g.add(place(mesh(tri, line), s * (top + (half[0] - top) * gable * 0.7), h * (1 - gable * 1.45), 0, (s * Math.PI) / 2));
  }
  return g;
}

// ---- 窓の並ぶビル ----
// 壁の位置から窓を描く材質。lit.value を 1 にすると、一部の窓に明かりがともる（mergeStatic でまとめてよい）
const buildings = new Map();
export function windowWall(color, { glass = '#56707f', bay = 0.11, floor = 0.12, frame = 0.16, lit }) {
  const key = `${color}:${glass}:${bay}:${floor}:${frame}`;
  if (buildings.has(key)) return buildings.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.1 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLit: lit, uGlass: { value: new THREE.Color(glass) }, uCell: { value: new THREE.Vector2(bay, floor) }, uFrame: { value: frame } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;\nvFace = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec3 vFace;\nuniform float uLit, uFrame;\nuniform vec3 uGlass;\nuniform vec2 uCell;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 face = normalize(vFace);
vec2 cell = vec2(dot(vAt.xz, normalize(vec2(-face.z, face.x) + 1e-5)), vAt.y) / uCell;
vec2 inCell = fract(cell);
vec2 soft = fwidth(cell) + 0.001;
vec2 pane = smoothstep(vec2(uFrame), vec2(uFrame) + soft, inCell) * (1.0 - smoothstep(vec2(1.0 - uFrame) - soft, vec2(1.0 - uFrame), inCell));
float blend = smoothstep(0.9, 0.35, max(soft.x, soft.y)); // 遠くでは、ちらつかないように均す
float win = mix(0.55, pane.x * pane.y, blend) * step(abs(face.y), 0.5);
float dice = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
diffuseColor.rgb = mix(diffuseColor.rgb, uGlass * (0.75 + dice * 0.5 * blend), win);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLit * win * mix(0.5, step(0.45, dice), blend) * vec3(1.0, 0.8, 0.5) * 0.85;');
  };
  m.customProgramCacheKey = () => 'windows';
  buildings.set(key, m);
  return m;
}

// ---- 空気 ----
// ただよう薄い霧。list：[x, y, z, 大きさ]。tick で drift(霧, time) を呼ぶ
export function mist(list, { color = '#f4f3ee', opacity = 0.075 } = {}) {
  const g = group();
  const m = mat(color, { transparent: true, opacity, depthWrite: false });
  list.forEach(([x, y, z, s], i) => {
    const puffs = Array.from({ length: 10 }, (_, k) => ({ position: [(k - 4.5) * s * 0.22, Math.sin(k * 2.1 + i) * 0.07, Math.cos(k * 1.7 + i) * s * 0.22], scale: [s * 0.5, s * 0.13, s * 0.4] }));
    const cloud = group(x, y, z, instanced(new THREE.SphereGeometry(1, 12, 8), m, puffs));
    cloud.children[0].castShadow = cloud.children[0].receiveShadow = false;
    cloud.userData = { x, phase: i * 1.3 };
    g.add(cloud);
  });
  return g;
}
export function drift(clouds, time) {
  for (const cloud of clouds.children) cloud.position.x = cloud.userData.x + Math.sin(time * 0.12 + cloud.userData.phase) * 0.35;
}

// 立ちのぼる煙。at：[x, y, z]、size：広がり。tick で rise(煙, time) を呼ぶ
export function smoke(spots, { color = '#e9e6e0', opacity = 0.17, size = 1, count = 14 } = {}) {
  const m = mat(color, { transparent: true, opacity, depthWrite: false });
  const im = instanced(new THREE.SphereGeometry(1, 10, 8), m, spots.flatMap((at) => Array.from({ length: count }, () => ({ position: at, scale: 0.001 }))));
  im.castShadow = im.receiveShadow = false;
  im.frustumCulled = false;
  im.userData = { spots, size, count };
  rise(im, 0);
  return im;
}
const puffAt = new THREE.Object3D();
export function rise(im, time) {
  const { spots, size, count } = im.userData;
  spots.forEach(([x, y, z], k) => {
    for (let i = 0; i < count; i++) {
      const phase = i / count;
      const t = (time * 0.09 + phase) % 1;
      puffAt.position.set(x + (t * t * 0.7 + Math.sin(t * 9 + phase * 6) * 0.05) * size, y + t * 1.9 * size, z - t * t * 0.3 * size);
      puffAt.scale.setScalar((0.08 + t * 0.26) * size);
      puffAt.updateMatrix();
      im.setMatrixAt(k * count + i, puffAt.matrix);
    }
  });
  im.instanceMatrix.needsUpdate = true;
}

// ---- 熱気球 ----
// list：[x, y, z, 大きさ, 色, 色]。tick で float(気球, time) を呼ぶ
export function balloons(list) {
  const g = group();
  for (const [x, y, z, s, a, b] of list) {
    const balloon = group(x, y, z);
    for (let i = 0; i < 12; i++) {
      const gore = new THREE.LatheGeometry([[0.12, -1.15], [0.45, -0.75], [0.82, -0.3], [1, 0.2], [0.86, 0.66], [0.5, 0.94], [0, 1.02]].map(([r, h]) => v2(r * s, h * s)), 3, (i / 12) * Math.PI * 2, Math.PI / 6);
      balloon.add(mesh(gore, mat(i % 2 ? a : b, { side: THREE.DoubleSide }), 0, 0, 0));
    }
    balloon.add(box(0.2 * s, 0.17 * s, 0.2 * s, mat('#7a5534'), 0, -1.6 * s, 0));
    for (const p of [-1, 1]) for (const q of [-1, 1]) balloon.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36 * s), mat('#4a3b2c'), p * 0.09 * s, -1.28 * s, q * 0.09 * s));
    balloon.userData = { y, phase: x };
    g.add(balloon);
  }
  return g;
}
export function float(list, time) {
  for (const b of list.children) {
    b.position.y = b.userData.y + Math.sin(time * 0.35 + b.userData.phase) * 0.22;
    b.rotation.y = time * 0.05;
  }
}

// ---- 舟 ----
// 細長い船体（+x が舳先）。len：長さ、wide：幅、deep：深さ
export function hull(len, wide, deep, material) {
  const rows = [];
  for (let j = 0; j <= 4; j++) {
    const t = j / 4;
    rows.push(Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 - 0.55 * t * t;
      const sheer = Math.abs(c) ** 3 * deep * 0.55 * (1 - t);
      return [c * len * 0.5 * (1 - 0.18 * t), deep * (1 - t) + sheer, Math.sign(s) * Math.abs(s) ** 0.75 * wide * 0.5 * k];
    }));
  }
  const geo = lattice(rows, [0, 0, 0]);
  // 甲板
  const deck = lattice([rows[0].map(() => [0, deep * 0.72, 0]), rows[0].map(([x, , z]) => [x * 0.97, deep * 0.78, z * 0.94])], null);
  for (const part of [geo, deck]) part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 2), 2));
  return group(0, 0, 0, mesh(geo, material), mesh(deck, mat('#a9875c', { surface: 'wood' })));
}

// カモメや渡り鳥の群れ。tick で flock(群れ, time) を呼ぶ。at：[x, y, z] のまわりを回る
export function birds(count, at, { color = '#f7f5f0', size = 1 } = {}) {
  // 片側ぶん：途中で折れて後ろへ反る翼（2枚の面）に、紡錘形の体の半分。もう片側は半回転させて使うので、体は前後をほぼ同じ形にする
  const wing = new THREE.BufferGeometry();
  const [root0, root1] = [[0, 0.004, -0.028], [0, 0.002, 0.03]];
  const [mid0, mid1, tip] = [[0.078, 0.02, -0.032], [0.082, 0.017, 0.012], [0.182, 0.008, 0.014]];
  const [nose, tail, belly, back, side] = [[0, 0.002, -0.082], [0, 0.002, 0.082], [0, -0.014, 0], [0, 0.013, 0], [0.014, 0, 0]];
  const faces = [root1, mid0, root0, root1, mid1, mid0, mid1, tip, mid0, nose, back, side, side, back, tail, nose, side, belly, belly, side, tail];
  wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faces.flat().map((v) => v * size)), 3));
  wing.computeVertexNormals();
  const im = instanced(wing, mat(color, { side: THREE.DoubleSide }), Array.from({ length: count * 2 }, () => ({})));
  im.frustumCulled = false;
  im.userData = { at, count };
  flock(im, 0);
  return im;
}
const birdAt = new THREE.Object3D();
export function flock(im, time) {
  const { at, count } = im.userData;
  for (let i = 0; i < count; i++) {
    const a = time * 0.32 + i * 0.34;
    const radius = 1.9 + (i % 4) * 0.35;
    const flap = Math.sin(time * 7 + i * 1.7) * 0.5 + 0.15;
    for (const s of [1, -1]) {
      birdAt.position.set(at[0] + Math.cos(a) * radius, at[1] + (i % 3) * 0.3 + Math.sin(a * 2) * 0.12, at[2] + Math.sin(a) * radius);
      birdAt.rotation.set(0, -a + (s < 0 ? Math.PI : 0), flap);
      birdAt.updateMatrix();
      im.setMatrixAt(i * 2 + (s < 0 ? 1 : 0), birdAt.matrix);
    }
  }
  im.instanceMatrix.needsUpdate = true;
}

// ---- 人 ----
// list：[x, y, z, 服の色]。小さな人をまとめて立たせる
// 服（上着とそで）・ズボンと靴・肌・髪を、それぞれ1つの形にしてまとめて描く
const PANTS = ['#39404e', '#5a5048', '#2f3238', '#7a6c58'];
const SKIN = ['#c4946f', '#a87650', '#d3a884', '#8a5c3e'];
const HAIR = ['#2c211b', '#1d1a19', '#4a3324', '#6e5338'];
let figure = null;
function figureParts() {
  if (figure) return figure;
  const oval = (rows, sides = 8) => {
    const [pos, index] = [[], []];
    for (const [x, y, z, rx, rz] of rows) for (let i = 0; i < sides; i++) pos.push(x + Math.cos((i / sides) * Math.PI * 2) * rx, y, z + Math.sin((i / sides) * Math.PI * 2) * rz);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sides; i++) {
      const [p, q] = [j * sides + i, j * sides + ((i + 1) % sides)];
      index.push(p, p + sides, q, q, p + sides, q + sides);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    return g;
  };
  const join = (...list) => {
    const g = THREE.mergeGeometries(list, false);
    g.userData.shared = true;
    return g;
  };
  const arm = (s, z) => oval([[s * 0.024, 0.133, 0, 0.004, 0.005], [s * 0.028, 0.128, 0, 0.0085, 0.0085], [s * 0.034, 0.1, z * 0.4, 0.0068, 0.007], [s * 0.034, 0.079, z, 0.0062, 0.0062]], 6);
  const hand = (s, z) => oval([[s * 0.034, 0.081, z, 0.0045, 0.0045], [s * 0.034, 0.073, z * 1.15, 0.005, 0.0055], [s * 0.033, 0.066, z * 1.2, 0.0015, 0.002]], 5);
  const leg = (s, z) => oval([[s * 0.0115, 0.08, 0, 0.0115, 0.0125], [s * 0.0125, 0.042, z * 0.45, 0.0085, 0.0095], [s * 0.0125, 0.009, z, 0.0068, 0.0075], [s * 0.0125, 0.008, z + 0.004, 0.0078, 0.0135], [s * 0.0125, 0, z + 0.005, 0.008, 0.015]], 7);
  figure = {
    // すそから肩まで。腰で少し細くなる
    clothes: join(oval([[0, 0.068, 0, 0.0235, 0.0165], [0, 0.082, 0, 0.0225, 0.0165], [0, 0.1, 0, 0.0195, 0.0145], [0, 0.122, 0, 0.0245, 0.0155], [0, 0.134, 0, 0.0225, 0.0125], [0, 0.14, 0, 0.009, 0.0085]], 10), arm(1, 0.008), arm(-1, -0.006)),
    legs: join(leg(1, -0.008), leg(-1, 0.008)),
    skin: join(oval([[0, 0.136, 0, 0.0065, 0.0068], [0, 0.146, 0.001, 0.0065, 0.007], [0, 0.149, 0.003, 0.0088, 0.0105], [0, 0.158, 0.0025, 0.0122, 0.0138], [0, 0.168, 0.0015, 0.0126, 0.014], [0, 0.177, 0, 0.0085, 0.0105], [0, 0.18, 0, 0.001, 0.001]], 9), hand(1, 0.008), hand(-1, -0.006)),
    hair: oval([[0, 0.155, -0.0055, 0.0122, 0.0105], [0, 0.166, -0.0035, 0.0142, 0.0132], [0, 0.175, -0.001, 0.0122, 0.0136], [0, 0.182, -0.001, 0.0068, 0.0078], [0, 0.184, -0.001, 0.001, 0.001]], 9),
  };
  figure.hair.userData.shared = true;
  return figure;
}
// 歩く人たち：入れ物の並び（setMatrixAt）を動かすと、ズボン・肌・髪もいっしょに動く。足もとが原点、背の高さは 0.18
export function crowd(colors) {
  const { clothes, legs, skin, hair } = figureParts();
  const one = (geometry, material, palette) => instanced(geometry, material, colors.map((c, i) => ({ color: palette ? palette[(i * 7 + (i >> 2)) % palette.length] : c })));
  const im = one(clothes, mat('#fefefe'));
  for (const part of [one(legs, mat('#fdfdfd'), PANTS), one(skin, mat('#fcfcfc'), SKIN), one(hair, mat('#fbfbfb'), HAIR)]) {
    part.instanceMatrix = im.instanceMatrix;
    part.castShadow = false;
    part.frustumCulled = false;
    im.add(part);
  }
  im.castShadow = false;
  im.frustumCulled = false;
  return im;
}
export function people(list, { s = 1, hats = false } = {}) {
  const { clothes, legs, skin, hair } = figureParts();
  // 向きと背の高さは、立つ場所から決める（毎回同じになる）
  const at = list.map(([x, y, z], i) => {
    const k = Math.abs(Math.sin(x * 12.9 + z * 78.2 + i * 3.7) * 43758.5) % 1;
    return { position: [x, y, z], rotation: [0, k * 6.283, 0], scale: s * (0.93 + ((k * 7) % 1) * 0.14), k };
  });
  const tone = (colors, m) => at.map((t) => ({ ...t, color: colors[Math.floor((t.k * m) % 1 * colors.length)] }));
  const g = group(
    0, 0, 0,
    instanced(clothes, mat('#fefefe'), at.map((t, i) => ({ ...t, color: list[i][3] ?? '#7d5a48' }))),
    instanced(legs, mat('#fdfdfd'), tone(PANTS, 13)),
    instanced(skin, mat('#fcfcfc'), tone(SKIN, 5)),
    instanced(hair, mat('#fbfbfb'), tone(HAIR, 29)),
  );
  if (hats) g.add(instanced(new THREE.ConeGeometry(1, 0.55, 16), mat('#c9ab72', { surface: 'thatch' }), at.map(({ position: [x, y, z], scale }) => ({ position: [x, y + 0.185 * scale, z], scale: 0.05 * scale }))));
  return g;
}

// ---- ラクダ ----
// +x を向く。rider：人を乗せるときの、くらの色。lying：座っている
export function camel(x, y, z, turn, rider, lying = false) {
  const g = place(group(), x, y - (lying ? 0.13 : 0), z, turn);
  const fur = mat('#b98f5f', { surface: 'fur' });
  const part = (sx, sy, sz, px, py, pz) => {
    const m = mesh(new THREE.SphereGeometry(1, 12, 9), fur, px, py, pz);
    m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  };
  part(0.17, 0.085, 0.075, 0, 0.29, 0);
  part(0.075, 0.075, 0.05, 0.0, 0.365, 0);
  const neck = [[0.13, 0.29], [0.21, 0.28], [0.26, 0.35], [0.27, 0.45]];
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neck.map(([a, b]) => new THREE.Vector3(a, b, 0))), 12, 0.028, 8), fur));
  part(0.055, 0.028, 0.025, 0.305, 0.46, 0);
  if (!lying) for (const [a, b] of [[0.12, 0.035], [0.12, -0.035], [-0.12, 0.035], [-0.12, -0.035]]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.012, 0.27, 7), fur, a, 0.135, b));
  const cloth = mesh(new THREE.CylinderGeometry(0.083, 0.095, 0.15, 14, 1, true, -1.9, 3.8), mat(rider ?? '#a3352c', { side: THREE.DoubleSide }), -0.01, 0.31, 0);
  cloth.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  cloth.rotation.order = 'YXZ';
  g.add(box(0.13, 0.02, 0.17, mat(rider ?? '#a3352c'), 0, 0.4, 0), box(0.12, 0.1, 0.02, mat('#d9a441'), 0, 0.3, 0.082), box(0.12, 0.1, 0.02, mat('#d9a441'), 0, 0.3, -0.082));
  if (rider) g.add(people([[0, 0.4, 0, '#ece4d3']], { s: 1.05 }));
  return g;
}

// ---- 花火 ----
// 夜だけ上がる花火。spots：[x, y, z, 色]。tick で burst(花火, time, 夜か) を呼ぶ
export function fireworks(spots) {
  const r = rng(77);
  const g = group();
  for (const [x, y, z, color] of spots) {
    const N = 130;
    const dirs = [];
    for (let i = 0; i < N; i++) {
      const c = 1 - (2 * (i + 0.5)) / N;
      const a = i * 2.39996;
      const k = 0.88 + r() * 0.2;
      dirs.push([Math.cos(a) * Math.sqrt(1 - c * c) * k, c * k, Math.sin(a) * Math.sqrt(1 - c * c) * k]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.09, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.position.set(x, y, z);
    points.frustumCulled = false;
    points.userData = { dirs, phase: r() };
    g.add(points);
  }
  return g;
}
export function burst(show, time, on) {
  show.visible = on;
  if (!on) return;
  for (const points of show.children) {
    const { dirs, phase } = points.userData;
    const t = (time * 0.3 + phase) % 1;
    const size = 1.15 * (1 - (1 - Math.min(1, t * 1.6)) ** 3);
    const pos = points.geometry.attributes.position;
    dirs.forEach(([x, y, z], i) => pos.setXYZ(i, x * size, y * size - t * t * 0.5, z * size));
    pos.needsUpdate = true;
    points.material.opacity = smooth(0, 0.05, t) * smooth(1, 0.55, t);
  }
}

// ---- 崖 ----
// 輪郭 points の形に立つ、地層のある台地。flat(x, z) が 1 に近い所は、建物を彫れるように平らにする
export function crag(points, h, { seed = 1, colors = ['#b9714f', '#d39a72', '#8f4d3b', '#c98d63'], surface = 'rock', rough = 1, flat = () => 0 } = {}) {
  const outline = polygonOutline(points);
  const dirs = outward(outline);
  const n = outline.length;
  const [cx, cz] = outline.reduce((c, p) => [c[0] + p[0] / n, c[1] + p[1] / n], [0, 0]);
  const rows = [];
  for (let j = 0; j <= 12; j++) {
    const s = Math.max(0.001, j / 12);
    rows.push(outline.map(([x, z]) => {
      const [px, pz] = [cx + (x - cx) * s, cz + (z - cz) * s];
      const dome = fbm3(px * 1.1 + seed, 3, pz * 1.1, 4) * 0.75 * rough;
      return [px, h + dome - smooth(0.72, 1, s) ** 2 * 0.3, pz];
    }));
  }
  const top = rows.at(-1).map((p) => p[1]);
  for (let j = 1; j <= 34; j++) {
    const t = j / 34;
    rows.push(outline.map(([x, z], i) => {
      const y = top[i] * (1 - t) - 0.05 * t;
      const calm = 1 - flat(x, z);
      const gully = 1 - Math.abs(fbm3(x * 1.2 + seed, y * 0.18, z * 1.2, 3)) * 2.6;
      const strata = noise3(x * 0.3, y * 4.2 + fbm3(x * 0.6, seed, z * 0.6, 2) * 1.6, z * 0.3);
      const push = (0.12 + (0.5 - gully) * 0.42 + strata * 0.09 + fbm3(x * 2.6, y * 2.6, z * 2.6, 3) * 0.2) * rough * calm * smooth(0, 0.12, t) + t * t * 0.22 * calm;
      return [x + dirs[i][0] * push, y, z + dirs[i][1] * push];
    }));
  }
  const [a, b, c, d] = colors.map((v) => new THREE.Color(v));
  return painted(paint(lattice(rows, null), (col, x, y, z, ny) => {
    const wave = fbm3(x * 0.5, y * 0.4 + seed, z * 0.5, 3) * 1.5;
    const band = noise3(3, y * 3.4 + wave * 2, seed);
    const fine = noise3(9, y * 11 + wave * 5, seed);
    col.copy(a).lerp(b, smooth(0.05, 0.5, band)).lerp(c, smooth(-0.05, -0.5, band) * 0.85).lerp(d, smooth(0.1, 0.6, fine) * 0.5);
    col.lerp(b, smooth(0.6, 0.9, ny) * 0.45);
  }), surface);
}

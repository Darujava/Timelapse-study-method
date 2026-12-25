// ビクトリアの滝：大地の割れ目へ、ザンベジ川が幅いっぱいに落ちる
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { fbm3, grass, lattice, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, sugarPalms, trees } from './monument-kit.js';
import { birds, drift, flock, hull, mist, painted, people, place, rise, smoke, terrain, unit } from './scenery-kit.js';
import { acacias, campfire, elephant, merge } from './savanna-kit.js';
import { clock } from './surface.js';
import { getWorld } from './worlds.js';

const SOIL = ['#7f8a42', '#647536'];
const lamp = new THREE.MeshStandardMaterial({ color: '#d8c9a4', roughness: 0.7 });
const flame = new THREE.MeshStandardMaterial({ color: '#d9843a', roughness: 0.8 });

// n：手前へ、p：右へ。滝は p の向きに長い
const at = (n, p) => [(n + p) / Math.SQRT2, (n - p) / Math.SQRT2];
const from = (x, z) => [(x + z) / Math.SQRT2, (x - z) / Math.SQRT2];
const HIGH = 1.78; // 上の川の高さ
const FRONT = 0.82; // 手前の台地の高さ
const POOL = 0.14; // 谷底の川
const LIP = (p) => -0.75 + Math.sin(p * 1.15 + 0.5) * 0.12 + noise3(p * 2.1, 3, 1) * 0.16 + noise3(p * 6, 5, 2) * 0.05; // 滝の落ち口
const RIM = (p) => 0.72 + Math.sin(p * 0.9) * 0.12 + noise3(p * 1.7, 8, 4) * 0.2; // 向かいの崖
const WIDE = 3.75; // 滝の半分の幅
// 谷は、手前の崖の割れ目からジグザグに流れ出る
const GORGE = [[0.6, 1.15], [1.6, 1.25], [2.35, 0.55], [2.7, -0.75], [3.35, -1.7], [4.3, -1.9]];
const gorge = (n, p) => {
  let d = 99;
  for (let i = 0; i < GORGE.length - 1; i++) {
    const [[a, b], [c, e]] = [GORGE[i], GORGE[i + 1]];
    const t = Math.min(1, Math.max(0, ((n - a) * (c - a) + (p - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2)));
    d = Math.min(d, Math.hypot(n - a - (c - a) * t, p - b - (e - b) * t));
  }
  return 0.36 - d + noise3(n * 1.9, 6, p * 1.9) * 0.1; // 正：谷の中
};
// 滝つぼの割れ目の中か（正：中）
const chasm = (n, p) => Math.min(n - LIP(p), RIM(p) - n, WIDE + 0.12 - Math.abs(p));
const inside = (n, p) => Math.max(chasm(n, p), gorge(n, p));
const ISLES = [[-1.35, -1.75, 0.34], [-1.2, 0.35, 0.3], [-1.95, 1.7, 0.46], [-2.5, -0.55, 0.42], [-3.3, 0.7, 0.36]]; // [n, p, 半径] 川の中の島
const isle = (n, p) => ISLES.reduce((k, [a, b, r]) => Math.max(k, r - Math.hypot((n - a) * 0.7, p - b) + noise3(n * 3, 2, p * 3) * 0.06), -9);
const bank = (n, p) => WIDE - 0.1 - Math.max(0, -n - 1.2) * 0.42 - Math.abs(p + Math.max(0, -n - 1) * 0.12) + noise3(n * 1.3, 4, 1) * 0.25; // 正：川の中
const wet = (n, p) => Math.min(bank(n, p), -isle(n, p), n + 4.75);
function land(x, z) {
  const [n, p] = from(x, z);
  const edge = smooth(5.95, 5.25, Math.hypot(x, z));
  const back = smooth(0.3, -0.05, n - LIP(Math.max(-WIDE, Math.min(WIDE, p)))); // 1：滝の上の台地
  const side = smooth(WIDE + 0.1, WIDE + 0.7, Math.abs(p));
  const behind = n < 0 ? 1 : 0;
  const high = HIGH + 0.05 - smooth(-0.06, 0.12, wet(n, p)) * 0.16 + smooth(0.15, 0.7, -wet(n, p)) * (0.1 + Math.max(0, fbm3(x * 0.8, 3, z * 0.8, 3)) * 0.4);
  const low = FRONT + fbm3(x * 0.8, 5, z * 0.8, 4) * 0.22;
  // 割れ目の両はしでは、上の台地から手前の台地へゆるやかに下る
  const slope = side * smooth(1.6, -1.2, n);
  const top = behind && chasm(n, p) < 0 && n < LIP(p) ? high : low + (high - low) * Math.max(slope, side ? slope : back * 0);
  const deep = smooth(-0.02, 0.07, inside(n, p));
  return (top * (1 - deep) + (-0.1) * deep) * edge + 0.05 * (1 - edge);
}
function ground() {
  const [a, b, basalt, dark, mossy, sand] = [...SOIL, '#6f5a4c', '#43372f', '#5f7038', '#a58a62'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z, ny) => {
    const [n, p] = from(x, z);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.9, 1, z * 0.9, 4)));
    if (n < LIP(p)) c.lerp(sand, smooth(-0.16, 0.0, wet(n, p)) * 0.8);
    const steep = smooth(0.8, 0.5, ny);
    const layer = noise3(1, y * 9 + fbm3(x, 1, z, 2), 2);
    c.lerp(basalt, steep).lerp(dark, steep * smooth(-0.1, 0.35, layer) * 0.8).lerp(mossy, steep * smooth(0.05, 0.4, fbm3(x * 2.2, y * 2, z * 2.2, 3)) * 0.75);
    if (y < 0.12) c.copy(dark);
  }, { seed: 121, base: SOIL, seg: 320, rings: 130 });
}

// ---- 水 ----
// 流れる川：位置と時間から、さざ波と白い泡を描く。dir：流れの向き
function flowing(color, foam, speed) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.15 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: clock, uFoam: { value: foam }, uSpeed: { value: speed } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float white;\nvarying vec3 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = vec3(uv, white);');
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFlow;
uniform float uTime, uFoam, uSpeed;
float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 at = vec2(vFlow.x * 9.0, vFlow.y * 3.2 - uTime * uSpeed);
float ripple = wave(at) * 0.6 + wave(at * 2.3 + 5.0) * 0.4;
float foamy = smoothstep(0.62 - vFlow.z * 0.6, 0.9 - vFlow.z * 0.45, ripple) * (uFoam + vFlow.z);
diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + ripple * 0.3), vec3(0.93, 0.96, 0.97), clamp(foamy, 0.0, 1.0));`);
  };
  m.defines = { USE_UV: '' };
  m.customProgramCacheKey = () => 'flowing';
  return m;
}
// 落ちる水：縦の筋がすべり落ちる。水の少ない所はすき間から岩が見える
function curtainMat() {
  const m = new THREE.MeshStandardMaterial({ color: '#eef4f6', roughness: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float white;\nvarying vec3 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = vec3(uv, white);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFlow;
uniform float uTime;
float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float fall = pow(vFlow.y, 0.8);
float strand = wave(vec2(vFlow.x * 26.0, fall * 2.2 - uTime * 1.5)) * 0.55 + wave(vec2(vFlow.x * 70.0, fall * 4.5 - uTime * 2.6)) * 0.45;
if (strand + vFlow.z * 1.15 < 0.62) discard;
diffuseColor.rgb = mix(vec3(0.52, 0.68, 0.72), vec3(0.98, 1.0, 1.0), smoothstep(0.25, 0.75, strand + vFlow.y * 0.15));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.07;');
  };
  m.defines = { USE_UV: '' };
  m.customProgramCacheKey = () => 'curtain';
  return m;
}
// 格子の面を作る。point(i, j) → { p: [x, y, z], uv: [u, v], white }
function sheet(cols, rows, point, material, keep = () => true) {
  const pos = [];
  const uv = [];
  const white = [];
  const index = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const q = point(i / cols, j / rows);
    pos.push(...q.p);
    uv.push(...q.uv);
    white.push(q.white ?? 0);
  }
  const w = cols + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = [j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1];
    if (!k.some((v) => keep(pos[v * 3], pos[v * 3 + 2]))) continue;
    index.push(k[0], k[2], k[1], k[1], k[2], k[3]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('white', new THREE.BufferAttribute(new Float32Array(white), 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = mesh(geo, material);
  m.castShadow = false;
  m.userData.noMerge = true;
  return m;
}
const river = () => sheet(110, 80, (u, v) => {
  const p = (u * 2 - 1) * (WIDE + 0.1);
  const n = -4.9 + v * (LIP(p) + 4.9);
  const [x, z] = at(n, p);
  const near = smooth(0.75, 0.0, LIP(p) - n);
  return { p: [x, HIGH + 0.005 - near * 0.012, z], uv: [p, n], white: near * 0.42 + smooth(0.25, 0.02, wet(n, p)) * 0.25 };
}, flowing('#4f7f86', 0.35, 0.8), (x, z) => {
  const [n, p] = from(x, z);
  return wet(n, p) > -0.18 && Math.hypot(x, z) < 5.55;
});
// 場所ごとの水の量（0：岩が見える、1：水のかべ）
const volume = (p) => smooth(-0.32, 0.12, noise3(p * 1.35, 9, 3) + 0.1) * smooth(WIDE, WIDE - 0.35, Math.abs(p)) * smooth(-0.02, 0.1, -isle(LIP(p) - 0.12, p));
const curtain = (p0, p1) => sheet(Math.round((p1 - p0) * 34), 26, (u, v) => {
  const p = p0 + (p1 - p0) * u;
  const out = 0.05 + 0.2 * Math.sqrt(Math.max(0, v - 0.02)) + noise3(p * 7, v * 1.5, 2) * 0.05 * v;
  const [x, z] = at(LIP(p) + (v < 0.04 ? -0.03 : out), p);
  return { p: [x, HIGH + 0.012 - (HIGH - POOL) * v ** 1.15, z], uv: [p, v], white: volume(p) };
}, falls);
const falls = curtainMat();
// 谷底の急流
const rapids = () => {
  const water = flowing('#5d8a86', 0.5, 0.6);
  const g = group();
  g.add(sheet(110, 24, (u, v) => {
    const p = (u * 2 - 1) * (WIDE + 0.05);
    const n = LIP(p) - 0.03 + (RIM(p) + 0.06 - LIP(p)) * v;
    const [x, z] = at(n, p);
    return { p: [x, POOL, z], uv: [n, -p * 0.7], white: smooth(0.7, 0.15, v) * 0.75 };
  }, water));
  // 割れ目から流れ出る川
  const path = new THREE.CatmullRomCurve3(GORGE.map(([n, p]) => new THREE.Vector3(n, 0, p))).getPoints(60);
  g.add(sheet(12, 60, (u, v) => {
    const i = Math.min(59, Math.floor(v * 60));
    const q = path[Math.round(v * 60)];
    const d = path[i + 1].clone().sub(path[i]).normalize();
    const s = (u * 2 - 1) * 0.52;
    const [x, z] = at(q.x - d.z * s, q.z + d.x * s);
    return { p: [x, POOL + 0.004, z], uv: [s, v * 6], white: smooth(0.55, 1, Math.abs(u * 2 - 1)) * 0.3 };
  }, water));
  for (const m of g.children) {
    // 面が裏返っていたら直す
    if (m.geometry.attributes.normal.getY(5) < 0) {
      const ix = m.geometry.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
      m.geometry.computeVertexNormals();
    }
  }
  return g;
};

// ---- 虹 ----
// 滝のしぶきにかかる二重の虹。夜は、月の光の淡い虹になる
const HUES = ['#e8483a', '#f08a34', '#f2d544', '#58b858', '#3f8fd8', '#7a55c8'];
const arcs = HUES.map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
function rainbow() {
  const [x, z] = at(0.2, 0.55);
  const g = place(group(), x, 0.35, z, Math.PI / 4);
  arcs.forEach((m, i) => {
    const band = (r, w) => {
      const b = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 90, 1, 0.12, Math.PI - 0.5), m);
      b.userData.noMerge = true;
      return b;
    };
    g.add(band(1.95 - i * 0.034, 0.034));
  });
  return g;
}

// ---- 橋 ----
const BRIDGE = [2.62, -0.35]; // 谷をまたぐ所 [n, p]
function bridge() {
  const [x, z] = at(...BRIDGE);
  const g = place(group(), x, FRONT + 0.1, z, 0.12);
  const metal = mat('#8a9296', { roughness: 0.55 });
  const L = 1.75;
  const N = 14;
  const low = (t) => -0.42 * (2 * t - 1) ** 2 - 0.05;
  for (const s of [-0.1, 0.1]) for (let i = 0; i < N; i++) {
    const [a, b] = [i / N, (i + 1) / N];
    const X = (t) => (t - 0.5) * L;
    g.add(beam([X(a), low(a), s * (1 + (-low(a)) * 0.8)], [X(b), low(b), s * (1 + (-low(b)) * 0.8)], 0.014, metal, 0.014, 5), beam([X(a), low(a), s * (1 + (-low(a)) * 0.8)], [X(a), 0, s], 0.008, metal, 0.008, 4), beam([X(i % 2 ? a : b), low(i % 2 ? a : b), s * (1 + (-low(i % 2 ? a : b)) * 0.8)], [X(i % 2 ? b : a), 0, s], 0.006, metal, 0.006, 4));
  }
  g.add(box(L + 0.5, 0.03, 0.3, metal, 0, -0.005, 0), box(L + 0.52, 0.012, 0.24, mat('#6a6662'), 0, 0.024, 0));
  for (const s of [-0.145, 0.145]) {
    g.add(box(L + 0.5, 0.009, 0.009, metal, 0, 0.1, s));
    for (let i = 0; i <= 18; i++) g.add(box(0.008, 0.08, 0.008, metal, (i / 18 - 0.5) * (L + 0.5), 0.024, s));
  }
  return g;
}
function train() {
  const [x, z] = at(...BRIDGE);
  const g = place(group(), x, FRONT + 0.137, z, 0.12);
  const [green, black, red] = [mat('#3f5f45', { roughness: 0.5 }), mat('#2b2a2a', { roughness: 0.5 }), mat('#a63a2c')];
  const engine = group();
  engine.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.17, 14).rotateZ(Math.PI / 2), black, 0.03, 0.065, 0), box(0.075, 0.085, 0.09, green, -0.09, 0.028, 0), box(0.09, 0.01, 0.1, black, -0.09, 0.113, 0), mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.045, 10), black, 0.09, 0.115, 0), box(0.26, 0.016, 0.075, red, 0, 0.02, 0));
  for (const s of [-1, 1]) for (const a of [-0.09, -0.03, 0.03, 0.085]) engine.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12).rotateX(Math.PI / 2), black, a, 0.018, s * 0.04));
  g.add(engine);
  for (let k = 1; k <= 2; k++) {
    const car = group(-0.25 * k - 0.02, 0, 0, box(0.22, 0.075, 0.085, green, 0, 0.026, 0), box(0.23, 0.012, 0.095, mat('#d8cfb8'), 0, 0.101, 0));
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) car.add(box(0.026, 0.028, 0.006, lamp, -0.085 + i * 0.0425, 0.056, s * 0.0435));
    g.add(car);
  }
  return group(0, 0, 0, g);
}

const front = (x, z, gap = 0) => {
  const [n, p] = from(x, z);
  return n > 0.6 && inside(n, p) < -0.14 - gap && Math.hypot(x, z) < 5.6;
};
const upper = (x, z, gap = 0) => {
  const [n, p] = from(x, z);
  return n < LIP(p) - 0.12 && wet(n, p) < -0.16 - gap;
};
const nearBridge = (x, z) => {
  const [a, b] = at(...BRIDGE);
  return Math.abs((x - a) * Math.sin(0.12) + (z - b) * Math.cos(0.12)) < 0.32 && Math.abs(x - a) < 1.5;
};
const CAMP = at(4.35, 1.75);
const free = (x, z, gap = 0) => (front(x, z, gap) || upper(x, z, gap)) && !nearBridge(x, z) && Math.hypot(x - CAMP[0], z - CAMP[1]) > 0.62;

// 滝の向かいの雨林：しぶきでいつも濡れている
const rainforest = () => trees(scatter(100, { seed: 123, radius: 5.4, size: [0.11, 0.2], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => {
  const [n, p] = from(x, z);
  return free(x, z, 0.06) && n > 0.6 && n < RIM(p) + 0.95 && Math.abs(p) < 4;
} }), { seed: 124, colors: ['#3f6f32', '#33602a', '#4d7d3a', '#568040'] });
const isleGreen = () => {
  const spots = ISLES.flatMap(([n, p, r], k) => Array.from({ length: 5 }, (_, i) => {
    const a = i * 1.3 + k;
    const [x, z] = at(n + (Math.cos(a) * r * 0.55) / 0.7, p + Math.sin(a) * r * 0.55);
    return [x, land(x, z) - 0.03, z, 0.13 + ((i * 7 + k * 3) % 5) * 0.018];
  }));
  return group(0, 0, 0, trees(spots.filter((_, i) => i % 5 !== 4), { seed: 5, colors: ['#4d7a38', '#5c8740', '#3f6b30'] }), sugarPalms(spots.filter((_, i) => i % 5 === 4).map(([x, y, z]) => [x, y, z, 0.26])));
};
// 川の浅瀬の岩
const boulders = () => {
  const r = rng(9);
  const rocks = [];
  for (let i = 0; i < 2600 && rocks.length < 170; i++) {
    const [n, p] = [-4.4 + r() * 8.6, (r() * 2 - 1) * WIDE];
    const [x, z] = at(n, p);
    const above = n < LIP(p) - 0.02 && wet(n, p) > 0 && (n > LIP(p) - 0.7 || r() < 0.1);
    const below = inside(n, p) > 0.0 && (n < LIP(p) + 0.45 ? r() < 0.8 : inside(n, p) < 0.13);
    if (!above && !below) continue;
    const s = above ? 0.025 + r() * 0.05 : 0.04 + r() * 0.1;
    rocks.push({ position: [x, (above ? HIGH : POOL) + s * 0.1, z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.3, s * 0.8, s], color: ['#5f5047', '#75635a', '#4d423b'][i % 3] });
  }
  return instanced(rockGeometry(43, 3), rockMat(), rocks);
};
function lookout() {
  const g = group();
  const wood = mat('#7d6248', { surface: 'wood' });
  const posts = [];
  for (let i = 0; i < 26; i++) {
    const p = -3.1 + i * 0.13;
    const n = RIM(p) + 0.16;
    if (inside(n + 0.05, p) > -0.1) continue;
    const [x, z] = at(n, p);
    posts.push({ position: [x, land(x, z) + 0.05, z], rotation: [0, Math.PI / 4, 0], scale: [0.014, 0.12, 0.014] }, { position: [x, land(x, z) + 0.1, z], rotation: [0, Math.PI / 4, 0], scale: [0.14, 0.01, 0.01] });
  }
  g.add(instanced(unit, wood, posts));
  return g;
}
function canoe() {
  const g = group();
  g.add(hull(0.5, 0.1, 0.05, mat('#7a5534', { surface: 'wood' })), people([[-0.12, 0.025, 0, '#d9703a'], [0.08, 0.025, 0, '#3f6a8a']], { s: 0.75 }), beam([-0.15, 0.03, 0.02], [-0.2, 0.24, 0.03], 0.004, mat('#5b4330')));
  return g;
}
function camp() {
  const [x, z] = CAMP;
  const g = place(group(), x, land(x, z) - 0.01, z, Math.PI / 4);
  const wood = mat('#6b4d36', { surface: 'wood' });
  g.add(box(0.62, 0.04, 0.44, wood, 0, 0.02, 0), box(0.5, 0.2, 0.3, mat('#b89a6c', { surface: 'thatch' }), 0, 0.06, -0.04), box(0.1, 0.15, 0.01, lamp, 0, 0.06, 0.113), box(0.08, 0.07, 0.01, lamp, -0.15, 0.13, 0.113), box(0.08, 0.07, 0.01, lamp, 0.15, 0.13, 0.113));
  for (const s of [-1, 1]) {
    const wing = group(0, 0.35, s * 0.13 - 0.02, box(0.68, 0.035, 0.34, mat('#a08850', { surface: 'thatch' }), 0, 0, 0));
    wing.rotation.x = s * 0.6;
    g.add(wing);
  }
  for (const a of [-0.29, 0.29]) g.add(box(0.02, 0.2, 0.02, wood, a, 0.06, 0.2));
  g.add(campfire(0.1, 0.02, 0.42, flame, 0.9));
  return g;
}
const HERD = [[-1.75, -1.05, 0.5, 0.82], [-1.95, -0.72, 0.7, 0.45], [-2.2, -1.35, 0.35, 0.76]]; // 浅瀬をわたるゾウ [n, p, 向き, 大きさ]

export default class VictoriaFalls extends StagedWorld {
  static staticParts = ['island', 'bridge', 'camp'];
  constructor(scene) {
    super(scene, getWorld('victoria').stages, {
      island: islandBase({ seed: 121, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#6f5f54', soil: '#7a5236', moss: '#5f7038' }),
      ground: ground(),
      river: river(),
      firstFall: curtain(-1.2, 1.2),
      rapids: rapids(),
      meadow: grass(roundOutline(121), { seed: 121, count: 2200, height: 0.11, colors: ['#8a9a48', '#728540', '#a5a655', '#647a38'], heightAt: land, avoid: (x, z) => !free(x, z) }),
      westFall: curtain(-WIDE, -1.2),
      eastFall: curtain(1.2, WIDE),
      boulders: boulders(),
      isles: isleGreen(),
      spray: mist([[...at(0.05, -2.4)], [...at(0.1, -0.7)], [...at(0.05, 0.9)], [...at(0.1, 2.5)]].map(([x, z], i) => [x, 0.42 + (i % 2) * 0.12, z, 1.15]), { color: '#ffffff', opacity: 0.09 }),
      rainforest: rainforest(),
      acacias: acacias(scatter(17, { seed: 126, radius: 5.25, size: [0.38, 0.6], y: land, ok: (x, z) => free(x, z, 0.12) && (from(x, z)[0] > 2.2 || from(x, z)[0] < -1.5) })),
      cloud: smoke([-2.6, -1.0, 0.7, 2.3].map((p) => {
        const [x, z] = at(0.0, p);
        return [x, 0.75, z];
      }), { color: '#ffffff', opacity: 0.075, size: 1.25, count: 12 }),
      bridge: bridge(),
      elephants: group(0, 0, 0, ...HERD.map(([n, p, turn, s]) => {
        const [x, z] = at(n, p);
        return place(elephant(s, s > 0.5), x, HIGH - 0.05 * s, z, turn);
      })),
      lookout: lookout(),
      canoe: group(0, 0, 0, canoe()),
      camp: camp(),
      visitors: people([[RIM(-2.4) + 0.3, -2.4], [RIM(-2.2) + 0.32, -2.2], [RIM(-1.3) + 0.3, -1.3], [RIM(-0.9) + 0.32, -0.9], [4.1, 1.4], [3.95, 1.95]].map(([n, p], i) => {
        const [x, z] = at(n, p);
        return [x, land(x, z), z, ['#e0b04a', '#3f6a8a', '#c9584a', '#ece4d3', '#4f7a5a', '#d9703a'][i]];
      })),
      train: train(),
      birds: birds(8, [0.4, 2.7, 0.4]),
      complete: rainbow(),
    });
    merge([...this.parts.elephants.children, ...this.parts.canoe.children, ...this.parts.train.children]);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lamp.emissive.set(night ? '#ffc878' : '#000000');
    flame.emissive.set(night ? '#ff9a3a' : '#5a2408');
    flame.emissiveIntensity = 1.2 + Math.sin(time * 9) * 0.25;
    for (const m of arcs) m.opacity = (night ? 0.13 : 0.24) + Math.sin(time * 0.4) * 0.03;
    drift(this.parts.spray, time);
    rise(this.parts.cloud, time);
    flock(this.parts.birds, time);
    this.parts.elephants.children.forEach((e, i) => {
      const [n, p] = HERD[i];
      const [x, z] = at(n + Math.sin(time * 0.1 + i * 0.3) * 0.12, p + Math.sin(time * 0.1 + i * 0.3) * 0.1);
      e.position.x = x;
      e.position.z = z;
    });
    const p = 0.75 + Math.sin(time * 0.09) * 0.5;
    const [x, z] = at(-2.75 + Math.sin(time * 0.18) * 0.1, p);
    const boat = this.parts.canoe.children[0];
    boat.position.set(x, HIGH - 0.01 + Math.sin(time * 1.3) * 0.004, z);
    boat.rotation.y = Math.PI / 4 + (Math.cos(time * 0.09) > 0 ? 0 : Math.PI);
    // 汽車は、橋の上を行ったり来たりする
    this.parts.train.children[0].children.forEach((m) => (m.position.x = 0.25 + Math.sin(time * 0.12) * 0.55));
  }
}

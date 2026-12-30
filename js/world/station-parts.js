// 駅前の島の部品：島・道路・広場・路面電車の線路・建物（窓の模様つき）・並木・銅像・乗り物・人
// 建物の形は station-data.js（PLATEAU の LOD2 を加工）から作る
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { cliff, clumpGeometry, leafMat, polygonOutline, shoreRocks } from './nature.js';
import { STATION } from './station-data.js';

export const S = 0.04; // 1メートルあたりの長さ
const VY = 1.3; // 高さは少しだけ強調する
const D = 0.1; // データはデシメートル

// ===== 道の配置（メートル。島の中心が原点、x：東、z：南）=====
export const AVENUE = { z0: -21, z1: 19, x0: -8 }; // 駅前から東へのびる大通り
export const TRACKS = [-3.5, -0.5]; // 路面電車の線路（大通りの中央）
export const CROSS = { x0: -8, x1: 18 }; // 広場の東を南北に通る道
const OPERA = { z0: 58, z1: 67, x0: 25 }; // 南の細い道
const ARCADE = { z0: -75, z1: -66, x0: 25 }; // 北の商店街（歩行者の道）

const ISLAND = STATION.island;
const BOUNDS = (() => {
  const xs = ISLAND.map((p) => p[0]);
  const zs = ISLAND.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
})();

// 凸な島の形で、多角形を切り取る（Sutherland–Hodgman）
function clipToIsland(poly) {
  const area = ISLAND.reduce((s, p, i) => {
    const q = ISLAND[(i + 1) % ISLAND.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const sgn = area > 0 ? 1 : -1;
  let out = poly;
  for (let i = 0; i < ISLAND.length; i++) {
    const a = ISLAND[(i + ISLAND.length - 1) % ISLAND.length];
    const b = ISLAND[i];
    const side = (p) => sgn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[(j + input.length - 1) % input.length];
      const q = input[j];
      const sp = side(p);
      const sq = side(q);
      const cut = () => {
        const t = sp / (sp - sq);
        return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      };
      if (sq >= 0) {
        if (sp < 0) out.push(cut());
        out.push(q);
      } else if (sp >= 0) out.push(cut());
    }
    if (!out.length) return [];
  }
  return out;
}

const ISLAND_SIGN = Math.sign(ISLAND.reduce((s, q, k) => s + q[0] * ISLAND[(k + 1) % ISLAND.length][1] - ISLAND[(k + 1) % ISLAND.length][0] * q[1], 0));
export function insideIsland(p, margin = 0) {
  return ISLAND.every((a, i) => {
    const b = ISLAND[(i + 1) % ISLAND.length];
    const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return ISLAND_SIGN * cross >= margin * len;
  });
}

function pointInPolygon([x, z], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[j];
    if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) c = !c;
  }
  return c;
}

// PLATEAU の形のうち、作り直した駅舎で置きかえるもの（東口の細長い建物と、北西の端の建物）
export const REPLACED_IDS = [];
// 作り直した駅舎の足もと（木や人を置かないように）
export const EXTRA_FOOTPRINTS = [];

// 輪郭と、その外まわりの四角（先に四角で外れているものを除く）
let footprints = null;
export function insideBuilding(p, margin = 0) {
  footprints ??= STATION.buildings
    .filter((b) => !REPLACED_IDS.includes(b.id))
    .map((b) => b.edge ?? b.outline)
    .concat(EXTRA_FOOTPRINTS)
    .map((poly) => {
      const xs = poly.map((q) => q[0]);
      const zs = poly.map((q) => q[1]);
      return { poly, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    });
  return footprints.some(({ poly, x0, x1, z0, z1 }) => {
    if (p[0] < x0 - margin || p[0] > x1 + margin || p[1] < z0 - margin || p[1] > z1 + margin) return false;
    if (!margin) return pointInPolygon(p, poly);
    return [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].some(([dx, dz]) => pointInPolygon([p[0] + dx, p[1] + dz], poly));
  });
}

const onRoad = ([x, z]) => (x > AVENUE.x0 && z > AVENUE.z0 && z < AVENUE.z1) || (x > CROSS.x0 && x < CROSS.x1);

// 輪郭を、y から height だけ押し出した形にする（メートル → 島の大きさ）
function footprint(outline, height, y = 0) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x * S, -z * S)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  return geo;
}

const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
function pad(poly, color, y, h = 0.02) {
  const c = clipToIsland(poly);
  return c.length >= 3 ? mesh(footprint(c, h, y), mat(color)) : group();
}

// ===== 島 =====
export function site() {
  const outline = polygonOutline(ISLAND.map(([x, z]) => [x * S, z * S]));
  const g = group(0, 0, 0, cliff(outline, { seed: 2 }), shoreRocks(outline, { seed: 2 }));
  g.add(mesh(footprint(ISLAND, 0.06, 0), mat('#c9c5bd', { surface: 'stone' })));
  return g;
}

// ===== 道路：車道（アスファルト）、白線、横断歩道 =====
export function roads() {
  const g = group();
  const asphalt = '#5a5e64';
  const Y = 0.06;
  g.add(pad(rect(AVENUE.x0, AVENUE.z0, BOUNDS.x1 + 5, AVENUE.z1), asphalt, Y));
  g.add(pad(rect(CROSS.x0, BOUNDS.z0 - 5, CROSS.x1, BOUNDS.z1 + 5), asphalt, Y));
  g.add(pad(rect(OPERA.x0, OPERA.z0, BOUNDS.x1 + 5, OPERA.z1), asphalt, Y));
  g.add(pad(rect(ARCADE.x0, ARCADE.z0, BOUNDS.x1 + 5, ARCADE.z1), '#c8a98a', Y));
  // 白線（破線）
  const marks = [];
  for (const z of [AVENUE.z0 + 7, AVENUE.z1 - 7]) {
    for (let x = CROSS.x1 + 12; x < BOUNDS.x1 - 2; x += 8) if (insideIsland([x, z], 2)) marks.push({ position: [x * S, Y + 0.025, z * S] });
  }
  for (const x of [(CROSS.x0 + CROSS.x1) / 2]) {
    for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 8) if (insideIsland([x, z], 2) && (z < AVENUE.z0 - 10 || z > AVENUE.z1 + 10)) marks.push({ position: [x * S, Y + 0.025, z * S], rotation: [0, Math.PI / 2, 0] });
  }
  g.add(instanced(new THREE.BoxGeometry(4 * S, 0.005, 0.3 * S), mat('#f2f2ee'), marks));
  // 横断歩道（交差点の4方向）
  const zebra = [];
  const across = (x, z, along) => {
    for (let k = -6; k <= 6; k++) {
      const off = k * 1.5;
      zebra.push({ position: [(along === 'x' ? x + off : x) * S, Y + 0.025, (along === 'x' ? z : z + off) * S], rotation: [0, along === 'x' ? 0 : Math.PI / 2, 0] });
    }
  };
  for (let k = -12; k <= 12; k++) zebra.push({ position: [(CROSS.x1 + 4) * S, Y + 0.025, k * 1.5 * S + ((AVENUE.z0 + AVENUE.z1) / 2) * S], rotation: [0, Math.PI / 2, 0] });
  across((CROSS.x0 + CROSS.x1) / 2, AVENUE.z0 - 4, 'x');
  across((CROSS.x0 + CROSS.x1) / 2, AVENUE.z1 + 4, 'x');
  g.add(instanced(new THREE.BoxGeometry(0.8 * S, 0.005, 3.2 * S), mat('#f4f4f0'), zebra));
  return g;
}

// ===== 駅前広場：明るい舗装、芝、植え込み =====
export function plaza() {
  const g = group();
  if (STATION.plaza) g.add(pad(STATION.plaza, '#e2d9c9', 0.065));
  for (const [x0, z0, x1, z1] of [[-38, -40, -20, -26], [-42, 20, -24, 34], [-30, 88, -14, 104]]) {
    if (!insideBuilding([(x0 + x1) / 2, (z0 + z1) / 2], 4)) g.add(pad(rect(x0, z0, x1, z1), '#7fae5a', 0.07, 0.04));
  }
  // 植え込みの低い木
  const r = rng(21);
  const bushes = [];
  for (let i = 0; i < 160 && bushes.length < 16; i++) {
    const p = [-70 + r() * 80, -100 + r() * 210];
    if (STATION.plaza && !pointInPolygon(p, STATION.plaza)) continue;
    if (insideBuilding(p, 4) || onRoad(p) || !insideIsland(p, 3)) continue;
    bushes.push({ position: [p[0] * S, 0.14, p[1] * S], scale: [0.14 + r() * 0.06, 0.1, 0.14 + r() * 0.06], color: r() > 0.5 ? '#4f8a3a' : '#5d9a44' });
  }
  g.add(instanced(clumpGeometry('tree', 46), leafMat('tree'), bushes));
  return g;
}

// ===== 路面電車の線路と電停 =====
export function tracks() {
  const g = group();
  const Y = 0.09;
  g.add(pad(rect(AVENUE.x0 + 10, TRACKS[0] - 2, BOUNDS.x1 + 5, TRACKS[1] + 2), '#8d8a84', 0.07, 0.02));
  const rail = mat('#9aa0a6', { metalness: 0.6, roughness: 0.35 });
  const x0 = AVENUE.x0 + 10;
  const x1 = BOUNDS.x1 + 2;
  for (const z of TRACKS) {
    for (const dz of [-0.55, 0.55]) {
      const a = clipLine(x0, x1, z + dz);
      if (a) g.add(mesh(new THREE.BoxGeometry((a[1] - a[0]) * S, 0.012, 0.12 * S), rail, ((a[0] + a[1]) / 2) * S, Y, (z + dz) * S));
    }
  }
  // 架線の柱
  const poles = [];
  for (let x = x0 + 4; x < x1; x += 16) if (insideIsland([x, TRACKS[0] - 2.5], 1)) poles.push({ position: [x * S, 0.07 + 0.15, (TRACKS[0] - 2.5) * S] });
  g.add(instanced(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 5), mat('#6c7278'), poles));
  for (const z of TRACKS) {
    const a = clipLine(x0, x1, z);
    if (a) g.add(beam([a[0] * S, 0.36, z * S], [a[1] * S, 0.36, z * S], 0.003, mat('#3a3f45'), 0.003, 3));
  }
  // 電停の建物（データの低い建物のうち、大通りの真ん中にあるもの）
  g.add(buildingsWhere((b) => b.top < 5 && b.cz > AVENUE.z0 && b.cz < AVENUE.z1 && b.cx > CROSS.x1));
  return g;
}

// x0〜x1 の水平な線のうち、島の中にある部分
function clipLine(x0, x1, z) {
  let a = null;
  let b = null;
  for (let x = x0; x <= x1; x += 0.5) {
    if (insideIsland([x, z], 0.5)) {
      a ??= x;
      b = x;
    }
  }
  return a === null ? null : [a, b];
}

// ===== 建物 =====
// 窓は、壁の「横の位置」と「高さ」から模様として描く（夜は一部の窓に明かりがともる）
export const WINDOW = { lit: { value: 0 } };
const wallMats = new Map();
function wallMat(color, glass = false) {
  const key = `${color}:${glass}`;
  if (wallMats.has(key)) return wallMats.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide });
  m.color.multiplyScalar(glass ? 1 : 0.72); // 日なたで白く飛ばないように
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLit = WINDOW.lit;
    shader.uniforms.uBay = { value: 3.2 * S };
    shader.uniforms.uFloor = { value: 3.7 * S * VY };
    shader.uniforms.uGlass = { value: glass ? 1 : 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWin;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWin = uv;\nvUp = abs(normal.y);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWin;\nvarying float vUp;\nuniform float uLit;\nuniform float uBay;\nuniform float uFloor;\nuniform float uGlass;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 cell = vec2(vWin.x / uBay, vWin.y / uFloor);
        vec2 f = fract(cell);
        float wall = 1.0 - step(0.5, vUp);
        float side = mix(0.2, 0.04, uGlass);
        float win = wall * step(side, f.x) * step(f.x, 1.0 - side) * step(mix(0.32, 0.12, uGlass), f.y) * step(f.y, 0.86) * step(1.0, cell.y);
        float shop = wall * (1.0 - step(0.85, cell.y)) * step(0.12, cell.y) * step(0.08, f.x) * step(f.x, 0.92);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.22, 0.29, 0.36), vec3(0.42, 0.55, 0.64), uGlass), max(win * 0.85, shop * 0.7));
        float on = step(0.42, fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453));`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLit * (win * on + shop) * vec3(1.0, 0.82, 0.55) * 0.9;');
  };
  wallMats.set(key, m);
  return m;
}

const WALLS = ['#ece7dd', '#d6d0c6', '#c4c9ce', '#e4d9c6', '#b4bec8', '#cfc3b2', '#a99f94', '#dcd6cc'];
const ROOFS = ['#9aa0a6', '#8c9298', '#a7a39b', '#7f868d'];

// 窓の模様用に uv を「横の位置（x+z）」と「高さ」にする
function setWindowUV(geo) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) + pos.getZ(i);
    uv[i * 2 + 1] = pos.getY(i);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function trisGeometry(arr) {
  const pos = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i += 3) {
    pos[i] = arr[i] * D * S;
    pos[i + 1] = arr[i + 1] * D * S * VY + 0.07;
    pos[i + 2] = arr[i + 2] * D * S;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return setWindowUV(geo);
}

// 屋根だけ（バスターミナルや電停の屋根）：屋根と、縁にそって細い柱
function canopy(b) {
  const g = group();
  if (b.roof?.length) g.add(mesh(trisGeometry(b.roof), mat('#e8ebee', { side: THREE.DoubleSide })));
  const edge = b.edge ?? b.outline;
  const top = b.top * S * VY;
  const posts = [];
  for (let i = 0; i < edge.length; i++) {
    const [x1, z1] = edge[i];
    const [x2, z2] = edge[(i + 1) % edge.length];
    const n = Math.floor(Math.hypot(x2 - x1, z2 - z1) / 7);
    for (let k = 0; k < n; k++) posts.push({ position: [(x1 + ((x2 - x1) * k) / n) * S, 0.07 + top / 2, (z1 + ((z2 - z1) * k) / n) * S], scale: [1, top / 0.2, 1] });
  }
  g.add(instanced(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 5), mat('#8a9096'), posts));
  return g;
}

// 新幹線の高架ホーム：窓のないコンクリートの高架と、明るい屋根
const SHINKANSEN_IDS = [272, 344];
function viaduct(b) {
  return group(0, 0, 0, mesh(trisGeometry(b.wall), mat('#cfccc4', { side: THREE.DoubleSide })), mesh(trisGeometry(b.roof), mat('#e3e6e8', { side: THREE.DoubleSide })));
}

function building(b) {
  if (KIND.terminal(b) || KIND.stop(b)) return canopy(b);
  if (SHINKANSEN_IDS.includes(b.id)) return viaduct(b);
  const g = group();
  const glass = KIND.station(b) || b.id === LANDMARK_ID;
  const wall = wallMat(glass ? '#d8dde2' : WALLS[(b.id * 7) % WALLS.length], glass);
  if (b.outline) {
    g.add(mesh(setWindowUV(footprint(b.outline, b.top * S * VY, 0.07)), wall));
    return g;
  }
  if (b.wall.length) g.add(mesh(trisGeometry(b.wall), wall));
  if (b.roof.length) g.add(mesh(trisGeometry(b.roof), mat(ROOFS[b.id % ROOFS.length], { side: THREE.DoubleSide })));
  return g;
}

export function buildingsWhere(test) {
  return group(0, 0, 0, ...STATION.buildings.filter(test).map(building));
}

// 建物の分け方（段階ごと）
// 駅の建物：新幹線の高架ホーム（272, 344）、東口の駅舎（298）、在来線のコンコース（318）
export const STATION_IDS = [272, 344, 298, 318];
export const LANDMARK_ID = 244; // 駅前の大型店のビル
export const HOTEL_ID = 179; // 東口のとなりのホテル（いちばん高い）
export const KIND = {
  station: (b) => STATION_IDS.includes(b.id),
  terminal: (b) => b.id === 123,
  hotel: (b) => b.id === HOTEL_ID,
  stop: (b) => b.top < 5 && b.cz > AVENUE.z0 && b.cz < AVENUE.z1 && b.cx > CROSS.x1,
  landmark: (b) => b.id === LANDMARK_ID,
};
const east = (b) => !REPLACED_IDS.includes(b.id) && !KIND.station(b) && !KIND.terminal(b) && !KIND.stop(b) && !KIND.landmark(b) && !KIND.hotel(b);
KIND.low = (b) => east(b) && b.top < 12;
KIND.mid = (b) => east(b) && b.top >= 12 && b.top < 30;
KIND.tall = (b) => east(b) && b.top >= 30;

// ===== 在来線（地上）：新幹線の高架ホームの西に、カーブにそって線路と島式ホームを並べる =====
// 位置は「新幹線ホームの西の縁からの距離」で決める（実物は島式4面・地上の線路）
const YD = { n: [0.84, 0.543], d: [-0.543, 0.84] }; // 線路のおおよその向き（d）と、それに直交する向き（n）
const ypt = (s, t) => [YD.n[0] * s + YD.d[0] * t, YD.n[1] * s + YD.d[1] * t];
export const YARD = {
  tracks: [-4.5, -17.5, -22, -35, -39.5, -52.5, -57, -70],
  platforms: [[-7, -15], [-24.5, -32.5], [-42, -50], [-59.5, -67.5]],
  t0: -90,
  t1: 230,
};
// 新幹線ホーム（272）の西の縁：t ごとの s
const westEdge = (() => {
  const b = STATION.buildings.find((x) => x.id === 272);
  const table = new Map();
  for (let t = YARD.t0; t <= YARD.t1; t += 4) {
    let min = null;
    let max = null;
    for (let s = -140; s <= -80; s += 0.5) {
      if (!pointInPolygon(ypt(s, t), b.edge)) continue;
      min = min === null ? s : Math.min(min, s);
      max = max === null ? s : Math.max(max, s);
    }
    // 島の縁で斜めに切れたところ（幅が足りない）は使わない
    if (min !== null && max - min >= 9) table.set(t, min);
  }
  const keys = [...table.keys()];
  const first = table.get(keys[0]);
  const last = table.get(keys[keys.length - 1]);
  // となり合う位置の中で、いちばん西の縁を使う（縁のでこぼこに線路や列車が当たらないように）
  const raw = (k) => (table.has(k) ? table.get(k) : k < keys[0] ? first : last);
  return (t) => {
    const k = Math.round(t / 4) * 4;
    return Math.min(raw(k - 8), raw(k - 4), raw(k), raw(k + 4), raw(k + 8));
  };
})();
export const yardPoint = (offset, t) => ypt(westEdge(t) + offset, t);

// 線路が通れるところ：島の中で、建物（線路の上の駅舎は除く）にかからない
const blockers = () => STATION.buildings.filter((b) => !b.raised);
function trackRuns(offset) {
  const runs = [];
  let cur = null;
  const blocks = blockers();
  for (let t = YARD.t0; t <= YARD.t1; t += 3) {
    const p = yardPoint(offset, t);
    const ok = insideIsland(p, 2.5) && !blocks.some((b) => [-1.8, 0, 1.8].some((w) => pointInPolygon([p[0] + YD.n[0] * w, p[1] + YD.n[1] * w], b.edge)));
    if (ok) (cur ??= []).push(p);
    else if (cur) {
      if (cur.length > 3) runs.push(cur);
      cur = null;
    }
  }
  if (cur && cur.length > 3) runs.push(cur);
  return runs;
}
export const YARD_RUNS = YARD.tracks.map(trackRuns);

// 点の列にそって、細長い箱を並べる
function along(points, width, height, y, material, inset = 0) {
  const g = group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1) + 0.3;
    const m = mesh(new THREE.BoxGeometry(len * S, height, width * S), material, ((x1 + x2) / 2 + inset) * S, y, ((z1 + z2) / 2) * S);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.castShadow = false;
    g.add(m);
  }
  return g;
}

export function yard() {
  const g = group();
  const Y = 0.07;
  const ballast = mat('#8b8378', { flatShading: true });
  const rail = mat('#a3a9ae', { metalness: 0.6, roughness: 0.35 });
  const sleepers = [];
  YARD.tracks.forEach((off, k) => {
    for (const run of YARD_RUNS[k]) {
      g.add(along(run, 3.4, 0.02, Y + 0.01, ballast));
      for (const side of [-0.75, 0.75]) {
        const shifted = run.map(([x, z]) => [x + YD.n[0] * side, z + YD.n[1] * side]);
        g.add(along(shifted, 0.14, 0.012, Y + 0.026, rail));
      }
      for (let i = 0; i < run.length; i++) {
        const [x, z] = run[i];
        const [x2, z2] = run[Math.min(i + 1, run.length - 1)];
        const [x1, z1] = run[Math.max(i - 1, 0)];
        sleepers.push({ position: [x * S, Y + 0.022, z * S], rotation: [0, -Math.atan2(z2 - z1, x2 - x1), 0] });
      }
    }
  });
  g.add(instanced(new THREE.BoxGeometry(0.35 * S, 0.008, 2.4 * S), mat('#6e6258'), sleepers));
  // 島式ホーム：低いホームと、中ほどにかかる屋根と柱
  const slab = mat('#c4bfb5');
  const roofMat = mat('#a9b2ba', { side: THREE.DoubleSide });
  const posts = [];
  for (const [a, b] of YARD.platforms) {
    const left = [];
    const right = [];
    for (let t = -40; t <= 150; t += 4) {
      left.push(yardPoint(a, t));
      right.push(yardPoint(b, t));
    }
    const poly = clipToIsland([...left, ...right.reverse()]);
    if (poly.length < 3) continue;
    g.add(mesh(footprint(poly, 1.0 * S * VY, Y), slab));
    const mid = (a + b) / 2;
    const cl = [];
    const cr = [];
    for (let t = -20; t <= 120; t += 4) {
      cl.push(yardPoint(mid + 2.6, t));
      cr.push(yardPoint(mid - 2.6, t));
      if (t % 12 === 0 && insideIsland(yardPoint(mid, t), 1)) {
        const p = yardPoint(mid, t);
        posts.push({ position: [p[0] * S, Y + 2.8 * S * VY, p[1] * S], scale: [1, (4.6 * S * VY) / 0.2, 1] });
      }
    }
    const roof = clipToIsland([...cl, ...cr.reverse()]);
    if (roof.length >= 3) g.add(mesh(footprint(roof, 0.03, Y + 5.2 * S * VY), roofMat));
  }
  g.add(instanced(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), mat('#8a9096'), posts));
  // 線路の上の駅舎を支える柱（ホームの上にだけ立てる）
  const pillars = [];
  for (const above of STATION.buildings.filter((b) => b.raised)) {
    const h = above.raised * S * VY;
    for (const [a, b] of YARD.platforms) {
      for (let t = YARD.t0; t <= YARD.t1; t += 12) {
        const p = yardPoint((a + b) / 2, t);
        if (pointInPolygon(p, above.edge) && insideIsland(p, 1)) pillars.push({ position: [p[0] * S, Y + h / 2, p[1] * S], scale: [1, h / 0.2, 1] });
      }
    }
  }
  g.add(instanced(new THREE.BoxGeometry(1.2 * S, 0.2, 1.2 * S), mat('#d9d6cf'), pillars));
  return g;
}

// ===== 新幹線：高架ホームの中ほどの線（ホームの高さ）=====
// 建物の輪郭から、t ごとの真ん中の s を求め、島の中の点の列にする
export function viaductLine(id) {
  const b = STATION.buildings.find((x) => x.id === id);
  if (!b?.open) return null;
  const pts = [];
  for (let t = YARD.t0 - 40; t <= YARD.t1 + 40; t += 4) {
    let min = null;
    let max = null;
    for (let s = -140; s <= -60; s += 0.5) {
      if (!pointInPolygon(ypt(s, t), b.edge)) continue;
      min = min === null ? s : Math.min(min, s);
      max = max === null ? s : Math.max(max, s);
    }
    if (min !== null && max - min >= 8) pts.push(ypt((min + max) / 2, t));
  }
  return { points: pts, y: 0.07 + b.open[0] * S * VY };
}

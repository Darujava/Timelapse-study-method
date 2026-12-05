// 駅前の島の部品：島・道路・広場・路面電車の線路・建物（窓の模様つき）・並木・銅像・乗り物・人
// 建物の形は station-data.js（PLATEAU の LOD2 を加工）から作る
import { THREE, mat, mesh, group, rng, jitter, beam, instanced } from './kit.js';
import { STATION } from './station-data.js';

export const S = 0.045; // 1メートルあたりの長さ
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
export const REPLACED_IDS = [111, 120];
// 作り直した駅舎の足もと（木や人を置かないように）
export const EXTRA_FOOTPRINTS = [];

export function insideBuilding(p, margin = 0) {
  const polys = STATION.buildings.filter((b) => !REPLACED_IDS.includes(b.id)).map((b) => b.edge ?? b.outline).concat(EXTRA_FOOTPRINTS);
  return polys.some((poly) => {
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
  const g = group();
  g.add(mesh(footprint(ISLAND, 1.2, -1.2), mat('#8a6a4a', { flatShading: true })));
  const rock = mesh(jitter(new THREE.CylinderGeometry(5.4, 2.4, 2.8, 18, 3), 0.45, 2), mat('#6f6259', { flatShading: true }), 0, -2.6, 0);
  rock.scale.set(1.1, 1, 0.9);
  g.add(rock);
  g.add(mesh(footprint(ISLAND, 0.06, 0), mat('#c9c5bd')));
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
  g.add(instanced(new THREE.SphereGeometry(1, 10, 8), mat('#ffffff'), bushes));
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

// 駅のホーム：低いホームの上に、柱で支えた長い屋根（線路が見えるように箱にしない）
function platform(b) {
  const g = group();
  const top = 6.5 * S * VY;
  // 屋根はホームの中ほどだけにかけて、両側の線路が上から見えるようにする
  const [nx, nz] = RAIL.normal;
  const offs = b.outline.map(([x, z]) => x * nx + z * nz);
  const mid = (Math.min(...offs) + Math.max(...offs)) / 2;
  const narrow = b.outline.map(([x, z], i) => {
    const d = (offs[i] - mid) * 0.45;
    return [x - (offs[i] - mid - d) * nx, z - (offs[i] - mid - d) * nz];
  });
  const roof = mesh(setWindowUV(footprint(narrow, 0.05, top + 0.07)), mat('#c3cbd2', { side: THREE.DoubleSide }));
  g.add(roof, mesh(footprint(b.outline, 1.1 * S, 0.07), mat('#bdb8ae')));
  const posts = [];
  const along = RAIL.dir;
  const cx = b.outline.reduce((a, p) => a + p[0], 0) / b.outline.length;
  const cz = b.outline.reduce((a, p) => a + p[1], 0) / b.outline.length;
  for (let t = -160; t <= 160; t += 9) {
    const p = [cx + along[0] * t, cz + along[1] * t];
    if (pointInPolygon(p, narrow) && insideIsland(p, 1)) posts.push({ position: [p[0] * S, 0.07 + top / 2, p[1] * S], scale: [1, top / 0.2, 1] });
  }
  g.add(instanced(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), mat('#9aa0a6'), posts));
  return g;
}

function building(b) {
  if (KIND.terminal(b) || KIND.stop(b)) return canopy(b);
  if (PLATFORM_IDS.includes(b.id)) return platform(b);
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

// ===== 駅の線路：ホームの間と外側に、ホームと同じ向きで敷く =====
// dir：線路の向き（北東→南西）、tracks：線路の中心の位置（向きに直交する方向の距離）
export const PLATFORM_IDS = [98, 130];
export const RAIL = { dir: [-0.4934, 0.8699], normal: [0.8699, 0.4934], tracks: [-114.5, -96.5, -79.2] };

// 線路の中心線のうち、島の中で、広場や建物にかからない区間
export function railSpan(offset) {
  const [nx, nz] = RAIL.normal;
  const [dx, dz] = RAIL.dir;
  const blocks = STATION.buildings.filter((b) => KIND.station(b)).map((b) => b.edge ?? b.outline).concat(EXTRA_FOOTPRINTS);
  const clear = (p) => insideIsland(p, 2.5) && !(STATION.plaza && pointInPolygon(p, STATION.plaza)) && !blocks.some((poly) => [-1.8, 0, 1.8].some((w) => pointInPolygon([p[0] + nx * w, p[1] + nz * w], poly)));
  let best = null;
  let start = null;
  for (let t = -200; t <= 201; t += 1) {
    const ok = t <= 200 && clear([nx * offset + dx * t, nz * offset + dz * t]);
    if (ok && start === null) start = t;
    if (!ok && start !== null) {
      if (!best || t - 1 - start > best[1] - best[0]) best = [start, t - 1];
      start = null;
    }
  }
  return best;
}
export const railPoint = (offset, t) => [RAIL.normal[0] * offset + RAIL.dir[0] * t, RAIL.normal[1] * offset + RAIL.dir[1] * t];
export const RAIL_ANGLE = -Math.atan2(RAIL.dir[1], RAIL.dir[0]);

export function railway() {
  const g = group();
  const Y = 0.07;
  const ballast = mat('#8b8378', { flatShading: true });
  const rail = mat('#a3a9ae', { metalness: 0.6, roughness: 0.35 });
  const sleepers = [];
  for (const off of RAIL.tracks) {
    const span = railSpan(off);
    if (!span) continue;
    const [a, b] = span;
    const mid = railPoint(off, (a + b) / 2);
    const len = (b - a) * S;
    const bed = mesh(new THREE.BoxGeometry(len, 0.03, 3.6 * S), ballast, mid[0] * S, Y + 0.015, mid[1] * S);
    bed.rotation.y = RAIL_ANGLE;
    g.add(bed);
    for (const side of [-0.75, 0.75]) {
      const m = railPoint(off + side, (a + b) / 2);
      const r = mesh(new THREE.BoxGeometry(len, 0.014, 0.14 * S), rail, m[0] * S, Y + 0.037, m[1] * S);
      r.rotation.y = RAIL_ANGLE;
      g.add(r);
    }
    for (let t = a; t <= b; t += 1.6) {
      const p = railPoint(off, t);
      sleepers.push({ position: [p[0] * S, Y + 0.032, p[1] * S], rotation: [0, RAIL_ANGLE, 0] });
    }
  }
  g.add(instanced(new THREE.BoxGeometry(0.3 * S, 0.01, 2.4 * S), mat('#6e6258'), sleepers));
  return g;
}

// 建物の分け方（段階ごと）
export const LANDMARK_ID = 87; // 駅前の大型店のビル
export const KIND = {
  station: (b) => b.cx < CROSS.x0 && b.id !== 53 && !REPLACED_IDS.includes(b.id),
  terminal: (b) => b.id === 53,
  stop: (b) => b.top < 5 && b.cz > AVENUE.z0 && b.cz < AVENUE.z1 && b.cx > CROSS.x1,
  landmark: (b) => b.id === LANDMARK_ID,
};
const east = (b) => !REPLACED_IDS.includes(b.id) && !KIND.station(b) && !KIND.terminal(b) && !KIND.stop(b) && !KIND.landmark(b);
KIND.low = (b) => east(b) && b.top < 12;
KIND.mid = (b) => east(b) && b.top >= 12 && b.top < 30;
KIND.tall = (b) => east(b) && b.top >= 30;

// ===== 駅舎（作り直し）：東口の駅舎と、線路の上をまたぐ連絡通路（橋上駅舎） =====
// 線路の向き（t）と、それに直交する向き（s）で場所を決める
const EAST = { s0: -76, s1: -56, t0: 12, t1: 96, h: 15 }; // 東口の駅舎
const BRIDGE = { s1: -76, t0: 40, t1: 66, y0: 8.5, y1: 15 }; // 線路の上の連絡通路（下を列車が通る）
const quad = (s0, s1, t0, t1) => [railPoint(s0, t0), railPoint(s1, t0), railPoint(s1, t1), railPoint(s0, t1)];
// 連絡通路の西の端：島の縁まで
BRIDGE.s0 = (() => {
  let s = BRIDGE.s1;
  while (s > -200 && insideIsland(railPoint(s - 1, (BRIDGE.t0 + BRIDGE.t1) / 2), 1.5)) s -= 1;
  return s;
})();
EXTRA_FOOTPRINTS.push(quad(EAST.s0, EAST.s1, EAST.t0, EAST.t1), quad(EAST.s1, EAST.s1 + 13, 28, 80));

// 線路の向きにそろえた箱（窓の模様つき）
function railBox(s0, s1, t0, t1, y0, y1, material) {
  const geo = new THREE.BoxGeometry((t1 - t0) * S, (y1 - y0) * S * VY, (s1 - s0) * S);
  geo.rotateY(RAIL_ANGLE);
  const c = railPoint((s0 + s1) / 2, (t0 + t1) / 2);
  geo.translate(c[0] * S, 0.07 + ((y0 + y1) / 2) * S * VY, c[1] * S);
  return mesh(setWindowUV(geo), material);
}

export function stationHouse() {
  const g = group();
  const glass = wallMat('#d4dbe1', true);
  const white = mat('#eef0f1');
  const [nx, nz] = RAIL.normal;
  // 東口の駅舎：ガラス張りの大きな建物と、白い屋上
  g.add(railBox(EAST.s0, EAST.s1, EAST.t0, EAST.t1, 0, EAST.h, glass));
  g.add(railBox(EAST.s0 - 0.5, EAST.s1 + 0.5, EAST.t0 - 0.5, EAST.t1 + 0.5, EAST.h, EAST.h + 0.8, white));
  // 連絡通路：線路の上を、駅舎から島の西の縁まで渡る
  g.add(railBox(BRIDGE.s0, BRIDGE.s1, BRIDGE.t0, BRIDGE.t1, BRIDGE.y0, BRIDGE.y1, glass));
  g.add(railBox(BRIDGE.s0, BRIDGE.s1, BRIDGE.t0 - 0.4, BRIDGE.t1 + 0.4, BRIDGE.y1, BRIDGE.y1 + 0.6, white));
  // 連絡通路の柱：ホームの上にだけ立てる（線路の上には立てない）
  const pillars = [];
  for (const s of [-105.6, -87.5]) {
    for (const t of [BRIDGE.t0 + 3, BRIDGE.t1 - 3]) {
      const p = railPoint(s, t);
      pillars.push({ position: [p[0] * S, 0.07 + (BRIDGE.y0 / 2) * S * VY, p[1] * S], scale: [1, (BRIDGE.y0 * S * VY) / 0.2, 1] });
    }
  }
  g.add(instanced(new THREE.BoxGeometry(1.4 * S, 0.2, 1.4 * S), white, pillars));
  // 入口の大きな屋根（広場の側に張り出す）と、それを支える柱
  const canopyRoof = railBox(EAST.s1, EAST.s1 + 12, 30, 78, 6.2, 6.8, white);
  canopyRoof.castShadow = true;
  g.add(canopyRoof);
  const posts = [];
  for (let t = 32; t <= 76; t += 11) {
    const p = railPoint(EAST.s1 + 11, t);
    posts.push({ position: [p[0] * S, 0.07 + 3.1 * S * VY, p[1] * S], scale: [1, (6.2 * S * VY) / 0.2, 1] });
  }
  g.add(instanced(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), mat('#9aa0a6'), posts));
  // 正面の上の、文字のない大きな看板と時計（広場の方を向く）
  const face = railPoint(EAST.s1 + 0.35, 54);
  const signY = 0.07 + 11.6 * S * VY;
  const sign = mesh(new THREE.BoxGeometry(30 * S, 2.6 * S * VY, 0.1), mat('#f7f7f5'), face[0] * S, signY, face[1] * S);
  sign.rotation.y = RAIL_ANGLE;
  g.add(sign);
  const clock = group(railPoint(EAST.s1 + 0.4, 74)[0] * S, 0.07 + 11.6 * S * VY, railPoint(EAST.s1 + 0.4, 74)[1] * S);
  clock.rotation.y = Math.atan2(nx, nz);
  const dial = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24), mat('#ffffff'));
  dial.rotation.x = Math.PI / 2;
  clock.add(dial, mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 24), mat('#3a4048')));
  const hour = group(0, 0, 0.015, mesh(new THREE.BoxGeometry(0.014, 0.06, 0.008), mat('#222222'), 0, 0.025, 0));
  const minute = group(0, 0, 0.018, mesh(new THREE.BoxGeometry(0.01, 0.09, 0.008), mat('#222222'), 0, 0.04, 0));
  clock.add(hour, minute);
  g.add(clock);
  g.userData = { hour, minute };
  return g;
}

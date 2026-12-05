// 学び舎の部品：敷地の形の島、階ごとに窓の帯がある校舎、グラウンド、桜並木、部活の道具、時計
// 建物の輪郭と高さは campus-data.js（PLATEAU を加工）から作る
import { THREE, mat, mesh, group, rng, jitter, beam, instanced } from './kit.js';
import { CAMPUS } from './campus-data.js';

export const S = 0.045; // 1メートルあたりの長さ
export const GATE_Z = 24; // 校門の位置（メートル。西の縁、駐輪場の南の端と守衛室のすぐ南）
const VY = 2.0; // 高さは見やすいよう2倍にする


// 輪郭を、y から height だけ押し出した形にする
function footprint(outline, height, y = 0) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x * S, -z * S)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  return geo;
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

function insideBuilding(p, margin = 0) {
  return CAMPUS.buildings.some((b) => {
    const xs = b.outline.map((q) => q[0]);
    const zs = b.outline.map((q) => q[1]);
    if (p[0] < Math.min(...xs) - margin || p[0] > Math.max(...xs) + margin || p[1] < Math.min(...zs) - margin || p[1] > Math.max(...zs) + margin) return false;
    return margin ? true : pointInPolygon(p, b.outline);
  });
}

// 敷地の縁にそって、内側に inset メートル入った点を step メートルおきに返す
function alongEdge(step, inset) {
  const site = CAMPUS.site;
  const cx = site.reduce((s, p) => s + p[0], 0) / site.length;
  const cz = site.reduce((s, p) => s + p[1], 0) / site.length;
  const pts = [];
  for (let i = 0; i < site.length; i++) {
    const [x1, z1] = site[i];
    const [x2, z2] = site[(i + 1) % site.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (let t = 0; t < len; t += step) {
      const x = x1 + ((x2 - x1) * t) / len;
      const z = z1 + ((z2 - z1) * t) / len;
      const d = Math.hypot(cx - x, cz - z) || 1;
      pts.push([x + ((cx - x) / d) * inset, z + ((cz - z) / d) * inset]);
    }
  }
  return pts;
}

// 敷地の形の島
export function site() {
  const g = group();
  g.add(mesh(footprint(CAMPUS.site, 1.2, -1.2), mat('#8a6a4a', { flatShading: true })));
  const rock = mesh(jitter(new THREE.CylinderGeometry(5.2, 2.4, 2.6, 18, 3), 0.45, 2), mat('#6f6259', { flatShading: true }), 0, -2.5, 0);
  rock.scale.set(1.15, 1, 0.8);
  g.add(rock);
  g.add(mesh(footprint(CAMPUS.site, 0.06, 0), mat('#cbb994')));
  return g;
}

// 中庭の芝と、敷地のまわりの植え込み
export function green() {
  const g = group();
  const lawn = mat('#7fae5a');
  for (const [x1, z1, x2, z2] of [[-100, -73, 5, -64], [-95, -44, 5, -31], [-80, 15, -30, 40]]) {
    g.add(mesh(new THREE.BoxGeometry((x2 - x1) * S, 0.04, (z2 - z1) * S), lawn, ((x1 + x2) / 2) * S, 0.08, ((z1 + z2) / 2) * S));
  }
  const r = rng(3);
  const bushes = alongEdge(9, 3)
    .filter((p) => !insideBuilding(p, 2) && !(p[0] < 0 && Math.abs(p[1] - GATE_Z) < 9))
    .map(([x, z]) => ({ position: [x * S, 0.12, z * S], scale: [0.22 + r() * 0.1, 0.16, 0.22 + r() * 0.1], color: r() > 0.5 ? '#4f8a3a' : '#5d9a44' }));
  g.add(instanced(new THREE.SphereGeometry(1, 10, 8), mat('#ffffff'), bushes));
  // 針葉樹：西の特別棟の南、自転車置き場の北に並ぶ（校門からの道はあける）
  const conifers = [];
  for (let x = -114; x <= -56; x += 8) conifers.push([x, 31]);
  for (let x = -94; x <= -62; x += 8) conifers.push([x, 22]);
  const trunks = conifers.map(([x, z]) => ({ position: [x * S, 0.12, z * S] }));
  const crowns = [];
  conifers.forEach(([x, z], i) => {
    for (let k = 0; k < 3; k++) crowns.push({ position: [x * S, 0.32 + k * 0.2, z * S], scale: [0.2 - k * 0.05, 0.32, 0.2 - k * 0.05], rotation: [0, i + k, 0] });
  });
  g.add(instanced(new THREE.CylinderGeometry(0.025, 0.035, 0.2, 6), mat('#5a4636'), trunks));
  g.add(instanced(new THREE.ConeGeometry(1, 1, 8), mat('#2f5d3a', { flatShading: true }), crowns));
  return g;
}

// 運動場：実際の形の、土のグラウンド（大グラウンドと北グラウンド）
const PITCH = CAMPUS.pitches ?? {};
function bbox(poly) {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
const FIELD = PITCH.ground ? bbox(PITCH.ground) : { x0: 40, x1: 140, z0: -75, z1: 25 };

export function ground() {
  const g = group();
  const dirt = mat('#c9a878');
  for (const key of ['ground', 'northGround']) {
    if (!PITCH[key]) continue;
    g.add(mesh(footprint(PITCH[key], 0.03, 0.06), dirt));
    // 縁の白い線
    const poly = PITCH[key];
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % poly.length];
      g.add(beam([x1 * S, 0.1, z1 * S], [x2 * S, 0.1, z2 * S], 0.008, mat('#efe9dc'), 0.008, 3));
    }
  }
  return g;
}

// テニスコート：細長い敷地に6面を並べ、ネットとフェンスで囲む
export function tennis() {
  const g = group();
  const poly = PITCH.tennis;
  if (!poly) return g;
  g.add(mesh(footprint(poly, 0.03, 0.06), mat('#4f8a62')));
  // 長い方向（u）と、それに直交する方向（v）
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const left = mid(poly[0], poly[1]);
  const right = mid(poly[2], poly[3]);
  const angle = Math.atan2(right[1] - left[1], right[0] - left[0]);
  const count = 6;
  const white = mat('#f4f4ee');
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const cx = (left[0] + (right[0] - left[0]) * t) * S;
    const cz = (left[1] + (right[1] - left[1]) * t) * S;
    const court = group(cx, 0.1, cz);
    court.rotation.y = -angle;
    const w = 10.97 * S;
    const l = 23.77 * S;
    // コートの白線（外枠とサービスライン）
    for (const [x, z, sx, sz] of [[0, -l / 2, w, 0.01], [0, l / 2, w, 0.01], [-w / 2, 0, 0.01, l], [w / 2, 0, 0.01, l], [0, -l * 0.27, w, 0.01], [0, l * 0.27, w, 0.01], [0, 0, 0.01, l * 0.54]]) {
      court.add(mesh(new THREE.BoxGeometry(sx, 0.004, sz), white, x, 0, z));
    }
    // ネット
    court.add(mesh(new THREE.BoxGeometry(w * 1.15, 0.05, 0.006), mat('#2a2f33', { transparent: true, opacity: 0.7 }), 0, 0.025, 0));
    for (const x of [-w * 0.58, w * 0.58]) court.add(beam([x, 0, 0], [x, 0.06, 0], 0.006, mat('#2a2f33'), 0.006, 4));
    g.add(court);
  }
  // まわりのフェンス
  const fence = mat('#3a4a3f', { transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x1, z2 - z1) * S;
    const panel = mesh(new THREE.PlaneGeometry(len, 0.3), fence, ((x1 + x2) / 2) * S, 0.21, ((z1 + z2) / 2) * S);
    panel.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    panel.castShadow = false;
    g.add(panel);
    for (let k = 0; k <= Math.round(len / 0.5); k++) {
      const t = k / Math.max(1, Math.round(len / 0.5));
      const x = (x1 + (x2 - x1) * t) * S;
      const z = (z1 + (z2 - z1) * t) * S;
      g.add(beam([x, 0.06, z], [x, 0.36, z], 0.008, mat('#4a5550'), 0.008, 4));
    }
  }
  return g;
}

// 建物：階ごとに「壁」と「窓の帯」を重ねる
function building(b, { wall, roof, windowMat }) {
  if (b.roofOnly) return canopy(b, roof);
  if (b.group === 'gym') return gymHall(b, { wall, roof, windowMat });
  const g = group();
  const h = b.height * S * VY;
  const floors = Math.max(1, Math.round(b.height / 3.6));
  const floorH = h / floors;
  const wallMat = mat(wall);
  for (let i = 0; i < floors; i++) {
    g.add(mesh(footprint(b.outline, floorH * 0.6, i * floorH + 0.06), wallMat));
    g.add(mesh(footprint(b.outline, floorH * 0.4, i * floorH + floorH * 0.6 + 0.06), windowMat));
  }
  g.add(mesh(footprint(b.outline, 0.05, h + 0.06), mat(roof)));
  return g;
}

// 屋根だけの通路：細い柱の上に、うすい屋根（まわりの建物より低い）
function canopy(b, roof) {
  const g = group();
  const h = b.height * S * VY;
  g.add(mesh(footprint(b.outline, 0.04, h), mat(roof)));
  const post = mat('#7a8088');
  const outline = b.outline;
  for (let i = 0; i < outline.length; i++) {
    const [x1, z1] = outline[i];
    const [x2, z2] = outline[(i + 1) % outline.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.floor(len / 5);
    for (let k = 0; k <= n; k++) {
      const t = n ? k / n : 0;
      const x = (x1 + (x2 - x1) * t) * S;
      const z = (z1 + (z2 - z1) * t) * S;
      g.add(beam([x, 0.06, z], [x, h, z], 0.012, post, 0.012, 4));
    }
  }
  return g;
}

// 体育館：高い壁の上の方にだけ窓の帯
function gymHall(b, { wall, roof, windowMat }) {
  const g = group();
  const h = b.height * S * VY;
  const wallMat = mat(wall);
  g.add(mesh(footprint(b.outline, h * 0.66, 0.06), wallMat));
  g.add(mesh(footprint(b.outline, h * 0.18, h * 0.66 + 0.06), windowMat));
  g.add(mesh(footprint(b.outline, h * 0.16, h * 0.84 + 0.06), wallMat));
  g.add(mesh(footprint(b.outline, 0.06, h + 0.06), mat(roof)));
  return g;
}

const STYLE = {
  wingNorth: { wall: '#efe9dd', roof: '#9aa0a6' },
  wingMiddle: { wall: '#efe9dd', roof: '#9aa0a6' },
  wingSouth: { wall: '#efe9dd', roof: '#9aa0a6' },
  corridor: { wall: '#e4ddd0', roof: '#8d9399' },
  hall: { wall: '#e6dcc8', roof: '#7d8f9f' },
  gym: { wall: '#ddd5c6', roof: '#6f8aa0' },
  special: { wall: '#e9e2d2', roof: '#959ba1' },
  misc: { wall: '#d8cfbf', roof: '#8a7f73' },
};

export function buildings(groupName, windowMat) {
  const list = CAMPUS.buildings.filter((b) => b.group === groupName);
  return group(0, 0, 0, ...list.map((b) => building(b, { ...STYLE[groupName], windowMat })));
}

// 自転車置き場：細い柱の上に、うすい屋根
export function bikes() {
  const g = group();
  const roofMat = mat('#8fa1b5', { metalness: 0.3, roughness: 0.5 });
  for (const b of CAMPUS.buildings.filter((x) => x.group === 'bikes')) {
    const h = b.height * S * VY;
    g.add(mesh(footprint(b.outline, 0.04, h), roofMat));
    const xs = b.outline.map((p) => p[0]);
    const zs = b.outline.map((p) => p[1]);
    for (const [x, z] of [[Math.min(...xs), Math.min(...zs)], [Math.max(...xs), Math.min(...zs)], [Math.min(...xs), Math.max(...zs)], [Math.max(...xs), Math.max(...zs)]]) {
      g.add(beam([x * S, 0.06, z * S], [x * S, h, z * S], 0.02, mat('#6c7680'), 0.02, 4));
    }
  }
  return g;
}

// 桜並木：敷地の縁にそって。東の縁（運動場のそば）には、すき間なく並べる
function insidePitch(p) {
  return Object.values(PITCH).some((poly) => pointInPolygon(p, poly));
}

export function sakura() {
  const r = rng(11);
  const site = CAMPUS.site;
  const maxX = Math.max(...site.map((p) => p[0]));
  // 東の縁のうち、大グラウンドの横だけ（体育館の裏とテニスコートの側には植えない）
  const spots = alongEdge(8, 3).filter((p) => p[0] > maxX - 12 && p[1] >= FIELD.z0 - 2 && p[1] <= FIELD.z1 + 2);
  const trunks = spots.map(([x, z]) => ({ position: [x * S, 0.3, z * S], scale: [1, 1, 1] }));
  const crowns = [];
  spots.forEach(([x, z]) => {
    for (let k = 0; k < 3; k++) {
      crowns.push({ position: [x * S + (r() - 0.5) * 0.3, 0.68 + r() * 0.15, z * S + (r() - 0.5) * 0.3], scale: 0.2 + r() * 0.08, color: ['#f6c2d0', '#f0aec2', '#fbd5df'][k] });
    }
  });
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6), mat('#6b4a36'), trunks), instanced(new THREE.IcosahedronGeometry(1, 1), mat('#ffffff'), crowns));
}

// サッカーゴールとバックネット
export function sports() {
  const g = group();
  const white = mat('#f2f2f2');
  const fx = (FIELD.x0 + FIELD.x1) / 2;
  const fz = (FIELD.z0 + FIELD.z1) / 2;
  const fl = FIELD.z1 - FIELD.z0;
  for (const dir of [-1, 1]) {
    const z = (fz + dir * (fl / 2 - 12)) * S;
    const x = fx * S;
    const goal = group(x, 0.1, z);
    goal.add(beam([-0.33, 0, 0], [-0.33, 0.12, 0], 0.01, white, 0.01, 4), beam([0.33, 0, 0], [0.33, 0.12, 0], 0.01, white, 0.01, 4), beam([-0.33, 0.12, 0], [0.33, 0.12, 0], 0.01, white, 0.01, 4));
    const net = mesh(new THREE.PlaneGeometry(0.66, 0.12), mat('#ffffff', { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, 0.06, dir * 0.06);
    goal.add(net);
    g.add(goal);
  }
  // バックネット（グラウンドの東側。西のグラウンドの方を向く）
  const bx = (FIELD.x1 - 7) * S;
  const bz = ((FIELD.z0 + FIELD.z1) / 2) * S;
  const backstop = group(bx, 0.1, bz);
  backstop.rotation.y = Math.PI / 2;
  for (const x of [-0.5, 0, 0.5]) backstop.add(beam([x, 0, 0], [x, 0.75, 0], 0.015, mat('#555b60'), 0.015, 4));
  backstop.add(mesh(new THREE.PlaneGeometry(1.0, 0.7), mat('#4a5560', { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, 0.38, 0));
  g.add(backstop);
  return g;
}

// 校門：西の縁、駐輪場と守衛室のそば。門柱・引き戸の門・名札（文字なし）・入口の道
function westEdgeX(z) {
  const site = CAMPUS.site;
  let best = null;
  for (let i = 0; i < site.length; i++) {
    const [x1, z1] = site[i];
    const [x2, z2] = site[(i + 1) % site.length];
    if ((z1 - z) * (z2 - z) > 0 || z1 === z2) continue;
    const x = x1 + ((x2 - x1) * (z - z1)) / (z2 - z1);
    if (best === null || x < best) best = x;
  }
  return best ?? Math.min(...site.map((p) => p[0]));
}

export function gate() {
  const g = group();
  const x = westEdgeX(GATE_Z) + 1.5;
  const half = 4.5; // 門の幅の半分（メートル）
  const K = 2.2; // 島の大きさでも見えるよう、門は大きめにする
  const stone = mat('#c4bcae', { flatShading: true });
  for (const dz of [-half, half]) {
    const z = (GATE_Z + dz) * S;
    g.add(mesh(new THREE.BoxGeometry(1.2 * S * K, 2.2 * S * K, 1.2 * S * K), stone, x * S, 1.1 * S * K, z));
    g.add(mesh(new THREE.BoxGeometry(1.5 * S * K, 0.25 * S * K, 1.5 * S * K), mat('#9d968a'), x * S, 2.3 * S * K, z));
  }
  // 名札（文字は入れない）
  g.add(mesh(new THREE.BoxGeometry(0.06, 1.0 * S * K, 0.5 * S * K), mat('#f1ece0'), (x - 0.7 * K) * S, 1.3 * S * K, (GATE_Z - half) * S));
  // 両側に続く塀
  for (const [z0, z1] of [[GATE_Z - half - 6, GATE_Z - half - 0.8], [GATE_Z + half + 0.8, GATE_Z + half + 6]]) {
    g.add(mesh(new THREE.BoxGeometry(0.5 * S * K, 1.4 * S * K, (z1 - z0) * S), mat('#d6cfc1'), x * S, 0.7 * S * K, ((z0 + z1) / 2) * S));
  }
  // 引き戸の門（開けて、北側の塀に沿わせてある）
  const bars = [];
  for (let k = 0; k < 7; k++) bars.push({ position: [(x + 0.8) * S, 0.75 * S * K, (GATE_Z + half + 1.2 + k * 0.75) * S] });
  g.add(instanced(new THREE.BoxGeometry(0.1 * S * K, 1.5 * S * K, 0.1 * S * K), mat('#4e545b'), bars));
  g.add(beam([(x + 0.8) * S, 1.5 * S * K, (GATE_Z + half + 1.2) * S], [(x + 0.8) * S, 1.5 * S * K, (GATE_Z + half + 5.7) * S], 0.012, mat('#4e545b'), 0.012, 4));
  // 門から中への道
  g.add(mesh(new THREE.BoxGeometry(24 * S, 0.02, (half * 2 - 2) * S), mat('#a9a49a'), (x + 12) * S, 0.075, (GATE_Z + 0.5) * S));
  return g;
}

// 完成：北の校舎の正面に時計
export function completion() {
  const g = group();
  const north = CAMPUS.buildings.find((b) => b.group === 'wingNorth');
  const xs = north.outline.map((p) => p[0]);
  const zs = north.outline.map((p) => p[1]);
  const cx = ((Math.min(...xs) + Math.max(...xs)) / 2) * S;
  const face = Math.max(...zs) * S + 0.02;
  const top = north.height * S * VY;
  const clock = group(cx, top * 0.78, face);
  clock.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 24), mat('#ffffff'), 0, 0, 0));
  clock.children[0].rotation.x = Math.PI / 2;
  clock.add(mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 24), mat('#3a4048')));
  const hour = mesh(new THREE.BoxGeometry(0.018, 0.08, 0.01), mat('#222222'), 0, 0.03, 0.025);
  const minute = mesh(new THREE.BoxGeometry(0.012, 0.12, 0.01), mat('#222222'), 0, 0.05, 0.03);
  const hourPivot = group(0, 0, 0, hour);
  const minutePivot = group(0, 0, 0, minute);
  clock.add(hourPivot, minutePivot);
  g.add(clock);

  g.userData = { hourPivot, minutePivot };
  return g;
}

export function makeWindowMat() {
  return new THREE.MeshStandardMaterial({ color: '#4d6478', emissive: '#000000', roughness: 0.25, metalness: 0.2 });
}

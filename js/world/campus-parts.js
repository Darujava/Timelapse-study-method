// 学び舎の部品：敷地の形の島、階ごとに窓の帯がある校舎、グラウンド、桜並木、部活の道具、時計
// 建物の輪郭と高さは campus-data.js（PLATEAU を加工）から作る
import { THREE, mat, mesh, group, rng, jitter, beam, instanced } from './kit.js';
import { CAMPUS } from './campus-data.js';

export const S = 0.045; // 1メートルあたりの長さ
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
    .filter((p) => !insideBuilding(p, 2))
    .map(([x, z]) => ({ position: [x * S, 0.12, z * S], scale: [0.22 + r() * 0.1, 0.16, 0.22 + r() * 0.1], color: r() > 0.5 ? '#4f8a3a' : '#5d9a44' }));
  g.add(instanced(new THREE.SphereGeometry(1, 10, 8), mat('#ffffff'), bushes));
  return g;
}

// グラウンド：土の面、陸上トラック、白線
const FIELD = { x: 100, z: -42, w: 74, l: 128 };
export function ground() {
  const g = group();
  const { x, z, w, l } = FIELD;
  g.add(mesh(new THREE.BoxGeometry((w + 8) * S, 0.03, (l + 10) * S), mat('#c9a878'), x * S, 0.075, z * S));
  // トラック（直線と半円をつないだ形）
  const r = (w / 2) * S;
  const straight = (l - w) * S;
  const stadium = (inset) => {
    const s = new THREE.Shape();
    const rr = r - inset;
    s.absarc(0, straight / 2, rr, 0, Math.PI, false);
    s.absarc(0, -straight / 2, rr, Math.PI, Math.PI * 2, false);
    s.closePath();
    return s;
  };
  const outer = stadium(0);
  outer.holes.push(stadium(0.42));
  const track = mesh(new THREE.ShapeGeometry(outer, 24), mat('#b85a42'), x * S, 0.095, z * S);
  track.rotation.x = -Math.PI / 2;
  g.add(track);
  const field = mesh(new THREE.ShapeGeometry(stadium(0.42), 24), mat('#86b860'), x * S, 0.094, z * S);
  field.rotation.x = -Math.PI / 2;
  g.add(field);
  // レーンの白線
  for (const inset of [0.14, 0.28]) {
    const line = new THREE.Shape();
    const rr = r - inset;
    line.absarc(0, straight / 2, rr, 0, Math.PI, false);
    line.absarc(0, -straight / 2, rr, Math.PI, Math.PI * 2, false);
    line.closePath();
    line.holes.push((() => {
      const h = new THREE.Shape();
      h.absarc(0, straight / 2, rr - 0.015, 0, Math.PI, false);
      h.absarc(0, -straight / 2, rr - 0.015, Math.PI, Math.PI * 2, false);
      h.closePath();
      return h;
    })());
    const m = mesh(new THREE.ShapeGeometry(line, 24), mat('#f4f1ea'), x * S, 0.1, z * S);
    m.rotation.x = -Math.PI / 2;
    g.add(m);
  }
  return g;
}

// 建物：階ごとに「壁」と「窓の帯」を重ねる
function building(b, { wall, roof, windowMat }) {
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

// 桜並木：敷地の縁と中庭に
export function sakura() {
  const r = rng(11);
  const spots = alongEdge(13, 7).filter((p) => !insideBuilding(p, 3) && !(Math.abs(p[0] - FIELD.x) < FIELD.w / 2 + 4 && Math.abs(p[1] - FIELD.z) < FIELD.l / 2 + 4));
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
  for (const dir of [-1, 1]) {
    const z = (FIELD.z + dir * (FIELD.l / 2 - 16)) * S;
    const x = FIELD.x * S;
    const goal = group(x, 0.1, z);
    goal.add(beam([-0.33, 0, 0], [-0.33, 0.12, 0], 0.01, white, 0.01, 4), beam([0.33, 0, 0], [0.33, 0.12, 0], 0.01, white, 0.01, 4), beam([-0.33, 0.12, 0], [0.33, 0.12, 0], 0.01, white, 0.01, 4));
    const net = mesh(new THREE.PlaneGeometry(0.66, 0.12), mat('#ffffff', { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, 0.06, dir * 0.06);
    goal.add(net);
    g.add(goal);
  }
  // バックネット（グラウンドの北西の角）
  const bx = (FIELD.x - FIELD.w / 2 + 6) * S;
  const bz = (FIELD.z - FIELD.l / 2 + 6) * S;
  const backstop = group(bx, 0.1, bz);
  backstop.rotation.y = Math.PI / 4;
  for (const x of [-0.5, 0, 0.5]) backstop.add(beam([x, 0, 0], [x, 0.75, 0], 0.015, mat('#555b60'), 0.015, 4));
  backstop.add(mesh(new THREE.PlaneGeometry(1.0, 0.7), mat('#4a5560', { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, 0.38, 0));
  g.add(backstop);
  return g;
}

// 完成：北の校舎の正面に時計、構内に街灯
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
  for (const [x, z] of [[-60, -2], [20, -45], [60, 5], [-20, 45]]) {
    g.add(beam([x * S, 0.06, z * S], [x * S, 0.8, z * S], 0.02, mat('#2c2f33')), mesh(new THREE.SphereGeometry(0.06, 10, 8), mat('#fff3d0', { emissive: '#ffc870', emissiveIntensity: 1.3 }), x * S, 0.84, z * S));
  }
  g.userData = { hourPivot, minutePivot };
  return g;
}

export function makeWindowMat() {
  return new THREE.MeshStandardMaterial({ color: '#4d6478', emissive: '#000000', roughness: 0.25, metalness: 0.2 });
}

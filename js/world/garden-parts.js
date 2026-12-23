// 日本庭園の部品（地面・池・石・垣・橋・鯉）
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { grass, ground, landform, rockGeometry, roundOutline } from './nature.js';

export const POND = { x: -1.3, z: 0.8, r: 2.1 };

// 池の岸の形（少しゆがんだ円）
function pondOutline(scale = 1) {
  const r = rng(11);
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const d = POND.r * scale * (0.86 + r() * 0.22 + Math.sin(a * 2) * 0.08);
    pts.push(new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d));
  }
  return pts;
}

const OUTLINE = roundOutline(3);

// 更地：土のままの島
export function island() {
  return landform({ outline: OUTLINE, seed: 3, top: '#7d6444', top2: '#5d4a33', surface: 'soil', y: 0.05 });
}

// 砂利・石・建物の置かれる場所（草を生やさない）
const PATH = [[2.2, 5.1], [1.7, 4.4], [1.1, 3.8], [0.8, 3.1], [0.9, 2.4], [1.4, 1.8]];
function occupied(x, z) {
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r * 1.12) return true;
  if (Math.abs(x - 3.4) < 1.45 && Math.abs(z + 0.1) < 1.15) return true;
  return PATH.some(([px, pz]) => Math.hypot(x - px, z - pz) < 0.4);
}

export function moss() {
  const g = group();
  const damp = new THREE.Color('#41572c');
  const sandy = new THREE.Color('#8a7a55');
  g.add(
    ground(OUTLINE, {
      color: '#66793c',
      color2: '#4d6032',
      seed: 3,
      // 池のまわりは湿った苔、飛び石のまわりは踏まれて土が見える
      tint: (c, x, z) => {
        const d = Math.hypot(x - POND.x, z - POND.z) - POND.r;
        c.lerp(damp, Math.max(0, 1 - Math.max(0, d) / 0.9) * 0.7);
        const p = Math.min(...PATH.map(([px, pz]) => Math.hypot(x - px, z - pz)));
        c.lerp(sandy, Math.max(0, 1 - p / 0.75) * 0.55);
      },
    }),
  );
  // 苔の盛り上がり
  const r = rng(5);
  const mounds = [];
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2;
    const d = 3.6 + r() * 1.9;
    if (occupied(Math.cos(a) * d, Math.sin(a) * d)) continue;
    mounds.push({ position: [Math.cos(a) * d, 0.04, Math.sin(a) * d], rotation: [0, r() * 6, 0], scale: [0.25 + r() * 0.35, 0.1 + r() * 0.08, 0.25 + r() * 0.35], color: r() > 0.5 ? '#4c6b2c' : '#587834' });
  }
  g.add(instanced(rockGeometry(8, 4), mat('#ffffff', { surface: 'grass', roughness: 1 }), mounds));
  g.add(grass(OUTLINE, { count: 3400, avoid: occupied }));
  return g;
}

// 岩をひとつ置く
function boulder(seed, material, at, scale) {
  const m = mesh(rockGeometry(seed, 6), material, ...at);
  m.scale.set(...scale);
  m.rotation.y = seed * 1.7;
  return m;
}

export function steppingStones() {
  const g = group();
  PATH.forEach(([x, z], i) => {
    const s = mesh(rockGeometry(10 + (i % 3), 4), mat('#8a847a', { surface: 'stone' }), x, 0.09, z);
    s.scale.set(0.36, 0.1, 0.32);
    s.rotation.y = i * 1.3;
    g.add(s);
  });
  // 景石（三尊石）
  const rock = mat('#7f7a72', { surface: 'rock' });
  g.add(boulder(1, rock, [-4.4, 0.45, -1.9], [0.72, 0.8, 0.66]));
  g.add(boulder(2, rock, [-3.7, 0.3, -2.5], [0.5, 0.44, 0.46]));
  g.add(boulder(4, rock, [-4.9, 0.25, -1.1], [0.42, 0.4, 0.46]));
  return g;
}

// 枯山水：白砂に波の筋と石
export function karesansui() {
  const g = group(3.4, 0, -0.1);
  const w = 2.3;
  const d = 1.7;
  g.add(mesh(new THREE.BoxGeometry(w, 0.08, d), mat('#d9d3c4', { surface: 'sand' }), 0, 0.1, 0));
  // 縁石
  const edge = mat('#7d776d', { surface: 'stone' });
  for (const [x, z, sx, sz] of [[0, d / 2, w + 0.12, 0.1], [0, -d / 2, w + 0.12, 0.1], [w / 2, 0, 0.1, d], [-w / 2, 0, 0.1, d]]) {
    g.add(mesh(new THREE.BoxGeometry(sx, 0.14, sz), edge, x, 0.12, z));
  }
  // 熊手の筋
  const lines = [];
  for (let i = 0; i < 8; i++) {
    lines.push({ position: [0, 0.15, -d / 2 + 0.15 + i * ((d - 0.3) / 7)], scale: [w - 0.2, 1, 1] });
  }
  g.add(instanced(new THREE.BoxGeometry(1, 0.02, 0.03), mat('#cfc8b8'), lines));
  // 石と、そのまわりの丸い筋
  for (const [x, z, s, seed] of [[-0.5, 0.1, 0.32, 33], [0.55, -0.25, 0.22, 34]]) {
    g.add(boulder(seed, mat('#6d6860', { surface: 'rock' }), [x, 0.2, z], [s, s * 0.85, s * 0.9]));
    const ring = mesh(new THREE.TorusGeometry(s + 0.14, 0.015, 4, 24), mat('#cfc8b8'), x, 0.15, z);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  return g;
}

export function pond() {
  const g = group(POND.x, 0, POND.z);
  const outline = pondOutline();
  // 水面
  const water = mesh(
    new THREE.ShapeGeometry(new THREE.Shape(outline)),
    new THREE.MeshStandardMaterial({ color: '#1f4a45', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.78 }),
    0,
    0.14,
    0,
  );
  water.rotation.x = -Math.PI / 2;
  water.castShadow = false;
  // 池の底
  const bed = mesh(new THREE.ShapeGeometry(new THREE.Shape(pondOutline(0.95))), mat('#2a3a2c'), 0, 0.11, 0);
  bed.rotation.x = -Math.PI / 2;
  g.add(bed, water);
  // 岸の石
  const r = rng(12);
  const rocks = outline.map((p, i) => ({
    position: [p.x * 1.05, 0.14, -p.y * 1.05],
    rotation: [r(), r() * 3, r()],
    scale: [0.2 + r() * 0.14, 0.12 + r() * 0.08, 0.2 + r() * 0.14],
    color: i % 3 ? '#8b857b' : '#6f6a62',
  }));
  g.add(instanced(rockGeometry(7, 3), mat('#ffffff', { surface: 'rock' }), rocks));
  // 蓮の葉と花
  const pads = [];
  const flowers = [];
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.4 + r() * (POND.r - 1);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    pads.push({ position: [x, 0.16, z], rotation: [0, r() * 3, 0], scale: [0.26, 1, 0.26] });
    if (i % 3 === 0) flowers.push({ position: [x + 0.05, 0.22, z], scale: 0.09 });
  }
  g.add(instanced(new THREE.CylinderGeometry(1, 1, 0.015, 12, 1, false, 0, Math.PI * 1.8), mat('#5c9a48'), pads));
  g.add(instanced(new THREE.IcosahedronGeometry(1, 0), mat('#f4b6cc'), flowers));
  g.userData = { water };
  return g;
}

// 竹垣：島の奥側を囲む
export function fence() {
  const g = group();
  const posts = [];
  const rails = [];
  const slats = [];
  const R = 5.55;
  const from = -2.7;
  const to = -0.45;
  for (let i = 0; i <= 12; i++) {
    const a = from + ((to - from) * i) / 12;
    posts.push({ position: [Math.cos(a) * R, 0.45, Math.sin(a) * R] });
  }
  for (let i = 0; i < 60; i++) {
    const a = from + ((to - from) * i) / 59;
    slats.push({ position: [Math.cos(a) * R, 0.38, Math.sin(a) * R], rotation: [0, -a, 0] });
  }
  for (let i = 0; i < 12; i++) {
    const a0 = from + ((to - from) * i) / 12;
    const a1 = from + ((to - from) * (i + 1)) / 12;
    for (const y of [0.3, 0.62]) {
      const p0 = [Math.cos(a0) * R, y, Math.sin(a0) * R];
      const p1 = [Math.cos(a1) * R, y, Math.sin(a1) * R];
      rails.push(beam(p0, p1, 0.025, mat('#6b5236', { surface: 'wood' })));
    }
  }
  g.add(instanced(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), mat('#5c4630', { surface: 'bark' }), posts));
  g.add(instanced(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5), mat('#a8935f', { surface: 'wood' }), slats));
  g.add(...rails);
  return g;
}

export function koi() {
  const g = group();
  const patterns = [['#f26b2b', '#f6f1e7'], ['#f6f1e7', '#e0442f'], ['#f0a020', '#f0a020'], ['#2b2b2b', '#f6f1e7'], ['#f6f1e7', '#f26b2b']];
  patterns.forEach(([body, head], i) => {
    const fish = group();
    const b = mesh(new THREE.SphereGeometry(0.15, 12, 8), mat(body));
    b.scale.set(0.8, 0.55, 2.2);
    const h = mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(head), 0, 0.01, 0.2);
    h.scale.set(0.9, 0.7, 1.1);
    const tail = mesh(new THREE.ConeGeometry(0.13, 0.26, 3), mat(body), 0, 0, -0.42);
    tail.rotation.x = -Math.PI / 2;
    tail.scale.set(1, 0.25, 1);
    const fin = mesh(new THREE.ConeGeometry(0.05, 0.16, 3), mat(body), 0, 0.09, 0);
    fish.add(b, h, tail, fin);
    fish.userData = { radius: 0.5 + i * 0.3, speed: 0.3 + i * 0.07, phase: i * 1.3, tail };
    g.add(fish);
  });
  return g;
}

// 朱塗りの太鼓橋
export function bridge() {
  const g = group(POND.x, 0.12, POND.z);
  g.rotation.y = -0.45;
  const red = mat('#a8322a', { surface: 'wood', roughness: 0.6 });
  const span = POND.r * 2 + 0.5;
  const rise = 0.75;
  const arc = (t) => [(t - 0.5) * span, Math.sin(t * Math.PI) * rise];
  // 床板
  const planks = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const [x, y] = arc(t);
    planks.push({ position: [x, y + 0.08, 0], rotation: [0, 0, Math.atan(((rise * Math.PI) / span) * Math.cos(t * Math.PI))], scale: [span / n + 0.02, 1, 1] });
  }
  g.add(instanced(new THREE.BoxGeometry(1, 0.07, 0.72), mat('#7a5438', { surface: 'wood' }), planks));
  // 欄干と擬宝珠
  for (const side of [-0.38, 0.38]) {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => {
      const [x, y] = arc(i / 11);
      return new THREE.Vector3(x, y + 0.5, side);
    }));
    g.add(mesh(new THREE.TubeGeometry(curve, 40, 0.035, 6), red));
    for (let i = 0; i <= 6; i++) {
      const [x, y] = arc(i / 6);
      g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), red, x, y + 0.3, side));
      if (i === 0 || i === 6) {
        g.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), mat('#c9a14a', { metalness: 0.5, roughness: 0.4 }), x, y + 0.62, side));
      }
    }
  }
  // 橋脚
  for (const t of [0.25, 0.5, 0.75]) {
    const [x, y] = arc(t);
    for (const side of [-0.25, 0.25]) g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, y + 0.1, 8), red, x, y / 2 - 0.04, side));
  }
  return g;
}

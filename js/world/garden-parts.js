// 日本庭園の部品（地面・池・石・垣・橋・鯉）
import { THREE, mat, mesh, group, rng, jitter, beam, instanced } from './kit.js';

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

export function island() {
  const soil = mesh(jitter(new THREE.CylinderGeometry(6, 5.4, 1.2, 28, 2), 0.18, 1), mat('#8a6a4a', { flatShading: true }), 0, -0.6, 0);
  const rock = mesh(jitter(new THREE.CylinderGeometry(5.4, 2.6, 2.6, 18, 3), 0.45, 2), mat('#6f6259', { flatShading: true }), 0, -2.5, 0);
  const tip = mesh(jitter(new THREE.ConeGeometry(2.6, 1.6, 12), 0.3, 3), mat('#625650', { flatShading: true }), 0, -4.6, 0);
  tip.rotation.x = Math.PI;
  return group(0, 0, 0, soil, rock, tip);
}

export function moss() {
  const g = group();
  g.add(mesh(new THREE.CylinderGeometry(5.92, 5.92, 0.1, 48), mat('#7fae5a'), 0, 0.05, 0));
  // 苔の盛り上がり
  const r = rng(5);
  const mounds = [];
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2;
    const d = 3.6 + r() * 1.9;
    mounds.push({ position: [Math.cos(a) * d, 0.06, Math.sin(a) * d], scale: [0.25 + r() * 0.35, 0.12 + r() * 0.1, 0.25 + r() * 0.35], color: r() > 0.5 ? '#4f7f35' : '#5d8c3d' });
  }
  g.add(instanced(new THREE.SphereGeometry(1, 12, 8), mat('#ffffff'), mounds));
  // 草むら
  const tufts = [];
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = 1 + r() * 4.8;
    tufts.push({ position: [Math.cos(a) * d, 0.18, Math.sin(a) * d], rotation: [0, r() * 3, (r() - 0.5) * 0.4], scale: 0.6 + r() * 0.7 });
  }
  g.add(instanced(new THREE.ConeGeometry(0.06, 0.3, 4), mat('#5d8d3d'), tufts));
  return g;
}

export function steppingStones() {
  const g = group();
  const path = [[2.2, 5.1], [1.7, 4.4], [1.1, 3.8], [0.8, 3.1], [0.9, 2.4], [1.4, 1.8]];
  path.forEach(([x, z], i) => {
    const s = mesh(jitter(new THREE.CylinderGeometry(0.34, 0.38, 0.16, 9), 0.08, 10 + i), mat('#bdb6ab', { flatShading: true }), x, 0.14, z);
    s.rotation.y = i * 1.3;
    g.add(s);
  });
  // 景石（三尊石）
  const rock = mat('#8f8a84', { flatShading: true });
  g.add(mesh(jitter(new THREE.DodecahedronGeometry(0.7, 1), 0.22, 30), rock, -4.4, 0.45, -1.9));
  g.add(mesh(jitter(new THREE.DodecahedronGeometry(0.45, 1), 0.16, 31), rock, -3.7, 0.3, -2.5));
  g.add(mesh(jitter(new THREE.DodecahedronGeometry(0.4, 1), 0.14, 32), rock, -4.9, 0.25, -1.1));
  return g;
}

// 枯山水：白砂に波の筋と石
export function karesansui() {
  const g = group(3.4, 0, -0.1);
  const w = 2.3;
  const d = 1.7;
  g.add(mesh(new THREE.BoxGeometry(w, 0.08, d), mat('#e9e4d8'), 0, 0.1, 0));
  // 縁石
  const edge = mat('#8b857c');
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
    g.add(mesh(jitter(new THREE.DodecahedronGeometry(s, 1), s * 0.3, seed), mat('#77726b', { flatShading: true }), x, 0.2, z));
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
    new THREE.MeshStandardMaterial({ color: '#3f86b0', roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.85 }),
    0,
    0.14,
    0,
  );
  water.rotation.x = -Math.PI / 2;
  water.castShadow = false;
  // 池の底
  const bed = mesh(new THREE.ShapeGeometry(new THREE.Shape(pondOutline(0.95))), mat('#2d5268'), 0, 0.11, 0);
  bed.rotation.x = -Math.PI / 2;
  g.add(bed, water);
  // 岸の石
  const r = rng(12);
  const rocks = outline.map((p, i) => ({
    position: [p.x * 1.05, 0.14, -p.y * 1.05],
    rotation: [r(), r() * 3, r()],
    scale: [0.2 + r() * 0.14, 0.12 + r() * 0.08, 0.2 + r() * 0.14],
    color: i % 3 ? '#9d968c' : '#86807a',
  }));
  g.add(instanced(new THREE.DodecahedronGeometry(1, 0), mat('#ffffff', { flatShading: true }), rocks));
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
  g.add(instanced(new THREE.IcosahedronGeometry(1, 0), mat('#f4b6cc', { flatShading: true }), flowers));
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
      rails.push(beam(p0, p1, 0.025, mat('#7a5c3c')));
    }
  }
  g.add(instanced(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), mat('#6b5034'), posts));
  g.add(instanced(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5), mat('#c9b27a'), slats));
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
  const red = mat('#c63b32');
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
  g.add(instanced(new THREE.BoxGeometry(1, 0.07, 0.72), mat('#8a5a3a'), planks));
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

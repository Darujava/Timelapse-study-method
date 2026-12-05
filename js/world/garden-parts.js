// 日本庭園の部品（ローポリの立体を組み合わせて作る）
// どの部品も Group を返す。原点は地面の高さ（y = 0）で、成長のアニメーションは
// Group の scale を 0 → 1 にして表す。
import * as THREE from '../../vendor/three.js';

const materials = new Map();
export function mat(color, extra = {}) {
  const key = `${color}:${JSON.stringify(extra)}`;
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...extra }));
  }
  return materials.get(key);
}

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// 決まった種から作る乱数（毎回同じ形になるように）
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 頂点を少しずらして、自然な形にする。
// 同じ位置にある頂点（面の継ぎ目）は同じだけずらし、すき間ができないようにする
function jitter(geometry, amount, seed) {
  const pos = geometry.attributes.position;
  const offsets = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!offsets.has(key)) {
      const r = rng(seed + offsets.size * 7919);
      offsets.set(key, [(r() - 0.5) * amount, (r() - 0.5) * amount * 0.4, (r() - 0.5) * amount]);
    }
    const [dx, dy, dz] = offsets.get(key);
    pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i) + dy, pos.getZ(i) + dz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// 島（土台）
export function island() {
  const g = new THREE.Group();
  const soil = mesh(jitter(new THREE.CylinderGeometry(6, 5.2, 1.4, 14, 1), 0.25, 1), mat('#8a6a4a'), 0, -0.7, 0);
  const rock = mesh(jitter(new THREE.CylinderGeometry(5.2, 2.5, 2.2, 12, 1), 0.4, 2), mat('#6f5f55'), 0, -2.5, 0);
  g.add(soil, rock);
  return g;
}

export function grass() {
  const g = new THREE.Group();
  g.add(mesh(jitter(new THREE.CylinderGeometry(5.85, 5.85, 0.12, 14, 1), 0.12, 3), mat('#7fae5a'), 0, 0.06, 0));
  // 小さな草むら
  const r = rng(4);
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2;
    const d = 2.5 + r() * 3;
    const tuft = mesh(new THREE.ConeGeometry(0.12, 0.35, 4), mat('#6a9a48'), Math.cos(a) * d, 0.28, Math.sin(a) * d);
    g.add(tuft);
  }
  return g;
}

export function steppingStones() {
  const g = new THREE.Group();
  const path = [
    [4.6, 2.2], [3.8, 1.7], [3.0, 1.4], [2.2, 1.5], [1.6, 2.2], [1.0, 3.0], [0.2, 3.6],
  ];
  path.forEach(([x, z], i) => {
    const s = mesh(jitter(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 7), 0.06, 10 + i), mat('#b9b2a7'), x, 0.13, z);
    s.rotation.y = i;
    g.add(s);
  });
  // 大きな景石
  g.add(mesh(jitter(new THREE.DodecahedronGeometry(0.6, 0), 0.15, 30), mat('#8f8a84'), -4.2, 0.35, -1.8));
  g.add(mesh(jitter(new THREE.DodecahedronGeometry(0.4, 0), 0.1, 31), mat('#9a948d'), -3.6, 0.25, -2.5));
  return g;
}

export const POND = { x: -1.4, z: 0.6, r: 2.2 };

export function pond() {
  const g = new THREE.Group();
  const edge = mesh(jitter(new THREE.CylinderGeometry(POND.r + 0.25, POND.r + 0.25, 0.16, 12), 0.18, 40), mat('#a59d92'), POND.x, 0.08, POND.z);
  const water = mesh(
    new THREE.CylinderGeometry(POND.r, POND.r, 0.05, 24),
    new THREE.MeshStandardMaterial({ color: '#4b8fb8', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 }),
    POND.x,
    0.17,
    POND.z,
  );
  water.castShadow = false;
  g.add(edge, water);
  // 蓮の葉
  const r = rng(41);
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * (POND.r - 0.6);
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 7), mat('#5f9a4a'), POND.x + Math.cos(a) * d, 0.21, POND.z + Math.sin(a) * d));
  }
  return g;
}

// 桜：growth（0〜1）で幹と枝が伸び、bloom（0〜1）で花が増える
export function sakura() {
  const g = new THREE.Group();
  g.position.set(2.6, 0, -2.2);
  const trunk = mesh(new THREE.CylinderGeometry(0.12, 0.22, 2.2, 6), mat('#6b4a36'), 0, 1.1, 0);
  g.add(trunk);
  const r = rng(50);
  const canopy = new THREE.Group();
  canopy.position.y = 2.2;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r();
    const d = i === 0 ? 0 : 0.7 + r() * 0.4;
    const blob = mesh(new THREE.IcosahedronGeometry(0.6 + r() * 0.35, 0), mat('#f2b8c8'), Math.cos(a) * d, r() * 0.5, Math.sin(a) * d);
    canopy.add(blob);
  }
  g.add(canopy);
  g.userData = { trunk, canopy };
  return g;
}

export function lantern() {
  const g = new THREE.Group();
  g.position.set(0.2, 0, -3.4);
  const stone = mat('#a39d94');
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.18, 6), stone, 0, 0.09, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.8, 6), stone, 0, 0.58, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.14, 6), stone, 0, 1.03, 0));
  const light = mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), mat('#f6e7b0', { emissive: '#000000' }), 0, 1.25, 0);
  g.add(light);
  g.add(mesh(new THREE.ConeGeometry(0.52, 0.32, 6), stone, 0, 1.56, 0));
  g.add(mesh(new THREE.SphereGeometry(0.08, 6, 4), stone, 0, 1.76, 0));
  g.userData = { light };
  return g;
}

export function koi() {
  const g = new THREE.Group();
  const colors = ['#f07a32', '#f4f1ea', '#e8503a'];
  colors.forEach((c, i) => {
    const fish = new THREE.Group();
    const body = mesh(new THREE.SphereGeometry(0.16, 6, 4), mat(c), 0, 0, 0);
    body.scale.set(1, 0.6, 2.2);
    const tail = mesh(new THREE.ConeGeometry(0.12, 0.25, 4), mat(c), 0, 0, -0.42);
    tail.rotation.x = -Math.PI / 2;
    fish.add(body, tail);
    fish.userData = { radius: 0.7 + i * 0.45, speed: 0.35 + i * 0.12, phase: i * 2.1 };
    g.add(fish);
  });
  return g;
}

export function bridge() {
  const g = new THREE.Group();
  g.position.set(POND.x, 0.1, POND.z);
  g.rotation.y = -0.5;
  const red = mat('#c8413a');
  const span = POND.r * 2 + 0.6;
  const steps = 9;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const x = (t - 0.5) * span;
    const y = Math.sin(t * Math.PI) * 0.7;
    const plank = mesh(new THREE.BoxGeometry(span / steps + 0.05, 0.08, 0.7), mat('#8a5a3a'), x, y + 0.12, 0);
    plank.rotation.z = Math.cos(t * Math.PI) * -0.55;
    g.add(plank);
    for (const side of [-0.36, 0.36]) {
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), red, x, y + 0.34, side));
    }
  }
  // 手すり
  for (const side of [-0.36, 0.36]) {
    for (let i = 0; i < steps - 1; i++) {
      const t0 = i / (steps - 1);
      const t1 = (i + 1) / (steps - 1);
      const x0 = (t0 - 0.5) * span;
      const x1 = (t1 - 0.5) * span;
      const y0 = Math.sin(t0 * Math.PI) * 0.7 + 0.55;
      const y1 = Math.sin(t1 * Math.PI) * 0.7 + 0.55;
      const len = Math.hypot(x1 - x0, y1 - y0);
      const rail = mesh(new THREE.BoxGeometry(len, 0.06, 0.06), red, (x0 + x1) / 2, (y0 + y1) / 2, side);
      rail.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      g.add(rail);
    }
  }
  return g;
}

export function bamboo() {
  const g = new THREE.Group();
  g.position.set(-3.8, 0, 2.6);
  const r = rng(60);
  for (let i = 0; i < 9; i++) {
    const h = 2.2 + r() * 1.6;
    const x = (r() - 0.5) * 1.6;
    const z = (r() - 0.5) * 1.6;
    const stalk = new THREE.Group();
    stalk.position.set(x, 0, z);
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      stalk.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, h / segs - 0.03, 6), mat(s % 2 ? '#7fae4f' : '#8bbb58'), 0, (s + 0.5) * (h / segs), 0));
    }
    const leaves = mesh(new THREE.ConeGeometry(0.35, 0.8, 5), mat('#5e9440'), 0, h + 0.2, 0);
    stalk.add(leaves);
    stalk.rotation.z = (r() - 0.5) * 0.12;
    g.add(stalk);
  }
  return g;
}

export function teahouse() {
  const g = new THREE.Group();
  g.position.set(3.2, 0, 2.6);
  g.rotation.y = -0.7;
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.25, 1.6), mat('#9a8f80'), 0, 0.12, 0));
  g.add(mesh(new THREE.BoxGeometry(1.6, 1.0, 1.3), mat('#efe6d2'), 0, 0.75, 0));
  // 柱
  for (const [x, z] of [[-0.8, -0.65], [0.8, -0.65], [-0.8, 0.65], [0.8, 0.65]]) {
    g.add(mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), mat('#5c4030'), x, 0.75, z));
  }
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.6, 0.02), mat('#5c4030'), 0, 0.6, 0.66));
  const roof = mesh(new THREE.ConeGeometry(1.55, 0.9, 4), mat('#4f5a4a'), 0, 1.7, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1, 1);
  g.add(roof);
  return g;
}

export function pagoda() {
  const g = new THREE.Group();
  g.position.set(-2.6, 0, -3.2);
  const wall = mat('#c8413a');
  const roofMat = mat('#3f4a46');
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.3, 1.6), mat('#a39d94'), 0, 0.15, 0));
  let y = 0.3;
  for (let i = 0; i < 5; i++) {
    const w = 1.1 - i * 0.13;
    const h = 0.55 - i * 0.03;
    g.add(mesh(new THREE.BoxGeometry(w, h, w), wall, 0, y + h / 2, 0));
    y += h;
    const roof = mesh(new THREE.ConeGeometry(w * 1.05, 0.32, 4, 1, true), roofMat, 0, y + 0.1, 0);
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    const eave = mesh(new THREE.BoxGeometry(w * 1.45, 0.06, w * 1.45), roofMat, 0, y, 0);
    g.add(eave);
    y += 0.12;
  }
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.9, 6), mat('#c9a14a', { metalness: 0.4 }), 0, y + 0.45, 0));
  return g;
}

// 舞う花びら（満開のとき）
export function petals() {
  const count = 60;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const r = rng(70);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = 2.6 + (r() - 0.5) * 5;
    positions[i * 3 + 1] = r() * 3.5;
    positions[i * 3 + 2] = -2.2 + (r() - 0.5) * 5;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#f7c6d4', size: 0.09 }));
  return points;
}

// 蛍（完成したとき）
export function fireflies() {
  const count = 30;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const r = rng(80);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 5;
    positions[i * 3] = Math.cos(a) * d;
    positions[i * 3 + 1] = 0.4 + r() * 1.6;
    positions[i * 3 + 2] = Math.sin(a) * d;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#fff3a0', size: 0.1, transparent: true, opacity: 0.9 }));
}

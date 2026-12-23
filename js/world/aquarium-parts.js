// 水族館の部品：大きな水槽と、その中の生きもの
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { rockGeometry } from './nature.js';

// 水槽の中の範囲（生きものはこの中を泳ぐ）
export const TANK = { w: 10, d: 5, h: 5.4 };
export const SWIM = { x: 4.2, yMin: 0.8, yMax: 4.7, z: 1.7 };

const glassMat = () =>
  new THREE.MeshStandardMaterial({ color: '#cfe8f2', transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.1, depthWrite: false });

export function tank() {
  const g = group();
  const { w, d, h } = TANK;
  // 台
  g.add(mesh(new THREE.BoxGeometry(w + 0.6, 1.4, d + 0.6), mat('#4a3a2e'), 0, -0.75, 0));
  g.add(mesh(new THREE.BoxGeometry(w + 0.8, 0.12, d + 0.8), mat('#3a2d24'), 0, -0.02, 0));
  // ガラス
  const glass = glassMat();
  for (const [x, z, sx, sz] of [[0, d / 2, w, 0.04], [0, -d / 2, w, 0.04], [w / 2, 0, 0.04, d], [-w / 2, 0, 0.04, d]]) {
    const pane = mesh(new THREE.BoxGeometry(sx, h, sz), glass, x, h / 2, z);
    pane.castShadow = false;
    g.add(pane);
  }
  // 枠
  const frame = mat('#2c3238', { metalness: 0.5, roughness: 0.4 });
  const corners = [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
  for (const [x, z] of corners) g.add(beam([x, 0, z], [x, h, z], 0.06, frame, 0.06, 4));
  for (const y of [0, h]) {
    g.add(beam([-w / 2, y, d / 2], [w / 2, y, d / 2], 0.06, frame, 0.06, 4), beam([-w / 2, y, -d / 2], [w / 2, y, -d / 2], 0.06, frame, 0.06, 4));
    g.add(beam([w / 2, y, -d / 2], [w / 2, y, d / 2], 0.06, frame, 0.06, 4), beam([-w / 2, y, -d / 2], [-w / 2, y, d / 2], 0.06, frame, 0.06, 4));
  }
  // 背景の板（奥を暗い青に）
  g.add(mesh(new THREE.PlaneGeometry(w, h), mat('#16344a'), 0, h / 2, -d / 2 - 0.03));
  return g;
}

export function water() {
  const g = group();
  const { w, d, h } = TANK;
  const vol = mesh(
    new THREE.BoxGeometry(w - 0.1, h - 0.4, d - 0.1),
    new THREE.MeshStandardMaterial({ color: '#2f8fb8', transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }),
    0,
    (h - 0.4) / 2,
    0,
  );
  vol.castShadow = false;
  // 砂：起伏のある床
  const sandGeo = new THREE.PlaneGeometry(w - 0.1, d - 0.1, 40, 20);
  const pos = sandGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, 0.18 + Math.sin(x * 0.9) * 0.08 + Math.cos(y * 1.7 + x * 0.3) * 0.06);
  }
  sandGeo.computeVertexNormals();
  const sand = mesh(sandGeo, mat('#e2cf9e'));
  sand.rotation.x = -Math.PI / 2;
  g.add(vol, sand);
  // 泡（エアストーンから上る）
  const bubbles = bubbleColumn(30, [3.6, 0.3, -1.6]);
  g.add(bubbles);
  g.userData = { bubbles };
  return g;
}

export function bubbleColumn(count, [x, y, z]) {
  const r = rng(count + x * 10);
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) positions.set([x + (r() - 0.5) * 0.3, y + r() * 4.6, z + (r() - 0.5) * 0.3], i * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#e6f6ff', size: 0.09, transparent: true, opacity: 0.8 }));
  pts.userData = { base: [x, y, z] };
  return pts;
}

// 水草：何本かずつの束。束ごとにゆらす
export function plants() {
  const g = group();
  const r = rng(20);
  const spots = [[-4, -1.6], [-3.2, -1.9], [-1.5, -2], [0.6, -1.9], [2.4, -1.8], [4, -1.2], [-4.2, 0.8], [3.9, 1.1]];
  spots.forEach(([x, z], i) => {
    const bunch = group(x, 0.2, z);
    const color = i % 2 ? '#3f9a4a' : '#5cb04a';
    const blades = [];
    for (let k = 0; k < 9; k++) {
      const h = 1.2 + r() * (i < 6 ? 2.4 : 1.2);
      blades.push({ position: [(r() - 0.5) * 0.5, h / 2, (r() - 0.5) * 0.4], rotation: [(r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3], scale: [1, h, 1] });
    }
    bunch.add(instanced(new THREE.ConeGeometry(0.07, 1, 4), mat(color), blades));
    bunch.userData = { phase: r() * 6 };
    g.add(bunch);
  });
  return g;
}

export function reef() {
  const g = group();
  const rock = mat('#6f6a66', { surface: 'rock' });
  for (const [x, z, s, seed] of [[-2.6, -1.2, 0.9, 1], [-1.8, -1.5, 0.6, 2], [1.6, -1.3, 0.8, 3], [2.4, -0.9, 0.5, 4], [-0.3, -1.7, 0.55, 5]]) {
    const m = mesh(rockGeometry(seed, 5), rock, x, s * 0.5, z);
    m.scale.set(s, s * 0.75, s);
    g.add(m);
  }
  // 枝サンゴ
  const r = rng(22);
  for (const [x, z, color] of [[-2.2, -0.6, '#f07a7a'], [1.2, -0.7, '#f0a040'], [2.9, -1.6, '#e070b0']]) {
    const coral = group(x, 0.25, z);
    const m = mat(color);
    for (let k = 0; k < 6; k++) {
      const a = r() * Math.PI * 2;
      const tip = [Math.cos(a) * 0.4, 0.5 + r() * 0.5, Math.sin(a) * 0.3];
      coral.add(beam([0, 0, 0], tip, 0.06, m, 0.035));
      coral.add(mesh(new THREE.SphereGeometry(0.05, 6, 4), m, ...tip));
    }
    g.add(coral);
  }
  // テーブルサンゴとノウサンゴ
  g.add(mesh(new THREE.CylinderGeometry(0.6, 0.15, 0.12, 14), mat('#c99a6a'), 0.3, 0.9, -1.1), beam([0.3, 0.2, -1.1], [0.3, 0.85, -1.1], 0.08, mat('#b08560')));
  g.add(mesh(new THREE.SphereGeometry(0.35, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d9c46a'), -0.9, 0.2, -0.6));
  return g;
}

// 魚の形（体・尾びれ・背びれ）
function fishBody(length, color, accent = color) {
  const fish = group();
  const body = mesh(new THREE.SphereGeometry(1, 12, 8), mat(color));
  body.scale.set(0.3 * length, 0.42 * length, 0.5 * length);
  const tail = mesh(new THREE.ConeGeometry(0.28 * length, 0.4 * length, 3), mat(accent), 0, 0, -0.6 * length);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(0.25, 1, 1);
  const fin = mesh(new THREE.ConeGeometry(0.1 * length, 0.3 * length, 3), mat(accent), 0, 0.35 * length, -0.05 * length);
  fin.scale.set(0.3, 1, 1);
  fish.add(body, tail, fin);
  fish.userData.tail = tail;
  return fish;
}

// 小魚の群れ（数は時間とともに増える）
export const SCHOOL_MAX = 70;
export function school() {
  const r = rng(30);
  const colors = ['#4fb8ff', '#3fa0f0', '#6cd0ff', '#ff6a5a'];
  const geo = new THREE.SphereGeometry(1, 8, 6);
  geo.scale(0.05, 0.07, 0.16);
  const fish = instanced(geo, mat('#ffffff', { roughness: 0.4 }), Array.from({ length: SCHOOL_MAX }, (_, i) => ({ color: colors[i % 7 === 0 ? 3 : i % 3] })));
  fish.frustumCulled = false; // 動き回るので、画面外判定で消えないように
  fish.userData.offsets = Array.from({ length: SCHOOL_MAX }, () => [(r() - 0.5) * 1.6, (r() - 0.5) * 0.9, (r() - 0.5) * 1.0, r() * 6]);
  return fish;
}

// イソギンチャクとクマノミ
export function clownfish() {
  const g = group(-3.3, 0.25, 0.5);
  const r = rng(40);
  const tentacles = [];
  for (let i = 0; i < 60; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.5;
    tentacles.push({ position: [Math.cos(a) * d, 0.3, Math.sin(a) * d], rotation: [(r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8], scale: [1, 0.8 + r() * 0.5, 1] });
  }
  const anemone = instanced(new THREE.CylinderGeometry(0.025, 0.04, 0.6, 5), mat('#c77ad6'), tentacles);
  g.add(mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.15, 14), mat('#9a5aa8'), 0, 0.05, 0), anemone);
  const fishes = [0, 1].map((i) => {
    const f = fishBody(0.5, '#ff7a1a', '#1a1a1a');
    for (const z of [0.08, -0.08]) {
      const band = mesh(new THREE.TorusGeometry(0.17, 0.025, 4, 12), mat('#ffffff'), 0, 0, z);
      band.scale.set(0.75, 1, 1);
      f.add(band);
    }
    f.userData.phase = i * Math.PI;
    g.add(f);
    return f;
  });
  g.userData = { anemone, fishes };
  return g;
}

// エイ：ひし形の平たい体と細い尾
export function ray() {
  const g = group();
  const body = mesh(new THREE.SphereGeometry(1, 16, 8), mat('#8a7f70'));
  body.scale.set(0.9, 0.12, 0.7);
  const tail = beam([0, 0, -0.6], [0, 0, -1.8], 0.04, mat('#6f665a'), 0.01);
  g.add(body, tail);
  g.userData.body = body;
  return g;
}

export function jelly() {
  const g = group();
  const r = rng(50);
  for (let i = 0; i < 4; i++) {
    const j = group(-2 + i * 1.4, 2.5 + r() * 1.5, (r() - 0.5) * 2);
    const bell = mesh(
      new THREE.SphereGeometry(0.32, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#f2d6ff', emissive: '#b98cff', emissiveIntensity: 0.4, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    );
    j.add(bell);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      j.add(beam([Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22], [Math.cos(a) * 0.15, -0.6 - r() * 0.4, Math.sin(a) * 0.15], 0.01, mat('#e9c8ff', { transparent: true, opacity: 0.7 }), 0.01, 4));
    }
    j.userData = { base: j.position.y, phase: r() * 6, bell };
    g.add(j);
  }
  return g;
}

export function turtle() {
  const g = group();
  const shell = mesh(new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#6b7a3c', { flatShading: true }));
  shell.scale.set(1, 0.6, 1.25);
  const belly = mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 14), mat('#d8c99a'));
  belly.scale.set(1, 1, 1.25);
  const head = mesh(new THREE.SphereGeometry(0.17, 10, 8), mat('#8b8f5a'), 0, 0.05, 0.75);
  const flippers = [[0.55, 0.3], [-0.55, 0.3], [0.4, -0.5], [-0.4, -0.5]].map(([x, z], i) => {
    const f = mesh(new THREE.BoxGeometry(i < 2 ? 0.55 : 0.3, 0.04, 0.18), mat('#8b8f5a'), x, 0, z);
    g.add(f);
    return f;
  });
  g.add(shell, belly, head);
  g.userData = { flippers };
  return g;
}

// 砂に半分うまった沈没船
export function wreck() {
  const g = group(1.9, 0.05, 0.6);
  g.rotation.set(0.15, -0.5, 0.35);
  const wood = mat('#5a4330', { flatShading: true });
  const hull = mesh(new THREE.CylinderGeometry(0.7, 0.45, 2.6, 8, 1, true, 0, Math.PI), wood);
  hull.rotation.set(0, 0, Math.PI / 2);
  hull.rotation.y = Math.PI / 2;
  g.add(hull);
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.06, 2.4), mat('#6b5038'), 0, 0.05, 0));
  g.add(beam([0, 0, 0.3], [0.15, 1.6, 0.4], 0.06, wood), beam([0, 0, -0.6], [-0.1, 0.9, -0.7], 0.05, wood));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.3, 0.3), mat('#7a5a3a'), 0.6, 0.15, 1.3));
  return g;
}

export function manta() {
  const g = group();
  const m = mat('#2f3c4a');
  const body = mesh(new THREE.SphereGeometry(1, 16, 8), m);
  body.scale.set(0.5, 0.12, 0.6);
  const wings = [1, -1].map((side) => {
    const w = mesh(new THREE.ConeGeometry(0.6, 1.4, 3), m, side * 0.8, 0, -0.05);
    w.rotation.z = side * -Math.PI / 2;
    w.scale.set(1, 1, 0.15);
    g.add(w);
    return w;
  });
  g.add(body, beam([0, 0, -0.5], [0, 0, -1.6], 0.03, m, 0.01));
  g.userData = { wings };
  return g;
}

export function whaleShark() {
  const g = group();
  const skin = mat('#3d5468');
  const body = mesh(new THREE.SphereGeometry(1, 20, 12), skin);
  body.scale.set(0.42, 0.42, 1.7);
  const tail = mesh(new THREE.ConeGeometry(0.4, 0.9, 3), skin, 0, 0.1, -1.9);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(0.15, 1, 1.6);
  const dorsal = mesh(new THREE.ConeGeometry(0.2, 0.5, 3), skin, 0, 0.5, -0.2);
  dorsal.scale.set(0.25, 1, 1);
  const pecs = [1, -1].map((s) => {
    const f = mesh(new THREE.BoxGeometry(0.7, 0.04, 0.3), skin, s * 0.55, -0.15, 0.4);
    f.rotation.z = s * 0.3;
    return f;
  });
  const r = rng(60);
  const spots = [];
  for (let i = 0; i < 50; i++) {
    const a = (r() - 0.5) * Math.PI * 0.9;
    const t = (r() - 0.5) * 2.6;
    const radius = 0.42 * Math.sqrt(Math.max(0.05, 1 - (t / 1.7) ** 2));
    spots.push({ position: [Math.sin(a) * radius, Math.cos(a) * radius, t], scale: 0.035 });
  }
  g.add(body, tail, dorsal, ...pecs, instanced(new THREE.SphereGeometry(1, 6, 4), mat('#e8eef2'), spots));
  g.userData = { tail };
  return g;
}

// 差しこむ光の筋と、たくさんの泡（完成）
export function lightRays() {
  const g = group();
  const m = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#dff4ff', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const [x, tilt] of [[-3, 0.15], [-0.8, 0.1], [1.6, 0.18], [3.4, 0.12]]) {
    const cone = mesh(new THREE.ConeGeometry(0.9, TANK.h, 12, 1, true), m, x, TANK.h / 2, -0.3);
    cone.rotation.z = tilt;
    cone.castShadow = false;
    g.add(cone);
  }
  g.add(bubbleColumn(40, [-3.6, 0.3, -1.4]), bubbleColumn(40, [0.4, 0.3, -1.8]));
  return g;
}

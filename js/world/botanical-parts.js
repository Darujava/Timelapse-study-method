// 植物園の部品：花壇・花・噴水・アーチ・温室・ヤシ・サボテン・蝶・街灯
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { clumpGeometry, grass, landform, leafMat, roundOutline } from './nature.js';

// 花壇の位置（x, z, 幅, 奥行き）
export const BEDS = {
  front: [[-2.8, 2.6, 2.4, 2.0], [2.8, 2.6, 2.4, 2.0]],
  side: [[-4.0, -0.9, 1.4, 2.4], [4.0, -0.9, 1.4, 2.4]],
};
export const HOUSE = { x: 0, z: -3.5, w: 4.2, d: 2.4, h: 2.0 };

export function ground() {
  const outline = roundOutline(4);
  const g = landform({ outline, seed: 4 });
  // 小道・花壇・温室のところには草を生やさない
  const beds = [...BEDS.front, ...BEDS.side, [HOUSE.x, HOUSE.z, HOUSE.w + 0.3, HOUSE.d + 0.3], [0, 0, 11, 1], [0, 2.9, 1, 5.7], [0, -1.7, 1, 1.3]];
  g.add(grass(outline, { count: 2600, height: 0.1, avoid: (x, z) => Math.hypot(x, z) < 1.98 || beds.some(([bx, bz, w, d]) => Math.abs(x - bx) < w / 2 + 0.06 && Math.abs(z - bz) < d / 2 + 0.06) }));
  // 小道（十字と、噴水のまわりの輪）
  const path = mat('#c6b999', { surface: 'sand' });
  g.add(mesh(new THREE.BoxGeometry(11, 0.04, 0.9), path, 0, 0.11, 0));
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.04, 5.6), path, 0, 0.11, 2.9));
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.04, 1.2), path, 0, 0.11, -1.7));
  const ring = mesh(new THREE.RingGeometry(1.2, 1.9, 40), path, 0, 0.12, 0);
  ring.rotation.x = -Math.PI / 2;
  g.add(ring);
  return g;
}

function bed([x, z, w, d]) {
  const b = group(x, 0, z);
  b.add(mesh(new THREE.BoxGeometry(w, 0.3, d), mat('#a9a196'), 0, 0.15, 0));
  b.add(mesh(new THREE.BoxGeometry(w - 0.16, 0.06, d - 0.16), mat('#5a3e2b'), 0, 0.31, 0));
  return b;
}

export function beds() {
  return group(0, 0, 0, ...[...BEDS.front, ...BEDS.side].map(bed));
}

// 花壇の中に等間隔に並べる位置
function bedSpots(list, cols, rows, jitterAmount, seed) {
  const r = rng(seed);
  const spots = [];
  for (const [x, z, w, d] of list) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        spots.push([x - w / 2 + ((i + 0.5) * w) / cols + (r() - 0.5) * jitterAmount, z - d / 2 + ((j + 0.5) * d) / rows + (r() - 0.5) * jitterAmount]);
      }
    }
  }
  return spots;
}

export function sprouts() {
  const front = bedSpots(BEDS.front, 6, 5, 0.1, 3).map(([x, z]) => ({ position: [x, 0.42, z], scale: 1 }));
  const side = bedSpots(BEDS.side, 3, 6, 0.1, 4).map(([x, z]) => ({ position: [x, 0.42, z], scale: 1 }));
  const geo = new THREE.SphereGeometry(0.07, 6, 4);
  geo.scale(1, 1.6, 1);
  const g = group();
  const a = instanced(geo, mat('#7cc25a'), front);
  const b = instanced(geo, mat('#7cc25a'), side);
  g.add(a, b);
  g.userData = { front: a, side: b };
  return g;
}

// チューリップ：茎の長さは成長に合わせて変える（stems.scale.y）
export function tulips() {
  const spots = bedSpots(BEDS.front, 6, 5, 0.12, 5);
  const colors = ['#e8413c', '#f2c12e', '#f07ab0', '#ffffff', '#b55ae0', '#ff8a3c'];
  const g = group(0, 0.34, 0);
  const stems = group();
  stems.add(instanced(new THREE.CylinderGeometry(0.015, 0.02, 0.5, 5), mat('#4f9a3a'), spots.map(([x, z]) => ({ position: [x, 0.25, z] }))));
  stems.add(instanced(new THREE.ConeGeometry(0.06, 0.3, 4), mat('#5aa844'), spots.map(([x, z], i) => ({ position: [x + 0.03, 0.12, z], rotation: [0, i, 0.4] }))));
  const flowerGeo = new THREE.CylinderGeometry(0.08, 0.05, 0.14, 6, 1, true);
  const heads = instanced(flowerGeo, mat('#ffffff', { side: THREE.DoubleSide }), spots.map(([x, z], i) => ({ position: [x, 0.55, z], color: colors[(i * 7) % colors.length] })));
  g.add(stems, heads);
  g.userData = { stems, heads, spots };
  return g;
}

// ひまわり：背が伸びて、花が大きくなる
export function sunflowers() {
  const spots = bedSpots(BEDS.side, 2, 4, 0.15, 6);
  const g = group(0, 0.34, 0);
  const plants = spots.map(([x, z], i) => {
    const s = group(x, 0, z);
    s.add(beam([0, 0, 0], [0, 1, 0], 0.035, mat('#5c8f34'), 0.03));
    for (const y of [0.3, 0.6]) {
      const leaf = mesh(new THREE.SphereGeometry(0.12, 8, 4), mat('#5c9a38'), 0.1, y, 0);
      leaf.scale.set(1.4, 0.2, 0.8);
      leaf.rotation.y = i + y * 5;
      s.add(leaf);
    }
    const head = group(0, 1, 0.04);
    const disc = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 14), mat('#5a3a1e'));
    disc.rotation.x = Math.PI / 2 - 0.3;
    const petals = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), mat('#f6c21f'), 0, 0, -0.01);
    petals.rotation.x = Math.PI / 2 - 0.3;
    head.add(petals, disc);
    s.add(head);
    s.userData = { head };
    return s;
  });
  g.add(...plants);
  g.userData = { plants };
  return g;
}

export function fountain() {
  const g = group();
  const stone = mat('#cfc8bc');
  g.add(mesh(new THREE.CylinderGeometry(1.15, 1.2, 0.35, 32), stone, 0, 0.18, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.05, 32), mat('#4a9cc8', { roughness: 0.1 }), 0, 0.342, 0));
  const rim = mesh(new THREE.TorusGeometry(1.1, 0.07, 8, 40), stone, 0, 0.36, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.9, 12), stone, 0, 0.7, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.45, 0.2, 0.12, 20), stone, 0, 1.15, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 10), stone, 0, 1.4, 0));
  // 水しぶき（放物線を描いて落ちる）
  const count = 70;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const spray = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#d8f0ff', size: 0.06, transparent: true, opacity: 0.85 }));
  g.add(spray);
  g.userData = { spray, seeds: Array.from({ length: count }, (_, i) => [((i * 2.399) % (Math.PI * 2)), (i * 0.618) % 1]) };
  return g;
}

// バラのアーチ
export function roseArch() {
  const g = group(0, 0, 4.6);
  const green = mat('#3f7a34');
  for (const x of [-0.75, 0.75]) g.add(beam([x, 0, 0], [x, 1.4, 0], 0.05, mat('#e8e4dc')));
  const arch = mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 24, Math.PI), mat('#e8e4dc'), 0, 1.4, 0);
  g.add(arch);
  const r = rng(80);
  const leaves = [];
  const roses = [];
  for (let i = 0; i < 70; i++) {
    const t = r();
    let x;
    let y;
    if (t < 0.3) [x, y] = [-0.75, t / 0.3 * 1.4];
    else if (t < 0.6) [x, y] = [0.75, ((t - 0.3) / 0.3) * 1.4];
    else {
      const a = ((t - 0.6) / 0.4) * Math.PI;
      [x, y] = [Math.cos(a) * 0.75, 1.4 + Math.sin(a) * 0.75];
    }
    leaves.push({ position: [x + (r() - 0.5) * 0.15, y, (r() - 0.5) * 0.2], scale: 0.09 + r() * 0.05 });
    if (i % 2) roses.push({ position: [x + (r() - 0.5) * 0.18, y + (r() - 0.5) * 0.1, (r() - 0.5) * 0.24], scale: 0.06, color: r() > 0.5 ? '#e0304a' : '#f07a9a' });
  }
  g.add(instanced(clumpGeometry('leaf', 26), leafMat('leaf'), leaves.map((l) => ({ ...l, scale: l.scale * 1.35, color: '#4f7f38' }))));
  g.add(instanced(clumpGeometry('blossom', 24), leafMat('blossom'), roses.map((q) => ({ ...q, scale: 0.075 }))));
  return g;
}

// 温室の骨組み（白い鉄骨と切妻屋根）
export function greenhouseFrame() {
  const g = group(HOUSE.x, 0, HOUSE.z);
  const { w, d, h } = HOUSE;
  const white = mat('#f2f2ee', { metalness: 0.3, roughness: 0.5 });
  g.add(mesh(new THREE.BoxGeometry(w + 0.3, 0.2, d + 0.3), mat('#b9b1a6'), 0, 0.1, 0));
  const ridge = h + 1.0;
  for (let i = 0; i <= 6; i++) {
    const x = -w / 2 + (w * i) / 6;
    for (const z of [-d / 2, d / 2]) g.add(beam([x, 0.2, z], [x, h, z], 0.04, white, 0.04, 4));
    g.add(beam([x, h, -d / 2], [x, ridge, 0], 0.035, white, 0.035, 4), beam([x, h, d / 2], [x, ridge, 0], 0.035, white, 0.035, 4));
  }
  for (const z of [-d / 2, d / 2]) {
    g.add(beam([-w / 2, h, z], [w / 2, h, z], 0.04, white, 0.04, 4), beam([-w / 2, 1.0, z], [w / 2, 1.0, z], 0.03, white, 0.03, 4));
  }
  for (const x of [-w / 2, w / 2]) {
    for (let k = 0; k <= 4; k++) {
      const z = -d / 2 + (d * k) / 4;
      g.add(beam([x, 0.2, z], [x, h + (ridge - h) * (1 - Math.abs(z) / (d / 2)), z], 0.03, white, 0.03, 4));
    }
  }
  g.add(beam([-w / 2, ridge, 0], [w / 2, ridge, 0], 0.045, white, 0.045, 4));
  // 入口（手前の中央）
  g.add(mesh(new THREE.BoxGeometry(0.8, 1.5, 0.05), mat('#dfe9e4', { transparent: true, opacity: 0.4 }), 0, 0.95, d / 2 + 0.02));
  return g;
}

export function greenhouseGlass() {
  const g = group(HOUSE.x, 0, HOUSE.z);
  const { w, d, h } = HOUSE;
  const glass = new THREE.MeshStandardMaterial({ color: '#d6f0ec', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const ridge = h + 1.0;
  const pane = (geometry, x, y, z) => {
    const m = mesh(geometry, glass, x, y, z);
    m.castShadow = false;
    return m;
  };
  g.add(pane(new THREE.PlaneGeometry(w, h - 0.2), 0, (h + 0.2) / 2, d / 2), pane(new THREE.PlaneGeometry(w, h - 0.2), 0, (h + 0.2) / 2, -d / 2));
  const slope = Math.hypot(d / 2, ridge - h);
  for (const side of [1, -1]) {
    const roof = pane(new THREE.PlaneGeometry(w, slope), 0, (h + ridge) / 2, (side * d) / 4);
    roof.rotation.x = side * -(Math.PI / 2 - Math.atan2(ridge - h, d / 2));
    g.add(roof);
    // 妻面（台形＋三角）
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0.2), new THREE.Vector2(d / 2, 0.2), new THREE.Vector2(d / 2, h), new THREE.Vector2(0, ridge), new THREE.Vector2(-d / 2, h)]);
    const gable = pane(new THREE.ShapeGeometry(shape), (side * w) / 2, 0, 0);
    gable.rotation.y = Math.PI / 2;
    g.add(gable);
  }
  return g;
}

function palm(x, z, h, seed) {
  const p = group(x, 0.2, z);
  const r = rng(seed);
  const bend = [(r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.3];
  let prev = [0, 0, 0];
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const next = [bend[0] * t * t * h, t * h, bend[2] * t * t * h];
    p.add(beam(prev, next, 0.11 - i * 0.008, mat(i % 2 ? '#8a6e4e' : '#7a6044'), 0.1 - i * 0.008));
    prev = next;
  }
  const leaves = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    leaves.push({ position: [prev[0] + Math.cos(a) * 0.45, prev[1] - 0.12, prev[2] + Math.sin(a) * 0.45], rotation: [Math.sin(a) * 1.1, -a, -Math.cos(a) * 1.1 - 0.1], scale: [0.5, 1, 1] });
  }
  p.add(instanced(new THREE.ConeGeometry(0.18, 1.0, 4), mat('#3f8a3a'), leaves));
  return p;
}

export function palms() {
  return group(HOUSE.x, 0, HOUSE.z, palm(-1.2, -0.3, 2.2, 1), palm(0.2, 0.3, 2.6, 2), palm(1.4, -0.4, 1.9, 3));
}

export function cacti() {
  const g = group(HOUSE.x, 0.2, HOUSE.z);
  const green = mat('#5f8f4a');
  // 柱サボテン
  const saguaro = group(-0.4, 0, 0.7);
  saguaro.add(mesh(new THREE.CapsuleGeometry(0.13, 0.9, 4, 10), green, 0, 0.6, 0));
  saguaro.add(mesh(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), green, 0.2, 0.7, 0), mesh(new THREE.CapsuleGeometry(0.08, 0.25, 4, 8), green, -0.2, 0.55, 0));
  g.add(saguaro);
  // 鉢植えのたる型サボテンと多肉植物
  const pots = [];
  const tops = [];
  const r = rng(90);
  for (let i = 0; i < 7; i++) {
    const x = -1.8 + i * 0.6;
    const z = 0.95;
    pots.push({ position: [x, 0.1, z] });
    tops.push({ position: [x, 0.3, z], scale: [0.14, 0.11 + r() * 0.06, 0.14], color: i % 2 ? '#6f9a52' : '#8fb070' });
  }
  g.add(instanced(new THREE.CylinderGeometry(0.15, 0.11, 0.2, 10), mat('#b8643a'), pots));
  g.add(instanced(new THREE.SphereGeometry(1, 10, 8), mat('#ffffff'), tops));
  return g;
}

export function butterflies() {
  const g = group();
  const colors = ['#f2a33a', '#5ab0f0', '#f0f0f0', '#f06aa0', '#f7d23a', '#9a6af0'];
  for (let i = 0; i < 8; i++) {
    const b = group();
    const wingGeo = new THREE.CircleGeometry(0.1, 8);
    const m = mat(colors[i % colors.length], { side: THREE.DoubleSide });
    const left = mesh(wingGeo, m, -0.08, 0, 0);
    const right = mesh(wingGeo, m, 0.08, 0, 0);
    b.add(left, right, mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 4), mat('#333333'), 0, 0, 0));
    b.children[2].rotation.x = Math.PI / 2;
    b.userData = { left, right, phase: i * 1.7, radius: 1.5 + (i % 4) * 0.9 };
    g.add(b);
  }
  return g;
}

// 街灯（完成するとともる）
export function lamps() {
  const g = group();
  const heads = [];
  for (const [x, z] of [[-3.2, 0.7], [3.2, 0.7], [-0.8, 4.3], [0.8, -2.0]]) {
    g.add(beam([x, 0, z], [x, 1.5, z], 0.04, mat('#2c2f33')));
    const head = mesh(new THREE.SphereGeometry(0.13, 12, 8), mat('#fff6d8', { emissive: '#ffd27a', emissiveIntensity: 1.2 }), x, 1.6, z);
    heads.push(head);
    g.add(head, mesh(new THREE.ConeGeometry(0.16, 0.12, 8), mat('#2c2f33'), x, 1.75, z));
  }
  return g;
}

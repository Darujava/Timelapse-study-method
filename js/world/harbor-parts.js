// 港町の部品：入り江・石畳・岸壁・家並み・舟・市場・灯台・時計塔・カモメ・客船
// 島の南側（+z）が海に面した港。舟は島の外の海（y ≒ -1.2）に浮かべる
import { THREE, mat, mesh, group, rng, beam, instanced, house } from './kit.js';
import { grass, landform, rockGeometry, roundOutline } from './nature.js';

export const SEA_Y = -1.15;
// 夜に明かりをともす窓（完成でともす）。島ごとに別の材質にする
export function makeWindowMat() {
  return new THREE.MeshStandardMaterial({ color: '#3a4a5a', emissive: '#000000', roughness: 0.4 });
}

const WALLS = ['#f2e6cf', '#e9c9a3', '#cfe0e8', '#f4d6d0', '#e8e0b8', '#d9e8cf'];
const ROOFS = ['#b8503a', '#c9693a', '#3f6a8a', '#8a4a3a', '#5a7a5a'];

export function island() {
  const outline = roundOutline(6);
  const sand = new THREE.Color('#cdb98c');
  // 南東の砂浜（草地との境目はなだらかに混ざる）
  const beach = (x, z) => {
    const a = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2);
    const edge = Math.min(a - Math.PI * 0.15, Math.PI * 0.85 - a);
    return Math.max(0, Math.min(1, edge * 2.2 + 0.1)) * Math.max(0, Math.min(1, (Math.hypot(x, z) - 2.6) / 0.9));
  };
  const g = landform({
    outline,
    seed: 6,
    tint: (c, x, z) => c.lerp(sand, beach(x, z)),
    // 岸壁・桟橋・舟の前には岩を置かない
    avoidRocks: (x, z) => z > 4.2 && x < 3.4,
  });
  g.add(grass(outline, { count: 2400, height: 0.11, avoid: (x, z) => beach(x, z) > 0.25 || z > 4.6 || Math.abs(x - 0.1) < 0.5 }));
  return g;
}

export function road() {
  const g = group();
  const stones = [];
  const r = rng(3);
  // 港から坂の上へ続く道
  const path = [[0, 4.6], [0.2, 3.6], [0.1, 2.6], [-0.3, 1.6], [-0.4, 0.6], [-0.2, -0.4], [0.3, -1.4], [0.6, -2.4]];
  path.forEach(([x, z], i) => {
    if (i === path.length - 1) return;
    const [nx, nz] = path[i + 1];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      stones.push({ position: [x + (nx - x) * t + (r() - 0.5) * 0.6, 0.12, z + (nz - z) * t + (r() - 0.5) * 0.2], rotation: [0, r() * 3, 0], scale: [0.16, 0.05, 0.13], color: r() > 0.5 ? '#bdb3a4' : '#a9a093' });
    }
  });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), mat('#ffffff'), stones));
  return g;
}

// 岸壁と、海へのびる桟橋
export function quay() {
  const g = group();
  const stone = mat('#8b857b', { surface: 'stone' });
  g.add(mesh(new THREE.BoxGeometry(6.4, 1.4, 0.7), stone, 0, -0.55, 5.4));
  const planks = [];
  for (let i = 0; i < 16; i++) planks.push({ position: [1.6, 0.02, 5.9 + i * 0.22] });
  g.add(instanced(new THREE.BoxGeometry(1.1, 0.06, 0.2), mat('#7a5f43', { surface: 'wood' }), planks));
  for (let i = 0; i < 5; i++) {
    for (const x of [1.1, 2.1]) g.add(beam([x, SEA_Y - 0.4, 5.9 + i * 0.85], [x, 0.05, 5.9 + i * 0.85], 0.06, mat('#4f3c2b', { surface: 'bark' })));
  }
  // 係留柱とロープの束
  for (const x of [-2.2, -0.6, 2.6]) g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.25, 8), mat('#3a3a3a'), x, 0.25, 5.3));
  return g;
}

function row(list, seed, windowMat) {
  const r = rng(seed);
  return group(
    0,
    0,
    0,
    ...list.map(([x, z, rot, s = 1], i) =>
      house({ x, z, rotation: rot, w: 1.1 * s, d: 0.95 * s, h: (0.85 + r() * 0.5) * s, wall: WALLS[(i + seed) % WALLS.length], roof: ROOFS[(i * 2 + seed) % ROOFS.length], windowMat }),
    ),
  );
}

export function houses(windowMat) {
  return row([[-2.6, 3.6, 0.15], [-1.3, 3.9, 0], [1.4, 3.3, -0.1], [2.7, 3.0, -0.25], [-3.6, 2.6, 0.5]], 1, windowMat);
}

export function uptown(windowMat) {
  return row([[-2.2, 0.8, 0.3, 0.9], [-1.4, -0.6, 0.1, 0.9], [1.5, 0.6, -0.3, 0.9], [2.4, -0.4, -0.5, 0.85], [-3.2, -0.6, 0.6, 0.85], [1.0, -1.8, -0.2, 0.85]], 4, windowMat);
}

function rowboat(color) {
  const b = group();
  const hull = mesh(new THREE.BoxGeometry(0.45, 0.22, 1.0), mat(color), 0, 0, 0);
  const bow = mesh(new THREE.ConeGeometry(0.23, 0.4, 4), mat(color), 0, 0, 0.68);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.5);
  b.add(hull, bow, mesh(new THREE.BoxGeometry(0.4, 0.04, 0.12), mat('#8a6a48'), 0, 0.12, 0), mesh(new THREE.BoxGeometry(0.36, 0.02, 0.9), mat('#d9c9a8'), 0, 0.108, 0));
  // オール
  b.add(beam([-0.2, 0.12, 0], [-0.7, -0.05, 0.25], 0.015, mat('#8a6a48')), beam([0.2, 0.12, 0], [0.7, -0.05, 0.25], 0.015, mat('#8a6a48')));
  return b;
}

export function boats() {
  const g = group();
  [[-1.4, 6.8, 0.4, '#2f6f9f'], [0.3, 7.6, -0.3, '#c94a3a']].forEach(([x, z, rot, c]) => {
    const b = rowboat(c);
    b.position.set(x, SEA_Y + 0.2, z);
    b.rotation.y = rot;
    g.add(b);
  });
  return g;
}

// 屋台：色とりどりの日よけ
export function market() {
  const g = group();
  const colors = [['#d9534f', '#ffffff'], ['#3f7fbf', '#ffffff'], ['#e0a030', '#ffffff']];
  colors.forEach(([a], i) => {
    const s = group(-2.4 + i * 1.1, 0, 4.6);
    s.add(mesh(new THREE.BoxGeometry(0.8, 0.45, 0.5), mat('#8a6a48'), 0, 0.23, 0));
    for (const [x, z] of [[-0.38, -0.23], [0.38, -0.23], [-0.38, 0.23], [0.38, 0.23]]) s.add(beam([x, 0, z], [x, 0.95, z], 0.025, mat('#6b4a32')));
    const awning = mesh(new THREE.BoxGeometry(0.95, 0.05, 0.7), mat(a), 0, 0.98, 0.05);
    awning.rotation.x = 0.2;
    s.add(awning);
    // 並んだ魚や果物
    s.add(instanced(new THREE.SphereGeometry(0.06, 6, 4), mat('#ffffff'), Array.from({ length: 6 }, (_, k) => ({ position: [-0.25 + (k % 3) * 0.25, 0.5, -0.1 + Math.floor(k / 3) * 0.2], color: ['#e8a040', '#d0403a', '#a0c050'][(k + i) % 3] }))));
    g.add(s);
  });
  return g;
}

export function lighthouse() {
  const g = group(4.6, 0, 3.4);
  // 灯台の立つ岩場（上は平ら）
  const base = mesh(rockGeometry(9, 7), mat('#776f64', { surface: 'rock' }), 0, -0.35, 0);
  base.scale.set(1.25, 0.95, 1.2);
  g.add(base);
  const h = 2.8;
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5;
    const r0 = 0.45 - t0 * 0.15;
    g.add(mesh(new THREE.CylinderGeometry(r0 - 0.03, r0, h / 5, 16), mat(i % 2 ? '#c8413a' : '#f4f1ea'), 0, 0.5 + (i + 0.5) * (h / 5), 0));
  }
  const top = 0.5 + h;
  g.add(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 16), mat('#2f3238'), 0, top + 0.03, 0));
  const lamp = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.35, 12), new THREE.MeshStandardMaterial({ color: '#fff2c0', emissive: '#000000', transparent: true, opacity: 0.9 }), 0, top + 0.24, 0);
  g.add(lamp, mesh(new THREE.ConeGeometry(0.32, 0.35, 12), mat('#c8413a'), 0, top + 0.58, 0));
  // 回る光（完成でともす）
  const beamMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#fff3c8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamCone = mesh(new THREE.ConeGeometry(0.9, 6, 12, 1, true), beamMat, 0, 0, 3);
  beamCone.rotation.x = -Math.PI / 2;
  beamCone.castShadow = false;
  const rotor = group(0, top + 0.24, 0, beamCone);
  g.add(rotor);
  g.userData = { lamp, rotor, beamMat };
  return g;
}

// 時計塔のある教会
export function church() {
  const g = group(0.2, 0, -3.3);
  g.add(mesh(new THREE.BoxGeometry(1.6, 1.1, 1.0), mat('#efe6d4'), 0, 0.55, 0));
  const roofGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.6, 0), new THREE.Vector2(0.6, 0), new THREE.Vector2(0, 0.6)]), { depth: 1.7, bevelEnabled: false });
  roofGeo.translate(0, 0, -0.85);
  roofGeo.rotateY(Math.PI / 2);
  g.add(mesh(roofGeo, mat('#5a6a7a', { flatShading: true }), 0, 1.1, 0));
  const tower = group(0.95, 0, 0);
  tower.add(mesh(new THREE.BoxGeometry(0.6, 2.4, 0.6), mat('#e6dcc6'), 0, 1.2, 0));
  const clock = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), mat('#ffffff'), 0, 1.9, 0.31);
  clock.rotation.x = Math.PI / 2;
  const hand = mesh(new THREE.BoxGeometry(0.02, 0.15, 0.01), mat('#222222'), 0, 1.95, 0.33);
  tower.add(clock, hand, mesh(new THREE.ConeGeometry(0.48, 0.9, 4), mat('#5a6a7a', { flatShading: true }), 0, 2.85, 0));
  tower.children.at(-1).rotation.y = Math.PI / 4;
  g.add(tower);
  g.userData = { hand };
  return g;
}

function boatWithCabin(length, hullColor) {
  const b = group();
  const hull = mesh(new THREE.BoxGeometry(0.7, 0.35, length), mat(hullColor), 0, 0, 0);
  const bow = mesh(new THREE.ConeGeometry(0.35, 0.6, 4), mat(hullColor), 0, 0, length / 2 + 0.25);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.5);
  b.add(hull, bow, mesh(new THREE.BoxGeometry(0.6, 0.05, length), mat('#d9c9a8'), 0, 0.2, 0));
  return b;
}

export function fishing() {
  const b = boatWithCabin(1.8, '#2f5f8f');
  b.add(mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), mat('#f2f0ea'), 0, 0.45, -0.3));
  b.add(beam([0, 0.2, 0.4], [0, 1.6, 0.4], 0.03, mat('#6b4a32')), beam([0, 1.4, 0.4], [0, 0.4, 1.1], 0.015, mat('#333333')));
  b.position.set(3.0, SEA_Y + 0.18, 7.2);
  b.rotation.y = -0.4;
  return b;
}

export function gulls() {
  const g = group();
  for (let i = 0; i < 6; i++) {
    const bird = group();
    const wingMat = mat('#f6f6f2', { side: THREE.DoubleSide });
    const left = mesh(new THREE.PlaneGeometry(0.35, 0.1), wingMat, -0.17, 0, 0);
    const right = mesh(new THREE.PlaneGeometry(0.35, 0.1), wingMat, 0.17, 0, 0);
    left.rotation.x = right.rotation.x = -Math.PI / 2;
    bird.add(left, right, mesh(new THREE.SphereGeometry(0.05, 6, 4), mat('#ffffff')));
    bird.userData = { left, right, phase: i * 1.1, radius: 3 + (i % 3) * 1.4 };
    g.add(bird);
  }
  return g;
}

export function yacht() {
  const b = boatWithCabin(1.4, '#f4f4f0');
  b.add(beam([0, 0.2, 0], [0, 2.4, 0], 0.03, mat('#cccccc')));
  const sail = mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 2.0), new THREE.Vector2(0.9, 0)])), mat('#ffffff', { side: THREE.DoubleSide }), 0.02, 0.35, 0);
  sail.rotation.y = -Math.PI / 2;
  b.add(sail);
  b.position.set(-4.4, SEA_Y + 0.15, 6.6);
  b.rotation.y = 0.8;
  return b;
}

// 客船：白い船体、2つの甲板、煙突
export function ferry(windowMat) {
  const g = group(-0.5, SEA_Y + 0.25, 10.2);
  g.rotation.y = 0.15;
  const hull = mesh(new THREE.BoxGeometry(1.3, 0.6, 4.2), mat('#2a3a5a'), 0, 0, 0);
  g.add(hull, mesh(new THREE.BoxGeometry(1.3, 0.2, 4.2), mat('#f4f4f0'), 0, 0.4, 0));
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.45, 2.8), mat('#f4f4f0'), 0, 0.72, -0.3), mesh(new THREE.BoxGeometry(0.9, 0.35, 1.6), mat('#f4f4f0'), 0, 1.12, -0.5));
  const windows = [];
  for (let i = 0; i < 10; i++) for (const x of [-0.56, 0.56]) windows.push({ position: [x, 0.72, -1.5 + i * 0.26] });
  g.add(instanced(new THREE.BoxGeometry(0.02, 0.12, 0.14), windowMat, windows));
  g.add(mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.6, 12), mat('#c8413a'), 0, 1.55, -0.6));
  const bow = mesh(new THREE.ConeGeometry(0.65, 0.9, 4), mat('#2a3a5a'), 0, 0, 2.5);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.55);
  g.add(bow);
  return g;
}

// 街灯（完成でともる）
export function lamps() {
  const g = group();
  for (const [x, z] of [[-0.9, 4.4], [0.9, 2.2], [-0.9, 0.2], [1.1, -1.6]]) {
    g.add(beam([x, 0, z], [x, 1.2, z], 0.035, mat('#2c2f33')));
    g.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#fff6d8', { emissive: '#ffcf70', emissiveIntensity: 1.3 }), x, 1.28, z));
  }
  return g;
}

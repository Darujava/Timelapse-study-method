// 港町の部品：入り江・石畳・岸壁・家並み・舟・市場・灯台・時計塔・カモメ・客船
// 島の南側（+z）が海に面した港。舟は島の外の海（y ≒ -1.2）に浮かべる
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { grass, landform, rockGeometry, roundOutline } from './nature.js';
import { box } from './monument-kit.js';
import { gableRoof, streetLamp, townHouse } from './town-kit.js';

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
  // 丸みのある石を、道なりにすき間なく敷く
  const path = [[0, 4.9], [0.2, 3.6], [0.1, 2.6], [-0.3, 1.6], [-0.4, 0.6], [-0.2, -0.4], [0.3, -1.4], [0.6, -2.4]];
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const rows = 100;
  for (let i = 0; i < rows; i++) {
    const p = curve.getPointAt(i / (rows - 1));
    const t = curve.getTangentAt(i / (rows - 1));
    const turn = Math.atan2(t.x, t.z);
    for (let k = -4; k <= 4; k++) {
      const off = (k + (i % 2) * 0.5 - 0.25) * 0.078;
      if (Math.abs(k) === 4 && r() < 0.45) continue;
      stones.push({ position: [p.x + t.z * off + (r() - 0.5) * 0.012, 0.106 + r() * 0.006, p.z - t.x * off + (r() - 0.5) * 0.012], rotation: [(r() - 0.5) * 0.12, turn + (r() - 0.5) * 0.25, (r() - 0.5) * 0.12], scale: [0.043 + r() * 0.005, 0.017, 0.041 + r() * 0.006], color: ['#9d9486', '#8b8378', '#7a7369', '#a8a091'][Math.floor(r() * 4)] });
    }
  }
  g.add(instanced(new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), mat('#ffffff', { surface: 'stone' }), stones));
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
      townHouse({ x, z, seed: seed * 10 + i, rotation: rot, w: 1.1 * s, d: 0.95 * s, h: (0.85 + r() * 0.5) * s, wall: WALLS[(i + seed) % WALLS.length], roof: ROOFS[(i * 2 + seed) % ROOFS.length], windowMat }),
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
  const [plaster, trim, slate] = [mat('#efe6d4', { surface: 'sand' }), mat('#b3a892', { surface: 'stone' }), '#5a6a7a'];
  const glass = mat('#33424f', { roughness: 0.25 });
  g.add(mesh(new THREE.BoxGeometry(1.6, 1.1, 1.0), plaster, 0, 0.55, 0), box(1.65, 0.14, 1.05, trim, 0, 0, 0));
  const roof = gableRoof(1.6, 1.0, 0.6, slate, { wall: plaster, seed: 5 });
  roof.position.y = 1.1;
  g.add(roof);
  // とがった窓と、あいだの控え壁
  const lancet = (w, h) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w / 2, h * 0.62);
    shape.quadraticCurveTo(w / 2, h * 0.86, 0, h);
    shape.quadraticCurveTo(-w / 2, h * 0.86, -w / 2, h * 0.62);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 6 });
  };
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = -0.62 + i * 0.31;
    const turn = s > 0 ? 0 : Math.PI;
    for (const [geo, material, out, y] of [[lancet(0.17, 0.6), trim, 0.492, 0.3], [lancet(0.125, 0.53), glass, 0.5, 0.33]]) {
      const m = mesh(geo, material, x, y, s * out);
      m.rotation.y = turn;
      g.add(m);
    }
    g.add(box(0.012, 0.44, 0.012, trim, x, 0.33, s * 0.522));
    if (i < 3) g.add(box(0.07, 0.72, 0.12, trim, x + 0.155, 0, s * 0.55), box(0.06, 0.2, 0.07, trim, x + 0.155, 0.72, s * 0.53));
  }
  const tower = group(0.95, 0, 0);
  tower.add(mesh(new THREE.BoxGeometry(0.6, 2.4, 0.6), plaster, 0, 1.2, 0), box(0.67, 0.16, 0.67, trim, 0, 0, 0));
  for (const y of [1.05, 1.58, 2.18]) tower.add(box(0.66, 0.045, 0.66, trim, 0, y, 0));
  for (let i = 0; i < 26; i++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [a, b] = i % 2 ? [0.12, 0.08] : [0.08, 0.12];
    tower.add(box(a, 0.075, b, trim, sx * (0.31 - a / 2), 0.17 + i * 0.085, sz * (0.31 - b / 2)));
  }
  // 時計：縁・目盛り・針
  const clock = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 32), mat('#fbf8ef'), 0, 1.9, 0.31);
  clock.rotation.x = Math.PI / 2;
  const hand = mesh(new THREE.BoxGeometry(0.02, 0.15, 0.01), mat('#222222'), 0, 1.95, 0.335);
  tower.add(clock, hand, mesh(new THREE.TorusGeometry(0.205, 0.018, 8, 32), mat('#c9a04a', { metalness: 0.7, roughness: 0.35 }), 0, 1.9, 0.322));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const mark = box(i % 3 ? 0.008 : 0.014, 0.03, 0.006, mat('#222222'), Math.sin(a) * 0.168, 1.9 + Math.cos(a) * 0.168 - 0.015, 0.326);
    mark.rotation.z = -a;
    tower.add(mark);
  }
  // 鐘のある窓（よろい板）
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const louver = group(Math.sin(a) * 0.302, 1.68, Math.cos(a) * 0.302, mesh(lancet(0.24, 0.42), mat('#4a3f35')));
    louver.rotation.y = a;
    for (let i = 0; i < 6; i++) louver.add(box(0.21, 0.014, 0.03, trim, 0, 0.04 + i * 0.046, 0.025));
    tower.add(louver);
  }
  // 石板ぶきの尖塔：段ごとに少し重ねる
  const spire = mat(slate, { surface: 'stone' });
  for (let i = 0; i < 15; i++) {
    const [r0, r1] = [0.49 * (1 - i / 15), 0.49 * (1 - (i + 1) / 15)];
    const ring = mesh(new THREE.CylinderGeometry(r1 + 0.004, r0 + 0.014, 0.064, 4), spire, 0, 2.4 + 0.03 + i * 0.062, 0);
    ring.rotation.y = Math.PI / 4;
    tower.add(ring);
  }
  const gold = mat('#c9a04a', { metalness: 0.7, roughness: 0.35 });
  tower.add(mesh(new THREE.SphereGeometry(0.03, 12, 8), gold, 0, 3.34, 0), box(0.012, 0.2, 0.012, gold, 0, 3.36, 0), box(0.09, 0.012, 0.012, gold, 0, 3.47, 0));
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
  const glow = mat('#fff6d8', { emissive: '#ffcf70', emissiveIntensity: 1.3 });
  return group(0, 0, 0, ...[[-0.9, 4.4], [0.9, 2.2], [-0.9, 0.2], [1.1, -1.6]].map(([x, z]) => streetLamp(x, z, glow)));
}

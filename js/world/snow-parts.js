// 雪山とロッジの部品：雪原・針葉樹・雪だるま・ロッジ・煙・凍った湖・雪山・リフト・そり・オーロラ・雪
import { THREE, mat, mesh, group, rng, beam, instanced, house } from './kit.js';
import { clumpGeometry, ground, landform, leafMat, peak, roundOutline } from './nature.js';

const SNOW = '#f4f7fb';

const OUTLINE = roundOutline(7);

export function makeWindowMat() {
  return new THREE.MeshStandardMaterial({ color: '#3a4a5a', emissive: '#000000', roughness: 0.4 });
}

export function island() {
  return landform({ outline: OUTLINE, seed: 7, top: '#6f6a5c', top2: '#575246', surface: 'soil', soil: '#5a4c40', rock: '#6f6b68', moss: '#dfe6ee', y: 0.05 });
}

export function snow() {
  const g = group();
  g.add(ground(OUTLINE, { color: SNOW, color2: '#dde6f0', surface: 'snow', y: 0.2, seed: 8, hang: 0.24 }));
  const r = rng(2);
  const drifts = [];
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const d = 2 + r() * 3.6;
    drifts.push({ position: [Math.cos(a) * d, 0.18, Math.sin(a) * d], scale: [0.4 + r() * 0.6, 0.15 + r() * 0.12, 0.4 + r() * 0.6] });
  }
  g.add(instanced(new THREE.SphereGeometry(1, 24, 14), mat(SNOW, { roughness: 0.95, surface: 'snow' }), drifts));
  return g;
}

// 雪をかぶった針葉樹：枝を輪に並べて段にし、上を向いた枝先に雪をのせる
export function pines() {
  const r = rng(5);
  const spots = [[-4.2, -1.4], [-3.6, -2.6], [-4.6, 0.2], [3.9, -2.4], [4.4, -1.0], [-1.4, -4.3], [2.6, -3.8], [-4.0, 2.2], [4.6, 1.6]];
  const g = group();
  const needles = [];
  const snow = [];
  const greens = ['#2f5140', '#38604a', '#28463a'];
  spots.forEach(([x, z]) => {
    const s = 0.8 + r() * 0.6;
    const height = 1.75 * s;
    g.add(beam([x, 0.1, z], [x, 0.2 + height * 0.92, z], 0.07 * s, mat('#4e3f33', { surface: 'bark' }), 0.015, 8));
    const tiers = 9;
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1);
      const y = 0.2 + height * (0.17 + t * 0.83);
      const reach = 0.72 * s * (1 - t) ** 0.85 + 0.05;
      const arms = Math.max(1, Math.round(9 * (1 - t) + 2));
      for (let i = 0; i < arms; i++) {
        const a = (i / arms) * Math.PI * 2 + k * 0.7 + r() * 0.3;
        for (const f of k === tiers - 1 ? [0] : [0.4, 0.85]) {
          const d = reach * f * (0.9 + r() * 0.2);
          const size = (0.15 + (1 - t) * 0.12) * s;
          const position = [x + Math.cos(a) * d, y - f * reach * 0.32, z + Math.sin(a) * d];
          needles.push({ position, rotation: [(r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4], scale: [size, size * 0.72, size], color: greens[Math.floor(r() * 3)] });
          if (r() < 0.75) snow.push({ position: [position[0], position[1] + size * 0.42, position[2]], rotation: [(r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5], scale: [size * 0.72, size * 0.26, size * 0.72] });
        }
      }
    }
  });
  g.add(instanced(clumpGeometry('needle', 60), leafMat('needle'), needles));
  g.add(instanced(new THREE.IcosahedronGeometry(1, 1), mat(SNOW, { roughness: 0.95, surface: 'snow' }), snow));
  return g;
}

export function path() {
  const g = group();
  const steps = [];
  for (let i = 0; i < 14; i++) steps.push({ position: [0.4 + Math.sin(i * 0.5) * 0.3, 0.2, 5.2 - i * 0.42], scale: [0.6, 1, 0.3] });
  g.add(instanced(new THREE.BoxGeometry(1, 0.03, 1), mat('#d9dde4'), steps));
  // 木の柵
  for (let i = 0; i < 8; i++) {
    const z = 4.8 - i * 0.6;
    for (const x of [-0.5, 1.4]) g.add(beam([x, 0.15, z], [x, 0.7, z], 0.04, mat('#6b4e36')));
  }
  for (const x of [-0.5, 1.4]) g.add(beam([x, 0.6, 4.8], [x, 0.6, 0.6], 0.03, mat('#7a5a3e')));
  return g;
}

export function snowman() {
  const g = group(2.2, 0.2, 2.2);
  g.add(mesh(new THREE.SphereGeometry(0.42, 16, 12), mat(SNOW), 0, 0.38, 0));
  g.add(mesh(new THREE.SphereGeometry(0.3, 16, 12), mat(SNOW), 0, 0.98, 0));
  const nose = mesh(new THREE.ConeGeometry(0.05, 0.22, 8), mat('#f08a30'), 0, 1.0, 0.34);
  nose.rotation.x = Math.PI / 2;
  g.add(nose, mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.08, 16), mat('#c8413a'), 0, 0.72, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.28, 12), mat('#2b2b2b'), 0, 1.36, 0), mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16), mat('#2b2b2b'), 0, 1.23, 0));
  for (const x of [-0.1, 0.1]) g.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), mat('#222222'), x, 1.08, 0.27));
  g.add(beam([0.28, 0.95, 0], [0.7, 1.25, 0], 0.02, mat('#5a4636')), beam([-0.28, 0.95, 0], [-0.7, 1.2, 0], 0.02, mat('#5a4636')));
  return g;
}

// 丸太のロッジ：丸太を積んだ壁、雪の積もった屋根、煙突
export function lodge(windowMat) {
  const g = group(-0.6, 0.2, -0.6);
  g.rotation.y = 0.25;
  const w = 2.4;
  const d = 1.8;
  const log = mat('#75502f', { surface: 'wood' });
  for (let i = 0; i < 7; i++) {
    const y = 0.12 + i * 0.17;
    for (const z of [-d / 2, d / 2]) {
      const l = mesh(new THREE.CylinderGeometry(0.09, 0.09, w + 0.2, 8), log, 0, y, z);
      l.rotation.z = Math.PI / 2;
      g.add(l);
    }
    for (const x of [-w / 2, w / 2]) {
      const l = mesh(new THREE.CylinderGeometry(0.09, 0.09, d + 0.2, 8), log, x, y + 0.08, 0);
      l.rotation.x = Math.PI / 2;
      g.add(l);
    }
  }
  g.add(mesh(new THREE.BoxGeometry(w - 0.1, 1.15, d - 0.1), mat('#6b4a30'), 0, 0.62, 0));
  const roofH = 0.9;
  const roofGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2 - 0.35, 0), new THREE.Vector2(d / 2 + 0.35, 0), new THREE.Vector2(0, roofH)]), { depth: w + 0.5, bevelEnabled: false });
  roofGeo.translate(0, 0, -(w + 0.5) / 2);
  roofGeo.rotateY(Math.PI / 2);
  g.add(mesh(roofGeo, mat('#4a3a32', { flatShading: true }), 0, 1.25, 0));
  const snowGeo = roofGeo.clone();
  const snowRoof = mesh(snowGeo, mat(SNOW, { flatShading: true, surface: 'snow' }), 0, 1.33, 0);
  snowRoof.scale.set(0.98, 0.9, 0.96);
  g.add(snowRoof);
  for (const x of [-0.6, 0.6]) g.add(mesh(new THREE.BoxGeometry(0.35, 0.35, 0.03), windowMat, x, 0.7, d / 2 + 0.06));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.75, 0.03), mat('#4a3020'), 0, 0.5, d / 2 + 0.06));
  const chimney = mesh(new THREE.BoxGeometry(0.3, 0.9, 0.3), mat('#7a7068', { surface: 'stone' }), 0.7, 1.8, -0.3);
  g.add(chimney);
  g.userData = { chimneyTop: new THREE.Vector3(0.7, 2.3, -0.3) };
  return g;
}

function particles(count, color, size, place, opacity = 0.8) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) positions.set(place(i), i * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false }));
}

// 暖炉の煙（煙突から上る）
export function smoke(lodgeGroup) {
  const top = lodgeGroup.userData.chimneyTop.clone().applyEuler(lodgeGroup.rotation).add(lodgeGroup.position);
  const r = rng(8);
  const pts = particles(26, '#d8dce2', 0.22, () => [top.x, top.y + r() * 2, top.z], 0.55);
  pts.userData = { base: top, seeds: Array.from({ length: 26 }, () => r()) };
  return pts;
}

export function lake() {
  const g = group(2.4, 0.2, -1.6);
  const ice = mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.05, 32), mat('#bfe0f0', { roughness: 0.15, metalness: 0.1 }), 0, 0.02, 0);
  ice.scale.z = 0.75;
  g.add(ice);
  // スケートの跡
  const ring = mesh(new THREE.TorusGeometry(0.8, 0.01, 4, 40), mat('#ffffff'), 0, 0.06, 0);
  ring.rotation.x = Math.PI / 2;
  ring.scale.y = 0.7;
  g.add(ring);
  // 滑っている人
  const skater = group();
  skater.add(mesh(new THREE.CapsuleGeometry(0.07, 0.22, 4, 8), mat('#d9534f'), 0, 0.25, 0), mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#f2d4b8'), 0, 0.46, 0));
  g.add(skater);
  g.userData = { skater };
  return g;
}

// 後ろにそびえる雪山（島の縁から立ち上がる）
export function mountain() {
  const g = group(-1.8, 0, -4.2);
  const main = peak({ radius: 3.5, height: 5.3, seed: 21 });
  const side = peak({ radius: 2.3, height: 3.1, seed: 23, snowFrom: 0.5 });
  side.position.set(2.6, 0, 0.6);
  g.add(main, side);
  return g;
}

// スキーリフト：鉄塔とケーブル、動く椅子
export const LIFT = { from: new THREE.Vector3(3.6, 0.2, 3.0), to: new THREE.Vector3(0.4, 4.4, -3.6) };
export function lift() {
  const g = group();
  const steel = mat('#5a6068', { metalness: 0.5, roughness: 0.4 });
  for (let i = 0; i <= 3; i++) {
    const p = LIFT.from.clone().lerp(LIFT.to, i / 3);
    g.add(beam([p.x, i === 3 ? p.y - 0.4 : 0.2, p.z], [p.x, p.y + 1.2, p.z], 0.06, steel));
    g.add(mesh(new THREE.BoxGeometry(0.8, 0.06, 0.08), steel, p.x, p.y + 1.2, p.z));
  }
  const a = LIFT.from.clone().setY(LIFT.from.y + 1.2);
  const b = LIFT.to.clone().setY(LIFT.to.y + 1.2);
  for (const off of [-0.35, 0.35]) g.add(beam([a.x + off, a.y, a.z], [b.x + off, b.y, b.z], 0.012, mat('#2b2b2b')));
  const chairs = [];
  for (let i = 0; i < 6; i++) {
    const c = group();
    c.add(beam([0, 0, 0], [0, -0.5, 0], 0.012, mat('#2b2b2b')), mesh(new THREE.BoxGeometry(0.3, 0.05, 0.22), mat('#c8413a'), 0, -0.52, 0));
    c.userData = { offset: i / 6, side: i % 2 ? 0.35 : -0.35 };
    chairs.push(c);
    g.add(c);
  }
  g.userData = { chairs, a, b };
  return g;
}

// そりで滑る人
export function sled() {
  const g = group();
  const s = group();
  s.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.6), mat('#c8413a'), 0, 0.08, 0));
  for (const x of [-0.13, 0.13]) s.add(mesh(new THREE.BoxGeometry(0.03, 0.03, 0.66), mat('#3a3a3a'), x, 0.03, 0));
  s.add(mesh(new THREE.CapsuleGeometry(0.08, 0.18, 4, 8), mat('#3f7fbf'), 0, 0.3, -0.05), mesh(new THREE.SphereGeometry(0.08, 8, 6), mat('#f2d4b8'), 0, 0.5, -0.05));
  g.add(s);
  g.userData = { s };
  return g;
}

export function cabins(windowMat) {
  return group(
    0,
    0.2,
    0,
    house({ x: -3.2, z: 1.2, rotation: 0.6, w: 1.0, d: 0.9, h: 0.75, wall: '#8a5a36', roof: '#f4f7fb', windowMat, chimney: true }),
    house({ x: 3.4, z: 0.6, rotation: -0.7, w: 0.9, d: 0.8, h: 0.7, wall: '#7a4e30', roof: '#f4f7fb', windowMat }),
    house({ x: -2.2, z: 3.4, rotation: 0.2, w: 0.9, d: 0.8, h: 0.7, wall: '#946240', roof: '#f4f7fb', windowMat }),
  );
}

// オーロラ：波打つ光の帯（加算合成で光らせる）
export function aurora() {
  const g = group(0, 6.2, -5);
  g.scale.setScalar(0.75);
  const colors = ['#5cf2a8', '#7ab8ff', '#c08aff'];
  const ribbons = colors.map((color, i) => {
    const geo = new THREE.PlaneGeometry(14, 2.4, 40, 1);
    const m = mesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false, color, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, i * 0.7, -i * 0.8);
    m.castShadow = false;
    m.userData = { base: Float32Array.from(geo.attributes.position.array), phase: i * 1.7 };
    g.add(m);
    return m;
  });
  g.userData = { ribbons };
  return g;
}

// 舞う雪（完成）と、窓辺の灯り
export function snowfall() {
  const r = rng(30);
  const flakes = particles(160, '#ffffff', 0.07, () => [(r() - 0.5) * 12, r() * 7, (r() - 0.5) * 12], 0.9);
  const g = group(0, 0, 0, flakes);
  for (const [x, z] of [[0.9, 2.6], [-1.6, 1.8], [1.0, 0.6]]) {
    g.add(beam([x, 0.2, z], [x, 1.0, z], 0.03, mat('#2c2f33')), mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#fff3d0', { emissive: '#ffc870', emissiveIntensity: 1.3 }), x, 1.08, z));
  }
  g.userData = { flakes };
  return g;
}

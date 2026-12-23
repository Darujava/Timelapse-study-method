// 星空の天文台の部品：丘・石段・望遠鏡・ベンチ・建物・ドーム・大望遠鏡・電波望遠鏡・プラネタリウム・惑星の模型・流れ星・星座
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { grass, knoll, landform, roundOutline } from './nature.js';

export const HILL_TOP = 1.4;

export function island() {
  const outline = roundOutline(8);
  const g = landform({ outline, seed: 8 });
  // 丘の裾より外の平らな所に草を生やす
  g.add(grass(outline, { count: 1800, avoid: (x, z) => Math.hypot(x + 0.6, z + 0.8) < 4.5 }));
  return g;
}

export function hill() {
  const g = group();
  const mound = knoll({ top: 2.5, bottom: 4.6, height: HILL_TOP });
  mound.position.set(-0.6, 0.05, -0.8);
  g.add(mound);
  const r = rng(4);
  const flowers = [];
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const d = 4.2 + r() * 1.5;
    flowers.push({ position: [Math.cos(a) * d, 0.15, Math.sin(a) * d], scale: 0.05, color: ['#f2e45c', '#ffffff', '#b8a0f0'][i % 3] });
  }
  g.add(instanced(new THREE.IcosahedronGeometry(1, 0), mat('#ffffff'), flowers));
  return g;
}

export function path() {
  const g = group();
  const steps = [];
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    steps.push({ position: [2.4 - t * 2.2, 0.12 + t * HILL_TOP, 3.6 - t * 2.4], rotation: [0, -0.7, 0], scale: [0.9, 0.12, 0.32] });
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), mat('#9b9488', { surface: 'stone' }), steps));
  return g;
}

function tripodScope(scale = 1) {
  const g = group();
  const leg = mat('#3a3a40');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    g.add(beam([Math.cos(a) * 0.3 * scale, 0, Math.sin(a) * 0.3 * scale], [0, 0.7 * scale, 0], 0.02 * scale, leg));
  }
  const tube = mesh(new THREE.CylinderGeometry(0.07 * scale, 0.09 * scale, 0.8 * scale, 12), mat('#e8e8ec', { metalness: 0.3, roughness: 0.4 }), 0, 0.8 * scale, 0);
  tube.rotation.z = -0.8;
  g.add(tube);
  return g;
}

export function scope() {
  const g = tripodScope();
  g.position.set(2.6, 0.1, 1.6);
  return g;
}

export function benches() {
  const g = group();
  for (const [x, z, rot] of [[3.4, 2.4, -0.6], [-3.6, 2.6, 0.7]]) {
    const b = group(x, 0.1, z);
    b.rotation.y = rot;
    b.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.3), mat('#8a6a48'), 0, 0.35, 0), mesh(new THREE.BoxGeometry(0.9, 0.3, 0.05), mat('#8a6a48'), 0, 0.55, -0.13));
    for (const lx of [-0.38, 0.38]) b.add(mesh(new THREE.BoxGeometry(0.05, 0.35, 0.28), mat('#3a3a40'), lx, 0.17, 0));
    g.add(b);
  }
  for (const [x, z] of [[1.6, 3.4], [0.8, 2.2], [-1.6, 4.2]]) {
    g.add(beam([x, 0.1, z], [x, 0.7, z], 0.03, mat('#2c2f33')), mesh(new THREE.SphereGeometry(0.08, 10, 8), mat('#fff3d0', { emissive: '#ffc870', emissiveIntensity: 1.1 }), x, 0.76, z));
  }
  return g;
}

export const DOME_AT = new THREE.Vector3(-0.8, HILL_TOP + 0.05, -1.0);

export function building() {
  const g = group(DOME_AT.x, DOME_AT.y, DOME_AT.z);
  g.add(mesh(new THREE.CylinderGeometry(1.35, 1.45, 1.4, 32), mat('#ece8e0'), 0, 0.7, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 32), mat('#b8b2a8'), 0, 1.44, 0));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.8, 0.05), mat('#4a5a6a'), 0, 0.4, 1.42));
  const windows = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    windows.push({ position: [Math.cos(a) * 1.38, 0.95, Math.sin(a) * 1.38], rotation: [0, -a + Math.PI / 2, 0] });
  }
  g.add(instanced(new THREE.BoxGeometry(0.22, 0.3, 0.03), mat('#2f3e52', { emissive: '#3a5a8a', emissiveIntensity: 0.5 }), windows));
  return g;
}

// ドーム：観測用の切れ込みがあり、ゆっくり回る
export function dome() {
  const g = group(DOME_AT.x, DOME_AT.y + 1.5, DOME_AT.z);
  const rotor = group();
  const shell = mesh(new THREE.SphereGeometry(1.4, 32, 16, 0.25, Math.PI * 2 - 0.5, 0, Math.PI / 2), mat('#d8dde4', { metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }));
  shell.rotation.y = Math.PI / 2;
  rotor.add(shell);
  g.add(rotor);
  g.userData = { rotor };
  return g;
}

export function telescope() {
  const g = group(DOME_AT.x, DOME_AT.y + 1.5, DOME_AT.z);
  const pivot = group();
  pivot.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 12), mat('#4a4a52'), 0, 0.25, 0));
  const tube = mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.2, 20), mat('#f2f2f4', { metalness: 0.4, roughness: 0.35 }), 0, 0, 0);
  const arm = group(0, 0.55, 0, tube);
  tube.position.y = 0.6;
  arm.rotation.x = 0.75;
  pivot.add(arm);
  g.add(pivot);
  g.userData = { pivot };
  return g;
}

// 電波望遠鏡：パラボラが首を振る
export function dish() {
  const g = group(3.2, 0.1, -2.6);
  g.add(mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.2, 12), mat('#d8d8dc'), 0, 0.6, 0));
  const head = group(0, 1.25, 0);
  const bowl = mesh(new THREE.SphereGeometry(1.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2), mat('#f0f0f2', { side: THREE.DoubleSide, metalness: 0.2 }));
  bowl.rotation.x = Math.PI;
  bowl.position.y = 0.95;
  const tilt = group(0, 0, 0, bowl, beam([0, 0.25, 0], [0, 0.95, 0], 0.03, mat('#9a9aa0')));
  tilt.rotation.x = -0.9;
  head.add(tilt);
  g.add(head);
  g.userData = { head };
  return g;
}

export function planetarium() {
  const g = group(-3.4, 0.1, 1.4);
  g.add(mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.6, 24), mat('#efe4d0'), 0, 0.3, 0));
  g.add(mesh(new THREE.SphereGeometry(0.92, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#3f4f8a', { metalness: 0.2 }), 0, 0.6, 0));
  const dots = [];
  const r = rng(40);
  for (let i = 0; i < 30; i++) {
    const a = r() * Math.PI * 2;
    const e = r() * 1.2;
    dots.push({ position: [Math.cos(a) * Math.cos(e) * 0.93, 0.6 + Math.sin(e) * 0.93, Math.sin(a) * Math.cos(e) * 0.93], scale: 0.025 });
  }
  g.add(instanced(new THREE.SphereGeometry(1, 4, 3), mat('#fff6c0', { emissive: '#fff0a0', emissiveIntensity: 1 }), dots));
  return g;
}

// 惑星の模型：太陽のまわりを惑星が回る（空中に浮かべる）
export function orrery() {
  const g = group(3.0, 3.4, 2.4);
  g.scale.setScalar(0.75);
  g.add(mesh(new THREE.SphereGeometry(0.32, 20, 14), mat('#ffd060', { emissive: '#ffb030', emissiveIntensity: 1.2 })));
  const planets = [
    [0.7, 0.07, '#b0a090', 1.6],
    [1.0, 0.1, '#e0c080', 1.1],
    [1.35, 0.11, '#4a8ad0', 0.8],
    [1.7, 0.09, '#d06040', 0.6],
    [2.2, 0.2, '#d8b080', 0.35],
  ].map(([radius, size, color, speed], i) => {
    const orbit = mesh(new THREE.TorusGeometry(radius, 0.006, 4, 64), mat('#c8c8d8', { transparent: true, opacity: 0.5 }));
    orbit.rotation.x = Math.PI / 2;
    const planet = mesh(new THREE.SphereGeometry(size, 14, 10), mat(color));
    if (i === 4) {
      const ringM = mesh(new THREE.TorusGeometry(size * 1.6, size * 0.15, 4, 32), mat('#e8d0a0'));
      ringM.rotation.x = Math.PI / 2.4;
      planet.add(ringM);
    }
    planet.userData = { radius, speed, phase: i * 1.3 };
    g.add(orbit, planet);
    return planet;
  });
  g.userData = { planets };
  return g;
}

// 流れ星：光の筋が空を横切る
export function meteors() {
  const g = group();
  const m = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const streak = mesh(new THREE.CylinderGeometry(0.02, 0.0, 1.6, 6), m.clone());
    streak.castShadow = false;
    streak.rotation.z = Math.PI / 2.6;
    streak.userData = { phase: i * 0.27 };
    g.add(streak);
  }
  return g;
}

// 星座：島の上空に光る星と、それをつなぐ線（完成）
export function constellations() {
  const g = group(0, 9, 0);
  const shapes = [
    [[-4, 0, -2], [-3, 0.6, -2.4], [-2, 0.4, -2.2], [-1.2, 0.9, -2.6], [-0.4, 0.5, -2.2], [0.2, 1.4, -2.8], [-0.4, 1.8, -3.2]],
    [[1.4, 0.2, -1.2], [2.2, 0.8, -1.4], [3.2, 0.4, -1.6], [2.6, -0.3, -1.0], [1.4, 0.2, -1.2]],
  ];
  const starMat = mat('#fffbe0', { emissive: '#fff4b0', emissiveIntensity: 1.5 });
  const lineMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#bcd4ff', transparent: true, opacity: 0.45 });
  for (const s of shapes) {
    s.forEach((p, i) => {
      g.add(mesh(new THREE.OctahedronGeometry(0.09, 0), starMat, ...p));
      if (i) g.add(beam(s[i - 1], p, 0.012, lineMat, 0.012, 4));
    });
  }
  return g;
}

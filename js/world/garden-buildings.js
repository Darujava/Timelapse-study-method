// 日本庭園の部品（木・灯籠・竹林・茶室・五重塔・花びら・蛍）
import { THREE, mat, mesh, group, rng, jitter, beam, instanced } from './kit.js';

// 枝分かれする幹を作り、枝先の位置を返す
function branches(g, start, dir, len, radius, depth, r, tips, barkMat) {
  const end = [start[0] + dir[0] * len, start[1] + dir[1] * len, start[2] + dir[2] * len];
  g.add(beam(start, end, radius, barkMat, radius * 0.7));
  if (depth === 0) {
    tips.push(end);
    return;
  }
  const count = depth > 2 ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const spread = 0.55 + r() * 0.35;
    const nd = new THREE.Vector3(dir[0] + Math.cos(a) * spread, dir[1] * 0.75 + 0.15, dir[2] + Math.sin(a) * spread).normalize();
    branches(g, end, nd.toArray(), len * (0.68 + r() * 0.12), radius * 0.68, depth - 1, r, tips, barkMat);
  }
}

// 桜：幹は時間とともに大きく、花は満開に近づくほど増える
export function sakura() {
  const g = group(2.3, 0, -2.4);
  const tree = group();
  const tips = [];
  const bark = mat('#5e3f2e');
  branches(tree, [0, 0, 0], [0.05, 1, 0], 1.3, 0.2, 4, rng(50), tips, bark);
  // 花のかたまり（枝先のまわりに散らす）
  const r = rng(51);
  const blossoms = [];
  const colors = ['#f7c4d2', '#f2b0c4', '#fbd6e0', '#eea3ba'];
  tips.forEach((tip) => {
    for (let i = 0; i < 5; i++) {
      blossoms.push({
        position: [tip[0] + (r() - 0.5) * 0.7, tip[1] + (r() - 0.3) * 0.5, tip[2] + (r() - 0.5) * 0.7],
        scale: 0.2 + r() * 0.16,
        color: colors[Math.floor(r() * colors.length)],
      });
    }
  });
  const flowers = instanced(new THREE.IcosahedronGeometry(1, 1), mat('#ffffff', { roughness: 0.9 }), blossoms);
  tree.add(flowers);
  g.add(tree);
  g.userData = { tree, flowers, total: blossoms.length };
  return g;
}

// 松：曲がった幹に、雲のように刈り込んだ葉の段
export function pine() {
  const g = group(-4.2, 0, -0.6);
  const bark = mat('#5a4636');
  const trunk = [[0, 0, 0], [0.25, 0.8, 0.1], [-0.1, 1.5, 0.2], [0.35, 2.2, 0]];
  for (let i = 0; i < trunk.length - 1; i++) g.add(beam(trunk[i], trunk[i + 1], 0.16 - i * 0.03, bark, 0.13 - i * 0.03));
  const pads = [[0.35, 2.35, 0, 0.8], [-0.5, 1.7, 0.3, 0.6], [0.8, 1.4, -0.2, 0.55], [-0.2, 1.05, -0.5, 0.45]];
  const leaf = mat('#3f6b3a');
  pads.forEach(([x, y, z, s], i) => {
    g.add(beam(trunk[Math.min(2, i)], [x, y - 0.05, z], 0.05, bark));
    const pad = mesh(jitter(new THREE.SphereGeometry(s, 14, 8), s * 0.15, 90 + i), leaf, x, y, z);
    pad.scale.y = 0.38;
    g.add(pad);
  });
  return g;
}

// 春日灯籠
export function lantern() {
  const g = group(0.9, 0, -0.9);
  const stone = mat('#a7a199');
  g.add(mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.16, 6), stone, 0, 0.08, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.1, 6), stone, 0, 0.21, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.75, 12), stone, 0, 0.63, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.12, 6), stone, 0, 1.06, 0));
  // 火袋：6本の柱と、中の明かり
  const fire = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 6), mat('#2b2622', { emissive: '#000000' }), 0, 1.27, 0);
  g.add(fire);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), stone, Math.cos(a) * 0.2, 1.27, Math.sin(a) * 0.2));
  }
  // 笠と蕨手（反り上がった角）
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.5, 0.2, 6), stone, 0, 1.52, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tip = mesh(new THREE.ConeGeometry(0.05, 0.14, 5), stone, Math.cos(a) * 0.48, 1.47, Math.sin(a) * 0.48);
    tip.rotation.z = Math.cos(a) * -0.8;
    tip.rotation.x = Math.sin(a) * 0.8;
    g.add(tip);
  }
  g.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), stone, 0, 1.68, 0));
  g.add(mesh(new THREE.ConeGeometry(0.07, 0.14, 8), stone, 0, 1.8, 0));
  g.userData = { fire };
  return g;
}

export function bamboo() {
  const g = group(-4.0, 0, 2.5);
  const r = rng(60);
  const nodes = [];
  const leaves = [];
  for (let i = 0; i < 12; i++) {
    const h = 2.4 + r() * 1.8;
    const x = (r() - 0.5) * 1.8;
    const z = (r() - 0.5) * 1.8;
    const lean = (r() - 0.5) * 0.1;
    g.add(beam([x, 0, z], [x + lean * h, h, z], 0.065, mat(i % 3 ? '#86b354' : '#7aa84b'), 0.05, 8));
    for (let k = 1; k < 6; k++) {
      const y = (h * k) / 6;
      nodes.push({ position: [x + lean * y, y, z], scale: [1, 1, 1] });
    }
    for (let k = 0; k < 9; k++) {
      const y = h * (0.6 + r() * 0.4);
      const a = r() * Math.PI * 2;
      leaves.push({ position: [x + lean * y + Math.cos(a) * 0.22, y, z + Math.sin(a) * 0.22], rotation: [Math.sin(a) * 1.2, a, Math.cos(a) * 1.2], scale: [0.6, 1, 1] });
    }
  }
  g.add(instanced(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 8), mat('#6c9442'), nodes));
  g.add(instanced(new THREE.ConeGeometry(0.06, 0.45, 3), mat('#5f9a3e'), leaves));
  return g;
}

// 茶室：縁側・障子・寄棟の茅葺き屋根、つくばい
export function teahouse() {
  const g = group(3.3, 0, 2.3);
  g.rotation.y = -0.75;
  const wood = mat('#5c4030');
  g.add(mesh(new THREE.BoxGeometry(2.1, 0.12, 1.8), mat('#9a8f80'), 0, 0.06, 0));
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.08, 1.6), mat('#8c6a48'), 0, 0.32, 0)); // 床
  for (const [x, z] of [[-0.85, -0.7], [0.85, -0.7], [-0.85, 0.7], [0.85, 0.7], [0, -0.7], [0, 0.7]]) {
    g.add(mesh(new THREE.BoxGeometry(0.09, 1.2, 0.09), wood, x, 0.86, z));
  }
  // 壁と障子
  g.add(mesh(new THREE.BoxGeometry(1.7, 0.9, 1.3), mat('#e9dfc8'), 0, 0.81, -0.05));
  const lattice = [];
  for (let i = 0; i < 7; i++) lattice.push({ position: [-0.75 + i * 0.25, 0.81, 0.61], scale: [1, 1, 1] });
  for (let j = 0; j < 4; j++) lattice.push({ position: [0, 0.45 + j * 0.24, 0.61], scale: [1.6 / 0.03, 0.03 / 0.85, 1] });
  g.add(instanced(new THREE.BoxGeometry(0.03, 0.85, 0.02), wood, lattice));
  // 縁側
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.06, 0.45), mat('#7d5a3c'), 0, 0.3, 0.95));
  // 屋根（二段の寄棟）
  const thatch = mat('#7d6b4f', { flatShading: true });
  const roof1 = mesh(new THREE.ConeGeometry(1.75, 0.6, 4, 1), thatch, 0, 1.65, 0);
  roof1.rotation.y = Math.PI / 4;
  roof1.scale.set(1.2, 1, 1.05);
  const roof2 = mesh(new THREE.ConeGeometry(1.05, 0.55, 4, 1), thatch, 0, 2.05, 0);
  roof2.rotation.y = Math.PI / 4;
  roof2.scale.set(1.25, 1, 0.9);
  g.add(roof1, roof2, mesh(new THREE.BoxGeometry(1.0, 0.08, 0.12), wood, 0, 2.3, 0));
  // つくばい：石の手水鉢、筧（竹の樋）
  const basin = group(-1.0, 0, 1.25);
  basin.add(mesh(jitter(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 10), 0.04, 70), mat('#8f8a84', { flatShading: true }), 0, 0.14, 0));
  basin.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 12), mat('#3f86b0', { roughness: 0.1 }), 0, 0.28, 0));
  basin.add(beam([0.55, 0.45, 0], [0.12, 0.34, 0], 0.03, mat('#9ab85a')));
  basin.add(beam([0.55, 0, 0], [0.55, 0.5, 0], 0.035, mat('#8aa850')));
  g.add(basin);
  return g;
}

// 五重塔：段ごとに小さくなる軸部と、反りのある屋根、相輪
export function pagoda() {
  const g = group(-2.8, 0, -3.1);
  const red = mat('#c13a31');
  const white = mat('#efe8da');
  const roof = mat('#3a4542');
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.22, 1.9), mat('#a7a199'), 0, 0.11, 0));
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.14, 1.6), mat('#b5afa6'), 0, 0.29, 0));
  let y = 0.36;
  for (let i = 0; i < 5; i++) {
    const w = 1.05 - i * 0.12;
    const h = 0.5 - i * 0.02;
    g.add(mesh(new THREE.BoxGeometry(w * 0.92, h, w * 0.92), white, 0, y + h / 2, 0));
    for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
      g.add(mesh(new THREE.BoxGeometry(0.06, h, 0.06), red, (px * w) / 2, y + h / 2, (pz * w) / 2));
    }
    y += h;
    // 屋根：平たい四角錐 + 軒先 + 反り上がった四隅
    const eave = w * 1.55;
    const top = mesh(new THREE.ConeGeometry(eave * 0.72, 0.28, 4, 1), roof, 0, y + 0.16, 0);
    top.rotation.y = Math.PI / 4;
    g.add(top, mesh(new THREE.BoxGeometry(eave, 0.05, eave), roof, 0, y + 0.02, 0));
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const corner = mesh(new THREE.BoxGeometry(0.3, 0.05, 0.08), roof, (cx * eave) / 2, y + 0.06, (cz * eave) / 2);
      corner.rotation.y = Math.atan2(-cz, cx);
      corner.rotation.z = 0.35;
      g.add(corner);
    }
    y += 0.2;
  }
  // 相輪：九輪と宝珠
  const gold = mat('#c9a14a', { metalness: 0.6, roughness: 0.35 });
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.0, 8), gold, 0, y + 0.5, 0));
  for (let i = 0; i < 9; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.09 - i * 0.004, 0.015, 6, 16), gold, 0, y + 0.12 + i * 0.075, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  g.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), gold, 0, y + 1.05, 0));
  return g;
}

function points(count, color, size, place, opacity = 1) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) positions.set(place(i), i * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color, size, transparent: opacity < 1, opacity }));
}

// 舞う花びら（満開のとき）
export function petals() {
  const r = rng(70);
  return points(80, '#f7c6d4', 0.08, () => [2.3 + (r() - 0.5) * 6, r() * 4, -2.4 + (r() - 0.5) * 6]);
}

// 蛍（完成したとき）
export function fireflies() {
  const r = rng(80);
  return points(40, '#fff3a0', 0.1, () => {
    const a = r() * Math.PI * 2;
    const d = r() * 5.2;
    return [Math.cos(a) * d, 0.4 + r() * 1.8, Math.sin(a) * d];
  }, 0.9);
}

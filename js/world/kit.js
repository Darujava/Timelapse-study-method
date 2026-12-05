// ワールド作りの共通部品：材質、メッシュ、乱数、形の揺らぎ、段階ごとに育つ仕組み
import * as THREE from '../../vendor/three.js';

export { THREE };

const materials = new Map();
// 同じ色・設定の材質は使い回す
export function mat(color, extra = {}) {
  const key = `${color}:${JSON.stringify(extra)}`;
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
  }
  return materials.get(key);
}

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function group(x = 0, y = 0, z = 0, ...children) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (children.length) g.add(...children);
  return g;
}

// 決まった種から作る乱数（毎回同じ形になるように）
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 頂点を少しずらして自然な形にする。同じ位置の頂点は同じだけずらして、すき間を作らない
export function jitter(geometry, amount, seed = 1, yScale = 0.4) {
  const pos = geometry.attributes.position;
  const offsets = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!offsets.has(key)) {
      const r = rng(seed + offsets.size * 7919);
      offsets.set(key, [(r() - 0.5) * amount, (r() - 0.5) * amount * yScale, (r() - 0.5) * amount]);
    }
    const [dx, dy, dz] = offsets.get(key);
    pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i) + dy, pos.getZ(i) + dz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// 2点の間に円柱を渡す（枝・手すり・骨組みなど）
export function beam(from, to, radius, material, radiusTop = radius, segments = 6) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const m = mesh(new THREE.CylinderGeometry(radiusTop, radius, len, segments), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

// 同じ形をたくさん並べる（まとめて1回で描くので軽い）
export function instanced(geometry, material, transforms) {
  const im = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.set(...(t.position ?? [0, 0, 0]));
    dummy.rotation.set(...(t.rotation ?? [0, 0, 0]));
    const s = t.scale ?? 1;
    if (Array.isArray(s)) dummy.scale.set(...s);
    else dummy.scale.setScalar(s);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
    if (t.color) im.setColorAt(i, new THREE.Color(t.color));
  });
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}

// 出てくるときに少し行き過ぎて戻る
export function easeOutBack(t) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
// at 分から until 分にかけて 0 → 1
export const growth = (minutes, at, until) => clamp01((minutes - at) / (until - at));

const GROW_SECONDS = 1.6;

// 段階ごとに部品が出てくるワールドの土台。
// 各部品は「出てくるとき用」の入れ物に入れるので、部品側の大きさ（成長）とは別に動かせる
export class StagedWorld {
  constructor(scene, stages, parts) {
    this.stages = stages;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.slots = {};
    for (const [key, part] of Object.entries(parts)) {
      const slot = new THREE.Group();
      slot.add(part);
      slot.visible = false;
      this.root.add(slot);
      this.slots[key] = slot;
    }
    this.parts = parts;
    this.appearedAt = {};
    this.started = false;
  }

  unlockedAt(key) {
    return this.stages.find((s) => s.key === key)?.at ?? 0;
  }

  update(minutes, time, animate) {
    for (const [key, slot] of Object.entries(this.slots)) {
      const on = minutes >= this.unlockedAt(key);
      if (on && !(key in this.appearedAt)) {
        // 最初の表示ですでに解放済みのものは、アニメーションなしで出す
        this.appearedAt[key] = this.started && animate ? time : null;
      }
      if (!on) delete this.appearedAt[key];
      slot.visible = on;
      if (!on) continue;
      const since = this.appearedAt[key];
      const t = since === null ? 1 : clamp01((time - since) / GROW_SECONDS);
      slot.scale.setScalar(since === null ? 1 : Math.max(0.001, easeOutBack(t)));
    }
    this.started = true;
    // 部品ごとの成長や動き（各ワールドで定義）
    this.tick(minutes, animate ? time : 0, animate);
  }

  // eslint-disable-next-line no-unused-vars
  tick(minutes, time, moving) {}
}

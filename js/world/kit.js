// ワールド作りの共通部品：材質、メッシュ、乱数、形の揺らぎ、段階ごとに育つ仕組み
import * as THREE from '../../vendor/three.js';
import { surfaceMaterial } from './surface.js';
import { landform, roundOutline } from './nature.js';

export { THREE };

const materials = new Map();
// 同じ色・設定の材質は使い回す。surface：質感の種類（surface.js）。
// 指定がなければ、光るもの・透けるもの・金属のほかは、うっすら色むらのある 'plain' にする
export function mat(color, { surface, ...extra } = {}) {
  const key = `${color}:${surface ?? ''}:${JSON.stringify(extra)}`;
  if (!materials.has(key)) {
    const smoothOnly = extra.transparent || extra.emissive || extra.metalness || extra.roughness < 0.3;
    const textured = surface || !smoothOnly;
    materials.set(key, textured ? surfaceMaterial(surface ?? 'plain', { color, ...extra }) : new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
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

// 動かない部品の中のメッシュを、材質ごとに1つにまとめる（描く回数が減って軽くなる）。
// root 自身の位置や回転は残るので、root ごと動かすのはかまわない
// skip：まとめない（それ自体が動く）部品。その中身にも手を付けない
export function mergeStatic(root, skip = []) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map();
  const remove = [];
  const skipSet = new Set(skip);
  const visit = (obj) => {
    if (skipSet.has(obj)) return;
    obj.children.forEach(visit);
    collect(obj);
  };
  const collect = (obj) => {
    if (obj === root || !obj.isMesh || obj.isInstancedMesh || !obj.visible || obj.userData.noMerge) return;
    const geometry = (obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()).applyMatrix4(toRoot.clone().multiply(obj.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    if (!geometry.attributes.uv) return;
    const key = `${obj.material.uuid}:${obj.castShadow}`;
    if (!buckets.has(key)) buckets.set(key, { material: obj.material, castShadow: obj.castShadow, geometries: [] });
    buckets.get(key).geometries.push(geometry);
    remove.push(obj);
  };
  visit(root);
  for (const obj of remove) obj.parent.remove(obj);
  // 空になった入れ物は消す
  const empty = [];
  root.traverse((obj) => obj !== root && obj.isGroup && obj.children.length === 0 && !skipSet.has(obj) && empty.push(obj));
  for (const g of empty) g.parent?.remove(g);
  for (const { material, castShadow, geometries } of buckets.values()) {
    const merged = new THREE.Mesh(THREE.mergeGeometries(geometries, false), material);
    merged.castShadow = castShadow;
    merged.receiveShadow = true;
    root.add(merged);
  }
}

// いまの時間帯（ワールドページが設定する）。夕方と夜は窓に明かりをともす
export const ambience = { night: false };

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
    // 動かない部品は、メッシュをまとめて軽くする（各ワールドの staticParts で指定）
    for (const key of this.constructor.staticParts ?? []) if (parts[key]) mergeStatic(parts[key]);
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

  // 草など（cover）が島をおおったら、下の地面は見えないので描かない
  hideGroundUnder(cover) {
    const { ground } = this.parts.island.userData;
    ground.visible = !(this.slots[cover].visible && this.slots[cover].scale.x === 1);
  }

  // eslint-disable-next-line no-unused-vars
  tick(minutes, time, moving) {}
}

// 丸い島の土台（崖・波打ち際の岩・地面）。top：地面の色
export function islandBase({ seed = 1, ...options } = {}) {
  return landform({ outline: roundOutline(seed), seed, ...options });
}

// 三角屋根の家（窓の材質 windowMat を渡すと、夜に明かりをともせる）
export function house({ w = 1.2, d = 1.0, h = 0.9, wall = '#efe3cf', roof = '#b8503a', windowMat, x = 0, z = 0, rotation = 0, chimney = true }) {
  const g = group(x, 0, z);
  g.rotation.y = rotation;
  g.add(mesh(new THREE.BoxGeometry(w, h, d), mat(wall), 0, h / 2, 0));
  // 切妻屋根：三角形を家の幅だけ押し出す
  const span = d / 2 + 0.08;
  const roofGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-span, 0), new THREE.Vector2(span, 0), new THREE.Vector2(0, d * 0.55)]), { depth: w + 0.12, bevelEnabled: false });
  roofGeo.translate(0, 0, -(w + 0.12) / 2);
  roofGeo.rotateY(Math.PI / 2);
  g.add(mesh(roofGeo, mat(roof, { flatShading: true }), 0, h, 0));
  const win = windowMat ?? mat('#3a4a5a');
  for (const sx of [-w * 0.27, w * 0.27]) {
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.22, 0.02), win, sx, h * 0.62, d / 2 + 0.01));
  }
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.38, 0.02), mat('#6b4a32'), 0, 0.19, d / 2 + 0.01));
  if (chimney) g.add(mesh(new THREE.BoxGeometry(0.14, 0.4, 0.14), mat('#8a7a6a'), w * 0.28, h + d * 0.3, -d * 0.18));
  return g;
}

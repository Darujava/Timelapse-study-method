// 群島：島を海の上に並べ、つまんで回す・動かす・拡大する、島に寄る
import { THREE, mat, mesh, group, jitter } from '../world/kit.js';
import { getWorld, baseMinutes } from '../world/worlds.js';
import { Environment } from './environment.js';

// 影は3フレームに1回だけ描き直す（影の計算は重いので）
const SHADOW_EVERY = 3;
// 描画の細かさ（devicePixelRatio）を、重さに合わせて自動で上げ下げする範囲
const MAX_DPR = Math.min(window.devicePixelRatio || 1, 2);
const MIN_DPR = 0.75;
const IDLE_ROTATE_MS = 10_000;
const LOADERS = {
  garden: () => import('../world/garden.js'),
  aquarium: () => import('../world/aquarium.js'),
  botanical: () => import('../world/botanical.js'),
  harbor: () => import('../world/harbor.js'),
  snow: () => import('../world/snow.js'),
  observatory: () => import('../world/observatory.js'),
  campus: () => import('../world/campus.js'),
};

// i 番目の島の位置（ひまわりの種の並び方で、外へ広げる）
export function islandPosition(i) {
  if (i === 0) return new THREE.Vector3(0, 0, 0);
  const a = i * 2.39996;
  const d = 19 * Math.sqrt(i);
  return new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d);
}

// 島の土台（水槽など、土台を持たないワールド用と、まだ始めていない島用）
function baseIsland(top = '#86b860') {
  return group(
    0,
    0,
    0,
    mesh(jitter(new THREE.CylinderGeometry(6, 5.4, 1.2, 28, 2), 0.18, 1), mat('#8a6a4a', { flatShading: true }), 0, -0.6, 0),
    mesh(jitter(new THREE.CylinderGeometry(5.4, 2.6, 2.6, 18, 3), 0.45, 2), mat('#6f6259', { flatShading: true }), 0, -2.5, 0),
    mesh(new THREE.CylinderGeometry(5.92, 5.92, 0.1, 48), mat(top), 0, 0.05, 0),
  );
}

// 雲に包まれた、まだ始めていない島
function mysteryIsland() {
  const g = baseIsland('#d8cfb8');
  // ふんわりした雲で島を包む
  const cloudMat = mat('#ffffff', { transparent: true, opacity: 0.88, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.12 });
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const size = 1.6 + (i % 3) * 0.45;
    const puff = mesh(sphere, cloudMat, Math.cos(a) * 5.3, 0.7 + (i % 2) * 0.5, Math.sin(a) * 5.3);
    puff.scale.set(size, size * 0.62, size);
    puff.castShadow = false;
    g.add(puff);
  }
  return g;
}

export class Archipelago {
  constructor(canvas, { onSelect, reducedMotion }) {
    this.canvas = canvas;
    this.onSelect = onSelect;
    this.reducedMotion = reducedMotion;
    this.entries = new Map(); // island id → { group, world, island, hit }
    this.placeholder = null;
    this.running = false;
    this.lastFrame = 0;
    this.lastInteraction = performance.now();
    this.flight = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.dpr = Math.min(MAX_DPR, 1.5);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.frame = 0;
    this.frameTimes = [];
    this.lastDprChange = 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 600);
    this.camera.position.set(40, 38, 50);
    this.env = new Environment(this.scene);

    // つまんで回す・右ドラッグや2本指で動かす・ホイールやピンチで拡大
    this.controls = new THREE.OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      screenSpacePanning: false,
      minDistance: 10,
      maxDistance: 160,
      minPolarAngle: 0.25,
      maxPolarAngle: 1.32,
      autoRotateSpeed: 0.35,
    });
    this.controls.addEventListener('start', () => this.touch());
    this.controls.addEventListener('change', () => this.wake());

    this.raycaster = new THREE.Raycaster();
    this.pointerDown = null;
    canvas.addEventListener('pointerdown', (e) => (this.pointerDown = { x: e.clientX, y: e.clientY }));
    canvas.addEventListener('pointerup', (e) => this.handleClick(e));

    new ResizeObserver(() => this.resize()).observe(canvas);
    document.addEventListener('visibilitychange', () => !document.hidden && this.start());
    this.resize();
  }

  touch() {
    this.lastInteraction = performance.now();
    this.controls.autoRotate = false;
    this.flight = null;
    this.wake();
  }

  wake() {
    this.start();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.needsUpdate = true;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setTime(key) {
    this.env.setTime(key);
  }

  // 島のリストに合わせて、島を足したり、育ち具合を変えたりする
  async sync(islands, minutesOf, placeholder) {
    for (const [index, island] of islands.entries()) {
      let entry = this.entries.get(island.id);
      if (!entry) {
        entry = { island, group: group(), world: null, index };
        entry.group.position.copy(islandPosition(index));
        this.scene.add(entry.group);
        this.entries.set(island.id, entry);
        this.addHit(entry, island.id);
        const { default: WorldClass } = await (LOADERS[island.world] ?? LOADERS.garden)();
        if (WorldClass.needsBase) entry.group.add(baseIsland());
        const holder = group(0, WorldClass.lift ?? 0, 0);
        holder.scale.setScalar(WorldClass.scale ?? 1);
        entry.group.add(holder);
        entry.world = new WorldClass(holder);
      }
      entry.island = island;
      entry.minutes = baseMinutes(getWorld(island.world), minutesOf(island));
    }
    // まだ始めていない島（次に始められる場所）
    const nextIndex = islands.length;
    if (!this.placeholder) {
      this.placeholder = { group: mysteryIsland(), index: nextIndex };
      this.scene.add(this.placeholder.group);
      this.addHit(this.placeholder, 'placeholder');
    }
    this.placeholder.index = nextIndex;
    this.placeholder.group.position.copy(islandPosition(nextIndex));
    this.placeholder.group.visible = Boolean(placeholder);
    this.start();
  }

  // クリックで選べるように、島を包む見えない円柱を置く
  addHit(entry, id) {
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 9, 16), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.y = 2;
    hit.visible = false; // 描かない（クリックの判定には使える）
    hit.userData.islandId = id;
    entry.group.add(hit);
    entry.hit = hit;
  }

  handleClick(event) {
    if (!this.pointerDown) return;
    const moved = Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y);
    this.pointerDown = null;
    if (moved > 6) return; // ドラッグは選択にしない
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = [...this.entries.values(), this.placeholder].filter((e) => e && e.group.visible).map((e) => e.hit);
    const [first] = this.raycaster.intersectObjects(hits, false);
    if (first) this.onSelect(first.object.userData.islandId);
  }

  positionOf(id) {
    const entry = id === 'placeholder' ? this.placeholder : this.entries.get(id);
    return entry ? entry.group.position.clone() : new THREE.Vector3();
  }

  // 島へなめらかに寄る（distance は島からの距離）
  flyTo(id, distance = 26) {
    const target = this.positionOf(id).add(new THREE.Vector3(0, 1, 0));
    this.flyToPoint(target, distance);
  }

  // すべての島が入るように引く
  overview() {
    const points = [...this.entries.values()].map((e) => e.group.position);
    if (this.placeholder?.group.visible) points.push(this.placeholder.group.position);
    const center = new THREE.Vector3();
    points.forEach((p) => center.add(p));
    center.divideScalar(Math.max(1, points.length));
    const radius = Math.max(10, ...points.map((p) => p.distanceTo(center) + 8));
    this.flyToPoint(center, Math.min(this.controls.maxDistance, radius * 2.1 + 12));
  }

  flyToPoint(target, distance) {
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.y < 0.45) dir.y = 0.6;
    dir.normalize();
    const to = target.clone().add(dir.multiplyScalar(distance));
    if (this.reducedMotion()) {
      this.controls.target.copy(target);
      this.camera.position.copy(to);
      this.controls.update();
      this.draw(performance.now());
      return;
    }
    this.flight = { from: this.camera.position.clone(), fromTarget: this.controls.target.clone(), to, toTarget: target, start: performance.now(), duration: 900 };
    this.lastInteraction = performance.now();
    this.controls.autoRotate = false;
    this.start();
  }

  // 拡大・縮小（ボタンとキーボード用）
  zoom(factor) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(offset.setLength(len));
    this.touch();
  }

  // 回す（キーボード用）。yaw：左右、pitch：上下（ラジアン）
  orbit(yaw, pitch) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const s = new THREE.Spherical().setFromVector3(offset);
    s.theta += yaw;
    s.phi = THREE.MathUtils.clamp(s.phi + pitch, this.controls.minPolarAngle, this.controls.maxPolarAngle);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(s));
    this.touch();
  }

  // 動かす（キーボード用）。地面に沿って、画面の向きに合わせて動かす
  pan(dx, dz) {
    const forward = this.controls.target.clone().sub(this.camera.position).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
    const move = right.multiplyScalar(dx).add(forward.multiplyScalar(dz));
    this.camera.position.add(move);
    this.controls.target.add(move);
    this.touch();
  }

  // 島の名札を置く画面上の位置（見えないときは null）
  screenPosition(id) {
    const p = this.positionOf(id).add(new THREE.Vector3(0, 7.5, 0)).project(this.camera);
    if (p.z > 1) return null;
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (document.hidden) {
        this.running = false;
        return;
      }
      // 画面の更新に合わせて毎回描く（なめらかさ優先）。重いときは解像度を下げる
      this.adapt(now);
      this.draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // 直近のフレーム間隔を見て、描画の細かさを調整する
  adapt(now) {
    // タブを隠していた間などの長い空きは数えない
    if (this.lastFrame && now - this.lastFrame < 200) this.frameTimes.push(now - this.lastFrame);
    this.lastFrame = now;
    if (this.frameTimes.length < 40) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (now - this.lastDprChange < 1500) return;
    let next = this.dpr;
    if (avg > 22 && this.dpr > MIN_DPR) next = Math.max(MIN_DPR, this.dpr - 0.25);
    else if (avg < 13 && this.dpr < MAX_DPR) next = Math.min(MAX_DPR, this.dpr + 0.25);
    if (next !== this.dpr) {
      this.dpr = next;
      this.renderer.setPixelRatio(next);
      this.resize();
      this.lastDprChange = now;
    }
  }

  draw(now) {
    const moving = !this.reducedMotion();
    this.frame += 1;
    if (this.frame % SHADOW_EVERY === 0) this.renderer.shadowMap.needsUpdate = true;
    const time = now / 1000;
    if (this.flight) {
      const f = this.flight;
      const t = Math.min(1, (now - f.start) / f.duration);
      const e = 1 - (1 - t) ** 3;
      this.camera.position.lerpVectors(f.from, f.to, e);
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, e);
      if (t >= 1) this.flight = null;
    }
    // しばらく触らなければ、ゆっくり回る（動きを減らす設定では回さない）
    this.controls.autoRotate = moving && !this.flight && now - this.lastInteraction > IDLE_ROTATE_MS;
    this.controls.update();
    this.env.update(time, moving);
    for (const entry of this.entries.values()) entry.world?.update(entry.minutes ?? 0, time, moving);
    if (this.placeholder && moving) this.placeholder.group.rotation.y = time * 0.05;
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }
}

// 群島：島を海の上に並べ、つまんで回す・動かす・拡大する、島に寄る
import { THREE, group } from '../world/kit.js';
import { getWorld, baseMinutes } from '../world/worlds.js';
import { Environment } from './environment.js';
import { baseIsland, buildWorld } from './loaders.js';
import { mistRing } from './sky.js';
import { shoreline } from './water.js';

// 影の描き直しは重く、そのコマだけ遅れてカクつく。
// 触っている間は、見ている範囲が変わったときだけ描き直す。触っていないときは、舟や人の影のためにときどき描き直す
const SHADOW_IDLE_MS = 400;
const TOUCH_MS = 1200;
// 描画の細かさ（devicePixelRatio）を、重さに合わせて自動で上げ下げする範囲
const MAX_DPR = Math.min(window.devicePixelRatio || 1, 2);
const MIN_DPR = 0.75;
const IDLE_ROTATE_MS = 10_000;
// 触っていない間は、1秒に30回だけ描く（電池と発熱のため）
const IDLE_FRAME_MS = 30;

// i 番目の島の位置（ひまわりの種の並び方で、外へ広げる）
export function islandPosition(i) {
  if (i === 0) return new THREE.Vector3(0, 0, 0);
  const a = i * 2.39996;
  const d = 19 * Math.sqrt(i);
  return new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d);
}

// 島の輪郭（崖の形）を探して、浅瀬と波打ち際を足す
function addShore(root) {
  let cliff = null;
  root.traverse((o) => o.userData.outline && (cliff ??= o));
  cliff?.parent.add(shoreline(cliff.userData.outline));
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
    this.lastDraw = 0;
    this.lastShadow = 0;
    this.shadowDirty = true;
    this.calm = false; // 図鑑などを広げている間は true（背景を控えめに描く）
    this.lastInteraction = performance.now();
    this.flight = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.dpr = Math.min(MAX_DPR, 1.5);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.frame = 0;
    this.frameTimes = [];
    this.dprLimit = MAX_DPR;
    this.lastDprChange = 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 1400);
    this.camera.position.set(40, 38, 50);
    this.env = new Environment(this.scene, this.renderer);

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
      autoRotateSpeed: 0.7, // 触っていない間は毎秒30回なので、60回のときの倍にして同じ速さにする
    });
    this.dragging = false;
    this.controls.addEventListener('start', () => {
      this.dragging = true;
      this.touch();
    });
    this.controls.addEventListener('end', () => {
      this.dragging = false;
      this.touch();
    });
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
    this.shadowDirty = true;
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
        entry.world = await buildWorld(island.world, entry.group);
        addShore(entry.group);
      }
      entry.island = island;
      entry.minutes = baseMinutes(getWorld(island.world), minutesOf(island));
    }
    // まだ始めていない島（次に始められる場所）
    const nextIndex = islands.length;
    if (!this.placeholder) {
      const mist = mistRing();
      this.placeholder = { group: baseIsland({ top: '#8a7a5c', surface: 'soil', bare: true }), index: nextIndex, mist };
      addShore(this.placeholder.group);
      this.placeholder.group.add(mist.mesh);
      this.env.addBank(mist);
      this.scene.add(this.placeholder.group);
      this.addHit(this.placeholder, 'placeholder');
    }
    this.placeholder.index = nextIndex;
    this.placeholder.group.position.copy(islandPosition(nextIndex));
    this.placeholder.group.visible = Boolean(placeholder);
    this.shadowDirty = true;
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
      const idle = !this.flight && !this.dragging && (this.calm || now - this.lastInteraction > IDLE_ROTATE_MS);
      if (idle && now - this.lastDraw < IDLE_FRAME_MS) {
        requestAnimationFrame(loop);
        return;
      }
      this.lastDraw = now;
      if (idle) this.lastFrame = 0; // 間引いている間の間隔は、重さの目安にしない
      else this.adapt(now);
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
    if (this.frameTimes.length < 30) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (now - this.lastDprChange < 800) return;
    let next = this.dpr;
    // 毎秒60回から1割ほど落ちたら下げる。一度重かった細かさには戻さない（上げ下げのくり返しもカクつきになる）
    if (avg > 18.5 && this.dpr > MIN_DPR) {
      next = Math.max(MIN_DPR, this.dpr - (avg > 28 ? 0.5 : 0.25));
      this.dprLimit = next;
    } else if (avg < 13 && this.dpr < this.dprLimit) next = Math.min(this.dprLimit, this.dpr + 0.25);
    if (next !== this.dpr) {
      this.dpr = next;
      this.renderer.setPixelRatio(next);
      this.resize();
      this.lastDprChange = now;
    }
  }

  // 遠くの島の草は、見分けがつかないので本数を減らす
  thinGrass() {
    for (const entry of this.entries.values()) {
      if (!entry.world) continue;
      entry.grass ??= (() => {
        const list = [];
        entry.group.traverse((o) => o.userData.lodCount && list.push(o));
        return list;
      })();
      const d = this.camera.position.distanceTo(entry.group.position);
      const share = d < 34 ? 1 : d < 70 ? 0.6 : 0.25;
      for (const im of entry.grass) im.count = Math.round(im.userData.lodCount * share);
    }
  }

  draw(now) {
    const moving = !this.reducedMotion();
    this.frame += 1;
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
    this.controls.autoRotate = moving && !this.flight && !this.dragging && now - this.lastInteraction > IDLE_ROTATE_MS;
    this.controls.update();
    const moved = this.env.focus(this.controls.target, this.camera.position.distanceTo(this.controls.target));
    const still = !this.flight && !this.dragging && now - this.lastInteraction > TOUCH_MS;
    if (moved || this.shadowDirty || (still && now - this.lastShadow > SHADOW_IDLE_MS)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadow = now;
      this.shadowDirty = false;
    }
    this.env.update(time, moving, this.camera);
    this.thinGrass();
    for (const entry of this.entries.values()) entry.world?.update(entry.minutes ?? 0, time, moving);
    if (this.placeholder && moving) this.placeholder.mist.mesh.rotation.y = time * 0.03;
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }
}

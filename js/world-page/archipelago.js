// Terra の3D：1つの土地に名所を並べ、つまんで回す・動かす・拡大する、名所に寄る
import { THREE, group } from '../world/kit.js';
import { getWorld, baseMinutes } from '../world/worlds.js';
import { Environment } from './environment.js';
import { buildWorld } from './loaders.js';
import { isCoastal, layout } from './layout.js';
import { buildLand } from './land.js';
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

// 名所をのせる前の島の形（崖と波打ち際の岩）を探す
function findShore(root) {
  const shore = [];
  root.traverse((o) => (o.userData.outline || o.userData.shoreRocks) && shore.push(o));
  return { shore, outline: shore.find((o) => o.userData.outline)?.userData.outline ?? null };
}

export class Archipelago {
  constructor(canvas, { onSelect, reducedMotion }) {
    this.canvas = canvas;
    this.onSelect = onSelect;
    this.reducedMotion = reducedMotion;
    this.entries = new Map(); // island id → { group, world, island, hit }
    this.land = null;
    this.landKey = '';
    this.plot = null; // 次の名所のための空き地（育てている途中の名所がないとき）
    this.size = 10;
    this.center = { x: 0, z: 0 };
    this.inset = { bottom: 0, right: 0 }; // カードやシートに隠れる幅
    this.shift = { x: 0, y: 0 };
    this.paused = false; // Atlas を開いている間は描かない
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
    this.camera = new THREE.PerspectiveCamera(35, 1, 1, 1400);
    this.camera.position.set(40, 38, 50);
    this.env = new Environment(this.scene, this.renderer);

    // つまんで回す・右ドラッグや2本指で動かす・ホイールやピンチで拡大
    this.controls = new THREE.OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      screenSpacePanning: false,
      minDistance: 10,
      maxDistance: 230,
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
    this.applyInset(true);
  }

  setTime(key) {
    this.env.setTime(key);
    this.shadowDirty = true;
  }

  // 名所のリストに合わせて、名所を足したり、育ち具合を変えたり、陸地を広げたりする
  async sync(islands, minutesOf, plot) {
    for (const island of islands) {
      let entry = this.entries.get(island.id);
      if (!entry) {
        entry = { group: group(), world: null };
        entry.group.visible = false; // 陸地ができてから見せる
        this.scene.add(entry.group);
        this.entries.set(island.id, entry);
        this.addHit(entry, island.id);
        entry.ready = buildWorld(island.world, entry.group).then((world) => {
          entry.world = world;
          Object.assign(entry, findShore(entry.group));
        });
      }
      entry.minutes = baseMinutes(getWorld(island.world), minutesOf(island));
    }
    await Promise.all(islands.map((i) => this.entries.get(i.id).ready));
    this.placeLand(islands, plot);
    this.shadowDirty = true;
    this.start();
  }

  // 陸地を作る（名所が増えたとき・空き地が要るときだけ）
  placeLand(islands, plot) {
    const key = `${islands.map((i) => `${i.id}:${i.world}`).join()}|${plot}`;
    if (key === this.landKey) return;
    this.landKey = key;
    const plan = layout(islands, plot);
    this.plot = plan.plot;
    this.size = plan.size;
    this.center = plan.center;
    const sites = islands.map(({ id, world }) => {
      const entry = this.entries.get(id);
      const { x, z, reach, turn } = plan.at.get(id);
      const coastal = isCoastal(world);
      entry.group.position.set(x, 0, z);
      entry.group.rotation.y = turn;
      entry.group.visible = true;
      // 陸地の中の名所は、もとの崖や岩が見えないので描かない。海に面した名所は、浅瀬と波打ち際を足す
      for (const o of entry.shore) o.visible = coastal;
      if (coastal && !entry.surf) entry.group.add((entry.surf = shoreline(entry.outline)));
      return { world, x, z, reach, coastal, local: coastal ? null : entry.outline };
    });
    if (this.land) {
      this.scene.remove(this.land);
      this.land.traverse((o) => !o.geometry?.userData.shared && o.geometry?.dispose());
    }
    this.land = buildLand({ radius: plan.radius, sites });
    this.scene.add(this.land);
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
    const hits = [...this.entries.values()].filter((e) => e.group.visible).map((e) => e.hit);
    const [first] = this.raycaster.intersectObjects(hits, false);
    if (first) this.onSelect(first.object.userData.islandId);
  }

  positionOf(id) {
    if (id === 'plot') return this.plot ? new THREE.Vector3(this.plot.x, 0, this.plot.z) : null;
    const entry = this.entries.get(id);
    return entry?.group.visible ? entry.group.position.clone() : null;
  }

  // 名所へなめらかに寄る（distance は名所からの距離）
  flyTo(id, distance = 30) {
    const at = this.positionOf(id);
    if (at) this.flyToPoint(at.add(new THREE.Vector3(0, 1, 0)), distance / Math.min(1, this.camera.aspect * 1.25));
  }

  // 陸地がぜんぶ入るように引く
  overview() {
    const tall = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const wide = tall * this.camera.aspect;
    const distance = Math.max((this.size * 0.95) / tall, (this.size * 1.12) / wide);
    this.flyToPoint(new THREE.Vector3(this.center.x, 0, this.center.z), Math.min(this.controls.maxDistance, distance));
  }

  // カードやシートで隠れる分だけ、絵の中心をずらす
  setInset({ bottom = 0, right = 0 }) {
    this.inset = { bottom, right };
    this.wake();
  }

  applyInset(snap) {
    const { shift, inset } = this;
    const [x, y] = [inset.right / 2, inset.bottom / 2];
    const k = snap || (Math.abs(x - shift.x) < 0.5 && Math.abs(y - shift.y) < 0.5) ? 1 : 0.14;
    if (shift.x === x && shift.y === y && !snap) return;
    shift.x += (x - shift.x) * k;
    shift.y += (y - shift.y) * k;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.camera.setViewOffset(w, h, shift.x, shift.y, w, h);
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
    const at = this.positionOf(id);
    if (!at) return null;
    const p = at.add(new THREE.Vector3(0, id === 'plot' ? 1.5 : 6.5, 0)).project(this.camera);
    if (p.z > 1) return null;
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  start() {
    if (this.running || this.paused) return;
    this.running = true;
    const loop = (now) => {
      if (document.hidden || this.paused) {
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

  // 遠くの名所の草は、見分けがつかないので本数を減らす
  thinGrass() {
    // 陸地の草は、引いて見るほど減らす
    const back = this.camera.position.distanceTo(this.controls.target);
    this.land?.traverse((o) => {
      if (o.userData.lodCount) o.count = Math.round(o.userData.lodCount * (back < 60 ? 1 : back < 110 ? 0.6 : 0.3));
    });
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
    this.applyInset(!moving);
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
    for (const entry of this.entries.values()) entry.world?.update(entry.minutes, time, moving);
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }
}

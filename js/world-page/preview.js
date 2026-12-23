// ワールドの見本：図鑑の小さな画像と、つまんで回せる3Dの見本（育ち具合を変えられる）
// 群島とは別の、小さな描画を1つだけ使い回す
import { THREE, group } from '../world/kit.js';
import { buildWorld } from './loaders.js';
import { getWorld } from '../world/worlds.js';
import { TIMES } from './environment.js';
import { Sky } from './sky.js';

export class WorldPreview {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'wp-preview-canvas';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TIMES.day.exposure;
    const sky = new Sky(this.scene);
    sky.set('day', TIMES.day);
    this.scene.environment = sky.light(this.renderer);
    this.scene.environmentIntensity = TIMES.day.ambient;
    // 見本の後ろは、霞んだ空の色だけにする
    this.scene.remove(sky.dome);
    this.scene.background = new THREE.Color('#b9d3e4');
    this.camera = new THREE.PerspectiveCamera(35, 16 / 10, 0.5, 200);
    const sun = new THREE.DirectionalLight(TIMES.day.sun, TIMES.day.sunIntensity);
    sun.position.set(8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
    this.scene.add(sun);
    this.cache = new Map(); // 図鑑の画像
    this.queue = Promise.resolve();
    this.current = null; // { holder, world, minutes }
    this.controls = null;
    this.running = false;
  }

  async show(id, minutes) {
    this.clear();
    const holder = group();
    this.scene.add(holder);
    const world = await buildWorld(id, holder);
    this.current = { holder, world, minutes, id };
    world.update(minutes, 0, false);
    return this.current;
  }

  clear() {
    if (this.current) this.scene.remove(this.current.holder);
    this.current = null;
  }

  // ほかより大きなワールドは、worlds.js の previewScale だけ離れて見る
  frame() {
    const scale = getWorld(this.current?.id)?.previewScale ?? 1;
    const distance = 17.7 * scale;
    this.target = new THREE.Vector3(0, 0.4, 0);
    const dir = new THREE.Vector3(0.62, 0.55, 0.62).normalize();
    this.camera.position.copy(this.target).addScaledVector(dir, distance);
    this.camera.lookAt(this.target);
    this.distance = distance;
  }

  // 完成した姿の小さな画像（図鑑の一覧用）。順番に作って、作ったものは覚えておく
  snapshot(id, baseMinutes = 600) {
    if (this.cache.has(id)) return Promise.resolve(this.cache.get(id));
    const job = this.queue.then(async () => {
      if (this.cache.has(id)) return this.cache.get(id);
      const wasLive = this.live;
      this.stopLive();
      this.renderer.setSize(640, 400, false);
      this.camera.aspect = 640 / 400;
      this.camera.updateProjectionMatrix();
      await this.show(id, baseMinutes);
      this.frame();
      this.renderer.render(this.scene, this.camera);
      const url = this.canvas.toDataURL('image/jpeg', 0.85);
      this.clear();
      this.cache.set(id, url);
      if (wasLive) this.startLive(wasLive.container, wasLive.id, wasLive.minutes);
      return url;
    });
    this.queue = job.catch(() => {});
    return job;
  }

  // つまんで回せる見本を container に出す
  async startLive(container, id, minutes) {
    this.live = { container, id, minutes };
    container.replaceChildren(this.canvas);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.fit(container);
    // シートの大きさが変わったら、描く大きさも合わせる
    this.resizeObserver ??= new ResizeObserver(() => this.live && this.fit(this.live.container));
    this.resizeObserver.disconnect();
    this.resizeObserver.observe(container);
    await this.show(id, minutes);
    this.frame();
    if (!this.controls) {
      this.controls = new THREE.OrbitControls(this.camera, this.canvas);
      Object.assign(this.controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.35 });
    }
    Object.assign(this.controls, { minDistance: this.distance * 0.25, maxDistance: this.distance * 1.8 });
    this.controls.target.copy(this.target);
    this.controls.update();
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (!this.live || document.hidden) {
        this.running = false;
        return;
      }
      this.controls.update();
      if (this.current) this.current.world.update(this.current.minutes, now / 1000, !matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  fit(container) {
    const w = Math.max(1, container.clientWidth || 320);
    const h = Math.max(1, container.clientHeight || Math.round(w * 0.62));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // 見本の育ち具合を変える（基準の分数）
  setMinutes(minutes) {
    if (this.live) this.live.minutes = minutes;
    if (this.current) this.current.minutes = minutes;
  }

  stopLive() {
    this.live = null;
    this.resizeObserver?.disconnect();
    this.clear();
  }
}

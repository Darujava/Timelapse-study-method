// ワールドの見本：図鑑の小さな画像と、つまんで回せる3Dの見本（育ち具合を変えられる）
// 群島とは別の、小さな描画を1つだけ使い回す
import { THREE, group } from '../world/kit.js';
import { buildWorld } from './loaders.js';

export class WorldPreview {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'wp-preview-canvas';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#cfe2ef');
    this.camera = new THREE.PerspectiveCamera(35, 16 / 10, 0.5, 200);
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#5a6b5a', 1.4), sun);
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

  frame(distance = 17) {
    this.camera.position.set(distance * 0.62, distance * 0.55, distance * 0.62);
    this.camera.lookAt(0, 0.4, 0);
  }

  // 完成した姿の小さな画像（図鑑の一覧用）。順番に作って、作ったものは覚えておく
  snapshot(id, baseMinutes = 600) {
    if (this.cache.has(id)) return Promise.resolve(this.cache.get(id));
    const job = this.queue.then(async () => {
      if (this.cache.has(id)) return this.cache.get(id);
      const wasLive = this.live;
      this.stopLive();
      this.renderer.setSize(320, 200, false);
      this.camera.aspect = 320 / 200;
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
    const w = container.clientWidth || 320;
    const h = Math.round(w * 0.62);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = 'auto';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    await this.show(id, minutes);
    this.frame();
    if (!this.controls) {
      this.controls = new THREE.OrbitControls(this.camera, this.canvas);
      Object.assign(this.controls, { enableDamping: true, enablePan: false, minDistance: 9, maxDistance: 34, maxPolarAngle: 1.35 });
    }
    this.controls.target.set(0, 0.4, 0);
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

  // 見本の育ち具合を変える（基準の分数）
  setMinutes(minutes) {
    if (this.live) this.live.minutes = minutes;
    if (this.current) this.current.minutes = minutes;
  }

  stopLive() {
    this.live = null;
    this.clear();
  }
}

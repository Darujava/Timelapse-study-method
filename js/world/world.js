// 3D のワールド表示（Three.js）
// 撮影の邪魔をしないよう、30fps までに抑え、見えていないとき・タブが隠れているときは描かない
import * as THREE from '../../vendor/three.js';
import { Garden } from './garden.js';

const FRAME_MS = 1000 / 30;

export class WorldView {
  constructor(canvas) {
    this.canvas = canvas;
    this.minutes = 0;
    this.visible = true;
    this.running = false;
    this.lastFrame = 0;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.darkScheme = matchMedia('(prefers-color-scheme: dark)');

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 100);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#6b5a48', 1.4);
    this.sun = new THREE.DirectionalLight('#fff4e0', 2.2);
    this.sun.position.set(6, 10, 4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
    this.scene.add(this.hemi, this.sun);

    this.garden = new Garden(this.scene);
    this.applyTheme();
    this.darkScheme.addEventListener('change', () => this.applyTheme());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    // 画面に見えていないときは描かない
    this.intersection = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.start();
    });
    this.intersection.observe(canvas);
    this.resize();
    this.start();
  }

  // ライト／ダークで空と光を変える（ダークは夕暮れ）
  applyTheme() {
    const dark = this.darkScheme.matches;
    const sky = new THREE.Color(dark ? '#1d2433' : '#dfe9f3');
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, 22, 40);
    this.hemi.intensity = dark ? 0.8 : 1.4;
    this.sun.color.set(dark ? '#ffd2a8' : '#fff4e0');
    this.sun.intensity = dark ? 1.4 : 2.2;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 縦長の画面でも島全体が入るように、遠ざける
    this.distance = 15.5 / Math.min(1, this.camera.aspect / 1.4);
    this.camera.updateProjectionMatrix();
    this.draw(performance.now());
  }

  setMinutes(minutes) {
    this.minutes = minutes;
    if (this.reducedMotion.matches) this.draw(performance.now());
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (!this.visible || document.hidden) {
        this.running = false;
        return;
      }
      if (now - this.lastFrame >= FRAME_MS) {
        this.lastFrame = now;
        this.draw(now);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => !document.hidden && this.start(), { once: true });
  }

  draw(now) {
    const animate = !this.reducedMotion.matches;
    const time = now / 1000;
    // ゆっくり島の周りを回る（動きを減らす設定では止める）
    const angle = animate ? time * 0.05 : 0.6;
    const d = this.distance ?? 15.5;
    this.camera.position.set(Math.cos(angle) * d, d * 0.62, Math.sin(angle) * d);
    this.camera.lookAt(0, -0.3, 0);
    this.garden.update(this.minutes, time, animate);
    this.renderer.render(this.scene, this.camera);
  }
}

// 3D のワールド表示（Three.js）
// 撮影の邪魔をしないよう、30fps までに抑え、見えていないとき・タブが隠れているときは描かない
import * as THREE from '../../vendor/three.js';

const FRAME_MS = 1000 / 30;
// ワールドごとの作り（必要になったときに読み込む）
const LOADERS = {
  garden: () => import('./garden.js'),
  aquarium: () => import('./aquarium.js'),
  botanical: () => import('./botanical.js'),
};

export class WorldView {
  constructor(canvas) {
    this.canvas = canvas;
    this.minutes = 0;
    this.visible = true;
    this.running = false;
    this.lastFrame = 0;
    this.world = null;
    this.WorldClass = null;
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

    this.darkScheme.addEventListener('change', () => this.applyTheme());
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    // 画面に見えていないときは描かない
    this.intersection = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.start();
    });
    this.intersection.observe(canvas);
    document.addEventListener('visibilitychange', () => !document.hidden && this.start());
  }

  // ワールドを切り替える
  async setWorld(id) {
    if (this.worldId === id) return;
    this.worldId = id;
    const { default: WorldClass } = await (LOADERS[id] ?? LOADERS.garden)();
    if (this.worldId !== id) return; // 読み込み中に別のワールドが選ばれた
    if (this.world) this.scene.remove(this.world.root);
    this.WorldClass = WorldClass;
    this.world = new WorldClass(this.scene);
    this.applyTheme();
    this.resize();
    this.start();
  }

  // ライト／ダークで空と光を変える（ダークは夕暮れ・夜）
  applyTheme() {
    if (!this.WorldClass) return;
    const t = this.WorldClass.theme[this.darkScheme.matches ? 'dark' : 'light'];
    const sky = new THREE.Color(t.sky);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, 24, 44);
    this.hemi.intensity = t.hemi;
    this.sun.color.set(t.sun);
    this.sun.intensity = t.sunIntensity;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.draw(performance.now());
  }

  setMinutes(minutes) {
    this.minutes = minutes;
    if (this.reducedMotion.matches) this.draw(performance.now());
  }

  start() {
    if (this.running || !this.world) return;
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
  }

  draw(now) {
    if (!this.world) return;
    const animate = !this.reducedMotion.matches;
    const time = now / 1000;
    const cam = this.WorldClass.camera;
    // 縦長の画面でも全体が入るように、遠ざける
    const d = cam.distance / Math.min(1, this.camera.aspect / 1.4);
    // full：ぐるっと回る、swing：正面から左右にゆっくり振る（水槽など）。動きを減らす設定では止める
    const angle = cam.orbit === 'full' ? (animate ? time * 0.05 : 0.6) : Math.PI / 2 + (animate ? Math.sin(time * 0.08) * 0.5 : 0.25);
    this.camera.position.set(Math.cos(angle) * d, cam.target[1] + d * cam.height, Math.sin(angle) * d);
    this.camera.lookAt(...cam.target);
    this.world.update(this.minutes, time, animate);
    this.renderer.render(this.scene, this.camera);
  }
}

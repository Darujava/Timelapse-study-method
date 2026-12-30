// ワールドの見本：図鑑の小さな画像と、つまんで回せる3Dの見本（育ち具合を変えられる）
// 群島とは別の、小さな描画を1つだけ使い回す
import { THREE, group } from '../world/kit.js';
import { LOADERS, buildWorld } from './loaders.js';
import { getWorld } from '../world/worlds.js';
import { TIMES } from './environment.js';
import { Sky } from './sky.js';
import { setAmbient } from '../world/surface.js';

// 図鑑の一覧の画像（前もって作ってある）。このファイルと同じ版の印を付けて、古い画像が残らないようにする
export const thumbUrl = (id) => new URL(`../../icons/worlds/${id}.jpg${new URL(import.meta.url).search}`, import.meta.url).href;

export class WorldPreview {
  constructor() {
    this.live = null;
    this.ready = false;
  }

  // 最初に使うときに準備する（ページを開くのを遅らせない）
  prepare() {
    if (this.ready) return;
    this.ready = true;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'wp-preview-canvas';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    // 影は描き直しが重いので、毎回ではなく何回かに1回だけ描き直す（draw）
    this.renderer.shadowMap.autoUpdate = false;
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
    this.current = null; // { holder, world, minutes }
    this.controls = null;
    this.running = false;
  }

  // shadow：影も描き直すか
  draw(shadow = true) {
    if (shadow) this.renderer.shadowMap.needsUpdate = true;
    setAmbient(TIMES.day);
    this.renderer.render(this.scene, this.camera);
  }

  async show(id, minutes) {
    this.clear();
    const holder = group();
    const token = (this.token = {});
    const world = await buildWorld(id, holder);
    if (this.token !== token) return null; // 待っている間に、別のワールドに変わった
    this.scene.add(holder);
    this.current = { holder, world, minutes, id };
    world.update(minutes, 0, false);
    return this.current;
  }

  clear() {
    this.token = null;
    if (this.current) {
      this.scene.remove(this.current.holder);
      // 使い終わった形を GPU から片づける
      this.current.holder.traverse((o) => !o.geometry?.userData.shared && o.geometry?.dispose());
    }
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

  // 完成した姿の小さな画像。tools/make_thumbs.js が、図鑑の一覧用の画像を作るのに使う
  async snapshot(id, minutes) {
    this.prepare();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(640, 400, false);
    this.camera.aspect = 640 / 400;
    this.camera.updateProjectionMatrix();
    await this.show(id, minutes);
    this.frame();
    this.draw();
    return this.canvas.toDataURL('image/jpeg', 0.85);
  }

  // つまんで回せる見本を container に出す
  async startLive(container, id, minutes) {
    const live = { container, id, minutes };
    this.live = live;
    // 3D の組み立ては重いので、先に画像を見せてから始める
    container.style.backgroundImage = `url(${thumbUrl(id)})`;
    container.replaceChildren();
    await new Promise((done) => setTimeout(done, 80));
    if (this.live !== live) return;
    this.prepare();
    await LOADERS[id]?.();
    if (this.live !== live) return;
    this.canvas.style.opacity = '0';
    container.replaceChildren(this.canvas);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.fit(container);
    // シートの大きさが変わったら、描く大きさも合わせる
    this.resizeObserver ??= new ResizeObserver(() => this.live && this.fit(this.live.container));
    this.resizeObserver.disconnect();
    this.resizeObserver.observe(container);
    if (!(await this.show(id, live.minutes))) return;
    this.frame();
    if (!this.controls) {
      this.controls = new THREE.OrbitControls(this.camera, this.canvas);
      Object.assign(this.controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.35 });
    }
    Object.assign(this.controls, { minDistance: this.distance * 0.25, maxDistance: this.distance * 1.8 });
    this.controls.target.copy(this.target);
    this.controls.update();
    // 描く準備（シェーダー）ができてから、画像と入れ替える
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.live !== live) return;
    this.draw();
    this.canvas.style.opacity = '';
    if (this.running) return;
    this.running = true;
    this.frames = 0;
    const loop = (now) => {
      if (!this.live || document.hidden) {
        this.running = false;
        return;
      }
      this.controls.update();
      if (this.current) this.current.world.update(this.current.minutes, now / 1000, !matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.draw(this.frames % 4 === 0);
      this.frames += 1;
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

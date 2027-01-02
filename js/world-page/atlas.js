// Atlas：世界の名所を探す・集める、回せる地球儀
// 絵は icons/atlas/（衛星写真・標高・海の深さから前もって作ったもの）。近づくと、見えている所だけ
// 細かい絵を重ねる（globe-tiles.js）。動いている間だけ描く
import { THREE } from '../world/kit.js';
import { PLACES, REGIONS } from '../world/places.js';
import { escapeHtml } from '../ui.js';
import { GlobeTiles } from './globe-tiles.js';
import { shareTouches } from './touch-layer.js';

const MERGE = 40; // これより近いピンは、1つにまとめる（px）
const image = (name) => new URL(`../../icons/atlas/${name}${new URL(import.meta.url).search}`, import.meta.url).href;

function onGlobe(lat, lon, r = 1) {
  const a = THREE.MathUtils.degToRad(lat);
  const b = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)).multiplyScalar(r);
}

const GLOBE = {
  vertexShader: 'varying vec2 vUv;\nvarying vec3 vAt;\nvoid main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
uniform sampler2D uMap, uSea;
uniform vec3 uSun;
uniform vec4 uBox; // 地球全体の絵の中で、この面が受け持つ所（左・下・幅・高さ）
uniform float uFade;
varying vec2 vUv;
varying vec3 vAt;
void main() {
  vec3 n = normalize(vAt);
  vec3 v = normalize(cameraPosition - vAt);
  float day = smoothstep(-0.25, 0.75, dot(n, uSun));
  vec3 c = texture2D(uMap, vUv).rgb * (0.12 + day * 1.1);
  float shine = max(dot(n, normalize(uSun + v)), 0.0);
  // 海のてり返し。近づいたときは、海の色が見えるように弱くする
  float glare = mix(0.3, 1.0, smoothstep(1.7, 3.6, length(cameraPosition)));
  c += glare * texture2D(uSea, uBox.xy + vUv * uBox.zw).r * vec3(1.0, 0.95, 0.82) * (pow(shine, 90.0) * 0.35 + pow(shine, 14.0) * 0.08);
  // 縁は大気で青くかすむ
  c = mix(c, vec3(0.30, 0.58, 0.92) * (0.15 + day), pow(1.0 - max(dot(n, v), 0.0), 2.6) * 0.75);
  gl_FragColor = vec4(c, uFade);
  #include <colorspace_fragment>
}`,
};

const HALO = {
  vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
uniform vec3 uSun;
varying vec3 vAt;
void main() {
  vec3 d = normalize(vAt - cameraPosition);
  float away = length(cross(cameraPosition, d)); // 視線が地球の中心からどれだけ離れているか
  float a = exp(-max(away - 1.0, 0.0) * 34.0) * smoothstep(1.14, 1.08, away);
  gl_FragColor = vec4(vec3(0.28, 0.55, 0.95) * a * smoothstep(-0.5, 0.6, dot(normalize(vAt), uSun)) * 0.9, 1.0);
  #include <colorspace_fragment>
}`,
};

function stars() {
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = [];
  const color = [];
  for (let i = 0; i < 1400; i++) {
    const y = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const k = Math.sqrt(1 - y * y);
    at.push(k * Math.cos(a) * 40, y * 40, k * Math.sin(a) * 40);
    const b = 0.15 + r() ** 4 * 0.85;
    color.push(b, b, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(color), 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true }));
}

export class Atlas {
  // stateOf(place)：{ key: 'active'|'done'|'open'|'soon', share, note, thumb }
  constructor({ canvas, pins, stateOf, onPlace, onCluster, reducedMotion }) {
    Object.assign(this, { canvas, pinBox: pins, stateOf, onPlace, onCluster, reducedMotion });
    this.open = false;
    this.places = PLACES.map((p) => ({ ...p, at: onGlobe(p.lat, p.lon, 1.002) }));
    this.buttons = new Map(); // ピンの中身（名所の並び） → button
    this.flight = null;
    this.frameAsked = false;
  }

  // はじめて開くときに準備する
  prepare() {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor('#050a14');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
    this.sun = { value: new THREE.Vector3(1, 0, 0) };
    const loader = new THREE.TextureLoader();
    const redraw = () => this.wake();
    const map = loader.load(image('earth.jpg'), redraw);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const sea = { value: loader.load(image('sea.jpg'), redraw) };
    const surface = (map, box, options) => new THREE.ShaderMaterial({ ...GLOBE, uniforms: { uMap: { value: map }, uSea: sea, uSun: this.sun, uBox: { value: box }, uFade: { value: 1 } }, ...options });
    // 細かい絵は、もとの球と同じ面に重なるので、奥行きを比べずに段の順で上から塗る
    this.tiles = new GlobeTiles({ material: (map, box) => surface(map, box, { transparent: true, depthTest: false, depthWrite: false }), redraw, reducedMotion: this.reducedMotion });
    this.scene.add(
      stars(),
      new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), surface(map, [0, 0, 1, 1])),
      this.tiles.group,
    );
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.14, 64, 48), new THREE.ShaderMaterial({ ...HALO, uniforms: { uSun: this.sun }, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.renderOrder = 10; // 細かい絵のあと
    this.scene.add(halo);
    this.controls = new THREE.OrbitControls(this.camera, this.canvas);
    Object.assign(this.controls, { enablePan: false, enableDamping: !this.reducedMotion(), dampingFactor: 0.08, minDistance: 1.7, maxDistance: 9, minPolarAngle: 0.25, maxPolarAngle: Math.PI - 0.25 });
    this.controls.addEventListener('start', () => (this.flight = null));
    this.controls.addEventListener('change', () => this.wake());
    shareTouches(this.canvas, this.pinBox);
    new ResizeObserver(() => this.resize()).observe(this.canvas);
  }

  show(lat, lon) {
    this.prepare();
    this.open = true;
    this.resize();
    this.camera.position.copy(onGlobe(lat, lon, this.restDistance));
    this.controls.update();
    this.wake();
  }

  hide() {
    this.open = false;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 縦長の画面では、地球が少しはみ出すくらいまで大きく見せる
    this.restDistance = Math.min(8, Math.max(4.4, 2.5 / this.camera.aspect));
    this.camera.updateProjectionMatrix();
    this.wake();
  }

  // 緯度・経度を正面にして見る
  flyTo(lat, lon, distance = this.camera.position.length()) {
    const from = new THREE.Spherical().setFromVector3(this.camera.position);
    const to = new THREE.Spherical().setFromVector3(onGlobe(lat, lon, distance));
    // 近い方へ回る
    to.theta = from.theta + ((((to.theta - from.theta) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.flight = { from, to, start: performance.now(), duration: this.reducedMotion() ? 0 : 900 };
    this.wake();
  }

  zoom(factor) {
    const { minDistance, maxDistance } = this.controls;
    const d = THREE.MathUtils.clamp(this.camera.position.length() * factor, minDistance, maxDistance);
    this.camera.position.setLength(d);
    this.controls.update();
    this.wake();
  }

  turn(dLon, dLat) {
    const s = new THREE.Spherical().setFromVector3(this.camera.position);
    s.theta += dLon;
    s.phi = THREE.MathUtils.clamp(s.phi + dLat, this.controls.minPolarAngle, this.controls.maxPolarAngle);
    this.camera.position.setFromSpherical(s);
    this.controls.update();
    this.wake();
  }

  wake() {
    if (this.frameAsked || !this.open) return;
    this.frameAsked = true;
    requestAnimationFrame((now) => {
      this.frameAsked = false;
      if (this.open) this.draw(now);
    });
  }

  draw(now) {
    const f = this.flight;
    if (f) {
      const t = f.duration ? Math.min(1, (now - f.start) / f.duration) : 1;
      const e = 1 - (1 - Math.max(0, t)) ** 3;
      const mix = THREE.MathUtils.lerp;
      this.camera.position.setFromSpherical(new THREE.Spherical(mix(f.from.radius, f.to.radius, e), mix(f.from.phi, f.to.phi, e), mix(f.from.theta, f.to.theta, e)));
      if (t >= 1) this.flight = null;
      this.wake();
    }
    // 指の下の地面が、指と同じだけ動く速さ（画面の高さぶんの指の動き ＝ 画面の高さに写る地面の長さ）
    this.controls.rotateSpeed = ((this.camera.position.length() - 1) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.PI;
    this.controls.update(); // なめらかに止まる間は change が出て、次のコマも描く
    this.camera.updateMatrixWorld();
    // 太陽は、いつも見ている側の左上にある
    this.sun.value.set(-0.55, 0.45, 0.8).applyQuaternion(this.camera.quaternion).normalize();
    if (this.tiles.update(this.camera, this.canvas.height, now)) this.wake();
    this.renderer.render(this.scene, this.camera);
    this.placePins();
  }

  // 見えている名所を、近いものどうしまとめてピンにする
  placePins() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const eye = this.camera.position;
    const groups = [];
    const rank = { active: 0, done: 1, open: 2, soon: 3 };
    const seen = this.places
      .filter((p) => p.at.dot(eye) > 1.12) // 地平線の少し手前まで
      .map((place) => {
        const v = place.at.clone().project(this.camera);
        return { place, state: this.stateOf(place), x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
      })
      .filter((p) => p.x > -20 && p.x < w + 20 && p.y > -20 && p.y < h + 20)
      .sort((a, b) => rank[a.state.key] - rank[b.state.key]);
    for (const p of seen) {
      const near = groups.find((g) => Math.hypot(g.x - p.x, g.y - p.y) < (rank[g.state.key] < 2 ? MERGE * 1.6 : MERGE));
      if (near) near.members.push(p);
      else groups.push({ ...p, members: [p] });
    }

    const used = new Set();
    const boxes = groups.map((g) => ({ l: g.x - 14, r: g.x + 14, t: g.y - 14, b: g.y + 14 }));
    groups.forEach((g, i) => {
      const key = g.members.map((m) => m.place.name).join('|');
      used.add(key);
      let button = this.buttons.get(key);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'at-pin';
        this.pinBox.append(button);
        this.buttons.set(key, button);
      }
      this.fillPin(button, g);
      button.style.transform = `translate(${g.x}px, ${g.y}px)`;
      // 名前がほかのピンや名前に重なるときは、出さない（押せば分かる）
      const wide = g.text.length * 13 + 10;
      const big = g.members[0].state.key === 'active' || g.members[0].state.key === 'done';
      const spots = big ? [{ side: 'below', l: g.x - wide / 2, r: g.x + wide / 2, t: g.y + 28, b: g.y + 62 }] : [
        { side: 'right', l: g.x + 14, r: g.x + 14 + wide, t: g.y - 10, b: g.y + 10 },
        { side: 'left', l: g.x - 14 - wide, r: g.x - 14, t: g.y - 10, b: g.y + 10 },
      ];
      const free = big ? spots[0] : spots.find((s) => s.l > 2 && s.r < w - 2 && boxes.every((b, k) => k === i || s.r < b.l || s.l > b.r || s.b < b.t || s.t > b.b));
      button.dataset.side = free?.side ?? 'none';
      if (free) boxes.push(free);
    });
    for (const [key, button] of this.buttons) {
      if (used.has(key)) continue;
      button.remove();
      this.buttons.delete(key);
    }
  }

  fillPin(button, g) {
    const { place, state } = g.members[0];
    const many = g.members.length;
    g.text = many > 1 && state.key !== 'active' && state.key !== 'done' ? `${place.name} ほか${many - 1}` : place.name;
    const note = many > 1 && g.text === place.name ? `${state.note}・ほか${many - 1}` : state.note;
    const stamp = `${state.key}|${state.share}|${g.text}|${note}`;
    if (button.dataset.stamp === stamp) return;
    button.dataset.stamp = stamp;
    button.dataset.state = state.key;
    const big = state.key === 'active' || state.key === 'done';
    button.innerHTML = `<span class="at-mark" style="--share:${Math.round((state.share ?? 0) * 100)}%">${big ? '<i></i>' : many > 1 ? many : ''}</span><span class="at-name">${escapeHtml(g.text)}${big ? `<small>${escapeHtml(note)}</small>` : ''}</span>`;
    if (big) button.querySelector('i').style.backgroundImage = `url(${state.thumb})`;
    button.setAttribute('aria-label', many > 1 ? `${place.name}と、ほか${many - 1}か所を見る` : `${place.name}（${state.note}）`);
    button.onclick = () => (many > 1 ? this.onCluster(g.members.map((m) => m.place)) : this.onPlace(place));
  }
}

export { REGIONS, PLACES };

// 空と雲と、空の光（まわりの明るさ・映り込み）
import { THREE, rng } from '../world/kit.js';
import { noiseTexture } from '../world/surface.js';

// ---- 空：地平線から天頂へのグラデーション、太陽のにじみ、高い雲 ----
export class Sky {
  constructor(scene) {
    this.uniforms = {
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uCloud: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uCover: { value: 0.5 },
      uDisc: { value: 1 },
      uNoise: { value: noiseTexture() },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
varying vec3 vDir;
uniform vec3 uTop, uHorizon, uGlow, uCloud, uSunDir;
uniform float uCover, uDisc;
uniform sampler2D uNoise;
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uTop, 1.0 - exp(-up * 2.8));
  float s = max(dot(d, uSunDir), 0.0);
  c += uGlow * (pow(s, 6.0) * 0.22 + pow(s, 48.0) * 0.45);
  // 高い空の薄い雲（遠くほど細かく、地平線では霞む）
  vec2 p = d.xz / (up + 0.12);
  float n = texture2D(uNoise, p * 0.05).r * 0.62 + texture2D(uNoise, p * 0.17 + 0.3).g * 0.38;
  float cloud = smoothstep(1.0 - uCover, 1.25 - uCover, n) * smoothstep(0.05, 0.32, up);
  c = mix(c, uCloud + uGlow * pow(s, 8.0) * 0.5, cloud * 0.75);
  c += uGlow * smoothstep(0.9994, 0.9998, s) * 9.0 * uDisc;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
    this.dome.scale.setScalar(1000);
    this.dome.renderOrder = 2; // 島と海のあとに、残った所だけ塗る（軽い）
    this.dome.frustumCulled = false;
    this.scene = scene;
    scene.add(this.dome);
    this.maps = new Map(); // 時間帯 → 空の光
  }

  set(key, t) {
    const u = this.uniforms;
    u.uTop.value.set(t.skyTop);
    u.uHorizon.value.set(t.horizon);
    u.uGlow.value.set(t.glow);
    u.uCloud.value.set(t.cloud);
    u.uCover.value = t.cover;
    u.uSunDir.value.set(...t.sunPos).normalize();
    this.key = key;
  }

  // 空そのものを光源にする（時間帯ごとに1回だけ作る）
  light(renderer) {
    if (!this.maps.has(this.key)) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const scene = new THREE.Scene();
      const dome = new THREE.Mesh(this.dome.geometry, this.dome.material);
      dome.scale.setScalar(50);
      scene.add(dome);
      this.uniforms.uDisc.value = 0; // 太陽そのものは平行光で照らすので入れない
      this.maps.set(this.key, pmrem.fromScene(scene, 0.02, 0.1, 100).texture);
      this.uniforms.uDisc.value = 1;
      pmrem.dispose();
    }
    return this.maps.get(this.key);
  }
}

// ---- 雲：輪郭のちぎれた柔らかな粒を重ねる ----
// puffs：[{ position: [x, y, z], size, shade }]。shade は 0（影）〜 1（日なた）
export const cloudUniforms = {
  uLit: { value: new THREE.Color('#ffffff') },
  uShade: { value: new THREE.Color('#8fa3b8') },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uNoise: { value: null },
};

// island：下に島がある霧なら、その半径（0 なら海の上）
const cloudMaterials = new Map();
function cloudMat(island) {
  cloudUniforms.uNoise.value = noiseTexture();
  if (cloudMaterials.has(island)) return cloudMaterials.get(island);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...cloudUniforms, uIsland: { value: island } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute vec3 aCenter;
attribute vec3 aInfo; // 大きさ, 明るさ, 種
varying vec2 vUv;
varying vec3 vInfo;
varying float vHeight;
varying vec3 vSunView;
varying float vNear;
varying vec2 vFlat;
uniform vec3 uSun;
void main() {
  vUv = position.xy;
  vInfo = aInfo;
  vec4 world = modelMatrix * vec4(aCenter, 1.0);
  vec4 mv = viewMatrix * world;
  mv.xyz += vec3(position.xy * aInfo.x * vec2(1.0, 0.78), 0.0);
  vec3 at = (inverse(viewMatrix) * mv).xyz;
  vHeight = at.y;
  vFlat = at.xz - modelMatrix[3].xz;
  vSunView = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  vNear = smoothstep(3.0, 12.0, -mv.z); // カメラのすぐ前では消す
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
varying vec2 vUv;
varying vec3 vInfo;
varying float vHeight;
varying vec3 vSunView;
varying float vNear;
varying vec2 vFlat;
uniform vec3 uLit, uShade;
uniform float uIsland;
uniform sampler2D uNoise;
void main() {
  vec2 seed = vec2(vInfo.z * 0.37, vInfo.z * 0.71);
  float r = length(vUv);
  vec4 a = texture2D(uNoise, vUv * 0.16 + seed);
  vec4 b = texture2D(uNoise, vUv * 0.42 + seed.yx);
  float n = a.r * 0.6 + b.g * 0.4;
  float body = 1.0 - smoothstep(0.18, 0.98, r + (n - 0.5) * 0.95);
  // 地面や海と交わる所に切り口が見えないように、近づくほど薄くする
  float ground = mix(0.12, -1.3, smoothstep(uIsland - 0.5, uIsland + 0.9, length(vFlat)));
  float alpha = body * 0.72 * vNear * smoothstep(ground, ground + 1.2, vHeight);
  if (alpha < 0.006) discard;
  // ふくらみに合わせた陰影
  vec3 bulge = normalize(vec3(vUv + (vec2(a.g, b.r) - 0.5) * 0.9, sqrt(max(0.06, 1.0 - min(1.0, r * r)))));
  float light = clamp(dot(bulge, vSunView) * 0.42 + 0.42 + (n - 0.5) * 0.5, 0.0, 1.0) * mix(0.5, 1.0, vInfo.y);
  gl_FragColor = vec4(mix(uShade, uLit, light), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  cloudMaterials.set(island, material);
  return material;
}

export class CloudBank {
  constructor(puffs, { island = -10 } = {}) {
    this.puffs = puffs;
    const n = puffs.length;
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const position = new Float32Array(n * 12);
    const center = new Float32Array(n * 12);
    const info = new Float32Array(n * 12);
    puffs.forEach((p, i) => {
      quad.forEach(([x, y], k) => {
        const at = (i * 4 + k) * 3;
        position.set([x, y, 0], at);
        center.set(p.position, at);
        info.set([p.size, p.shade ?? 1, (i * 0.618) % 1], at);
      });
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
    this.index = new Uint16Array(n * 6);
    geo.setIndex(new THREE.BufferAttribute(this.index, 1));
    this.mesh = new THREE.Mesh(geo, cloudMat(island));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.order = puffs.map((_, i) => i);
    this.depth = new Float32Array(n);
    this.eye = new THREE.Vector3();
  }

  // 奥の粒から順に描く
  sort(camera) {
    const eye = this.mesh.worldToLocal(this.eye.copy(camera.position));
    this.puffs.forEach(({ position: [x, y, z] }, i) => (this.depth[i] = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2));
    this.order.sort((a, b) => this.depth[b] - this.depth[a]);
    this.order.forEach((i, k) => {
      const v = i * 4;
      this.index.set([v, v + 1, v + 2, v, v + 2, v + 3], k * 6);
    });
    this.mesh.geometry.index.needsUpdate = true;
  }
}

// 空に浮かぶ積雲ひとつ
export function cumulus(r) {
  const puffs = [];
  const count = 26 + Math.floor(r() * 14);
  const long = 4.5 + r() * 3.5;
  for (let k = 0; k < count; k++) {
    const t = r() * 2 - 1;
    const top = Math.sqrt(1 - t * t);
    const y = r() ** 1.4 * top * 3.4;
    puffs.push({ position: [t * long, y, (r() - 0.5) * 3.6 * top], size: 1.5 + top * 1.5 + r() * 0.8, shade: 0.35 + Math.min(1, y / 2.4) * 0.65 });
  }
  return new CloudBank(puffs);
}

// 島をつつむ霧の輪
export function mistRing() {
  const r = rng(31);
  const puffs = [];
  const COUNT = 48; // 半透明の重なりは描画が重いので、数は控えめにして1つを大きくする
  for (let k = 0; k < COUNT; k++) {
    const a = (k / COUNT) * Math.PI * 2 + r() * 0.2;
    const d = 4.3 + r() * 2.6;
    const y = 0.1 + r() ** 1.6 * 2.3;
    puffs.push({ position: [Math.cos(a) * d, y, Math.sin(a) * d], size: 1.6 + r() * 1.35, shade: 0.45 + Math.min(1, y / 1.6) * 0.55 });
  }
  return new CloudBank(puffs, { island: 6.4 });
}

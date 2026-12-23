// 海：細かな波と空の映り込み。島のまわりは浅く、波打ち際に白い泡が寄せる
import { THREE } from '../world/kit.js';
import { clock, noiseTexture, rippleTexture } from '../world/surface.js';
import { SEA_LEVEL, fbm3 } from '../world/nature.js';

// 空の映り込み（sky.js の空と同じ計算を、雲なしで行う）。
// 環境マップを読むより軽いので、画面の大半を占める海ではこちらを使う
const skyLight = {
  uTop: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color() },
  uAmbient: { value: 1 },
};
const haze = { value: new THREE.Color() }; // 水平線の霞の色（空の地平線と同じ）

function waterMaterial({ shore = false } = {}) {
  const material = new THREE.MeshLambertMaterial({ color: '#0f4a63', transparent: shore, depthWrite: !shore });
  const uniforms = {
    uTime: clock,
    uRipple: { value: rippleTexture() },
    uNoise: { value: noiseTexture() },
    uHaze: haze,
    ...skyLight,
    uShallow: { value: new THREE.Color('#3d9a9a') },
  };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea;${shore ? '\nattribute float aShore;\nvarying float vShore;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xyz;${shore ? '\nvShore = aShore;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSea;
${shore ? 'varying float vShore;' : ''}
uniform float uTime;
uniform sampler2D uRipple, uNoise;
uniform vec3 uShallow, uHaze, uTop, uGlow, uSunDir, uSunColor;
uniform float uAmbient;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 seaP = vSea.xz;
float seaFar = length(vViewPosition);
// 潮の流れでできる、ゆるい色むら
float seaPatch = texture2D(uNoise, seaP * 0.006 + uTime * 0.0006).r;
diffuseColor.rgb *= 0.78 + seaPatch * 0.5;
${
  shore
    ? `float wob = texture2D(uNoise, seaP * 0.11 + uTime * 0.004).r - 0.5;
float lace = texture2D(uNoise, seaP * 0.42 + vec2(uTime * 0.012, -uTime * 0.009)).b;
float near = 1.0 - smoothstep(0.0, 1.0, vShore + wob * 0.3);
float s = vShore + wob * 0.16;
float edge = (1.0 - smoothstep(0.03, 0.17, s)) * smoothstep(0.42, 0.8, lace + 0.24);
// 沖から寄せてくる波のすじ
float phase = fract(uTime * 0.07 + wob * 0.5);
float line = 1.0 - smoothstep(0.0, 0.035, abs(s - mix(0.62, 0.08, phase)));
float foam = max(edge, line * smoothstep(0.5, 0.85, lace + 0.12) * sin(phase * 3.1416) * 0.6);
diffuseColor.rgb = mix(mix(diffuseColor.rgb, uShallow, near * 0.8), vec3(0.93, 0.96, 0.96), foam);
diffuseColor.a = max(near * near * 0.95, foam);`
    : ''
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 w1 = texture2D(uRipple, seaP * 0.035 + vec2(uTime * 0.0050, uTime * 0.0032)).xy - 0.5;
vec2 w2 = texture2D(uRipple, seaP.yx * 0.11 - vec2(uTime * 0.0090, uTime * 0.0060)).xy - 0.5;
vec2 w3 = texture2D(uRipple, seaP * 0.31 + vec2(-uTime * 0.0150, uTime * 0.0190)).xy - 0.5;
// 遠くの細かな波は、ちらつかないように均す
float calm = exp(-seaFar * 0.011);
vec2 slope = w1 * 0.34 + w2 * 0.30 * mix(0.35, 1.0, calm) + w3 * 0.24 * calm;
normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`,
      )
      // 霞は色の仕上げの前にかけて、水平線で空の色とぴったりつなげる
      .replace('#include <fog_fragment>', '')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, smoothstep(fogNear, fogFar, vFogDepth));\n#include <tonemapping_fragment>')
      .replace(
        '#include <opaque_fragment>',
        `vec3 seaN = normalize(vec3(-slope.x, 1.0, -slope.y));
vec3 seaV = normalize(cameraPosition - vSea);
vec3 seaR = reflect(-seaV, seaN);
float rise = max(seaR.y, 0.0);
float toSun = max(dot(seaR, uSunDir), 0.0);
vec3 mirror = mix(uHaze, uTop, 1.0 - exp(-rise * 2.8)) + uGlow * (pow(toSun, 6.0) * 0.22 + pow(toSun, 48.0) * 0.45);
float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(seaN, seaV), 0.0), 5.0);
fresnel = min(fresnel, 0.62)${shore ? ' * (1.0 - foam)' : ''}; // 波が荒いぶん、遠くでも鏡にはならない
outgoingLight += diffuseColor.rgb * uAmbient * mix(uHaze, uTop, 0.55) * 0.7;
outgoingLight = mix(outgoingLight, mirror * uAmbient, fresnel);
outgoingLight += uSunColor * pow(toSun, mix(60.0, 260.0, calm)) * 0.55${shore ? ' * (1.0 - foam)' : ''};
#include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => (shore ? 'shore' : 'sea');
  return material;
}

let shoreMaterial = null;

export class Water {
  constructor(scene) {
    const geo = new THREE.CircleGeometry(900, 64);
    geo.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(geo, waterMaterial());
    this.sea.position.y = SEA_LEVEL;
    this.sea.receiveShadow = true;
    this.sea.renderOrder = 1; // 島のあとに塗る（隠れる所を描かずにすむ）
    scene.add(this.sea);
    shoreMaterial ??= waterMaterial({ shore: true });
  }

  setColors(t, sunDir) {
    const deep = t.sea;
    const shallow = t.shallow;
    haze.value.set(t.horizon);
    skyLight.uTop.value.set(t.skyTop);
    skyLight.uGlow.value.set(t.glow);
    skyLight.uSunDir.value.copy(sunDir);
    skyLight.uSunColor.value.set(t.sun).multiplyScalar(t.sunIntensity);
    skyLight.uAmbient.value = t.ambient;
    this.sea.material.color.set(deep);
    shoreMaterial.color.set(deep);
    shoreMaterial.userData.uniforms.uShallow.value.set(shallow);
  }
}

// 島の輪郭にそった、浅瀬と波打ち際
export function shoreline(outline) {
  const n = outline.length;
  const RINGS = 10;
  const WIDTH = 3.4;
  const cx = outline.reduce((a, p) => a + p[0], 0) / n;
  const cz = outline.reduce((a, p) => a + p[1], 0) / n;
  const pos = [];
  const shore = [];
  const index = [];
  for (let j = 0; j <= RINGS; j++) {
    const t = j / RINGS;
    outline.forEach(([x, z]) => {
      const len = Math.hypot(x - cx, z - cz) || 1;
      const out = -0.3 + t * (WIDTH + 0.3) * (1 + fbm3(x * 0.4, 9, z * 0.4, 2) * 0.5);
      pos.push(x + ((x - cx) / len) * out, 0, z + ((z - cz) / len) * out);
      shore.push(t);
    });
    if (j === RINGS) continue;
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      index.push(a, a + n, b, b, a + n, b + n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('aShore', new THREE.BufferAttribute(new Float32Array(shore), 1));
  geo.setIndex(index);
  shoreMaterial ??= waterMaterial({ shore: true });
  shoreMaterial.side = THREE.DoubleSide;
  const m = new THREE.Mesh(geo, shoreMaterial);
  m.position.y = SEA_LEVEL + 0.025;
  m.receiveShadow = true;
  m.renderOrder = 2;
  return m;
}

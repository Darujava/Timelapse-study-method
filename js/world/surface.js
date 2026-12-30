// 材質の質感：ノイズの模様を貼り、色むらと細かな凹凸を付ける。
// 絵のファイルは使わず、起動時に1枚だけ作ったノイズを全部の材質で使い回す（軽い）
import * as THREE from '../../vendor/three.js';
import { detailTexture, foliageTexture, pictureGain } from './foliage.js';

const SIZE = 256;

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// period で繰り返す、なめらかなノイズ（0〜1）
function tileNoise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const at = (i, j) => hash((((x0 + i) % period) + period) % period, (((y0 + j) % period) + period) % period, seed);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

function fbm(u, v, base, octaves, seed, ridged = false) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const p = base << o;
    let n = tileNoise(u * p, v * p, p, seed + o);
    if (ridged) n = 1 - Math.abs(n * 2 - 1);
    sum += n * amp;
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}

function texture(data) {
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
const stretch = (v, k) => (v - 0.5) * k + 0.5;

// r：大きなむら、g：細かなむら、b：ひび・筋、a：つぶつぶ
let noise = null;
export function noiseTexture() {
  if (noise) return noise;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = (y * SIZE + x) * 4;
      data[i] = byte(stretch(fbm(u, v, 4, 5, 11), 1.7));
      data[i + 1] = byte(stretch(fbm(u, v, 16, 4, 23), 1.6));
      data[i + 2] = byte(fbm(u, v, 6, 5, 37, true));
      data[i + 3] = byte(stretch(fbm(u, v, 64, 2, 53), 1.5));
    }
  }
  noise = texture(data);
  return noise;
}

// 水面のさざ波（法線の模様）
let ripple = null;
export function rippleTexture() {
  if (ripple) return ripple;
  const h = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) h[y * SIZE + x] = fbm(x / SIZE, y / SIZE, 6, 5, 71, true) * 0.55 + fbm(x / SIZE, y / SIZE, 5, 4, 83) * 0.45;
  const at = (x, y) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      data[i] = byte(0.5 + (at(x - 1, y) - at(x + 1, y)) * 4);
      data[i + 1] = byte(0.5 + (at(x, y - 1) - at(x, y + 1)) * 4);
      data[i + 2] = byte(at(x, y));
      data[i + 3] = 255;
    }
  }
  ripple = texture(data);
  return ripple;
}

// 風と波の時計（環境が毎フレーム進める）
export const clock = { value: 0 };

// 空と地面からの光。つやのない材質は、環境マップを読む代わりにこの2色で照らす（ずっと軽い）。
// 群島と図鑑の見本で時間帯が違うことがあるので、どちらも描く直前に setAmbient を呼ぶ
const ambient = { uSkyLight: { value: new THREE.Color() }, uGroundLight: { value: new THREE.Color() } };
export function setAmbient({ skyTop, horizon, cloud, ambient: strength }) {
  ambient.uSkyLight.value.set(horizon).lerp(cloudColor.set(cloud), 0.3).lerp(topColor.set(skyTop), 0.42).multiplyScalar(strength * 0.85);
  ambient.uGroundLight.value.set(horizon).multiplyScalar(strength * 0.55);
}
const cloudColor = new THREE.Color();
const topColor = new THREE.Color();
const AMBIENT_HEAD = '\nuniform vec3 uSkyLight, uGroundLight;';
const AMBIENT_LIGHT = 'reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(uGroundLight, uSkyLight, inverseTransformDirection(normal, viewMatrix).y * 0.5 + 0.5);';

// 質感の種類。scale：模様の細かさ [x, y, z]、tint：色むら、bump：凹凸、crack：ひび・筋の濃さ
// fine：近くで見える細かな模様 [種類（r 草・g 土・b 割れ目・a つぶ）, 細かさ, 濃さ, 凹凸]
const SURFACES = {
  plain: { scale: [0.45, 0.45, 0.45], tint: 0.16, bump: 0, crack: 0 }, // 色むらだけ（軽い）
  grass: { scale: [0.22, 0.22, 0.22], tint: 0.42, bump: 0.028, crack: 0, fine: ['r', 0.85, 0.65, 0.01] },
  soil: { scale: [0.35, 0.35, 0.35], tint: 0.34, bump: 0.03, crack: 0.2, fine: ['g', 0.8, 0.7, 0.01] },
  rock: { scale: [0.3, 0.42, 0.3], tint: 0.38, bump: 0.075, crack: 0.45, fine: ['b', 0.62, 0.95, 0.022] },
  stone: { scale: [0.7, 0.7, 0.7], tint: 0.28, bump: 0.02, crack: 0.12, fine: ['a', 0.9, 0.5, 0.006] },
  bark: { scale: [1.1, 0.22, 1.1], tint: 0.5, bump: 0.05, crack: 0.6, fine: ['b', 1.6, 0.5, 0.008] },
  wood: { scale: [1.0, 1.0, 1.0], tint: 0.28, bump: 0.01, crack: 0.25, fine: ['a', 1.6, 0.25, 0.002] },
  thatch: { scale: [0.9, 0.9, 0.9], tint: 0.42, bump: 0.012, crack: 0.35, fine: ['r', 1.6, 0.8, 0.008] },
  hide: { scale: [0.9, 0.9, 0.9], tint: 0.34, bump: 0.012, crack: 0.25, fine: ['b', 2.4, 0.4, 0.005] },
  fur: { scale: [0.9, 0.9, 0.9], tint: 0.3, bump: 0.01, crack: 0.15, fine: ['r', 2.2, 0.3, 0.005] },
  sand: { scale: [0.6, 0.6, 0.6], tint: 0.12, bump: 0.012, crack: 0, fine: ['a', 1.1, 0.22, 0.004] },
  snow: { scale: [0.3, 0.3, 0.3], tint: 0.05, bump: 0.03, crack: 0, fine: ['a', 1.1, 0.06, 0.002] },
};

const VERTEX = `
#ifdef USE_INSTANCING
  vSurfPos = (instanceMatrix * vec4(position, 1.0)).xyz;
  vSurfNormal = mat3(instanceMatrix) * normal;
#else
  vSurfPos = position;
  vSurfNormal = normal;
#endif`;

const FRAGMENT_HEAD = `
varying vec3 vSurfPos;
varying vec3 vSurfNormal;
uniform sampler2D uNoise;
uniform vec3 uSurfScale;
uniform vec3 uSurfParams;
#ifdef SURF_FULL
uniform sampler2D uDetail;
uniform vec4 uFineMask;
uniform vec3 uFine;
// 細かな模様は、いちばん正面を向いた1方向からだけ貼る（3方向より軽い）。境目は、むらで崩して目立たなくする。
// 境目の画素はぼやけた絵を拾うが、どの模様も平均が 0.5 なので、線にはならない
void surfFine(vec3 p, vec3 w, float wobble, out vec4 mid, out float fine) {
  bool top = w.y + (wobble - 0.5) * 0.5 > max(w.x, w.z);
  bool side = w.x > w.z;
  vec2 q = top ? p.xz : side ? p.zy : p.xy;
  vec2 k = top ? uSurfScale.xz : side ? uSurfScale.zy : uSurfScale.xy;
  mid = texture2D(uNoise, q * k * 3.7 + 0.37);
  fine = dot(texture2D(uDetail, q * uFine.x), uFineMask) - 0.5;
}
#endif
// 3方向から貼って混ぜる（uv がなくても継ぎ目ができない）
vec4 surfNoise(vec3 p, vec3 w) {
  return texture2D(uNoise, p.zy) * w.x + texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy) * w.z;
}`;

const FRAGMENT_COLOR = `
vec3 surfW = pow(abs(normalize(vSurfNormal)) + 0.001, vec3(4.0));
surfW /= surfW.x + surfW.y + surfW.z;
vec4 surfA = surfNoise(vSurfPos * uSurfScale, surfW);
#ifdef SURF_FULL
vec4 surfB;
float surfDetail;
surfFine(vSurfPos, surfW, surfA.g, surfB, surfDetail);
float surfTone = (surfA.r - 0.5) * 0.9 + (surfB.g - 0.5) * 0.8 + (surfB.a - 0.5) * 0.35;
float surfCrack = smoothstep(0.62, 0.92, surfA.b) * 0.7 + smoothstep(0.7, 0.95, surfB.b) * 0.3;
diffuseColor.rgb *= max(0.0, 1.0 + surfTone * 2.0 * uSurfParams.x) * (1.0 - surfCrack * uSurfParams.z) * max(0.05, 1.0 + surfDetail * 2.0 * uFine.y);
#else
diffuseColor.rgb *= 1.0 + (surfA.r * 0.5 + surfA.g * 0.5 - 0.5) * 2.0 * uSurfParams.x;
#endif`;

const FRAGMENT_NORMAL = `
#ifdef SURF_FULL
{
  float h = (surfA.r * 0.6 + surfB.g * 0.4 - surfCrack * uSurfParams.z) * uSurfParams.y + surfDetail * uFine.z;
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(max(abs(det), 1e-9) * normal - grad);
}
#endif`;

// 質感のある材質を作る。岩・土・木などはつやがないので、計算の軽い Lambert を使う
export function surfaceMaterial(name, { roughness = 0.8, metalness = 0, ...options }) {
  const matte = Boolean(SURFACES[name]?.bump);
  const material = matte ? new THREE.MeshLambertMaterial(options) : new THREE.MeshStandardMaterial({ ...options, roughness, metalness });
  return applySurface(material, name, matte);
}

function applySurface(material, name, matte) {
  const s = SURFACES[name] ?? SURFACES.plain;
  if (s.bump) material.defines = { ...material.defines, SURF_FULL: '' };
  const uniforms = {
    uNoise: { value: noiseTexture() },
    uSurfScale: { value: new THREE.Vector3(...s.scale) },
    uSurfParams: { value: new THREE.Vector3(s.tint, s.bump, s.crack) },
  };
  if (s.fine) {
    const [kind, ...rest] = s.fine;
    uniforms.uDetail = { value: detailTexture() };
    uniforms.uFineMask = { value: ['r', 'g', 'b', 'a'].map((c) => Number(c === kind)) };
    uniforms.uFine = { value: new THREE.Vector3(...rest) };
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, ambient);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurfPos;\nvarying vec3 vSurfNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_HEAD}${AMBIENT_HEAD}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${matte ? AMBIENT_LIGHT : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${FRAGMENT_COLOR}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAGMENT_NORMAL}`);
  };
  material.customProgramCacheKey = () => 'surface';
  return material;
}

// 葉と草の材質：裏から見ても暗くならず、風で少しゆれる。picture：貼る絵（foliage.js）
export function leafMaterial({ color = '#ffffff', sway = 0.02, translucent = 0.25, picture } = {}) {
  const material = new THREE.MeshLambertMaterial({ color, vertexColors: true, side: THREE.DoubleSide });
  if (picture) {
    // 葉の絵を貼り、葉のない所は抜く。ふちは、画面のぎざぎざ取りに任せてなめらかにする
    Object.assign(material, { map: foliageTexture(picture), alphaTest: 0.5, alphaToCoverage: true });
    material.color.multiplyScalar(pictureGain[picture]);
  }
  const uniforms = { ...ambient, uTime: clock, uSway: { value: sway }, uTranslucent: { value: translucent } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;')
      .replace(
        '#include <project_vertex>',
        `#ifdef USE_INSTANCING
  vec3 swayAt = (instanceMatrix * vec4(transformed, 1.0)).xyz;
  float swayScale = length(instanceMatrix[1].xyz);
#else
  vec3 swayAt = transformed;
  float swayScale = 1.0;
#endif
  float gust = sin(uTime * 1.3 + swayAt.x * 0.8 + swayAt.z * 0.6) + 0.5 * sin(uTime * 2.9 + swayAt.x * 2.1 - swayAt.z * 1.7);
  transformed.x += gust * uSway * max(0.0, position.y + 0.3) / max(swayScale, 0.05);
#include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTranslucent;' + AMBIENT_HEAD)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      // 逆光で葉が透ける
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
${AMBIENT_LIGHT}
#if NUM_DIR_LIGHTS > 0
  reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * uTranslucent * 0.32 * max(0.0, 0.4 - dot(normal, directionalLights[0].direction));
#endif`,
      );
  };
  material.customProgramCacheKey = () => 'leaf';
  return material;
}

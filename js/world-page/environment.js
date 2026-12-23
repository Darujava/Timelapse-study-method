// ワールドページの環境：海・空・雲・星と、時間帯（朝・昼・夕・夜）
import { THREE, rng, ambience } from '../world/kit.js';
import { clock, setAmbient } from '../world/surface.js';
import { Sky, cumulus, cloudUniforms } from './sky.js';
import { Water } from './water.js';

// 色は「明るさの合成をする前」の値。sunIntensity：太陽（月）、ambient：空からの光
export const TIMES = {
  morning: { label: '朝', skyTop: '#5f93c4', horizon: '#f0d3b8', glow: '#ffc27a', cloud: '#fff0e2', cover: 0.5, sea: '#14566b', shallow: '#4fa39c', sun: '#ffd3a0', sunIntensity: 3.2, sunPos: [30, 17, 20], ambient: 0.85, exposure: 0.84, stars: 0, puff: ['#fff1e0', '#a9a3b4'] },
  day: { label: '昼', skyTop: '#2f74bd', horizon: '#bcd9ea', glow: '#fff3d8', cloud: '#ffffff', cover: 0.52, sea: '#0d5470', shallow: '#3fa6a2', sun: '#fff4e0', sunIntensity: 3.1, sunPos: [20, 34, 16], ambient: 0.8, exposure: 0.8, stars: 0, puff: ['#ffffff', '#8da6bf'] },
  evening: { label: '夕', skyTop: '#46608f', horizon: '#e9a06f', glow: '#ff9a4a', cloud: '#e8a58c', cover: 0.56, sea: '#2c6076', shallow: '#6a9c98', sun: '#ffb376', sunIntensity: 4.2, sunPos: [-30, 16, 14], ambient: 1.5, exposure: 1.1, stars: 0.2, puff: ['#ffcfa6', '#75687f'] },
  night: { label: '夜', skyTop: '#060d1c', horizon: '#1d2f4a', glow: '#9fb8e6', cloud: '#22324a', cover: 0.45, sea: '#07182a', shallow: '#17414f', sun: '#a9c4ff', sunIntensity: 2.2, sunPos: [-16, 26, 12], ambient: 3.2, exposure: 1.35, stars: 1, puff: ['#7388a8', '#1a2740'] },
};

// 今の時刻から時間帯を決める
export function timeFromClock(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 9) return 'morning';
  if (h >= 9 && h < 16) return 'day';
  if (h >= 16 && h < 19) return 'evening';
  return 'night';
}

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 2;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog('#ffffff', 110, 860);

    this.sky = new Sky(scene);
    this.water = new Water(scene);
    this.banks = [];
    this.makeClouds();
    this.stars = this.makeStars();
    scene.add(this.stars);
    this.setTime('day');
  }

  makeClouds() {
    const r = rng(7);
    for (let i = 0; i < 11; i++) {
      const bank = cumulus(r);
      const a = r() * Math.PI * 2;
      const d = 60 + r() * 70;
      bank.mesh.position.set(Math.cos(a) * d, 17 + r() * 14, Math.sin(a) * d);
      bank.mesh.scale.setScalar(1);
      bank.speed = 0.4 + r() * 0.6;
      this.addBank(bank);
      this.scene.add(bank.mesh);
    }
  }

  // 雲や霧を足す（描く順番を毎回そろえるため）
  addBank(bank) {
    this.banks.push(bank);
  }

  makeStars() {
    const r = rng(9);
    const count = 500;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const e = 0.1 + r() * 1.3;
      const d = 180;
      positions.set([Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
  }

  setTime(key) {
    const t = TIMES[key] ?? TIMES.day;
    this.time = key;
    ambience.night = key === 'evening' || key === 'night';
    this.sky.set(key, t);
    this.scene.environment = this.sky.light(this.renderer);
    this.scene.environmentIntensity = t.ambient;
    this.scene.fog.color.set(t.horizon);
    this.renderer.toneMappingExposure = t.exposure;
    this.sun.color.set(t.sun);
    this.sun.intensity = t.sunIntensity;
    this.sunDir.set(...t.sunPos).normalize();
    this.water.setColors(t, this.sunDir);
    this.stars.material.opacity = t.stars;
    this.stars.visible = t.stars > 0;
    cloudUniforms.uLit.value.set(t.puff[0]);
    cloudUniforms.uShade.value.set(t.puff[1]);
    cloudUniforms.uSun.value.copy(this.sunDir);
  }

  // 影は見ている範囲だけに使う（寄るほど、くっきりする）。範囲が変わったら true を返す
  focus(target, distance) {
    const reach = Math.min(70, Math.max(11, distance * 0.62));
    const camera = this.sun.shadow.camera;
    let changed = false;
    if (Math.abs(camera.right - reach) > reach * 0.12) {
      Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 260 });
      camera.updateProjectionMatrix();
      changed = true;
    }
    // 影の縁がちらつかないように、少しずつ動かす
    const step = camera.right / 8;
    const x = Math.round(target.x / step) * step;
    const z = Math.round(target.z / step) * step;
    changed ||= x !== this.sun.target.position.x || z !== this.sun.target.position.z;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 130);
    return changed;
  }

  update(time, moving, camera) {
    setAmbient(TIMES[this.time] ?? TIMES.day);
    this.sky.dome.position.copy(camera.position);
    if (moving) {
      clock.value = time;
      for (const { mesh, speed } of this.banks) {
        if (!speed) continue;
        mesh.position.x += speed * 0.02;
        if (mesh.position.x > 130) mesh.position.x = -130;
      }
    }
    for (const bank of this.banks) if (bank.mesh.visible) bank.sort(camera);
  }
}

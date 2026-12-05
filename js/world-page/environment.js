// ワールドページの環境：海・空・雲・星と、時間帯（朝・昼・夕・夜）
import { THREE, rng, ambience } from '../world/kit.js';

export const TIMES = {
  morning: { label: '朝', sky: '#f2d9c4', fog: '#f2d9c4', sea: '#5aa6c4', hemi: 1.15, sun: '#ffd9b0', sunIntensity: 1.9, sunPos: [30, 18, 20], stars: 0 },
  day: { label: '昼', sky: '#cfe4f2', fog: '#cfe4f2', sea: '#3f93bf', hemi: 1.4, sun: '#ffffff', sunIntensity: 2.3, sunPos: [10, 40, 15], stars: 0 },
  evening: { label: '夕', sky: '#e7a585', fog: '#e7a585', sea: '#4c7fa0', hemi: 0.9, sun: '#ffb27a', sunIntensity: 1.8, sunPos: [-30, 14, 10], stars: 0.2 },
  night: { label: '夜', sky: '#101b2c', fog: '#101b2c', sea: '#1d3a55', hemi: 0.55, sun: '#a9c4ff', sunIntensity: 0.8, sunPos: [-10, 30, -20], stars: 1 },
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
  constructor(scene) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#5a6b5a', 1.4);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 1;
    Object.assign(this.sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 200 });
    this.sun.shadow.bias = -0.0005;
    scene.add(this.hemi, this.sun, this.sun.target);

    // 海：波は GPU（頂点シェーダー）で動かす。CPU で頂点を書き換えないので軽い
    const geo = new THREE.PlaneGeometry(420, 420, 60, 60);
    geo.rotateX(-Math.PI / 2);
    this.seaTime = { value: 0 };
    const seaMat = new THREE.MeshStandardMaterial({ color: '#3f93bf', roughness: 0.35, metalness: 0.05, flatShading: true, transparent: true, opacity: 0.92 });
    seaMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.seaTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.y += sin(position.x * 0.08 + uTime * 0.8) * 0.18 + cos(position.z * 0.1 + uTime * 0.6) * 0.14;',
        );
    };
    this.sea = new THREE.Mesh(geo, seaMat);
    this.sea.position.y = -1.3;
    this.sea.receiveShadow = true;
    scene.add(this.sea);

    this.clouds = this.makeClouds();
    scene.add(this.clouds);
    this.stars = this.makeStars();
    scene.add(this.stars);
    this.setTime('day');
  }

  // ふんわりした雲：なめらかな球をいくつも重ね、縁を少し透かす
  makeClouds() {
    const g = new THREE.Group();
    const r = rng(7);
    this.cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, transparent: true, opacity: 0.9, emissive: '#ffffff', emissiveIntensity: 0.12 });
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    for (let i = 0; i < 9; i++) {
      const cloud = new THREE.Group();
      const count = 7 + Math.floor(r() * 4);
      for (let k = 0; k < count; k++) {
        const t = k / (count - 1);
        const size = 1.3 + Math.sin(t * Math.PI) * 1.4 + r() * 0.5;
        const puff = new THREE.Mesh(sphere, this.cloudMat);
        puff.position.set((t - 0.5) * 7 + (r() - 0.5) * 0.8, Math.sin(t * Math.PI) * 0.9 + r() * 0.4, (r() - 0.5) * 2.2);
        puff.scale.set(size, size * 0.72, size * 0.9);
        cloud.add(puff);
      }
      // 平らな底
      const base = new THREE.Mesh(sphere, this.cloudMat);
      base.scale.set(4.2, 0.7, 1.6);
      base.position.y = -0.3;
      cloud.add(base);
      const a = r() * Math.PI * 2;
      const d = 45 + r() * 50;
      cloud.position.set(Math.cos(a) * d, 16 + r() * 10, Math.sin(a) * d);
      cloud.userData = { speed: 0.4 + r() * 0.6 };
      g.add(cloud);
    }
    return g;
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
    const sky = new THREE.Color(t.sky);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(t.fog, 90, 260);
    this.hemi.intensity = t.hemi;
    this.sun.color.set(t.sun);
    this.sun.intensity = t.sunIntensity;
    this.sun.position.set(...t.sunPos);
    this.sea.material.color.set(t.sea);
    this.stars.material.opacity = t.stars;
    this.stars.visible = t.stars > 0;
    const cloud = { night: ['#4f5c75', '#1e2a40'], evening: ['#f6d6c6', '#f2a080'], morning: ['#fff1e6', '#ffd8bf'], day: ['#ffffff', '#ffffff'] }[key] ?? ['#ffffff', '#ffffff'];
    this.cloudMat.color.set(cloud[0]);
    this.cloudMat.emissive.set(cloud[1]);
    this.cloudMat.emissiveIntensity = key === 'night' ? 0.05 : 0.12;
  }

  update(time, moving) {
    if (!moving) return;
    this.seaTime.value = time;
    this.clouds.children.forEach((c) => {
      c.position.x += c.userData.speed * 0.02;
      if (c.position.x > 110) c.position.x = -110;
    });
  }
}

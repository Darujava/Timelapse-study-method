// 万博の公園の塔：公表されている大きさ（高さ約70m・すその直径約20m・両腕）をもとにした手作りの模型
// 正面（南、+z）に太陽の顔、背中に黒い太陽、てっぺんに金色の顔。部品ごとに作り、段階ごとに出す
import { THREE, mat, mesh, group, beam } from './kit.js';

// 胴の半径（メートル）：高さ y ごと
const PROFILE = [[11, 0], [10.6, 4], [9.2, 14], [7.8, 24], [6.5, 32], [5.6, 38], [5.1, 44], [4.7, 50], [4.2, 55], [3.3, 58.5], [0.01, 59.5]];
const radiusAt = (y) => {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1];
    const [r1, y1] = PROFILE[i];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
};

export function makeTower({ S, VY }) {
  const k = (v) => v * S;
  const ky = (v) => v * S * VY;
  const white = mat('#f4f1e8');
  const red = mat('#c8362b');
  const gold = mat('#e9c457', { metalness: 0.45, roughness: 0.35, emissive: '#5a4310' });
  const dark = mat('#26262a', { roughness: 0.6 });
  const gray = mat('#cfcac0');

  // すそ（低い部分）と胴（高い部分）
  // 輪郭の点のあいだを、上下の半径が違う円柱でつなぐ
  const lathe = (from, to) => {
    const ys = [from, ...PROFILE.map(([, y]) => y).filter((y) => y > from && y < to), to];
    const g = group();
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i];
      const y1 = ys[i + 1];
      g.add(mesh(new THREE.CylinderGeometry(k(Math.max(0.01, radiusAt(y1))), k(radiusAt(y0)), ky(y1 - y0), 40, 1, false), white, 0, ky((y0 + y1) / 2), 0));
    }
    return g;
  };
  const base = group(0, 0, 0, lathe(0, 24));
  base.add(mesh(new THREE.CylinderGeometry(k(12.5), k(12.8), ky(0.8), 40), gray, 0, ky(0.4), 0));
  const body = group(0, 0, 0, lathe(24, 59.5));

  // 正面の赤い模様：稲妻のような折れ線（胴の表面にそって）
  const surface = (y, angle, out = 0.25) => {
    const r = radiusAt(y) + out;
    return [k(Math.sin(angle) * r), ky(y), k(Math.cos(angle) * r)];
  };
  const zig = [[3, -0.55], [9, -0.2], [15, -0.5], [21, -0.15], [27, -0.42]];
  const zag = [[3, 0.55], [9, 0.2], [15, 0.5], [21, 0.15], [27, 0.42]];
  for (const line of [zig, zag]) {
    for (let i = 0; i < line.length - 1; i++) base.add(beam(surface(...line[i]), surface(...line[i + 1]), k(0.45), red, k(0.45), 5));
  }
  for (const side of [-1, 1]) body.add(beam(surface(36, side * 0.9), surface(52, side * 0.55), k(0.35), red, k(0.35), 5));

  // 両腕：肩から斜め上へ、先がとがる。下側に赤い線
  const arms = group();
  for (const side of [-1, 1]) {
    const shoulder = [k(side * 4.6), ky(43), 0];
    const tip = [k(side * 25), ky(52.5), 0];
    arms.add(beam(shoulder, tip, k(3.4), white, k(0.5), 16));
    arms.add(beam([shoulder[0], shoulder[1] - ky(2.2), k(0.4)], [tip[0] - k(side * 1.5), tip[1] - ky(0.6), k(0.2)], k(0.4), red, k(0.2), 5));
  }

  // 正面の太陽の顔（灰色がかった白い円盤に、目と口）と、背中の黒い太陽
  const faces = group();
  const sun = group(0, ky(33), k(radiusAt(33) + 0.35));
  const disc = mesh(new THREE.CylinderGeometry(k(6), k(6), k(0.6), 40), mat('#e1ddd2'));
  disc.rotation.x = Math.PI / 2;
  sun.add(disc);
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.BoxGeometry(k(3.2), ky(0.7), k(0.4)), dark, k(side * 2.2), ky(1.4), k(0.35));
    eye.rotation.z = side * 0.18;
    sun.add(eye);
  }
  const mouth = mesh(new THREE.TorusGeometry(k(2.4), k(0.3), 6, 16, Math.PI), dark, 0, ky(-1.2), k(0.35));
  mouth.rotation.z = Math.PI;
  sun.add(mouth);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sun.add(beam([k(Math.cos(a) * 6.2), ky(Math.sin(a) * 6.2) / VY * VY, k(0.1)], [k(Math.cos(a) * 7.6), (ky(Math.sin(a) * 7.6) / VY) * VY, k(0.1)], k(0.25), dark, k(0.05), 4));
  }
  faces.add(sun);
  const black = mesh(new THREE.CylinderGeometry(k(4.8), k(4.8), k(0.6), 36), dark, 0, ky(26), -k(radiusAt(26) + 0.3));
  black.rotation.x = Math.PI / 2;
  faces.add(black);

  // てっぺんの金色の顔：円盤のまわりに光の線、目は夜に光る
  const golden = group(0, ky(63.5), k(0.6));
  const goldDisc = mesh(new THREE.CylinderGeometry(k(5.3), k(5.3), k(1.2), 40), gold);
  goldDisc.rotation.x = Math.PI / 2;
  golden.add(goldDisc, mesh(new THREE.CylinderGeometry(k(1.4), k(1.8), ky(4.5), 12), white, 0, -ky(3.4), -k(0.6)));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    golden.add(beam([k(Math.cos(a) * 5.2), k(Math.sin(a) * 5.2), 0], [k(Math.cos(a) * 7.4), k(Math.sin(a) * 7.4), 0], k(0.35), gold, k(0.05), 4));
  }
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#e8eef5', emissive: '#000000', roughness: 0.3 });
  for (const side of [-1, 1]) golden.add(mesh(new THREE.SphereGeometry(k(0.9), 10, 8), eyeMat, k(side * 1.9), k(1.1), k(0.6)));
  golden.add(mesh(new THREE.BoxGeometry(k(2.6), k(0.4), k(0.4)), dark, 0, -k(2), k(0.6)));

  // 大きさを変えたときに位置もそろうよう、原点の入れ物に入れる
  return { base, body, arms, faces, golden: group(0, 0, 0, golden), eyeMat };
}

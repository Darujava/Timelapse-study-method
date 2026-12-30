// 葉・花・草の絵：起動時に1度だけ描いて、小さな板に貼る。
// 板1枚に葉が何十枚も写るので、形を増やさずに、近くで見ても葉の1枚ずつが見える
import * as THREE from '../../vendor/three.js';

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(w, h, fill) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  return g;
}

// 遠くで見ても葉がやせないように、縮めた絵ごとに、抜ける割合をそろえる
function mipmaps(color, alpha, w, h) {
  const rgb = color.getImageData(0, 0, w, h).data;
  const cut = alpha.getImageData(0, 0, w, h).data;
  let level = new Float32Array(w * h * 4);
  for (let i = 0; i < level.length; i += 4) {
    level[i] = rgb[i];
    level[i + 1] = rgb[i + 1];
    level[i + 2] = rgb[i + 2];
    level[i + 3] = cut[i];
  }
  const coverage = (data, k) => {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] * k > 127) n += 1;
    return n / (data.length / 4);
  };
  const goal = coverage(level, 1);
  const out = [];
  for (;;) {
    let [lo, hi] = [0.5, 6];
    if (out.length) for (let i = 0; i < 12; i++) {
      const k = (lo + hi) / 2;
      if (coverage(level, k) < goal) lo = k;
      else hi = k;
    }
    const k = out.length ? hi : 1;
    const data = new Uint8Array(level.length);
    for (let i = 0; i < level.length; i++) data[i] = Math.min(255, level[i] * (i % 4 === 3 ? k : 1));
    out.push({ data, width: w, height: h });
    if (w === 1 && h === 1) return out;
    const [nw, nh] = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
    const next = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        for (let c = 0; c < 4; c++) {
          const at = (i, j) => level[(Math.min(h - 1, y * 2 + j) * w + Math.min(w - 1, x * 2 + i)) * 4 + c];
          next[(y * nw + x) * 4 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
        }
      }
    }
    level = next;
    [w, h] = [nw, nh];
  }
}

const gray = (v, warm = 0) => `rgb(${Math.round(v + warm)},${Math.round(v + warm * 0.4)},${Math.round(v - warm)})`;

// 葉1枚：先のとがった形。まんなかの筋をはさんで、片側を少し暗くする
function leaf(color, alpha, x, y, angle, long, wide, tone, warm) {
  for (const [g, a] of [[color, false], [alpha, true]]) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    const side = (s) => {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(long * 0.25, s * wide, long * 0.65, s * wide * 0.85, long, 0);
      g.closePath();
      g.fill();
    };
    g.fillStyle = a ? '#fff' : gray(tone, warm);
    side(1);
    g.fillStyle = a ? '#fff' : gray(tone * 0.84, warm);
    side(-1);
    g.strokeStyle = a ? '#fff' : gray(Math.min(255, tone * 1.13), warm);
    g.lineWidth = Math.max(1, wide * 0.12);
    g.beginPath();
    g.moveTo(-long * 0.12, 0);
    g.lineTo(long * 0.96, 0);
    g.stroke();
    g.restore();
  }
}

const SIZE = 512;
// 葉の絵は、上半分が小枝、下半分がすき間なく茂った葉（木の芯に貼る）
export const SPRAY = [0.5, 1];
export const THICKET = [0.5, 0.25, 0.235]; // まんなかの u・v と、v の半径
// 貼る座標のない形（ヤシの葉など）は左下の1点の色になるので、そこを平均の明るさにしておく
const BAND = 0.02;
function band(color, alpha, fill, h = SIZE) {
  for (const [g, c] of [[color, fill], [alpha, '#fff']]) {
    g.fillStyle = c;
    g.fillRect(0, h - SIZE * BAND, SIZE * BAND, SIZE * BAND);
  }
}

const paintings = {
  // 小枝についた葉のひと房
  leaf() {
    const r = random(41);
    const [color, alpha] = [canvas(SIZE, SIZE * 2, '#777'), canvas(SIZE, SIZE * 2, '#000')];
    const [cx, cy] = [SIZE / 2, SIZE * 0.47];
    // ふちはまばら、内側はびっしり。外の葉ほど外を向く。奥から順に、だんだん明るく重ねる
    const LEAVES = 430;
    for (let i = 0; i < LEAVES; i++) {
      const a = r() * Math.PI * 2;
      const edge = 0.4 * (0.72 + 0.28 * Math.sin(a * 5 + 1) * Math.sin(a * 3 + 2)); // 房のふちの、でこぼこ
      const d = Math.sqrt(r()) * edge * SIZE;
      const turn = a + (r() - 0.5) * (d > edge * SIZE * 0.6 ? 1.7 : 6);
      leaf(color, alpha, cx + Math.cos(a) * d, cy + Math.sin(a) * d, turn, 27 + r() * 15, 8 + r() * 4, 112 + (i / LEAVES) * 92 + r() * 28, r() * 16 - 4);
    }
    // 茂み
    color.fillStyle = '#4c4c46';
    alpha.fillStyle = '#fff';
    color.fillRect(0, SIZE, SIZE, SIZE);
    alpha.fillRect(0, SIZE, SIZE, SIZE);
    for (let i = 0; i < 1500; i++) leaf(color, alpha, r() * SIZE, SIZE * 1.02 + r() * SIZE * 0.97, r() * 6.3, 27 + r() * 15, 8 + r() * 4, 108 + (i / 1500) * 88 + r() * 24, r() * 16 - 4);
    band(color, alpha, gray(185), SIZE * 2);
    return [color, alpha, SIZE, SIZE * 2];
  },
  // 花のひと房：5枚の花びらと、黄色い芯
  blossom() {
    const r = random(77);
    const [color, alpha] = [canvas(SIZE, SIZE, '#ddd'), canvas(SIZE, SIZE, '#000')];
    for (let i = 0; i < 46; i++) {
      const a = i * 2.39996;
      const d = Math.sqrt((i + 0.5) / 46) * SIZE * 0.38;
      const [x, y] = [SIZE / 2 + Math.cos(a) * d + r() * 14, SIZE * 0.47 + Math.sin(a) * d + r() * 14];
      const size = 27 + r() * 13;
      const turn = r() * 6;
      const tone = 196 + r() * 50;
      for (let p = 0; p < 5; p++) {
        const b = turn + (p / 5) * Math.PI * 2;
        for (const [g, fill] of [[color, gray(tone * (0.9 + (p % 2) * 0.09))], [alpha, '#fff']]) {
          g.fillStyle = fill;
          g.beginPath();
          g.ellipse(x + Math.cos(b) * size * 0.52, y + Math.sin(b) * size * 0.52, size * 0.52, size * 0.38, b, 0, Math.PI * 2);
          g.fill();
        }
      }
      color.fillStyle = '#e8c268';
      color.beginPath();
      color.arc(x, y, size * 0.19, 0, Math.PI * 2);
      color.fill();
    }
    band(color, alpha, gray(215));
    return [color, alpha, SIZE, SIZE];
  },
  // もみの枝：軸から左右に小枝が出て、細い葉がびっしり付く（左が根元、右が先）
  fir() {
    const r = random(53);
    const [color, alpha] = [canvas(SIZE, SIZE, '#707070'), canvas(SIZE, SIZE, '#000')];
    const mid = SIZE * 0.47;
    const line = (x, y, x2, y2, wide, fill) => {
      for (const [g, c] of [[color, fill], [alpha, '#fff']]) {
        g.strokeStyle = c;
        g.lineWidth = wide;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x2, y2);
        g.stroke();
      }
    };
    const twig = (x, y, a, long) => {
      for (let t = 0; t <= 1; t += 7 / long) {
        const [px, py] = [x + Math.cos(a) * long * t, y + Math.sin(a) * long * t];
        for (const s of [-1, 1]) {
          const b = a + s * (0.6 + r() * 0.35);
          const l = 19 * (1 - t * 0.45);
          line(px, py, px + Math.cos(b) * l, py + Math.sin(b) * l, 4.6, gray(138 + t * 55 + r() * 45, r() * 8));
        }
      }
      line(x, y, x + Math.cos(a) * long, y + Math.sin(a) * long, 3, '#75695a');
    };
    for (let i = 0; i < 13; i++) {
      const t = i / 13;
      for (const s of [-1, 1]) twig(SIZE * (0.02 + t * 0.86), mid, s * (1.0 - t * 0.25), SIZE * 0.45 * (1 - t) ** 0.75 + 26);
    }
    twig(SIZE * 0.02, mid, 0, SIZE * 0.93);
    band(color, alpha, gray(185));
    return [color, alpha, SIZE, SIZE];
  },
  // 草：根元がそろった、細い葉の並び
  grass() {
    const [w, h] = [SIZE, SIZE / 2];
    const r = random(19);
    const [color, alpha] = [canvas(w, h, '#7a7a70'), canvas(w, h, '#000')];
    const N = 64;
    for (let i = 0; i < N; i++) {
      const x = w * (0.12 + 0.76 * r());
      const top = h * (0.35 + r() ** 0.8 * 0.6) * (1 - Math.abs(x / w - 0.5) * 0.7);
      const lean = (x / w - 0.5) * 130 + (r() - 0.5) * 110;
      const wide = 2.6 + r() * 2.6;
      const tone = 0.76 + (i / N) * 0.32;
      const fade = color.createLinearGradient(0, h, 0, h - top);
      const warm = r() * 18;
      fade.addColorStop(0, gray(150 * tone, 8));
      fade.addColorStop(0.45, gray(196 * tone, warm * 0.5));
      fade.addColorStop(1, gray(228 * tone, warm));
      for (const [g, fill] of [[color, fade], [alpha, '#fff']]) {
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(x - wide, h);
        g.quadraticCurveTo(x - wide * 0.7 + lean * 0.2, h - top * 0.6, x + lean, h - top);
        g.quadraticCurveTo(x + wide * 0.7 + lean * 0.2, h - top * 0.6, x + wide, h);
        g.fill();
      }
    }
    return [color, alpha, w, h];
  },
};

// 絵の明るさの平均を 1 にそろえる倍率（色は、これまでどおり並べる側で決める）
export const pictureGain = { leaf: 2.06, blossom: 1.45, grass: 2, fir: 2.5 };

const textures = new Map();
export function foliageTexture(kind) {
  if (!textures.has(kind)) {
    const [color, alpha, w, h] = paintings[kind]();
    // 絵は上が先頭、貼る座標は下が 0 なので、上下を入れ替えて渡す
    const flip = (g) => {
      const c = canvas(w, h, '#000');
      c.setTransform(1, 0, 0, -1, 0, h);
      c.drawImage(g.canvas, 0, 0);
      return c;
    };
    const levels = mipmaps(flip(color), flip(alpha), w, h);
    const t = new THREE.DataTexture(levels[0].data, w, h, THREE.RGBAFormat);
    t.mipmaps = levels;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    textures.set(kind, t);
  }
  return textures.get(kind);
}

// 地面と岩の細かな模様。4つの模様を1枚に入れる（1枚で、およそ 1.6 の広さ）
// r：上から見た短い草、g：土と小石、b：岩の割れ目、a：砂つぶ・石の肌
let detail = null;
export function detailTexture() {
  if (detail) return detail;
  const S = 512;
  const r = random(7);
  // はしをまたぐ形は、反対側にも描いて、つなぎ目をなくす
  const wrapped = (g, x, y, reach, draw) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      if (x + dx < -reach || x + dx > S + reach || y + dy < -reach || y + dy > S + reach) continue;
      g.save();
      g.translate(x + dx, y + dy);
      draw();
      g.restore();
    }
  };
  const lawn = canvas(S, S, gray(84));
  const N = 5200;
  for (let i = 0; i < N; i++) {
    const [a, long, tone] = [r() * 6.283, 14 + r() * 20, 62 + (i / N) * 100 + r() * 70];
    wrapped(lawn, r() * S, r() * S, 36, () => {
      lawn.rotate(a);
      lawn.fillStyle = gray(tone);
      lawn.beginPath();
      lawn.moveTo(0, -1.7);
      lawn.quadraticCurveTo(long * 0.5, -2.2, long, 3);
      lawn.quadraticCurveTo(long * 0.5, 1.2, 0, 1.7);
      lawn.fill();
    });
  }
  const soil = canvas(S, S, gray(122));
  for (let i = 0; i < 5200; i++) {
    const size = 1 + r() ** 6 * 7;
    const [a, flat, tone] = [r() * 6.283, 0.55 + r() * 0.4, 104 + r() * 62];
    wrapped(soil, r() * S, r() * S, 16, () => {
      soil.rotate(a);
      for (const [d, t] of [[size * 0.22, 82], [0, tone], [-size * 0.2, tone + 13]]) {
        soil.fillStyle = gray(t);
        soil.beginPath();
        soil.ellipse(d, d, size * (d < 0 ? 0.62 : 1), size * flat * (d < 0 ? 0.62 : 1), 0, 0, 6.284);
        soil.fill();
      }
    });
  }
  // 割れ目：いちばん近い2点までの距離の差（大きな割れ目と、細かな割れ目）
  const cells = (n) => {
    const pts = Array.from({ length: n * n }, () => [r(), r(), r()]);
    return (u, v) => {
      const [x, y] = [u * n, v * n];
      const [ix, iy] = [Math.floor(x), Math.floor(y)];
      let [d1, d2, tone] = [9, 9, 0];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const p = pts[((iy + j + n) % n) * n + ((ix + i + n) % n)];
        const d = Math.hypot(ix + i + p[0] - x, iy + j + p[1] - y);
        if (d < d1) [d1, d2, tone] = [d, d1, p[2]];
        else if (d < d2) d2 = d;
      }
      return [d2 - d1, tone];
    };
  };
  const [big, small] = [cells(5), cells(17)];
  // なめらかな、つぶつぶのむら（細かいものほど弱い）
  const grid = (n) => {
    const v = Float32Array.from({ length: n * n }, r);
    return (x, y) => {
      const [fx, fy] = [(x / S) * n, (y / S) * n];
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
      const [a, b] = [fx - ix, fy - iy];
      const at = (i, j) => v[((iy + j) % n) * n + ((ix + i) % n)];
      return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
    };
  };
  const [g1, g2, g3] = [grid(37), grid(97), grid(211)];
  const [L, G] = [lawn.getImageData(0, 0, S, S).data, soil.getImageData(0, 0, S, S).data];
  const data = new Uint8Array(S * S * 4);
  const TAU = Math.PI * 2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const [u, v] = [x / S, y / S];
      // 割れ目がまっすぐにならないよう、少しゆがめる
      const [du, dv] = [0.012 * Math.sin(TAU * (v * 7 + 0.4 * Math.sin(TAU * u * 5))), 0.012 * Math.sin(TAU * (u * 8 + 0.4 * Math.sin(TAU * v * 6)))];
      const [wu, wv] = [(u + du + 1) % 1, (v + dv + 1) % 1];
      const [e1, t1] = big(wu, wv);
      const [e2, t2] = small(wu, wv);
      const [fine, mid, wide] = [g3(x, y) - 0.5, g2(x, y) - 0.5, g1(x, y) - 0.5];
      const pit = Math.max(0, mid - 0.27) * 2.6; // 石の肌の、小さな穴
      data[i] = L[i];
      data[i + 1] = Math.min(255, G[i] + fine * 30);
      data[i + 2] = 255 * Math.min(1, Math.max(0, 0.3 + Math.min(1, e1 * 9) * 0.16 + Math.min(1, e2 * 5) * 0.12 + (t1 - 0.5) * 0.24 + (t2 - 0.5) * 0.18 + fine * 0.14));
      data[i + 3] = 255 * Math.min(1, Math.max(0, 0.5 + fine * 0.42 + mid * 0.34 + wide * 0.34 - pit));
    }
  }
  // どの模様も、平均の明るさを 0.5 にそろえる（遠くでは、もとの色に戻る）
  for (let c = 0; c < 4; c++) {
    let sum = 0;
    for (let i = c; i < data.length; i += 4) sum += data[i];
    const shift = 127.5 - sum / (S * S);
    for (let i = c; i < data.length; i += 4) data[i] = Math.max(0, Math.min(255, data[i] + shift));
  }
  detail = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter;
  detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.generateMipmaps = true;
  detail.needsUpdate = true;
  return detail;
}

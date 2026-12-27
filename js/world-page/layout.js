// 名所の並べ方：どの名所を土地のどこに置き、陸地をどこまで広げるか
// 並べ直しても、前からある名所の場所は変わらない（海に面した名所だけは、陸地が広がると新しい海岸へ移る）

// 名所の大きさ（輪郭のいちばん遠い所までの距離）
const REACH = { campus: 8.6, station: 11.5, sannomiya: 8.7, expo: 8.1, kyoto: 7.3, osaka: 7.5, tokyo: 7.6, snow: 11 };
const DEFAULT_REACH = 6.5;
const GAP = 3.2; // 名所どうしの間
const SHORE = 2.2; // 名所から海岸まで
const SMALLEST = 8.1; // 最初の島の半径
const STEPS = 360;

// まわりの地面の色。spread：その色が広がる幅
export const TERRAIN = {
  snow: { tint: '#e8eef4', spread: 5 },
  everest: { tint: '#7d7459', spread: 3 },
  petra: { tint: '#b98f62', spread: 3 },
  bagan: { tint: '#98794c', spread: 2 },
  parthenon: { tint: '#9c9260', spread: 2 },
  santorini: { tint: '#a5905f', spread: 2 },
  giza: { tint: '#c9a672', spread: 3 },
  uluru: { tint: '#a35836', spread: 3 },
  grandcanyon: { tint: '#a88d62', spread: 3 },
  kilimanjaro: { tint: '#a08c4a', spread: 2 },
};
// 海に面して置く名所。angle：海の向き
const COASTAL = { harbor: Math.PI / 2 };
const COAST_ANGLES = [0, -0.75, 0.75, -1.5, 1.5, 2.3, -2.3, Math.PI];

export const isCoastal = (world) => world in COASTAL;

// 中心から外へ渦を巻いて、ほかと重ならない最初の場所を探す
function firstFree(placed, reach) {
  if (!placed.length) return { x: 0, z: 0 };
  for (let i = 1; ; i++) {
    const a = i * 2.39996;
    const d = 1.35 * Math.sqrt(i);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d * 0.92;
    if (placed.every((p) => Math.hypot(p.x - x, p.z - z) >= p.reach + reach + GAP)) return { x, z };
  }
}

// 向き a へ、円がどこまで届くか
function extent({ x, z, reach }, a) {
  const along = x * Math.cos(a) + z * Math.sin(a);
  const side = Math.abs(z * Math.cos(a) - x * Math.sin(a));
  const r = reach + SHORE;
  return side < r ? Math.max(0, along + Math.sqrt(r * r - side * side)) : 0;
}

function blur(values, width) {
  const n = values.length;
  const weights = Array.from({ length: width * 2 + 1 }, (_, i) => Math.exp(-(((i - width) / width) ** 2) * 2.5));
  const total = weights.reduce((a, b) => a + b, 0);
  return values.map((_, i) => weights.reduce((sum, w, k) => sum + w * values[(i + k - width + n) % n], 0) / total);
}

// islands：[{ id, world }]、plot：次の名所のための空き地も陸地に入れるか
export function layout(islands, plot) {
  const inland = [];
  const at = new Map();
  for (const { id, world } of islands) {
    if (isCoastal(world)) continue;
    const reach = REACH[world] ?? DEFAULT_REACH;
    const spot = { id, world, reach, ...firstFree(inland, reach) };
    inland.push(spot);
    at.set(id, { ...spot, turn: 0 });
  }
  let free = null;
  if (plot) {
    free = { reach: DEFAULT_REACH, ...firstFree(inland, DEFAULT_REACH) };
    inland.push(free);
  }

  let rim = Array.from({ length: STEPS }, (_, i) => Math.max(SMALLEST, ...inland.map((p) => extent(p, (i / STEPS) * Math.PI * 2))));
  // へこみをならして、ひとつながりの陸地にする
  rim = blur(blur(rim, 26).map((v, i) => Math.max(v, rim[i])), 9);
  const radius = (a) => {
    const k = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * STEPS;
    const i = Math.floor(k);
    return rim[i % STEPS] * (1 - (k - i)) + rim[(i + 1) % STEPS] * (k - i);
  };

  const coast = [];
  for (const { id, world } of islands.filter((i) => isCoastal(i.world))) {
    const n = coast.length;
    const a = COASTAL[world] + COAST_ANGLES[n % COAST_ANGLES.length] + Math.floor(n / COAST_ANGLES.length) * 0.35;
    const d = radius(a) + 3.2;
    const spot = { id, world, reach: DEFAULT_REACH, x: Math.cos(a) * d, z: Math.sin(a) * d, angle: a };
    coast.push(spot);
    at.set(id, { ...spot, turn: Math.PI / 2 - a });
  }

  // 陸地のまんなかと大きさ（全体を見るとき用）
  const edge = [...rim.map((d, i) => [(i / STEPS) * Math.PI * 2, d]), ...coast.map((c) => [c.angle, radius(c.angle) + 9])].map(([a, d]) => [Math.cos(a) * d, Math.sin(a) * d]);
  const middle = (k) => (Math.min(...edge.map((p) => p[k])) + Math.max(...edge.map((p) => p[k]))) / 2;
  const center = { x: middle(0), z: middle(1) };
  const size = Math.max(...edge.map(([x, z]) => Math.hypot(x - center.x, z - center.z)));
  return { at, plot: free, radius, center, size };
}

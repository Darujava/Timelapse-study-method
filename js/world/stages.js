// 日本庭園の発展段階（Three.js を読み込まずに使えるよう、ここに分けて置く）

// at：その段階になる累計の勉強時間（分）
export const STAGES = [
  { at: 0, key: 'island', name: '更地', note: '撮影すると、ここに庭が育ちます' },
  { at: 5, key: 'grass', name: '芝生', note: '地面に芝が生えました' },
  { at: 15, key: 'stones', name: '飛び石', note: '飛び石と景石が置かれました' },
  { at: 30, key: 'pond', name: '池', note: '池ができました' },
  { at: 45, key: 'sakura', name: '桜の若木', note: '桜の苗が植えられました' },
  { at: 60, key: 'lantern', name: '石灯籠', note: '石灯籠が立ちました' },
  { at: 90, key: 'koi', name: '鯉', note: '池に鯉がやってきました' },
  { at: 120, key: 'bridge', name: '太鼓橋', note: '池に橋がかかりました' },
  { at: 180, key: 'bamboo', name: '竹林', note: '竹林が育ちました' },
  { at: 240, key: 'teahouse', name: '茶室', note: '茶室が建ちました' },
  { at: 360, key: 'pagoda', name: '五重塔', note: '五重塔が建ちました' },
  { at: 480, key: 'bloom', name: '満開の桜', note: '桜が満開になりました' },
  { at: 600, key: 'complete', name: '完成', note: '庭園が完成しました。夜には蛍が舞います' },
];

export function stageInfo(minutes) {
  let index = 0;
  STAGES.forEach((s, i) => {
    if (minutes >= s.at) index = i;
  });
  const current = STAGES[index];
  const next = STAGES[index + 1] ?? null;
  const progress = next ? (minutes - current.at) / (next.at - current.at) : 1;
  return { index, current, next, progress };
}

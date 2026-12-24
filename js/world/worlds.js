// ワールドの一覧と発展段階（Three.js を読み込まずに使えるよう、ここに分けて置く）
// hours：完成までの勉強時間。stages の at は「10時間で完成」とした基準の分数で書き、
// 実際の時間は hours に合わせて伸び縮みさせる（scaledStages）

export const WORLDS = [
  {
    id: 'garden',
    name: '日本庭園',
    hours: 10,
    stages: [
      { at: 0, key: 'island', name: '更地', note: '撮影すると、ここに庭が育ちます' },
      { at: 5, key: 'moss', name: '苔と芝', note: '地面に苔と芝が広がりました' },
      { at: 15, key: 'stones', name: '飛び石', note: '飛び石と景石が置かれました' },
      { at: 25, key: 'karesansui', name: '枯山水', note: '白砂に波の模様が描かれました' },
      { at: 35, key: 'pond', name: '池', note: '池ができました' },
      { at: 45, key: 'sakura', name: '桜の若木', note: '桜の苗が植えられました' },
      { at: 60, key: 'lantern', name: '石灯籠', note: '石灯籠が立ちました' },
      { at: 75, key: 'fence', name: '竹垣', note: '竹垣で囲まれました' },
      { at: 90, key: 'koi', name: '鯉', note: '池に鯉がやってきました' },
      { at: 120, key: 'bridge', name: '太鼓橋', note: '池に橋がかかりました' },
      { at: 150, key: 'pine', name: '松', note: '枝ぶりのよい松が育ちました' },
      { at: 180, key: 'bamboo', name: '竹林', note: '竹林が育ちました' },
      { at: 240, key: 'teahouse', name: '茶室', note: '茶室とつくばいができました' },
      { at: 360, key: 'pagoda', name: '五重塔', note: '五重塔が建ちました' },
      { at: 480, key: 'bloom', name: '満開の桜', note: '桜が満開になりました' },
      { at: 600, key: 'complete', name: '完成', note: '庭園が完成しました。灯籠に明かりがともります' },
    ],
  },
  {
    id: 'aquarium',
    name: '水族館',
    hours: 20,
    stages: [
      { at: 0, key: 'tank', name: '空の水槽', note: '撮影すると、水槽ににぎわいが生まれます' },
      { at: 5, key: 'water', name: '水と砂', note: '水が張られ、砂が敷かれました' },
      { at: 15, key: 'plants', name: '水草', note: '水草がゆれています' },
      { at: 30, key: 'reef', name: '岩とサンゴ', note: '岩とサンゴが置かれました' },
      { at: 45, key: 'school', name: '小魚の群れ', note: '小魚がやってきました。時間とともに増えていきます' },
      { at: 60, key: 'clownfish', name: 'クマノミ', note: 'イソギンチャクにクマノミがすみつきました' },
      { at: 90, key: 'ray', name: 'エイ', note: 'エイが砂の上をすべっています' },
      { at: 120, key: 'jelly', name: 'クラゲ', note: 'クラゲがただよっています' },
      { at: 180, key: 'turtle', name: 'ウミガメ', note: 'ウミガメが泳いでいます' },
      { at: 240, key: 'wreck', name: '沈没船', note: '沈没船が沈んでいます' },
      { at: 360, key: 'manta', name: 'マンタ', note: 'マンタが舞っています' },
      { at: 480, key: 'whaleshark', name: 'ジンベエザメ', note: 'ジンベエザメがやってきました' },
      { at: 600, key: 'complete', name: '完成', note: '大水槽が完成しました。光が差しこみます' },
    ],
  },
  {
    id: 'botanical',
    name: '植物園',
    hours: 5,
    stages: [
      { at: 0, key: 'ground', name: '更地', note: '撮影すると、ここに植物園が育ちます' },
      { at: 5, key: 'beds', name: '花壇', note: '花壇と小道ができました' },
      { at: 15, key: 'sprouts', name: '芽', note: '花壇から芽が出ました' },
      { at: 30, key: 'tulips', name: 'チューリップ', note: 'チューリップが咲きました' },
      { at: 45, key: 'sunflowers', name: 'ひまわり', note: 'ひまわりが伸びています' },
      { at: 60, key: 'fountain', name: '噴水', note: '噴水ができました' },
      { at: 90, key: 'arch', name: 'バラのアーチ', note: 'バラのアーチができました' },
      { at: 120, key: 'frame', name: '温室の骨組み', note: '温室の骨組みが建ちました' },
      { at: 180, key: 'glass', name: '温室', note: '温室にガラスがはまりました' },
      { at: 240, key: 'palms', name: 'ヤシ', note: '温室でヤシが育っています' },
      { at: 360, key: 'cacti', name: 'サボテン', note: 'サボテンと多肉植物が並びました' },
      { at: 480, key: 'butterflies', name: '蝶', note: '蝶が飛んでいます' },
      { at: 600, key: 'complete', name: '完成', note: '植物園が完成しました。街灯がともります' },
    ],
  },
  {
    id: 'harbor',
    name: '港町',
    hours: 12,
    stages: [
      { at: 0, key: 'island', name: '入り江', note: '撮影すると、ここに港町ができていきます' },
      { at: 5, key: 'road', name: '石畳の道', note: '石畳の道が敷かれました' },
      { at: 15, key: 'quay', name: '岸壁と桟橋', note: '岸壁と桟橋ができました' },
      { at: 30, key: 'houses', name: '家並み', note: '海沿いに家が建ちました' },
      { at: 45, key: 'boats', name: '小舟', note: '小舟が浮かんでいます' },
      { at: 60, key: 'market', name: '市場', note: '桟橋に市場の屋台が並びました' },
      { at: 90, key: 'uptown', name: '坂の上の家', note: '坂の上にも家が増えました' },
      { at: 120, key: 'lighthouse', name: '灯台', note: '岬に灯台が立ちました' },
      { at: 180, key: 'church', name: '時計塔', note: '町に時計塔ができました' },
      { at: 240, key: 'fishing', name: '漁船', note: '漁船が帰ってきました' },
      { at: 300, key: 'gulls', name: 'カモメ', note: 'カモメが飛んでいます' },
      { at: 360, key: 'yacht', name: 'ヨット', note: 'ヨットが帆を張っています' },
      { at: 480, key: 'ferry', name: '客船', note: '大きな客船が入港しました' },
      { at: 600, key: 'complete', name: '完成', note: '港町が完成しました。灯台が光り、窓に明かりがともります' },
    ],
  },
  {
    id: 'snow',
    name: '雪山とロッジ',
    hours: 15,
    stages: [
      { at: 0, key: 'island', name: '岩場', note: '撮影すると、ここに雪山のロッジができていきます' },
      { at: 5, key: 'snow', name: '雪原', note: '雪が積もりました' },
      { at: 15, key: 'pines', name: '針葉樹', note: '雪をかぶった木が育ちました' },
      { at: 30, key: 'path', name: '小道と柵', note: '雪の小道と柵ができました' },
      { at: 45, key: 'snowman', name: '雪だるま', note: '雪だるまができました' },
      { at: 60, key: 'lodge', name: 'ロッジ', note: '丸太のロッジが建ちました' },
      { at: 90, key: 'smoke', name: '暖炉の煙', note: '暖炉に火が入りました' },
      { at: 120, key: 'lake', name: '凍った湖', note: '湖が凍ってスケートリンクになりました' },
      { at: 180, key: 'mountain', name: '雪山', note: '後ろに雪山がそびえました' },
      { at: 240, key: 'lift', name: 'リフト', note: 'スキーリフトが動き出しました' },
      { at: 300, key: 'sled', name: 'そり', note: 'そりで遊ぶ人がいます' },
      { at: 360, key: 'cabins', name: '山小屋', note: '山小屋が増えました' },
      { at: 480, key: 'aurora', name: 'オーロラ', note: '空にオーロラがかかりました' },
      { at: 600, key: 'complete', name: '完成', note: '雪山のロッジが完成しました。雪が舞い、明かりがともります' },
    ],
  },
  {
    id: 'observatory',
    name: '星空の天文台',
    hours: 25,
    stages: [
      { at: 0, key: 'island', name: '野原', note: '撮影すると、ここに天文台ができていきます' },
      { at: 5, key: 'hill', name: '丘', note: '星のよく見える丘ができました' },
      { at: 15, key: 'path', name: '石段', note: '丘を登る石段ができました' },
      { at: 30, key: 'scope', name: '小さな望遠鏡', note: '丘の上に望遠鏡が置かれました' },
      { at: 45, key: 'benches', name: 'ベンチと灯り', note: '星を見るベンチと灯りができました' },
      { at: 60, key: 'building', name: '天文台の建物', note: '天文台の建物が建ちました' },
      { at: 90, key: 'dome', name: 'ドーム', note: 'ドームがかかりました' },
      { at: 120, key: 'telescope', name: '大望遠鏡', note: 'ドームから大きな望遠鏡がのぞいています' },
      { at: 180, key: 'dish', name: '電波望遠鏡', note: '電波望遠鏡が空を向いています' },
      { at: 240, key: 'planetarium', name: 'プラネタリウム', note: 'プラネタリウムができました' },
      { at: 360, key: 'orrery', name: '惑星の模型', note: '惑星の模型が回っています' },
      { at: 480, key: 'meteors', name: '流れ星', note: '流れ星が降っています' },
      { at: 600, key: 'complete', name: '完成', note: '天文台が完成しました。空に星座が浮かびます' },
    ],
  },
  {
    // 駅前の街（建物の形は PLATEAU の LOD2 を加工）
    id: 'station',
    previewScale: 1.2,
    name: '駅前の街',
    hours: 20,
    credit: '建物の形：国土交通省 Project PLATEAU の3D都市モデル（LOD2）を加工して作成。道路と広場の位置：© OpenStreetMap contributors',
    stages: [
      { at: 0, key: 'site', name: '更地', note: '撮影すると、ここに駅前の街ができていきます' },
      { at: 5, key: 'roads', name: '道路', note: '大通りと交差点ができました' },
      { at: 15, key: 'plaza', name: '駅前広場', note: '駅前に広場ができました' },
      { at: 25, key: 'tracks', name: '線路と電停', note: '大通りに路面電車の線路と電停ができました' },
      { at: 32, key: 'yard', name: '在来線の線路とホーム', note: '地上に在来線の線路と島式ホームができました' },
      { at: 40, key: 'station', name: '駅舎と新幹線ホーム', note: '駅舎と、高架の新幹線ホームが建ちました' },
      { at: 60, key: 'terminal', name: 'バスターミナル', note: '広場にバスターミナルの屋根ができました' },
      { at: 75, key: 'parked', name: 'バスとタクシー', note: 'バスとタクシーが待っています' },
      { at: 100, key: 'low', name: '低い建物', note: '通りに低い建物が並びました' },
      { at: 140, key: 'mid', name: '中くらいのビル', note: '中くらいのビルが建ちました' },
      { at: 180, key: 'trees', name: '並木', note: '通りに並木が植えられました' },
      { at: 220, key: 'statue', name: '駅前の銅像', note: '広場に銅像が立ちました' },
      { at: 270, key: 'tall', name: '高いビル', note: '高いビルが建ちました' },
      { at: 300, key: 'hotel', name: '駅のとなりのホテル', note: '東口のとなりに、いちばん高いホテルが建ちました' },
      { at: 330, key: 'landmark', name: '駅前の大きな店', note: '交差点の角に、いちばん大きなビルが建ちました' },
      { at: 380, key: 'lamps', name: '街灯', note: '通りに街灯が立ちました' },
      { at: 410, key: 'trains', name: '列車', note: '在来線の列車が行き来するようになりました' },
      { at: 430, key: 'shinkansen', name: '新幹線', note: '高架のホームに新幹線が入ってくるようになりました' },
      { at: 450, key: 'trams', name: '路面電車', note: '路面電車が走り始めました' },
      { at: 480, key: 'traffic', name: '車とバス', note: '大通りを車とバスが行き交います' },
      { at: 540, key: 'people', name: '人びと', note: '駅前に人が集まってきました' },
      { at: 600, key: 'complete', name: '完成', note: '駅前の街が完成しました。夜にはビルの窓と街灯に明かりがともります' },
    ],
  },
  {
    // 神戸・三宮の駅のまわり（建物・鉄道・道路の形は OpenStreetMap から）
    id: 'sannomiya',
    previewScale: 1.15,
    name: '三宮の街',
    hours: 20,
    credit: '建物・鉄道・道路の形と高さ：© OpenStreetMap contributors（ODbL）',
    stages: [
      { at: 0, key: 'site', name: '更地', note: '撮影すると、ここに三宮の街ができていきます' },
      { at: 8, key: 'roads', name: '道路', note: '大通りと路地ができました' },
      { at: 14, key: 'areas', name: '広場', note: '駅前に広場ができました' },
      { at: 20, key: 'jr', name: '高架の線路（銀色の電車）', note: '街を横切る高架の線路ができました' },
      { at: 35, key: 'hankyu', name: '高架の線路（えんじ色の電車）', note: 'もう1本の高架の線路ができました' },
      { at: 50, key: 'portliner', name: '新交通の高架', note: '海の方へのびる新交通の高架ができました' },
      { at: 70, key: 'low', name: '低い建物', note: '低い建物が並びました' },
      { at: 110, key: 'mid', name: '中くらいのビル', note: '中くらいのビルが建ちました' },
      { at: 160, key: 'trees', name: '並木', note: '大通りに並木が植えられました' },
      { at: 200, key: 'tall', name: '高いビル', note: '高いビルが建ちました' },
      { at: 230, key: 'construction', name: '工事中の新しい駅ビル', note: '高架の駅の前で、新しい駅ビルの工事が始まりました' },
      { at: 260, key: 'stationBuilding', name: '駅ビル', note: '線路をまたぐ、いちばん高い駅ビルが建ちました' },
      { at: 320, key: 'lamps', name: '街灯', note: '通りに街灯が立ちました' },
      { at: 380, key: 'hankyuTrain', name: 'えんじ色の電車', note: 'えんじ色の電車が駅ビルを通り抜けていきます' },
      { at: 430, key: 'jrTrain', name: '銀色の電車', note: '銀色の電車が行き交うようになりました' },
      { at: 470, key: 'portTrain', name: '新交通の電車', note: '小さな新交通の電車が走り始めました' },
      { at: 530, key: 'people', name: '人びと', note: '街に人が集まってきました' },
      { at: 600, key: 'complete', name: '完成', note: '三宮の街が完成しました。夜にはビルの窓と街灯に明かりがともります' },
    ],
  },
  {
    // 万博の公園と大きな塔（公園の形は OpenStreetMap から、塔は公表されている大きさをもとにした模型）
    id: 'expo',
    previewScale: 1.1,
    name: '万博の公園',
    hours: 15,
    credit: '公園の道・池・森・建物の形：© OpenStreetMap contributors（ODbL）。塔は公表されている大きさをもとにした模型',
    stages: [
      { at: 0, key: 'site', name: '更地', note: '撮影すると、ここに公園と大きな塔ができていきます' },
      { at: 10, key: 'lawns', name: '芝生と広場', note: '芝生と広場が広がりました' },
      { at: 25, key: 'paths', name: '散歩道', note: '公園に散歩道ができました' },
      { at: 40, key: 'water', name: '池', note: '池に水が張られました' },
      { at: 60, key: 'woods', name: '森', note: '森の木が育ちました' },
      { at: 90, key: 'flowers', name: '花園', note: '花園に花が咲きました' },
      { at: 120, key: 'buildings', name: '休憩所と門', note: '休憩所や門が建ちました' },
      { at: 160, key: 'bigroof', name: '大屋根の一部', note: '昔の大きな屋根の一部が、高い柱の上に残っています' },
      { at: 210, key: 'towerBase', name: '塔のすそ', note: '大きな塔のすそが立ち上がりました' },
      { at: 270, key: 'towerBody', name: '塔の胴', note: '塔の胴が高くのびました' },
      { at: 330, key: 'towerArms', name: '両腕', note: '塔が両腕を広げました' },
      { at: 390, key: 'towerFaces', name: '正面と背中の顔', note: '正面に太陽の顔、背中に黒い太陽が現れました' },
      { at: 450, key: 'golden', name: '金色の顔', note: 'てっぺんに金色の顔が輝きました' },
      { at: 500, key: 'lamps', name: '街灯', note: '散歩道に街灯が立ちました' },
      { at: 540, key: 'people', name: '人びと', note: '公園に人が集まってきました' },
      { at: 600, key: 'complete', name: '完成', note: '公園が完成しました。夜は金色の顔の目が光ります' },
    ],
  },
  {
    // 京都の駅前（建物の形は PLATEAU の LOD2、道路と鉄道は OpenStreetMap から）
    id: 'kyoto',
    previewScale: 1.15,
    name: '古都の駅前',
    hours: 20,
    credit: '建物の形：国土交通省 Project PLATEAU の3D都市モデル（LOD2）を加工して作成。道路・鉄道・広場の形：© OpenStreetMap contributors',
    stages: [
      { at: 0, key: 'site', name: '更地', note: '撮影すると、ここに古都の駅前ができていきます' },
      { at: 8, key: 'roads', name: '道路', note: '大通りと路地ができました' },
      { at: 15, key: 'areas', name: '広場と緑', note: '駅前の広場と緑ができました' },
      { at: 25, key: 'rails', name: '線路と新幹線の高架', note: '線路と、新幹線の高架ができました' },
      { at: 60, key: 'low', name: '町家と低い建物', note: '低い建物が並びました' },
      { at: 110, key: 'mid', name: '中くらいのビル', note: '中くらいのビルが建ちました' },
      { at: 170, key: 'trees', name: '並木', note: '大通りに並木が植えられました' },
      { at: 220, key: 'tall', name: '高いビル', note: '高いビルが建ちました' },
      { at: 280, key: 'stationBuilding', name: '大きな駅ビル', note: '横に長い、大きな駅ビルが建ちました' },
      { at: 350, key: 'tower', name: '白い塔', note: '駅前に、ろうそくのような白い塔が立ちました' },
      { at: 400, key: 'lamps', name: '街灯', note: '通りに街灯が立ちました' },
      { at: 450, key: 'trains', name: '電車と新幹線', note: '電車と新幹線が行き交うようになりました' },
      { at: 530, key: 'people', name: '人びと', note: '駅前に人が集まってきました' },
      { at: 600, key: 'complete', name: '完成', note: '古都の駅前が完成しました。夜にはビルの窓と街灯に明かりがともります' },
    ],
  },
  {
    // 大阪の駅前（建物は PLATEAU、道路・鉄道は OpenStreetMap。大屋根は PLATEAU の輪郭と高さに合わせた手作り）
    id: 'osaka',
    previewScale: 1.15,
    name: '大屋根の駅',
    hours: 25,
    credit: '建物の形：国土交通省 Project PLATEAU の3D都市モデル（LOD2・LOD1）を加工して作成。道路・鉄道・ホームの形：© OpenStreetMap contributors',
    stages: [
      { at: 0, key: 'site', name: '更地', note: '撮影すると、ここに大きな駅ができていきます' },
      { at: 8, key: 'roads', name: '道路', note: '大通りができました' },
      { at: 15, key: 'areas', name: '広場', note: '駅前に広場ができました' },
      { at: 25, key: 'rails', name: '高架の線路とホーム', note: '高架の線路と、長いホームができました' },
      { at: 60, key: 'low', name: '低い建物', note: '低い建物が並びました' },
      { at: 110, key: 'mid', name: '中くらいのビル', note: '中くらいのビルが建ちました' },
      { at: 160, key: 'trees', name: '並木', note: '大通りに並木が植えられました' },
      { at: 210, key: 'tall', name: '高いビル', note: 'まわりに高いビルが建ちました' },
      { at: 270, key: 'gates', name: '北と南のビル', note: '駅をはさむ、北と南の高いビルが建ちました' },
      { at: 340, key: 'roof', name: '大屋根と空中の広場', note: '線路をまたいで、ガラスの大屋根と空中の広場ができました' },
      { at: 400, key: 'lamps', name: '街灯', note: '通りに街灯が立ちました' },
      { at: 450, key: 'trains', name: '電車', note: '銀色とオレンジの電車が行き交うようになりました' },
      { at: 530, key: 'people', name: '人びと', note: '駅に人が集まってきました' },
      { at: 600, key: 'complete', name: '完成', note: '大屋根の駅が完成しました。夜にはビルの窓と街灯に明かりがともります' },
    ],
  },
  {
    // 東京の駅前・丸の内側（建物の形は PLATEAU の LOD2、道路と鉄道は OpenStreetMap から）
    id: 'tokyo',
    previewScale: 1.15,
    name: '赤れんがの駅',
    hours: 25,
    credit: '建物の形：国土交通省 Project PLATEAU の3D都市モデル（LOD2）を加工して作成。道路・鉄道・広場の形：© OpenStreetMap contributors',
    stages: [
      { at: 0, key: 'site', name: '更地', note: '撮影すると、ここに赤れんがの駅ができていきます' },
      { at: 8, key: 'roads', name: '道路', note: '大通りと駅前の道ができました' },
      { at: 15, key: 'areas', name: '駅前広場と緑', note: '駅前の広場と緑ができました' },
      { at: 25, key: 'rails', name: '高架の線路', note: '高架の線路と、新幹線の線路ができました' },
      { at: 45, key: 'sheds', name: 'ホームの屋根', note: '長いホームの屋根がかかりました' },
      { at: 70, key: 'low', name: '低い建物', note: '低い建物が並びました' },
      { at: 120, key: 'mid', name: '中くらいのビル', note: '中くらいのビルが建ちました' },
      { at: 170, key: 'trees', name: '並木', note: '大通りに並木が植えられました' },
      { at: 220, key: 'tall', name: '丸の内の高いビル', note: '駅前に高いビルが建ち並びました' },
      { at: 300, key: 'station', name: '赤れんがの駅舎', note: '南北にドームのある、赤れんがの駅舎が建ちました' },
      { at: 380, key: 'lamps', name: '街灯', note: '通りに街灯が立ちました' },
      { at: 440, key: 'trains', name: '電車と新幹線', note: '電車と新幹線が行き交うようになりました' },
      { at: 520, key: 'people', name: '人びと', note: '駅前に人が集まってきました' },
      { at: 600, key: 'complete', name: '完成', note: '赤れんがの駅が完成しました。夜には窓と街灯に明かりがともります' },
    ],
  },
  {
    id: 'greatwall',
    name: '万里の長城',
    hours: 25,
    stages: [
      { at: 0, key: 'island', name: '更地', note: '撮影すると、ここに長城ができていきます' },
      { at: 5, key: 'mountains', name: '山なみ', note: '険しい山の尾根ができました' },
      { at: 15, key: 'grass', name: '草', note: '山に草が茂りました' },
      { at: 30, key: 'pines', name: '木立', note: '谷に木が育ちました' },
      { at: 45, key: 'trail', name: '山道', note: '尾根へ登る石段ができました' },
      { at: 65, key: 'kiln', name: '煉瓦の窯', note: '城壁の煉瓦を焼く窯ができました' },
      { at: 95, key: 'wallMiddle', name: '中央の城壁', note: '尾根のまんなかに城壁が築かれました' },
      { at: 135, key: 'towerMiddle', name: '中央の敵楼', note: 'いちばん大きな見張りの塔が建ちました' },
      { at: 185, key: 'wallWest', name: '西の城壁', note: '城壁が西へのびました' },
      { at: 235, key: 'towerWest', name: '西の敵楼', note: '西側に2つの塔が建ちました' },
      { at: 290, key: 'wallEast', name: '東の城壁', note: '城壁が東の峰まで届きました' },
      { at: 345, key: 'towerEast', name: '東の敵楼', note: '東側に2つの塔が建ちました' },
      { at: 405, key: 'battlements', name: '胸壁', note: '城壁の上に、でこぼこの胸壁が並びました' },
      { at: 460, key: 'autumn', name: '紅葉', note: '山が紅葉に染まりました' },
      { at: 510, key: 'flags', name: '旗', note: '城壁に旗がひるがえっています' },
      { at: 555, key: 'beacon', name: 'のろし', note: '塔からのろしが上がりました' },
      { at: 600, key: 'complete', name: '完成', note: '万里の長城が完成しました。朝霧が流れ、夜は塔の窓に明かりがともります' },
    ],
  },
  {
    id: 'angkor',
    name: 'アンコール・ワット',
    hours: 25,
    stages: [
      { at: 0, key: 'island', name: '更地', note: '撮影すると、ここに石の寺院ができていきます' },
      { at: 5, key: 'jungle', name: '草地', note: '草が茂りました' },
      { at: 15, key: 'moat', name: '環濠', note: '寺院を囲む堀に、水が入りました' },
      { at: 30, key: 'causeway', name: '参道', note: '蛇神ナーガの欄干がある参道ができました' },
      { at: 50, key: 'terrace', name: '第一の基壇', note: '寺院の土台が築かれました' },
      { at: 80, key: 'gallery', name: '第一回廊', note: '柱の並ぶ長い回廊ができました' },
      { at: 115, key: 'palms', name: 'ヤシ', note: '参道のそばにオウギヤシが育ちました' },
      { at: 150, key: 'libraries', name: '経蔵', note: '参道の両わきに経蔵が建ちました' },
      { at: 195, key: 'second', name: '第二の基壇', note: 'もう一段高い基壇が築かれました' },
      { at: 245, key: 'innerGallery', name: '第二回廊', note: '四隅に小さな塔のある回廊ができました' },
      { at: 305, key: 'pyramid', name: '第三の基壇', note: '急な石段のある高い基壇ができました' },
      { at: 370, key: 'corners', name: '四隅の塔', note: '蓮のつぼみの形をした塔が4つ建ちました' },
      { at: 440, key: 'sanctuary', name: '中央の塔', note: 'いちばん高い中央の塔が建ちました' },
      { at: 500, key: 'forest', name: '密林', note: '寺院のまわりに森が育ちました' },
      { at: 550, key: 'lotus', name: '蓮の花', note: '堀に蓮の花が咲きました' },
      { at: 600, key: 'complete', name: '完成', note: 'アンコール・ワットが完成しました。熱気球が浮かび、夜は回廊に明かりがともります' },
    ],
  },
  {
    id: 'tajmahal',
    name: 'タージ・マハル',
    hours: 20,
    stages: [
      { at: 0, key: 'island', name: '更地', note: '撮影すると、ここに白い廟と庭園ができていきます' },
      { at: 5, key: 'lawn', name: '芝', note: '芝が広がりました' },
      { at: 15, key: 'paths', name: '園路', note: '庭を4つに分ける道ができました' },
      { at: 30, key: 'terrace', name: '赤い砂岩の台', note: '赤い砂岩の台が築かれました' },
      { at: 45, key: 'pool', name: '水路', note: '廟を映す水路に、水が張られました' },
      { at: 65, key: 'garden', name: '糸杉と花壇', note: '水路にそって糸杉が並びました' },
      { at: 95, key: 'plinth', name: '大理石の基壇', note: '白い大理石の基壇ができました' },
      { at: 135, key: 'mausoleum', name: '廟', note: '大きなアーチのある廟が建ちました' },
      { at: 190, key: 'minarets', name: '手前の尖塔', note: '手前の2本の尖塔が立ちました' },
      { at: 250, key: 'dome', name: '大ドーム', note: '玉ねぎ形の大ドームがかかりました' },
      { at: 310, key: 'minaretsBack', name: '奥の尖塔', note: '4本の尖塔がそろいました' },
      { at: 365, key: 'chhatris', name: '小さなドーム', note: '大ドームを4つの小さなドームが囲みました' },
      { at: 425, key: 'mosque', name: 'モスク', note: '西側に赤いモスクが建ちました' },
      { at: 485, key: 'jawab', name: '集会所', note: '東側に、モスクと向かい合う集会所が建ちました' },
      { at: 540, key: 'park', name: '木立', note: '庭園の木が茂りました' },
      { at: 600, key: 'complete', name: '完成', note: 'タージ・マハルが完成しました。白い鳥が舞い、夜はアーチに明かりがともります' },
    ],
  },
  {
    // 思い出の学び舎（建物の形は PLATEAU を加工）。順番に関係なく、最初から選べる
    id: 'campus',
    previewScale: 1.2,
    name: '学び舎',
    hours: 15,
    special: true,
    credit: '建物の形：国土交通省 Project PLATEAU の3D都市モデルを加工して作成',
    stages: [
      { at: 0, key: 'site', name: '敷地', note: '撮影すると、ここに学び舎が建っていきます' },
      { at: 5, key: 'green', name: '植え込み', note: '中庭や敷地のまわりに緑が増えました' },
      { at: 15, key: 'ground', name: '運動場', note: '土の運動場ができました' },
      { at: 22, key: 'gate', name: '校門', note: '駐輪場のそばに校門ができました' },
      { at: 30, key: 'bikes', name: '自転車置き場', note: '自転車置き場ができました' },
      { at: 45, key: 'wingSouth', name: '南の校舎', note: '南の校舎が建ちました' },
      { at: 60, key: 'wingMiddle', name: '中の校舎', note: '中の校舎が建ちました' },
      { at: 90, key: 'wingNorth', name: '北の校舎', note: 'いちばん大きな北の校舎が建ちました' },
      { at: 120, key: 'corridor', name: '渡り廊下', note: '校舎が渡り廊下と屋根つきの通路でつながりました' },
      { at: 150, key: 'tennis', name: 'テニスコート', note: 'テニスコートができました' },
      { at: 180, key: 'hall', name: '講堂', note: '講堂が建ちました' },
      { at: 240, key: 'gym', name: '体育館', note: '東側に2つの体育館が建ちました' },
      { at: 300, key: 'special', name: '特別教室', note: '特別教室の棟が建ちました' },
      { at: 360, key: 'misc', name: '部室と倉庫', note: '部室や倉庫ができました' },
      { at: 420, key: 'sakura', name: '桜並木', note: '桜並木が咲きました' },
      { at: 480, key: 'sports', name: 'ゴールとバックネット', note: 'グラウンドに部活の道具がそろいました' },
      { at: 600, key: 'complete', name: '完成', note: '学び舎が完成しました。時計が今の時刻を指し、夜には窓に明かりがともります' },
    ],
  },
];

// 島が現れる順番：1つ完成させるごとに、次のワールドの島を始められるようになる
const UNLOCK_ORDER = ['garden', 'botanical', 'harbor', 'snow', 'aquarium', 'observatory', 'station', 'sannomiya', 'expo', 'kyoto', 'osaka', 'tokyo'];
export const UNLOCKS = UNLOCK_ORDER.filter((id) => WORLDS.some((w) => w.id === id)).concat(
  WORLDS.filter((w) => !w.special).map((w) => w.id).filter((id) => !UNLOCK_ORDER.includes(id)),
);
// 順番に関係なく、最初から選べる特別なワールド
export const SPECIALS = WORLDS.filter((w) => w.special).map((w) => w.id);

// 完成までの時間（分）
export function finishMinutes(world) {
  return world.hours * 60;
}

const BASE_HOURS = 10;

// 実際の勉強時間（分）での段階
export function scaledStages(world) {
  const k = world.hours / BASE_HOURS;
  return world.stages.map((s) => ({ ...s, at: Math.round(s.at * k) }));
}

// 実際の勉強時間（分）を、3D 側で使う基準の分数に直す
export function baseMinutes(world, minutes) {
  return (minutes * BASE_HOURS) / world.hours;
}

export function getWorld(id) {
  return WORLDS.find((w) => w.id === id) ?? WORLDS[0];
}

export function stageInfo(stages, minutes) {
  let index = 0;
  stages.forEach((s, i) => {
    if (minutes >= s.at) index = i;
  });
  const current = stages[index];
  const next = stages[index + 1] ?? null;
  const progress = next ? (minutes - current.at) / (next.at - current.at) : 1;
  return { index, current, next, progress };
}

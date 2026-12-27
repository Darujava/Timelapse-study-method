// ダッシュボード（daru.click）に勉強の記録を送る
//
// ・パスキーでログインすると受け取る、この端末用のトークンをこのブラウザに保存しておき、
//   送るときに Authorization: Bearer で付ける（js/passkey.js）。
//   前からの「連携キー」も、全端末がパスキーに移るまでは同じ場所に入れて使える
// ・島に数えた時間と同じものを送る（撮影は「撮影した時間で島を育てる」がオンのときだけ、
//   集中タイマーは「記録する」を選んだときだけ）。二重に数えないため
// ・撮影は、数えている間を1つの区切りとして記録する（一時停止・スリープで区切りが分かれる）
// ・送れなかった記録はこのブラウザにためておき、次の機会（起動時・オンラインに戻ったとき・
//   次の記録のあと）に送り直す。ID が同じものはダッシュボード側で二重に入らない
const CONFIG_KEY = 'timelapse-dashboard-sync';
const QUEUE_KEY = 'timelapse-dashboard-queue';
const CURRENT_KEY = 'timelapse-dashboard-current';
export const DEFAULT_URL = 'https://daru.click';
const MIN_MS = 60_000; // 1分未満は送らない
const STEP_MAX_MS = 60_000; // 1回の間隔で数えるのは最大1分（島の数え方と同じ）
const GAP_MS = 10 * 60_000; // これより長く途切れたら（スリープなど）、区切りを分ける
const SAVE_EVERY_MS = 10_000;
const MAX_QUEUE = 500;
const BATCH = 50;

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function uid(prefix) {
  return `ts-${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function getConfig() {
  const c = readJson(CONFIG_KEY, {});
  return { url: typeof c.url === 'string' && c.url ? c.url : DEFAULT_URL, key: typeof c.key === 'string' ? c.key : '', passkey: c.passkey === true, lastResult: c.lastResult ?? null };
}

// key は連携キーか、パスキーでログインしたとき（passkey: true）はこの端末用のトークン
export function setConfig({ url, key, passkey = false }) {
  const prev = getConfig();
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...prev, url: (url || DEFAULT_URL).replace(/\/+$/, ''), key: key.trim(), passkey, lastResult: null }));
}

function setLastResult(lastResult) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...getConfig(), lastResult }));
}

export function isEnabled() {
  return Boolean(getConfig().key);
}

export function pendingCount() {
  return readJson(QUEUE_KEY, []).length;
}

function enqueue(session) {
  const queue = readJson(QUEUE_KEY, []);
  if (queue.some((s) => s.id === session.id)) return;
  queue.push(session);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUE)));
}

// 1回分の記録をためる（連携していなければ何もしない）
export function addSession({ start, end, ms, note, kind = 'f' }) {
  if (!isEnabled() || !(ms >= MIN_MS)) return;
  enqueue({
    id: uid(kind),
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    duration: Math.round(ms / 60000),
    note: note ?? '',
  });
  flush();
}

// ===== 撮影の区切り =====
// 撮影ページが数秒ごとに呼ぶ。counting は「島に数えている撮影中か」
let lastStored = 0;
let current; // 撮影中の区切り（undefined はまだ読んでいない）
export function trackRecording(counting, note, now = Date.now()) {
  if (current === undefined) current = readJson(CURRENT_KEY, null);
  let cur = current;
  if (cur && (!counting || now - cur.last > GAP_MS)) {
    finishCurrent(cur);
    cur = null;
  }
  if (!counting) return;
  if (!cur) {
    cur = { id: uid('r'), start: now, last: now, ms: 0, note };
  } else {
    // 裏のタブではブラウザがタイマーを約1分おきに間引くので、1分前後の間隔でも
    // 区切らずに数える（以前は1分を超えると区切って捨てていたため、裏で撮ると送られなかった）
    cur.ms += Math.min(now - cur.last, STEP_MAX_MS);
    cur.last = now;
    cur.note = note;
  }
  current = cur;
  // 毎回書くと重いので、始めたときと10秒ごとに保存する（閉じても次に開いたとき区切れる）
  if (cur.ms === 0 || now - lastStored >= SAVE_EVERY_MS) {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(cur));
    lastStored = now;
  }
}

function finishCurrent(cur) {
  current = null;
  localStorage.removeItem(CURRENT_KEY);
  lastStored = 0;
  if (!isEnabled() || !(cur.ms >= MIN_MS)) return;
  enqueue({ id: cur.id, start: new Date(cur.start).toISOString(), end: new Date(cur.last).toISOString(), duration: Math.round(cur.ms / 60000), note: cur.note ?? '' });
  flush();
}

// ページを閉じるとき：撮影中の区切りを最新の状態で保存しておく
export function persistRecording() {
  if (current) localStorage.setItem(CURRENT_KEY, JSON.stringify(current));
}

// ページを開いたとき：前回の撮影が途中のまま残っていれば、最後に保存した時点で区切る
export function recoverRecording(now = Date.now()) {
  const cur = readJson(CURRENT_KEY, null);
  if (cur && now - cur.last > GAP_MS) finishCurrent(cur);
  else current = cur;
}

// ===== 送る =====
let flushing = null;
export function flush() {
  if (flushing) return flushing;
  flushing = doFlush().finally(() => {
    flushing = null;
  });
  return flushing;
}

async function doFlush() {
  const { url, key } = getConfig();
  if (!key) return { ok: false, reason: 'no-key' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, reason: 'offline' };
  let sent = 0;
  for (;;) {
    const queue = readJson(QUEUE_KEY, []);
    if (!queue.length) break;
    const batch = queue.slice(0, BATCH);
    let res;
    try {
      res = await fetch(`${url}/api/study/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ sessions: batch }),
      });
    } catch {
      const result = { ok: false, reason: 'network', at: Date.now() };
      setLastResult(result);
      return result;
    }
    if (!res.ok) {
      const result = { ok: false, reason: res.status === 401 ? 'unauthorized' : `http-${res.status}`, at: Date.now() };
      setLastResult(result);
      return result;
    }
    // 受け取られた（追加・重複・形がおかしいもの）分はすべてキューから外す
    const done = new Set(batch.map((s) => s.id));
    const rest = readJson(QUEUE_KEY, []).filter((s) => !done.has(s.id));
    localStorage.setItem(QUEUE_KEY, JSON.stringify(rest));
    sent += batch.length;
  }
  const result = { ok: true, sent, at: Date.now() };
  setLastResult(result);
  return result;
}

// 連携キーが正しいかを確かめる（空の記録を送らず、0件で 400 が返るかを見る）
export async function testConnection({ url, key }) {
  try {
    const res = await fetch(`${(url || DEFAULT_URL).replace(/\/+$/, '')}/api/study/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key.trim()}` },
      body: JSON.stringify({ sessions: [] }),
    });
    if (res.status === 400) return { ok: true };
    if (res.status === 401) return { ok: false, message: '連携キーが違います。' };
    if (res.status === 503) return { ok: false, message: 'ダッシュボード側でまだ連携が設定されていません。' };
    return { ok: false, message: `ダッシュボードから予期しない返事がありました（${res.status}）。` };
  } catch {
    return { ok: false, message: 'ダッシュボードにつながりませんでした。' };
  }
}

export function startAutoFlush() {
  window.addEventListener('online', () => flush());
  if (pendingCount()) flush();
}

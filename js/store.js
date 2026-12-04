// 撮影したコマ（JPEG）と撮影の状態を IndexedDB に保存する。
// メモリに全コマを持たないので、長時間の撮影でもタブが落ちにくく、
// 途中でページを閉じても続きから書き出せる。

const DB_NAME = 'timelapse';
const DB_VERSION = 1;
const FRAMES = 'frames'; // { id, blob }
const META = 'meta'; // key: 'session' → 撮影の状態

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export class FrameStore {
  constructor() {
    this.db = null;
  }

  async open() {
    if (this.db) return this;
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FRAMES)) db.createObjectStore(FRAMES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    this.db = await promisify(request);
    // 容量不足で消されにくくする（対応ブラウザのみ）
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    return this;
  }

  // コマと撮影状態を1回のトランザクションで保存する
  async addFrame(id, blob, session) {
    const tx = this.db.transaction([FRAMES, META], 'readwrite');
    tx.objectStore(FRAMES).put({ id, blob });
    tx.objectStore(META).put(session, 'session');
    await done(tx);
  }

  async deleteFrames(ids, session) {
    const tx = this.db.transaction([FRAMES, META], 'readwrite');
    const frames = tx.objectStore(FRAMES);
    for (const id of ids) frames.delete(id);
    tx.objectStore(META).put(session, 'session');
    await done(tx);
  }

  async getFrameBlob(id) {
    const tx = this.db.transaction(FRAMES, 'readonly');
    const record = await promisify(tx.objectStore(FRAMES).get(id));
    return record?.blob ?? null;
  }

  async saveSession(session) {
    const tx = this.db.transaction(META, 'readwrite');
    tx.objectStore(META).put(session, 'session');
    await done(tx);
  }

  async loadSession() {
    const tx = this.db.transaction(META, 'readonly');
    return (await promisify(tx.objectStore(META).get('session'))) ?? null;
  }

  async clear() {
    const tx = this.db.transaction([FRAMES, META], 'readwrite');
    tx.objectStore(FRAMES).clear();
    tx.objectStore(META).clear();
    await done(tx);
  }
}

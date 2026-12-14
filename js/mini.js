// ミニ表示：撮影中に、ほかのタブやアプリの上に浮かぶ小さな窓を出す（Document Picture-in-Picture）。
// 小さな窓は撮影ページと同じ動きの流れで動き、しかも画面に見えているので、
// 別のタブを開いていてもブラウザが撮影ページを止めたり遅らせたりできなくなる。
// 使えないブラウザ（Safari など）では、プレビューの映像だけを浮かせる（ビデオの Picture-in-Picture）。

const STYLE = `
  :root { color-scheme: dark; font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif; }
  body { margin: 0; background: #111418; color: #e2e2e9; display: grid; grid-template-rows: auto 1fr auto; height: 100vh; }
  .head { display: flex; align-items: center; gap: 8px; padding: 10px 12px 4px; font-size: 13px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: #ff5449; animation: blink 1.6s ease-in-out infinite; }
  .paused .dot { background: #f2c53d; animation: none; }
  @keyframes blink { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
  .label { font-weight: 600; }
  .frames { margin-left: auto; color: #c4c6d0; font-variant-numeric: tabular-nums; }
  .stage { position: relative; display: grid; place-items: center; min-height: 0; padding: 0 12px; }
  video { width: 100%; height: 100%; object-fit: cover; border-radius: 12px; background: #000; }
  .time { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); padding: 4px 12px; border-radius: 999px;
    background: rgb(0 0 0 / 0.55); font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
  .blind video { display: none; }
  .blind .time { position: static; transform: none; background: none; font-size: 40px; }
  .foot { display: flex; align-items: center; gap: 8px; padding: 8px 12px 12px; font-size: 12px; color: #c4c6d0; }
  .note { flex: 1; line-height: 1.4; }
  button { min-height: 36px; padding: 0 14px; border: 0; border-radius: 999px; background: #d6e3ff; color: #001b3e;
    font: 600 13px/1 inherit; cursor: pointer; }
  button:focus-visible { outline: 3px solid #aac7ff; outline-offset: 2px; }
`;

export class MiniWindow {
  constructor({ getStream, onTogglePause }) {
    this.getStream = getStream;
    this.onTogglePause = onTogglePause;
    this.win = null;
    this.videoPip = false;
    this.el = null;
  }

  // 浮かぶ窓（ほかのタブの上にも出せる）が使えるか
  static get documentSupported() {
    return 'documentPictureInPicture' in window;
  }

  static get supported() {
    return MiniWindow.documentSupported || document.pictureInPictureEnabled === true;
  }

  get isOpen() {
    return Boolean(this.win && !this.win.closed) || this.videoPip;
  }

  // 開く（ボタンを押したときなど、ユーザーの操作の中で呼ぶ）。fallbackVideo：使えないときに浮かせる映像
  async open(fallbackVideo) {
    if (this.isOpen) return true;
    if (MiniWindow.documentSupported) {
      this.win = await window.documentPictureInPicture.requestWindow({ width: 320, height: 260 });
      this.build(this.win.document);
      this.win.addEventListener('pagehide', () => {
        this.win = null;
        this.el = null;
      });
      return true;
    }
    if (fallbackVideo && document.pictureInPictureEnabled) {
      await fallbackVideo.requestPictureInPicture();
      this.videoPip = true;
      fallbackVideo.addEventListener('leavepictureinpicture', () => (this.videoPip = false), { once: true });
      return true;
    }
    return false;
  }

  close() {
    this.win?.close();
    this.win = null;
    this.el = null;
    if (this.videoPip && document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    this.videoPip = false;
  }

  build(doc) {
    doc.title = 'タイムラプス撮影';
    const style = doc.createElement('style');
    style.textContent = STYLE;
    doc.head.append(style);
    doc.body.innerHTML = `
      <div class="head"><span class="dot" aria-hidden="true"></span><span class="label">撮影中</span><span class="frames"></span></div>
      <div class="stage"><video muted autoplay playsinline></video><span class="time" role="timer">0:00:00</span></div>
      <div class="foot"><span class="note">この窓を開いている間は、別のタブでも撮影が続きます</span><button type="button">一時停止</button></div>`;
    this.el = {
      body: doc.body,
      label: doc.querySelector('.label'),
      frames: doc.querySelector('.frames'),
      video: doc.querySelector('video'),
      time: doc.querySelector('.time'),
      button: doc.querySelector('button'),
    };
    const stream = this.getStream();
    if (stream) this.el.video.srcObject = stream;
    this.el.button.addEventListener('click', () => this.onTogglePause());
  }

  // 表示を更新する：{ recording, paused, elapsed（文字）, frames, missed, blind }
  update({ recording, paused, elapsed, frames, missed, blind }) {
    if (!this.el) return;
    const { body, label, time, button, video } = this.el;
    body.classList.toggle('paused', paused);
    body.classList.toggle('blind', blind);
    label.textContent = paused ? '一時停止中' : recording ? '撮影中' : '撮影していません';
    time.textContent = elapsed;
    this.el.frames.textContent = `${frames.toLocaleString('ja-JP')}コマ${missed ? `・撮れなかった ${missed}` : ''}`;
    button.textContent = paused ? '再開' : '一時停止';
    button.hidden = !recording && !paused;
    const stream = this.getStream();
    if (stream && video.srcObject !== stream) video.srcObject = stream;
  }
}

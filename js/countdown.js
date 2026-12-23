// 自動終了までのタイマー（状況の下に置くパネル）
// ・見た目は動画と同じ3つのデザイン（映像・アルバムは減っていく線、時計は減っていくリング）
// ・残り時間（変わった桁だけ下から入る）、終了時刻、進み具合
// ・残り5分で「まもなく終了」、残り60秒は1秒ごとに数字全体が弾む
// 動きを減らす設定のときは、CSS 側でフェードだけになる
import { loadDesignFonts } from './design/common.js';

const SOON_MS = 5 * 60 * 1000;
const FINAL_MS = 60 * 1000;

function pad(n) {
  return String(n).padStart(2, '0');
}

export function remainingText(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function endText(time) {
  const d = new Date(time);
  const sameDay = d.toDateString() === new Date().toDateString();
  return `${sameDay ? '' : '明日 '}${d.getHours()}:${pad(d.getMinutes())}`;
}

// 文字列を1文字ずつの span にして、変わった文字だけアニメーションさせる
function setDigits(container, text) {
  const chars = [...text];
  while (container.children.length > chars.length) container.lastElementChild.remove();
  chars.forEach((ch, i) => {
    const current = container.children[i];
    if (current?.textContent === ch) return;
    const span = document.createElement('span');
    span.className = `digit${/\d/.test(ch) ? '' : ' digit-sep'}`;
    span.textContent = ch;
    // 最初に表示するときは動かさない
    if (current && container.dataset.ready) span.classList.add('digit-in');
    if (current) current.replaceWith(span);
    else container.append(span);
  });
  container.dataset.ready = '1';
}

export class Countdown {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.root = $('countdown');
    this.ring = $('countdown-ring');
    this.line = $('countdown-line');
    this.label = $('countdown-label');
    this.time = $('countdown-time');
    this.end = $('countdown-end');
    this.percent = $('countdown-percent');
    this.lastSecond = null;
  }

  // design：'photo' | 'album' | 'clock'
  setDesign(design) {
    this.root.dataset.design = design;
    loadDesignFonts();
  }

  // total：自動終了までの全体の長さ、remaining：残り、endAt：終了予定の時刻、paused：一時停止中か
  update({ total, remaining, endAt, paused = false }) {
    remaining = Math.max(0, remaining);
    total = Math.max(1, total);
    const phase = remaining <= FINAL_MS ? 'final' : remaining <= SOON_MS ? 'soon' : 'normal';
    const text = remainingText(remaining);

    this.root.hidden = false;
    this.root.dataset.phase = phase;
    this.root.dataset.paused = String(paused);
    this.label.textContent = paused ? '一時停止中（残り時間は止まっています）' : phase === 'final' ? 'まもなく終了します' : phase === 'soon' ? 'まもなく終了' : '自動終了まで';
    setDigits(this.time, text);
    this.time.setAttribute('aria-label', `残り ${text}`);
    this.end.textContent = endText(endAt);
    this.percent.textContent = `${Math.min(100, Math.floor(((total - remaining) / total) * 100))}%`;
    // リングは残りの割合だけ残す（pathLength=100）
    this.ring.style.strokeDashoffset = String(100 - (remaining / total) * 100);
    this.line.style.transform = `scaleX(${remaining / total})`;

    // 残り60秒：1秒ごとに数字全体を弾ませる
    const second = Math.ceil(remaining / 1000);
    if (phase === 'final' && !paused && second !== this.lastSecond) {
      this.time.classList.remove('time-pop');
      void this.time.offsetWidth; // アニメーションをやり直す
      this.time.classList.add('time-pop');
    }
    this.lastSecond = second;
    return remaining;
  }

  hide() {
    this.root.hidden = true;
    this.lastSecond = null;
    delete this.time.dataset.ready;
    this.time.replaceChildren();
  }
}

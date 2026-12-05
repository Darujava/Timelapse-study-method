// 自動終了までのカウントダウン表示
// ・右上のカード：減っていくリング、残り時間（変わった桁だけ下から入る）、終了時刻
// ・残り5分で「まもなく終了」、残り60秒で中央に大きな秒数を出す
// 動きを減らす設定のときは、CSS 側でフェードだけになる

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
  return `${sameDay ? '' : '明日 '}${d.getHours()}:${pad(d.getMinutes())} に終了`;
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
    this.label = $('countdown-label');
    this.time = $('countdown-time');
    this.end = $('countdown-end');
    this.final = $('countdown-final');
    this.finalNum = $('countdown-final-num');
    this.lastFinal = null;
  }

  // startedAt から endAt までのうち、今どこまで来たか
  update({ startedAt, endAt, now = Date.now() }) {
    const remaining = Math.max(0, endAt - now);
    const total = Math.max(1, endAt - startedAt);
    const phase = remaining <= FINAL_MS ? 'final' : remaining <= SOON_MS ? 'soon' : 'normal';

    this.root.hidden = false;
    this.root.dataset.phase = phase;
    this.label.textContent = phase === 'normal' ? '自動終了まで' : 'まもなく終了';
    setDigits(this.time, remainingText(remaining));
    this.time.setAttribute('aria-label', `残り ${remainingText(remaining)}`);
    this.end.textContent = endText(endAt);
    // リングは残りの割合だけ残す（pathLength=100）
    this.ring.style.strokeDashoffset = String(100 - (remaining / total) * 100);

    // 残り60秒：中央に大きく秒数を出す
    const seconds = Math.ceil(remaining / 1000);
    if (phase === 'final' && seconds > 0) {
      this.final.hidden = false;
      if (seconds !== this.lastFinal) {
        this.lastFinal = seconds;
        this.finalNum.textContent = seconds;
        // アニメーションをやり直す
        this.finalNum.classList.remove('final-in');
        void this.finalNum.offsetWidth;
        this.finalNum.classList.add('final-in');
      }
    } else {
      this.final.hidden = true;
      this.lastFinal = null;
    }
    return remaining;
  }

  hide() {
    this.root.hidden = true;
    this.final.hidden = true;
    this.lastFinal = null;
    delete this.time.dataset.ready;
    this.time.replaceChildren();
  }
}

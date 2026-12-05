// 書き出す映像に描き込むもの：時刻と経過時間、最初と最後のカード

const SANS = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
const FADE_FRAMES = 8;

function pad(n) {
  return String(n).padStart(2, '0');
}

function clockText(time) {
  const d = new Date(time);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function elapsedText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

function durationText(ms) {
  if (ms < 60000) return `${Math.max(1, Math.round(ms / 1000))}秒`;
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m}分`;
  return m ? `${h}時間${m}分` : `${h}時間`;
}

function dateText(time) {
  return new Date(time).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}

// 時刻と経過時間を隅に描く。position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
// elapsedMs：休憩を除いた経過時間
export function drawClock(ctx, width, height, time, elapsedMs, position = 'bottom-right') {
  const size = Math.round(height * 0.04);
  const pad = Math.round(size * 0.6);
  const margin = Math.round(height * 0.03);
  const clock = clockText(time);
  const elapsed = `経過 ${elapsedText(elapsedMs)}`;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${size}px ${MONO}`;
  const clockWidth = ctx.measureText(clock).width;
  ctx.font = `500 ${Math.round(size * 0.8)}px ${MONO}`;
  const elapsedWidth = ctx.measureText(elapsed).width;
  const gap = size * 0.7;
  const boxW = pad * 2 + clockWidth + gap + elapsedWidth;
  const boxH = size + pad * 1.4;
  const x = position.endsWith('left') ? margin : width - margin - boxW;
  const y = position.startsWith('top') ? margin : height - margin - boxH;

  // 読みやすいように半透明の帯を敷く
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, boxW, boxH, boxH / 2);
  else ctx.rect(x, y, boxW, boxH);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${size}px ${MONO}`;
  ctx.fillText(clock, x + pad, y + boxH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = `500 ${Math.round(size * 0.8)}px ${MONO}`;
  ctx.fillText(elapsed, x + pad + clockWidth + gap, y + boxH / 2);
  ctx.restore();
}

export function introText(session, title) {
  return {
    title: title?.trim() || '勉強の記録',
    lines: [dateText(session.startedAt), `${clockText(session.startedAt)} 開始`],
  };
}

// activeMs：休憩を除いた勉強時間、breakMs：休憩の合計
export function outroText(session, activeMs, breakMs = 0) {
  const end = session.stoppedAt ?? session.frames.at(-1)?.t ?? session.startedAt;
  const lines = [`${clockText(session.startedAt)} → ${clockText(end)}`];
  if (breakMs >= 60000) lines.push(`休憩 ${durationText(breakMs)}をのぞく`);
  return {
    title: `合計 ${durationText(activeMs)}`,
    lines,
  };
}

// カードを描く。index / count でフェードイン・フェードアウトする
export function drawCard(ctx, width, height, { title, lines }, index = FADE_FRAMES, count = FADE_FRAMES * 3) {
  const fade = Math.min(1, (index + 1) / FADE_FRAMES, (count - index) / FADE_FRAMES);
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = Math.max(0, fade);
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, width, height);

  const titleSize = Math.round(height * 0.08);
  const lineSize = Math.round(height * 0.038);
  const gap = Math.round(lineSize * 0.8);
  const ruleH = Math.max(2, Math.round(height * 0.004));
  // 上から：タイトル、区切りの線、補足の行
  const blockH = titleSize + gap + ruleH + gap + lines.length * lineSize + (lines.length - 1) * gap;
  let y = (height - blockH) / 2;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2e2e9';
  ctx.font = `700 ${titleSize}px ${SANS}`;
  ctx.fillText(title, width / 2, y + titleSize / 2, width * 0.9);
  y += titleSize + gap;

  ctx.fillStyle = '#aac7ff';
  ctx.fillRect(width / 2 - titleSize * 0.6, y, titleSize * 1.2, ruleH);
  y += ruleH + gap;

  ctx.fillStyle = '#c4c6d0';
  ctx.font = `500 ${lineSize}px ${SANS}`;
  for (const line of lines) {
    ctx.fillText(line, width / 2, y + lineSize / 2, width * 0.9);
    y += lineSize + gap;
  }
  ctx.restore();
}

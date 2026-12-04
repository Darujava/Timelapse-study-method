// 撮影タイミングを知らせる「時計」。
// 画面側のタイマーは、タブが裏にあると大きく遅らされるため、
// Web Worker で一定間隔の合図を送る。実際の撮影時刻は画面側が Date.now() で判断する。
let timer = null;

self.onmessage = (event) => {
  const { type, period = 250 } = event.data ?? {};
  if (type === 'start') {
    clearInterval(timer);
    timer = setInterval(() => self.postMessage('tick'), period);
  } else if (type === 'stop') {
    clearInterval(timer);
    timer = null;
  }
};

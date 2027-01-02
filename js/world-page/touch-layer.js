// 地図の上に重ねたボタン（ピンや名札）と、地図の指の操作をつなぐ。
// OrbitControls は画面全体の指の動きを見ているので、ボタンに置いた指の動きまで「地図の指」と取り違え、
// 2本の指の間を行ったり来たりして地図が大きく飛んでしまう。
// そこで、地図の指でない動きは伝えず、ボタンの上で始まったドラッグは、あらためて地図の指として始める
const SLOP = 7; // これより動いたら、押したのではなくドラッグ（px）

export function shareTouches(canvas, overlay) {
  const held = new Map(); // ボタンに置いた指 → 置いたときの event
  overlay.style.touchAction = 'none';
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => held.delete(e.pointerId), true);
  overlay.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && held.set(e.pointerId, e));
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || e.target instanceof HTMLCanvasElement) return;
    const start = held.get(e.pointerId);
    if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > SLOP) {
      held.delete(e.pointerId);
      canvas.setPointerCapture(e.pointerId); // ここからの動きは地図へ届く。ボタンは押されない
      const { pointerId, pointerType, isPrimary, clientX, clientY, screenX, screenY } = start;
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType, isPrimary, clientX, clientY, screenX, screenY, button: 0, buttons: 1, bubbles: true, cancelable: true }));
    }
    e.stopPropagation();
  }, true);
}

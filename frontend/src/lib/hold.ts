/** A completed hold or drag consumes the pointer's following click. */
export function createHold(onHold: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startX = 0, startY = 0;
  let consumed = false;
  function stop() {
    clearTimeout(timer);
    timer = undefined;
  }
  function cancel() {
    stop();
    consumed = true;
  }
  return {
    start(x: number, y: number) {
      stop();
      startX = x;
      startY = y;
      consumed = false;
      timer = setTimeout(() => {
        cancel();
        onHold();
      }, 500);
    },
    move(x: number, y: number) {
      if (timer !== undefined && Math.hypot(x - startX, y - startY) > 12) cancel();
    },
    stop, cancel,
    allowClick: (detail: number) => detail === 0 || !consumed,
  };
}

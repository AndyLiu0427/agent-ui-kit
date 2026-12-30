/**
 * Calls back once per frame.
 *
 * Safari gives a page inside another page only 30 frames a second until
 * someone clicks in it (WebKit r215070). A worker's clock has no such limit,
 * so when frames arrive at a steady 30 the ticker listens to a worker
 * instead, and goes back to normal frames after the first click.
 */
export function startTicker(onFrame: (now: number) => void): () => void {
  let isRunning = true;
  let request = 0;
  let worker: Worker | undefined;
  let last = 0;
  const gaps: number[] = [];

  const stopWorker = () => {
    worker?.terminate();
    worker = undefined;
  };

  const startWorker = () => {
    try {
      const source = "setInterval(() => postMessage(0), 1000 / 60)";
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
      worker.onmessage = () => onFrame(performance.now());
      worker.onerror = () => { stopWorker(); request = requestAnimationFrame(frame); };
    } catch {
      worker = undefined;
      request = requestAnimationFrame(frame);
    }
  };

  const frame = (now: number) => {
    if (!isRunning) return;
    const start = performance.now();
    onFrame(now);
    const cost = performance.now() - start;
    if (window.self !== window.top && gaps.length < 30) {
      if (last) gaps.push(now - last);
      last = now;
      // Steady 30 with work that takes no time: held back, not slow.
      if (gaps.length === 30 && cost < 8 && gaps.filter((gap) => gap > 30 && gap < 37).length > 26) return startWorker();
    }
    request = requestAnimationFrame(frame);
  };

  const onClick = () => {
    if (!worker) return;
    stopWorker();
    request = requestAnimationFrame(frame);
  };
  window.addEventListener("click", onClick);
  request = requestAnimationFrame(frame);

  return () => {
    isRunning = false;
    cancelAnimationFrame(request);
    window.removeEventListener("click", onClick);
    stopWorker();
  };
}

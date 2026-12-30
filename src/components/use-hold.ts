import { useCallback, useEffect, useRef } from "react";

interface HoldOptions {
  /** How long the press has to last. */
  milliseconds: number;
  /** 0 to 1, on every frame. Not React state, so a hold never re-renders anything. */
  onProgress: (progress: number) => void;
  onDone: () => void;
}

const LET_GO_MS = 200;

/**
 * Press and hold. Slow on the way in, so there is time to change your mind.
 * Fast on the way back, because by then the decision is made.
 */
export function useHold({ milliseconds, onProgress, onDone }: HoldOptions) {
  const latest = useRef({ milliseconds, onProgress, onDone });
  useEffect(() => { latest.current = { milliseconds, onProgress, onDone }; });

  const state = useRef({ progress: 0, isHeld: false, request: 0, last: 0 });

  const tick = useCallback(function step(now: number) {
    const hold = state.current;
    const elapsed = Math.min(100, now - hold.last);
    hold.last = now;
    const change = hold.isHeld ? elapsed / latest.current.milliseconds : -elapsed / LET_GO_MS;
    hold.progress = Math.min(1, Math.max(0, hold.progress + change));
    latest.current.onProgress(hold.progress);
    if (hold.progress === 1) {
      hold.isHeld = false;
      hold.request = 0;
      hold.progress = 0;
      latest.current.onDone();
    } else {
      hold.request = hold.isHeld || hold.progress > 0 ? requestAnimationFrame(step) : 0;
    }
  }, []);

  const press = useCallback(() => {
    const hold = state.current;
    if (hold.isHeld) return;
    hold.isHeld = true;
    if (hold.request) return;
    hold.last = performance.now();
    hold.request = requestAnimationFrame(tick);
  }, [tick]);

  const letGo = useCallback(() => { state.current.isHeld = false; }, []);

  useEffect(() => {
    const hold = state.current;
    return () => cancelAnimationFrame(hold.request);
  }, []);

  return { press, letGo };
}

import { useEffect, useRef, type RefObject } from "react";
import { BREW_HEIGHT, BREW_WIDTH, drawBrew, loadBrew } from "./brew";

/** Seconds to fill the glass when everything is already there. Shorter would only flicker. */
const FASTEST = 1.1;
/** Without progress to show, the glass fills and empties again and again. */
const FILL = 1.9;
const REST = 0.35;
const EMPTY = 0.45;

const loopAt = (seconds: number) => {
  const t = seconds % (FILL + REST + EMPTY);
  if (t < FILL) return t / FILL;
  return t < FILL + REST ? 1 : 1 - (t - FILL - REST) / EMPTY;
};

interface BrewLoaderProps {
  /** 0 to 1. Leave out when nobody knows how long it takes. */
  progress?: RefObject<number>;
  /** Called once, when the glass is full. */
  onFull?: () => void;
}

export function BrewLoader({ progress, onFull }: BrewLoaderProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const full = useRef(onFull);
  useEffect(() => { full.current = onFull; }, [onFull]);

  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let sheet: HTMLImageElement | undefined;
    let request = 0;
    let level = 0;
    let time = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const seconds = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      time += seconds;
      if (progress) {
        // Files arrive in jumps. Coffee does not.
        const behind = progress.current - level;
        level += Math.min(behind, seconds * Math.min(1 / FASTEST, 0.12 + behind * 4));
      } else {
        level = isCalm ? 0.6 : loopAt(time);
      }
      if (sheet) {
        // The surface keeps moving while a slow file holds up the rest.
        const ripple = level > 0.04 && level < 0.96 && !isCalm ? Math.sin(time * 5) * 0.012 : 0;
        c.clearRect(0, 0, canvas.width, canvas.height);
        drawBrew(c, sheet, level + ripple, 0, 0, canvas.height);
      }
      if (progress && level > 0.999) return full.current?.();
      request = requestAnimationFrame(frame);
    };

    loadBrew().then((image) => { sheet = image; }).catch(() => { /* The shop still opens, without the glass. */ });
    // Coffee nobody sees need not be poured.
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      if (!entry.isIntersecting) return;
      last = performance.now();
      request = requestAnimationFrame(frame);
    });
    visibility.observe(canvas);
    return () => {
      cancelAnimationFrame(request);
      visibility.disconnect();
    };
  }, [progress]);

  return <canvas className="brew" ref={ref} width={BREW_WIDTH} height={BREW_HEIGHT} aria-hidden="true" />;
}

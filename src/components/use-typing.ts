import { useEffect, useRef, useState } from "react";

/** Letters per second when the text has almost caught up. */
const SLOWEST = 30;
/** The part of what is left that is typed each second. More waiting text means faster typing. */
const CATCH_UP = 8;

/**
 * How many letters to show now. A model sends its text in lumps; this lets the
 * letters out one after another, so the eye has a point to follow.
 *
 * Text that was complete from the start is shown at once.
 */
export function useTyping(length: number, isStreaming: boolean): number {
  const [count, setCount] = useState(isStreaming ? 0 : length);
  const place = useRef(count);
  // The text got shorter: a new reply, or the run was dragged back.
  if (count > length) setCount(length);
  const shown = Math.min(count, length);
  const isBehind = shown < length;

  useEffect(() => {
    place.current = Math.min(place.current, length);
    if (!isBehind) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) place.current = length;
    let last = performance.now();
    let request = requestAnimationFrame(function type(now) {
      const seconds = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      const speed = Math.max(SLOWEST, (length - place.current) * CATCH_UP);
      place.current = Math.min(length, place.current + speed * seconds);
      setCount(Math.floor(place.current));
      if (place.current < length) request = requestAnimationFrame(type);
    });
    return () => cancelAnimationFrame(request);
  }, [length, isBehind]);

  return shown;
}

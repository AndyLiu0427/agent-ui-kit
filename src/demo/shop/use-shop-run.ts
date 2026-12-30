import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { coffeeRestock } from "../../replays/coffee-restock";
import type { Decision } from "../../replay-player";
import { useReplay } from "../../use-replay";
import { firstView, type ShopView } from "./story";
import { startTicker } from "./ticker";
import { createTimeline, LENGTH, runAt } from "./timeline";

const { steps } = coffeeRestock;
const { stepsAt } = createTimeline(steps);
/** After a hidden tab comes back, the first frame can be seconds long. Count it as one slow frame. */
const LONGEST_FRAME = 0.1;
/** Seconds the shop needs to finish its part after a decision. */
const EPILOGUE = 6;
/** The run starts with the shop. On a slow connection the agent does not wait longer than this. */
const LONGEST_WAIT = 8000;

export type ShopPhase = "running" | "waiting" | "decided" | "done";

/**
 * One clock runs everything: the agent panel, the bar under the shop and the
 * camera. Up to the approval it can be paused and dragged like a video. After
 * a decision the replay player takes over, because a sent order must not be
 * undone by dragging.
 */
export function useShopRun() {
  /** Read by the 3D scene on every frame, so it stays out of React state. */
  const view = useRef<ShopView>(firstView);
  /** Called on every frame that changes something. */
  const listeners = useRef(new Set<(now: number) => void>());
  const stage = useRef<HTMLElement>(null);
  const [count, setCount] = useState(() => stepsAt(0));
  const [isPlaying, setIsPlaying] = useState(true);
  const [decision, setDecision] = useState<Decision | "expired" | null>(null);
  const { run: played, phase: playerPhase, expiresAt, skipToApproval, stop, decide: decidePlayer } = useReplay(coffeeRestock);

  const isAtEnd = count === steps.length;
  const playing = useRef(true);
  const isOpen = useRef(false);
  const open = useCallback(() => { isOpen.current = true; }, []);
  useEffect(() => { playing.current = isPlaying; }, [isPlaying]);

  const show = useCallback((time: number) => {
    view.current = { ...view.current, time };
    setCount(stepsAt(time));
  }, []);

  useEffect(() => {
    let last = performance.now();
    let isOnScreen = true;
    const stopTicker = startTicker((now) => {
      const seconds = Math.min(LONGEST_FRAME, (now - last) / 1000);
      last = now;
      if (!isOnScreen || document.hidden) return;
      const { time, decision: decided, after } = view.current;
      if (decided !== null) {
        if (after < EPILOGUE) view.current = { ...view.current, after: after + seconds };
      } else if (isOpen.current && playing.current && time < LENGTH) {
        show(Math.min(LENGTH, time + seconds));
      }
      for (const listener of listeners.current) listener(now);
    });
    const visibility = new IntersectionObserver(([entry]) => { isOnScreen = entry.isIntersecting; });
    if (stage.current) visibility.observe(stage.current);
    const patience = setTimeout(open, LONGEST_WAIT);
    return () => {
      clearTimeout(patience);
      stopTicker();
      visibility.disconnect();
    };
  }, [show, open]);

  // Reaching the end hands the run to the player, which holds at the approval.
  useEffect(() => {
    if (!isAtEnd || view.current.decision !== null) return;
    skipToApproval();
    // Dragged back without deciding: withdraw the request, and its clock with it.
    return () => { if (view.current.decision === null) stop(); };
  }, [isAtEnd, skipToApproval, stop]);

  const finish = useCallback((next: Decision | "expired") => {
    view.current = { time: LENGTH, decision: next, after: 0, hold: 0 };
    setDecision(next);
  }, []);

  // The player also ends a request nobody answered.
  const hasExpired = played.items.some((item) => item.kind === "approval" && item.status === "expired");
  const onExpired = useEffectEvent(() => { if (view.current.decision === null) finish("expired"); });
  useEffect(() => { if (hasExpired) onExpired(); }, [hasExpired]);

  const seek = useCallback((time: number) => {
    if (view.current.decision !== null) return;
    setIsPlaying(false);
    show(Math.min(LENGTH, Math.max(0, time)));
  }, [show]);

  const jump = useCallback((time: number) => {
    seek(time);
    open();
    setIsPlaying(true);
  }, [seek, open]);

  const togglePlay = useCallback(() => setIsPlaying((now) => !now), []);

  const hold = useCallback((progress: number) => {
    if (view.current.decision === null) view.current = { ...view.current, hold: progress };
  }, []);

  const decide = useCallback((next: Decision, reason?: string) => {
    if (view.current.decision !== null) return;
    finish(next);
    decidePlayer(next, reason);
  }, [decidePlayer, finish]);

  const replay = useCallback(() => {
    view.current = firstView;
    setDecision(null);
    setCount(stepsAt(0));
    setIsPlaying(true);
  }, []);

  const scrubbed = useMemo(() => runAt(steps, count), [count]);
  const usesPlayer = decision !== null || (isAtEnd && playerPhase === "waiting");
  const phase: ShopPhase =
    decision !== null ? (playerPhase === "done" ? "done" : "decided") :
    isAtEnd ? "waiting" : "running";

  return {
    stage, view, listeners, phase, isPlaying,
    run: usesPlayer ? played : scrubbed,
    expiresAt: usesPlayer ? expiresAt : undefined,
    seek, jump, togglePlay, hold, decide, replay, open,
  };
}

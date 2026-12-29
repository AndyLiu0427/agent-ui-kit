import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { ReplayScript } from "./events";
import { createReplayPlayer, type Decision, type ReplayPhase, type ReplayPlayer } from "./replay-player";
import { emptyRun, reduceRun } from "./run-state";

/** Connects a replay to React. `script` must keep the same identity between renders. */
export function useReplay(script: ReplayScript) {
  const [run, dispatch] = useReducer(reduceRun, emptyRun);
  const [phase, setPhase] = useState<ReplayPhase>("idle");
  const [expiresAt, setExpiresAt] = useState<number>();
  const player = useRef<ReplayPlayer | null>(null);

  useEffect(() => {
    const current = createReplayPlayer(script, {
      onEvent(event) {
        // The event carries a duration. The clock is read here, not in the
        // reducer, so the reducer stays pure.
        if (event.type === "approval_request") {
          setExpiresAt(event.expiresInMs === undefined ? undefined : Date.now() + event.expiresInMs);
        }
        dispatch(event);
      },
      onPhase: setPhase,
    });
    player.current = current;
    return () => current.dispose();
  }, [script]);

  const play = useCallback(() => player.current?.play(), []);
  const skipToApproval = useCallback(() => player.current?.skipToApproval(), []);
  const stop = useCallback(() => player.current?.stop(), []);
  const decide = useCallback(
    (decision: Decision, reason?: string) => player.current?.decide(decision, reason),
    [],
  );

  return { run, phase, expiresAt, play, skipToApproval, stop, decide };
}

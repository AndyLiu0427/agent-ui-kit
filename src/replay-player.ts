/**
 * Plays a ReplayScript as if it were a live run.
 *
 * It only knows about time and order: wait, emit, wait, emit, and hold
 * at the approval request until someone decides. No React in here, so
 * the live Claude adapter (week 3) can replace it without touching a
 * single component.
 */
import type { AgentEvent, ReplayEvent, ReplayScript, ReplayStep } from "./events";

export type ReplayPhase = "idle" | "playing" | "waiting" | "done";
export type Decision = "approved" | "rejected";

export interface ReplayPlayer {
  play: () => void;
  /** Emits everything up to the approval at once. Used when the demo page has already shown it. */
  skipToApproval: () => void;
  stop: () => void;
  /** Ignored unless the run is waiting, so a double click cannot decide twice. */
  decide: (decision: Decision, reason?: string) => void;
  dispose: () => void;
}

interface Handlers {
  onEvent: (event: AgentEvent) => void;
  onPhase: (phase: ReplayPhase) => void;
}

let runCounter = 0;

export function createReplayPlayer(script: ReplayScript, { onEvent, onPhase }: Handlers): ReplayPlayer {
  let phase: ReplayPhase = "idle";
  let queue: ReplayStep[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let runId = "";
  let seq = 0;
  let openMessageId: string | null = null;
  let openApprovalId: string | null = null;

  const setPhase = (next: ReplayPhase) => {
    phase = next;
    onPhase(next);
  };

  const emit = (event: ReplayEvent) => {
    if (event.type === "message_start") openMessageId = event.messageId;
    if (event.type === "message_end") openMessageId = null;
    seq += 1;
    onEvent({ ...event, runId, seq } as AgentEvent);
  };

  const next = () => {
    const step = queue.shift();
    if (!step) {
      setPhase("done");
      return;
    }
    timer = setTimeout(() => {
      emit(step.event);
      if (step.event.type === "approval_request") {
        hold(step.event.approvalId, step.event.expiresInMs);
      } else {
        next();
      }
    }, step.delayMs);
  };

  const hold = (approvalId: string, expiresInMs?: number) => {
    openApprovalId = approvalId;
    setPhase("waiting");
    if (expiresInMs !== undefined) timer = setTimeout(expire, expiresInMs);
  };

  const resume = (steps: ReplayStep[]) => {
    clearTimeout(timer);
    openApprovalId = null;
    queue = steps;
    setPhase("playing");
    next();
  };

  const expire = () => {
    if (openApprovalId === null) return;
    resume([
      { delayMs: 0, event: { type: "approval_resolved", approvalId: openApprovalId, decision: "expired" } },
      { delayMs: 0, event: { type: "run_end", status: "stopped" } },
    ]);
  };

  const reset = () => {
    clearTimeout(timer);
    runCounter += 1;
    runId = `${script.id}-${runCounter}`;
    seq = 0;
    queue = [];
    openMessageId = null;
    openApprovalId = null;
  };

  return {
    play() {
      reset();
      queue = [...script.steps];
      setPhase("playing");
      next();
    },

    skipToApproval() {
      reset();
      for (const { event } of script.steps) {
        emit(event);
        if (event.type === "approval_request") return hold(event.approvalId, event.expiresInMs);
      }
    },

    stop() {
      if (phase !== "playing" && phase !== "waiting") return;
      clearTimeout(timer);
      queue = [];
      if (openMessageId !== null) emit({ type: "message_end", messageId: openMessageId, reason: "stopped" });
      openApprovalId = null;
      emit({ type: "run_end", status: "stopped" });
      setPhase("done");
    },

    decide(decision, reason) {
      if (phase !== "waiting") return;
      resume(
        script.afterApproval[decision].map((step) =>
          step.event.type === "approval_resolved" && reason
            ? { ...step, event: { ...step.event, reason } }
            : step,
        ),
      );
    },

    dispose() {
      clearTimeout(timer);
      queue = [];
    },
  };
}

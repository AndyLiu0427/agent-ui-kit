/**
 * When each moment of the run happens, in seconds. The agent panel and the
 * 3D shop both read this list, so they can't drift apart. Pure functions:
 * the same second always gives the same screen, so the run can be dragged
 * back and forth like a video.
 */
import type { AgentEvent, ReplayEvent, ReplayStep } from "../../events";
import { emptyRun, reduceRun, type RunState } from "../../run-state";

export const CUES = {
  start: 0,
  hello: 0.25,
  helloEnd: 1.9,
  count: 2.4,
  counted: 5.6,
  forecast: 6.2,
  failed: 8,
  retry: 9,
  forecastReady: 10.2,
  order: 11.2,
  orderReady: 13.4,
  ask: 13.7,
  approval: 15.6,
} as const;

/** The whole run until the approval, in seconds. */
export const LENGTH = CUES.approval;

const fixedPoints: { at: number; is: (event: ReplayEvent) => boolean }[] = [
  { at: CUES.start, is: (e) => e.type === "run_start" },
  { at: CUES.hello, is: (e) => e.type === "message_start" && e.messageId === "m1" },
  { at: CUES.helloEnd, is: (e) => e.type === "message_end" && e.messageId === "m1" },
  { at: CUES.count, is: (e) => e.type === "tool_call_start" && e.callId === "t1" },
  { at: CUES.counted, is: (e) => e.type === "tool_call_end" && e.callId === "t1" },
  { at: CUES.forecast, is: (e) => e.type === "tool_call_start" && e.callId === "t2" && e.attempt === 1 },
  { at: CUES.failed, is: (e) => e.type === "tool_call_end" && e.callId === "t2" && !e.result.ok },
  { at: CUES.retry, is: (e) => e.type === "tool_call_start" && e.callId === "t2" && e.attempt === 2 },
  { at: CUES.forecastReady, is: (e) => e.type === "tool_call_end" && e.callId === "t2" && e.result.ok },
  { at: CUES.order, is: (e) => e.type === "tool_call_start" && e.callId === "t3" },
  { at: CUES.orderReady, is: (e) => e.type === "tool_call_end" && e.callId === "t3" },
  { at: CUES.ask, is: (e) => e.type === "message_start" && e.messageId === "m2" },
  { at: CUES.approval, is: (e) => e.type === "approval_request" },
];

/** Gives every event a second. The events between two fixed points are spread evenly. */
export function createTimeline(steps: ReplayStep[]): { stepsAt: (seconds: number) => number } {
  const fixed = fixedPoints.map((point) => {
    const index = steps.findIndex((step) => point.is(step.event));
    if (index < 0) throw new Error(`The replay has no event for second ${point.at}`);
    return { index, at: point.at };
  });
  const marks = steps.map((_, i) => {
    const next = fixed.findIndex((point) => point.index > i);
    if (next < 0) return LENGTH;
    const a = fixed[next - 1];
    const b = fixed[next];
    return a.at + ((i - a.index) / (b.index - a.index)) * (b.at - a.at);
  });
  return {
    stepsAt: (seconds) => {
      const next = marks.findIndex((mark) => mark > seconds);
      return next < 0 ? steps.length : next;
    },
  };
}

/** The run after its first `count` events. */
export function runAt(steps: ReplayStep[], count: number): RunState {
  return steps
    .slice(0, count)
    .map((step, i) => ({ ...step.event, runId: "demo", seq: i + 1 }) as AgentEvent)
    .reduce(reduceRun, emptyRun);
}

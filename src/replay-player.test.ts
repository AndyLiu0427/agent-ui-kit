import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentEvent } from "./events";
import { createReplayPlayer, type ReplayPhase } from "./replay-player";
import { coffeeRestock } from "./replays/coffee-restock";

function setup() {
  const events: AgentEvent[] = [];
  const phases: ReplayPhase[] = [];
  const player = createReplayPlayer(coffeeRestock, {
    onEvent: (e) => events.push(e),
    onPhase: (p) => phases.push(p),
  });
  return { events, phases, player, types: () => events.map((e) => e.type) };
}

const MINUTE = 60_000;

describe("createReplayPlayer", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("waits at the approval and does nothing until someone decides", () => {
    const { events, phases, player } = setup();
    player.play();
    vi.advanceTimersByTime(MINUTE);
    const count = events.length;
    expect(phases.at(-1)).toBe("waiting");
    vi.advanceTimersByTime(MINUTE);
    expect(events).toHaveLength(count);
  });

  it("carries on down the approved path, once, even when pressed twice", () => {
    const { events, phases, player } = setup();
    player.play();
    vi.advanceTimersByTime(MINUTE);
    player.decide("approved");
    player.decide("approved");
    vi.advanceTimersByTime(MINUTE);
    expect(events.filter((e) => e.type === "approval_resolved")).toHaveLength(1);
    expect(events.some((e) => e.type === "tool_call_start" && e.name === "send_purchase_order")).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: "run_end", status: "completed" });
    expect(phases.at(-1)).toBe("done");
  });

  it("passes the reason along when rejecting, and never sends", () => {
    const { events, player } = setup();
    player.play();
    vi.advanceTimersByTime(MINUTE);
    player.decide("rejected", "Too much milk");
    vi.advanceTimersByTime(MINUTE);
    expect(events.find((e) => e.type === "approval_resolved")).toMatchObject({
      decision: "rejected",
      reason: "Too much milk",
    });
    expect(events.some((e) => e.type === "tool_call_start" && e.name === "send_purchase_order")).toBe(false);
  });

  it("expires when nobody answers", () => {
    const { events, player } = setup();
    player.play();
    vi.advanceTimersByTime(12 * MINUTE);
    expect(events.find((e) => e.type === "approval_resolved")).toMatchObject({ decision: "expired" });
  });

  it("closes the open message when stopped mid-sentence", () => {
    const { events, player, types } = setup();
    player.play();
    vi.advanceTimersByTime(500);
    player.stop();
    expect(types().slice(-2)).toEqual(["message_end", "run_end"]);
    const count = events.length;
    vi.advanceTimersByTime(MINUTE);
    expect(events).toHaveLength(count);
  });

  it("numbers events without gaps and starts a new run id on replay", () => {
    const { events, player } = setup();
    player.play();
    vi.advanceTimersByTime(MINUTE);
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
    const first = events[0].runId;
    player.play();
    vi.advanceTimersByTime(MINUTE);
    expect(events.at(-1)?.runId).not.toBe(first);
  });
});

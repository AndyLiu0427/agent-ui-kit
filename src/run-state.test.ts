import { describe, expect, it } from "vitest";
import type { AgentEvent, ReplayStep } from "./events";
import { describeRun } from "./announce";
import { formatCountdown, formatMoney, formatQuantity, stableText } from "./format";
import { coffeeRestock } from "./replays/coffee-restock";
import { emptyRun, reduceRun, type RunState, type ToolItem } from "./run-state";

const stamp = (steps: ReplayStep[], from = 1): AgentEvent[] =>
  steps.map((step, i) => ({ ...step.event, runId: "r1", seq: from + i }) as AgentEvent);

const play = (events: AgentEvent[], state: RunState = emptyRun) => events.reduce(reduceRun, state);
const opening = stamp(coffeeRestock.steps);
const tool = (run: RunState, id: string) => run.items.find((i) => i.kind === "tool" && i.id === id) as ToolItem;

describe("reduceRun on the coffee replay", () => {
  it("stops at a pending approval with nothing still running", () => {
    const run = play(opening);
    expect(run.items.map((i) => i.kind)).toEqual(["message", "tool", "tool", "tool", "message", "approval"]);
    expect(run.items.at(-1)).toMatchObject({ status: "pending" });
    expect(run.status).toBe("running");
  });

  it("keeps the failed first try on the card after the retry succeeds", () => {
    const forecast = tool(play(opening), "t2");
    expect(forecast.status).toBe("succeeded");
    expect(forecast.attempt).toBe(2);
    expect(forecast.failures).toHaveLength(1);
    expect(forecast.failures[0].error.retryable).toBe(true);
  });

  it("sends the order only on the approved path", () => {
    const from = opening.length + 1;
    const approved = play([...opening, ...stamp(coffeeRestock.afterApproval.approved, from)]);
    const rejected = play([...opening, ...stamp(coffeeRestock.afterApproval.rejected, from)]);
    expect(tool(approved, "t4").status).toBe("succeeded");
    expect(approved.status).toBe("completed");
    expect(tool(rejected, "t4")).toBeUndefined();
    expect(rejected.status).toBe("stopped");
  });

  it("ignores repeated events and events from another run", () => {
    const run = play(opening.slice(0, 6));
    expect(reduceRun(run, opening[5])).toBe(run);
    expect(reduceRun(run, { ...opening[6], runId: "old-run" })).toBe(run);
  });

  it("leaves nothing spinning at any point where the run is cut short", () => {
    for (let n = 1; n <= opening.length; n += 1) {
      const run = play([
        ...opening.slice(0, n),
        { type: "run_end", status: "stopped", runId: "r1", seq: n + 1 },
      ]);
      for (const item of run.items) {
        if (item.kind === "error") continue;
        expect(["thinking", "streaming", "queued", "running", "pending"]).not.toContain(item.status);
      }
    }
  });

  it("does not change the state it was given", () => {
    const before = play(opening.slice(0, 10));
    const copy = structuredClone(before);
    reduceRun(before, opening[10]);
    expect(before).toEqual(copy);
  });
});

describe("stableText", () => {
  it("holds back a word that is still arriving", () => {
    expect(stableText("the deliv")).toBe("the ");
    expect(stableText("the delivery ")).toBe("the delivery ");
  });
  it("does not hold back Chinese, which can break anywhere", () => {
    expect(stableText("牛奶不夠")).toBe("牛奶不夠");
  });
  it("draws a very long word instead of looking stuck", () => {
    const url = `https://example.com/${"a".repeat(40)}`;
    expect(stableText(url)).toBe(url);
  });
  it("never takes back text that was already drawn", () => {
    const full = "Three items are short: whole milk (6 left), oat milk and 咖啡豆 beans.";
    let shown = "";
    for (let i = 0; i <= full.length; i += 1) {
      const now = stableText(full.slice(0, i));
      expect(now.startsWith(shown)).toBe(true);
      shown = now;
    }
  });
});

describe("words around the run", () => {
  it("reads nothing out while text is still streaming", () => {
    expect(describeRun(play(opening.slice(0, 8)))).toBe("");
  });
  it("says what is waiting, with the amount", () => {
    expect(describeRun(play(opening))).toContain("Your approval is needed");
    expect(describeRun(play(opening))).toContain("9,000");
  });
  it("formats money, quantities and time left", () => {
    expect(formatMoney({ value: 9000, currency: "TWD" })).toBe("NT$9,000");
    expect(formatQuantity(36, "bottle")).toBe("36 bottles");
    expect(formatQuantity(5, "kg")).toBe("5 kg");
    expect(formatCountdown(125_000)).toBe("2:05");
  });
});

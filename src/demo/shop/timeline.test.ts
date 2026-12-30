import { describe, expect, it } from "vitest";
import { coffeeRestock } from "../../replays/coffee-restock";
import { firstView, screenAt, type ScreenState } from "./story";
import { createTimeline, LENGTH, runAt } from "./timeline";

const { steps } = coffeeRestock;
const { stepsAt } = createTimeline(steps);
const seconds = Array.from({ length: 1001 }, (_, i) => (i / 1000) * LENGTH);

describe("shop timeline", () => {
  it("has the agent writing within half a second, before anyone has done anything", () => {
    const first = runAt(steps, stepsAt(0.5)).items[0];
    expect(first).toMatchObject({ kind: "message", status: "streaming" });
    expect(first.kind === "message" && first.text.length).toBeGreaterThan(3);
  });

  it("never goes backwards while time goes on", () => {
    for (let i = 1; i < seconds.length; i += 1) {
      expect(stepsAt(seconds[i])).toBeGreaterThanOrEqual(stepsAt(seconds[i - 1]));
    }
  });

  it("tells the same story on the screen in the shop and on the card", () => {
    for (const time of seconds) {
      const card = runAt(steps, stepsAt(time)).items.find((item) => item.kind === "tool" && item.name === "get_sales_forecast");
      const states: Record<string, ScreenState> = { running: "loading", failed: "failed", succeeded: "ready" };
      const expected = card?.kind === "tool" ? states[card.status] : "idle";
      expect(screenAt({ ...firstView, time }).state).toBe(expected);
    }
  });

  it("ends on the approval, still waiting", () => {
    expect(stepsAt(LENGTH)).toBe(steps.length);
    expect(runAt(steps, steps.length).items.at(-1)).toMatchObject({ kind: "approval", status: "pending" });
  });
});

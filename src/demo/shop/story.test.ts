import { describe, expect, it } from "vitest";
import { firstView, flightAt, itemAt, paperAt, PLACES, ROWS, screenAt, stampAt, STOCKED, tagAt, type ShopView } from "./story";
import { CUES, LENGTH } from "./timeline";

const atEnd: ShopView = { ...firstView, time: LENGTH };
const later = (decision: ShopView["decision"]): ShopView => ({ ...atEnd, decision, after: 30 });
const places = Array.from({ length: ROWS * PLACES }, (_, i) => [Math.floor(i / PLACES), i % PLACES]);
const standing = (view: ShopView) => places.filter(([row, place]) => itemAt(row, place, view).isThere).length;
const stocked = STOCKED.reduce((sum, count) => sum + count, 0);

describe("shop story", () => {
  it("stands still at the order while someone decides", () => {
    expect(flightAt(atEnd)).toEqual({ from: "order", to: "order", progress: 0 });
  });

  it("starts every flight where the last one ended, without a jump", () => {
    let last = flightAt(firstView);
    for (let time = 0; time <= LENGTH; time += 1 / 60) {
      const now = flightAt({ ...firstView, time });
      if (now.to !== last.to) expect(now.from).toBe(last.to);
      else if (now.from === last.from) expect(Math.abs(now.progress - last.progress)).toBeLessThan(0.05);
      last = now;
    }
  });

  it("fills the glass while the forecast loads, and empties it when that fails", () => {
    const amount = (time: number) => screenAt({ ...firstView, time }).amount;
    expect(amount(CUES.forecast)).toBe(0);
    expect(amount(CUES.failed - 0.01)).toBeGreaterThan(0.5);
    expect(amount(CUES.failed)).toBeCloseTo(amount(CUES.failed - 0.001), 2);
    expect(amount(CUES.retry - 0.01)).toBe(0);
    expect(amount(CUES.forecastReady - 0.01)).toBe(1);
  });

  it("only fills the shelves after a yes", () => {
    expect(standing(atEnd)).toBe(stocked);
    expect(standing(later("rejected"))).toBe(stocked);
    expect(standing(later("expired"))).toBe(stocked);
    expect(standing(later("approved"))).toBe(ROWS * PLACES);
    for (const [row, place] of places) expect(itemAt(row, place, later("approved")).lift).toBeCloseTo(0);
  });

  it("brings the stamp down with the button, and marks nothing before the end", () => {
    expect(paperAt(atEnd)).toBe(1);
    expect(stampAt(atEnd)).toEqual({ across: 0, height: 0, hasMark: false });
    const almost = stampAt({ ...atEnd, hold: 0.99 });
    expect(almost.across).toBe(1);
    expect(almost.height).toBeLessThan(0.01);
    expect(almost.hasMark).toBe(false);
    expect(stampAt({ ...atEnd, decision: "approved" })).toMatchObject({ across: 1, hasMark: true });
  });

  it("puts the stamp back after both answers, and leaves an expired order blank", () => {
    for (const decision of ["approved", "rejected"] as const) {
      expect(stampAt(later(decision))).toMatchObject({ across: 0, hasMark: true });
    }
    expect(stampAt(later("expired")).hasMark).toBe(false);
  });

  it("turns the shelf labels green once the row is full", () => {
    const labels = (view: ShopView) => Array.from({ length: ROWS }, (_, row) => tagAt(row, view));
    expect(labels(later("approved"))).toEqual(["filled", "filled", "filled", "enough"]);
    expect(labels(later("rejected"))).toEqual(["short", "short", "short", "enough"]);
  });
});

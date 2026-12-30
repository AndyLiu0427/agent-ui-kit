/**
 * What the shop looks like at each second, as plain numbers. No 3D library
 * in here, so the story can be tested and changed without opening the scene.
 */
import type { Decision } from "../../replay-player";
import { CUES } from "./timeline";

export interface ShopView {
  /** Seconds into the run. Stops at the approval. */
  time: number;
  decision: Decision | "expired" | null;
  /** Seconds since the decision. */
  after: number;
  /** How far the approve button is pressed, 0 to 1. The stamp comes down with it. */
  hold: number;
}

export const firstView: ShopView = { time: 0, decision: null, after: 0, hold: 0 };

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** 0 before `from`, 1 after `to`, and a straight line between them. */
const ramp = (at: number, from: number, to: number) => clamp((at - from) / (to - from));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// ---------- camera ----------

export type Pose = "wide" | "shelf" | "tablet" | "order";

/** The camera stands still while there is something to read, and flies in between. */
const flights: { at: number; to: Pose }[] = [
  { at: CUES.helloEnd - 0.2, to: "shelf" },
  { at: CUES.counted - 0.1, to: "tablet" },
  { at: CUES.order - 0.5, to: "order" },
];
export const FLIGHT = 1.5;
/** After a yes: let the stamp land and lift first, then step back. */
export const STEP_BACK = 0.9;

export interface Flight {
  from: Pose;
  to: Pose;
  /** 0 to 1, already eased. */
  progress: number;
}

export function flightAt({ time, decision, after }: ShopView): Flight {
  if (decision !== null) {
    return { from: "order", to: "wide", progress: easeInOut(ramp(after, STEP_BACK, STEP_BACK + FLIGHT)) };
  }
  let from: Pose = "wide";
  for (const { at, to } of flights) {
    if (time < at) break;
    if (time < at + FLIGHT) return { from, to, progress: easeInOut((time - at) / FLIGHT) };
    from = to;
  }
  return { from, to: from, progress: 0 };
}

// ---------- shelves ----------

export type TagState = "blank" | "counted" | "short" | "enough" | "filled";
export const ROWS = 4;
export const PLACES = 8;
/** Units on the shelf when the run starts. The last row, the cups, is full. */
export const STOCKED = [1, 4, 3, 8];

const dropsAt = (row: number, place: number) => STEP_BACK + FLIGHT - 0.25 + row * 0.18 + place * 0.05;
const DROP = 0.42;

export function tagAt(row: number, { time, decision, after }: ShopView): TagState {
  const isFull = STOCKED[row] === PLACES;
  if (decision === "approved" && !isFull && after > dropsAt(row, PLACES - 1) + DROP) return "filled";
  if (time < CUES.count + 1 + row * 0.45) return "blank";
  if (time < CUES.forecastReady + row * 0.08) return "counted";
  return isFull ? "enough" : "short";
}

/** `lift` is the height left to fall, in metres. */
export function itemAt(row: number, place: number, { decision, after }: ShopView): { isThere: boolean; lift: number } {
  if (place < STOCKED[row]) return { isThere: true, lift: 0 };
  if (decision !== "approved") return { isThere: false, lift: 0 };
  const t = ramp(after, dropsAt(row, place), dropsAt(row, place) + DROP);
  // Falls, lands at 0.62, then one small bounce.
  const lift = t < 0.62 ? 0.11 * (1 - (t / 0.62) ** 2) : 0.007 * Math.sin(((t - 0.62) / 0.38) * Math.PI);
  return { isThere: t > 0, lift };
}

/** The room was lit twice, with short and with full shelves. This mixes the two. */
export const restockedAt = ({ decision, after }: ShopView) =>
  decision === "approved" ? ramp(after, dropsAt(0, 4), dropsAt(3, 0) + DROP) : 0;

// ---------- forecast ----------

export type ScreenState = "idle" | "loading" | "failed" | "ready" | "delivered";

export interface Screen {
  state: ScreenState;
  /** Loading: how full the glass is. Failed: what is left in it. Ready: how far the bars have grown. */
  amount: number;
}

/** How full the glass is when the first try runs out of time. */
const GAVE_UP = 0.62;

export function screenAt({ time, decision, after }: ShopView): Screen {
  if (time < CUES.forecast) return { state: "idle", amount: 0 };
  if (time < CUES.failed) return { state: "loading", amount: GAVE_UP * ramp(time, CUES.forecast, CUES.failed) };
  if (time < CUES.retry) return { state: "failed", amount: GAVE_UP * (1 - easeInOut(ramp(time, CUES.failed, CUES.failed + 0.5))) };
  if (time < CUES.forecastReady) return { state: "loading", amount: ramp(time, CUES.retry, CUES.forecastReady - 0.1) };
  // The order takes days to arrive. The screen says which day it is when the shelves fill up.
  if (decision === "approved" && after > STEP_BACK + 0.4) return { state: "delivered", amount: 0 };
  return { state: "ready", amount: easeOut(ramp(time, CUES.forecastReady, CUES.forecastReady + 0.9)) };
}

// ---------- order and stamp ----------

/** A printer pulls the paper line by line, with a short stop after each. */
export function paperAt({ time }: ShopView): number {
  const lines = 9;
  const line = ramp(time, CUES.order + 0.5, CUES.orderReady) * lines;
  return clamp((Math.floor(line) + easeOut(clamp((line % 1) * 1.6))) / lines);
}

export interface StampPose {
  /** 0 on its pad, 1 above the paper. */
  across: number;
  /** Metres above the surface. */
  height: number;
  hasMark: boolean;
}

/** One movement for both: held by a person, or played by itself after a no. */
function press(progress: number): Omit<StampPose, "hasMark"> {
  const across = easeInOut(ramp(progress, 0.08, 0.6));
  const height = 0.1 * easeOut(ramp(progress, 0, 0.35)) * (1 - ramp(progress, 0.62, 1) ** 2);
  return { across, height };
}

const LANDS = 0.45;

export function stampAt({ decision, after, hold }: ShopView): StampPose {
  if (decision === null || decision === "expired") return { ...press(hold), hasMark: false };
  // A yes was already pressed down by hand. A no still has to come down.
  const landed = decision === "approved" ? 0 : LANDS;
  if (after < landed) return { ...press(after / landed), hasMark: false };
  const back = ramp(after, landed + 0.12, landed + 0.75);
  return { ...press(1 - easeInOut(back)), hasMark: true };
}

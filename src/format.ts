import type { Money } from "./events";

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function formatMoney({ value, currency }: Money, locale = "en"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

/** "36 bottles", "1 carton", "5 kg". Only words of three letters or more take an s. */
export function formatQuantity(value: string | number, unit?: string): string {
  const amount = typeof value === "number" ? value.toLocaleString("en") : value;
  if (!unit) return amount;
  return `${amount} ${unit.length > 2 && value !== 1 ? `${unit}s` : unit}`;
}

/** 125000 -> "2:05" */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Chinese, Japanese and Korean text can break after any character, so only a
// trailing run of other characters can be an unfinished word.
const UNFINISHED_WORD = /[^\s\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]+$/;
const LONGEST_HELD_WORD = 32;

/**
 * The part of a streaming message that is safe to draw.
 *
 * If "deliv" is drawn at the end of a line and then grows into "delivery",
 * the browser moves the whole word down a line while someone is reading it.
 * So the last word is held back until it is complete. Very long words
 * (a URL) are drawn anyway, so the text never looks stuck.
 */
export function stableText(text: string): string {
  const tail = UNFINISHED_WORD.exec(text)?.[0] ?? "";
  return tail.length > LONGEST_HELD_WORD ? text : text.slice(0, text.length - tail.length);
}

import { formatMoney } from "./format";
import type { RunState } from "./run-state";

const spoken = (toolName: string) => toolName.replaceAll("_", " ");

/**
 * One sentence about where the run stands, for screen readers.
 *
 * Making the message itself a live region would read half a sentence every
 * 35 ms. Instead the text is read once, when it is complete.
 */
export function describeRun(run: RunState): string {
  const last = run.items.at(-1);
  const ending =
    run.status === "completed" ? " Run completed." :
    run.status === "stopped" ? " Run stopped." :
    run.status === "failed" ? " Run failed." : "";

  if (!last) return run.status === "running" ? "Run started." : ending.trim();

  switch (last.kind) {
    case "message":
      if (last.status === "thinking" || last.status === "streaming") return "";
      if (last.status === "stopped") return "Reply stopped.";
      if (last.status === "interrupted") return `${last.text} The reply was cut off.`;
      return last.text + ending;
    case "tool":
      if (last.status === "succeeded") return `${spoken(last.name)} finished.${ending}`;
      if (last.status === "failed") return `${spoken(last.name)} failed. ${last.failures.at(-1)?.error.message ?? ""}${ending}`;
      if (last.status === "cancelled") return `${spoken(last.name)} was cancelled.${ending}`;
      return last.attempt > 1 ? `Trying ${spoken(last.name)} again.` : `Running ${spoken(last.name)}.`;
    case "approval": {
      const { summary, amount } = last.request;
      if (last.status === "pending") {
        return `Your approval is needed. ${summary}${amount ? `, ${formatMoney(amount)}` : ""}.`;
      }
      return `Request ${last.status}.${ending}`;
    }
    case "error":
      return `Error: ${last.error.message}${ending}`;
  }
}

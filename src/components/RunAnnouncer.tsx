import { describeRun } from "../announce";
import type { RunState } from "../run-state";

/**
 * The one live region for a run. It has to be on the page before anything
 * happens, because screen readers only read changes inside a region they
 * already know about. That is why the cards do not each carry their own.
 */
export function RunAnnouncer({ run }: { run: RunState }) {
  return <div className="aui-sr-only" role="status">{describeRun(run)}</div>;
}

import { useId, useState, type ReactNode } from "react";
import { formatDuration } from "../format";
import type { FailedAttempt, ToolStatus } from "../run-state";
import { DataView } from "./DataView";
import { CheckIcon, ChevronIcon, ClockIcon, CrossIcon, MinusIcon, RetryIcon, SpinnerIcon } from "./icons";

export interface ToolCallCardProps {
  name: string;
  input: Record<string, unknown>;
  status: ToolStatus;
  attempt?: number;
  failures?: FailedAttempt[];
  durationMs?: number;
  output?: unknown;
  /** Shows a Retry button when the last failure can be retried. Leave out if the agent retries by itself. */
  onRetry?: () => void;
  defaultOpen?: boolean;
}

const icons = {
  queued: <ClockIcon />,
  running: <SpinnerIcon />,
  succeeded: <CheckIcon />,
  failed: <CrossIcon />,
  cancelled: <MinusIcon />,
} satisfies Record<ToolStatus, ReactNode>;

function statusText(status: ToolStatus, attempt: number, durationMs?: number): string {
  switch (status) {
    case "queued": return "Queued";
    case "running": return attempt > 1 ? `Running, try ${attempt}` : "Running";
    case "succeeded": return durationMs === undefined ? "Done" : `Done in ${formatDuration(durationMs)}`;
    case "failed": return "Failed";
    case "cancelled": return "Cancelled";
  }
}

/** Which tool the agent called, with what, how long it took and what came back. */
export function ToolCallCard({
  name, input, status, attempt = 1, failures = [], durationMs, output, onRetry, defaultOpen = false,
}: ToolCallCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const canRetry = status === "failed" && failures.at(-1)?.error.retryable && onRetry;

  return (
    <div className="aui-tool" data-status={status}>
      <button
        type="button"
        className="aui-tool-head"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen(!open)}
      >
        {/* key: a new icon mounts on each change, which plays its small entrance */}
        <span className="aui-tool-icon" key={status}>{icons[status]}</span>
        <code className="aui-tool-name">{name}</code>
        <span className="aui-tool-state">{statusText(status, attempt, durationMs)}</span>
        <span className="aui-tool-chevron" data-open={open}><ChevronIcon /></span>
      </button>

      {/* Past failures stay visible after a retry works, because they explain the wait. */}
      {failures.map((failure) => (
        <div className="aui-tool-failure" key={failure.attempt}>
          <span>Try {failure.attempt}: {failure.error.message}</span>
          {canRetry && failure === failures.at(-1) && (
            <button type="button" className="aui-button" onClick={onRetry}><RetryIcon />Retry</button>
          )}
        </div>
      ))}

      <div id={bodyId} className="aui-tool-body" hidden={!open}>
        <h4>Sent</h4>
        <DataView value={input} />
        {status === "succeeded" && (
          <>
            <h4>Returned</h4>
            <DataView value={output} />
          </>
        )}
      </div>
    </div>
  );
}

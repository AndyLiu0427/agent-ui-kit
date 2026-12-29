import { useLayoutEffect, useRef } from "react";
import { ApprovalCard, RunAnnouncer, StreamingMessage, ToolCallCard } from "../components";
import type { Decision, ReplayPhase } from "../replay-player";
import type { RunItem, RunState } from "../run-state";

interface RunPanelProps {
  run: RunState;
  phase: ReplayPhase;
  expiresAt?: number;
  onPlay: () => void;
  onStop: () => void;
  onDecide: (decision: Decision, reason?: string) => void;
}

/** Follows new content only while the reader is already at the bottom. */
function useStickToBottom(changed: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const isPinned = useRef(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && isPinned.current) el.scrollTop = el.scrollHeight;
  }, [changed]);

  const onScroll = () => {
    const el = ref.current;
    if (el) isPinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
  };
  return { ref, onScroll };
}

function statusLine(run: RunState, phase: ReplayPhase): string {
  if (phase === "waiting") return "Waiting for you";
  if (run.status === "completed") return "Finished";
  if (run.status === "stopped") return "Stopped";
  if (run.status === "failed") return "Failed";
  return run.label || "Working";
}

export function RunPanel({ run, phase, expiresAt, onPlay, onStop, onDecide }: RunPanelProps) {
  const { ref, onScroll } = useStickToBottom(run);

  const renderItem = (item: RunItem) => {
    switch (item.kind) {
      case "message":
        return <StreamingMessage text={item.text} status={item.status} />;
      case "tool":
        return <ToolCallCard {...item} />;
      case "approval":
        return (
          <ApprovalCard
            request={item.request}
            status={item.status}
            reason={item.reason}
            expiresAt={expiresAt}
            approveLabel="Send order"
            onApprove={() => onDecide("approved")}
            onReject={(reason) => onDecide("rejected", reason)}
          />
        );
      case "error":
        return <p className="run-error">{item.error.message}</p>;
    }
  };

  return (
    <section className="run" aria-label="Agent run">
      <RunAnnouncer run={run} />

      <div className="run-log" ref={ref} onScroll={onScroll} tabIndex={0} role="group" aria-label="Steps">
        {phase === "idle" ? (
          <div className="run-idle">
            <p>Alley Coffee needs milk and beans for the week. Watch an agent count the stock, draft the order and stop to ask you.</p>
            <button type="button" className="aui-button" data-variant="primary" onClick={onPlay}>Watch a run</button>
          </div>
        ) : (
          <>
            <p className="run-ask">{run.title}</p>
            {run.items.map((item) => (
              <div className="run-item" key={`${run.runId}-${item.id}`}>{renderItem(item)}</div>
            ))}
          </>
        )}
      </div>

      {/* Always the same height, so status changes never push the steps around. */}
      <div className="run-bar">
        <span>{phase === "idle" ? "Recorded run, made-up data" : statusLine(run, phase)}</span>
        {(phase === "playing" || phase === "waiting") && <button type="button" className="aui-button" onClick={onStop}>Stop</button>}
        {phase === "done" && <button type="button" className="aui-button" onClick={onPlay}>Run again</button>}
      </div>
    </section>
  );
}

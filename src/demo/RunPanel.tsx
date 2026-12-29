import { useEffect, useLayoutEffect, useRef } from "react";
import { ApprovalCard, RunAnnouncer, StreamingMessage, ToolCallCard } from "../components";
import type { Decision } from "../replay-player";
import type { RunItem, RunState } from "../run-state";
import type { ShopPhase } from "./shop/use-shop-run";

interface RunPanelProps {
  run: RunState;
  phase: ShopPhase;
  expiresAt?: number;
  onHold: (progress: number) => void;
  onDecide: (decision: Decision, reason?: string) => void;
}

/** Follows new content, but only while the reader is already at the bottom. */
function useStickToBottom(run: RunState) {
  const ref = useRef<HTMLDivElement>(null);
  const isPinned = useRef(true);
  const isWaiting = run.items.at(-1)?.kind === "approval";

  useLayoutEffect(() => {
    const el = ref.current;
    // A new run starts at the top, so follow it again.
    if (run.items.length < 2) isPinned.current = true;
    if (!el || !isPinned.current) return;
    el.scrollTop = el.scrollHeight;
    // On a small screen the card may not fit. Then start at its top: what it
    // costs and who gets it must be read before the button that sends it.
    const card = el.firstElementChild?.lastElementChild;
    if (!isWaiting || !card) return;
    const hidden = el.getBoundingClientRect().top - card.getBoundingClientRect().top;
    if (hidden > 0) el.scrollTop -= hidden + 12;
  }, [run, isWaiting]);

  const onScroll = () => {
    const el = ref.current;
    if (el && !isWaiting) isPinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
  };
  return { ref, onScroll };
}

export function RunPanel({ run, phase, expiresAt, onHold, onDecide }: RunPanelProps) {
  const { ref, onScroll } = useStickToBottom(run);

  // The panel is as tall as its steps. It is cut instead of resized, so growing
  // costs the browser no layout, and the shop stays visible below it.
  const panel = useRef<HTMLElement>(null);
  const steps = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!panel.current || !steps.current) return;
    const fit = new ResizeObserver(() => {
      const free = (panel.current?.clientHeight ?? 0) - (steps.current?.offsetHeight ?? 0);
      panel.current?.style.setProperty("--cut", `${Math.max(0, free)}px`);
    });
    fit.observe(panel.current);
    fit.observe(steps.current);
    return () => fit.disconnect();
  }, []);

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
            approveLabel="Hold to send"
            confirm="hold"
            onHold={onHold}
            onApprove={() => onDecide("approved")}
            onReject={(reason) => onDecide("rejected", reason)}
          />
        );
      case "error":
        return <p className="run-error">{item.error.message}</p>;
    }
  };

  return (
    <section className="run" ref={panel} aria-label="Agent run">
      <RunAnnouncer run={run} />

      <div className="run-log" data-phase={phase} ref={ref} onScroll={onScroll} tabIndex={0} role="group" aria-label="Steps">
        <div className="run-steps" ref={steps}>
          {run.title && <p className="run-ask">{run.title}</p>}
          {run.items.map((item) => (
            <div className="run-item" key={item.id}>{renderItem(item)}</div>
          ))}
        </div>
      </div>
    </section>
  );
}

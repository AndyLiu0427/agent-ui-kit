import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { DiffEntry } from "../events";
import { formatCountdown, formatMoney, formatQuantity } from "../format";
import type { ApprovalRequest, ApprovalStatus } from "../run-state";
import { HoldButton } from "./HoldButton";
import { CheckIcon, ClockIcon, CrossIcon, MinusIcon } from "./icons";

export interface ApprovalCardProps {
  request: ApprovalRequest;
  status: ApprovalStatus;
  /** The note given when it was rejected. */
  reason?: string;
  /** Timestamp in ms. The card counts down to it, but whoever runs the agent decides when it has expired. */
  expiresAt?: number;
  /** Say what will happen: "Send order" beats "OK". */
  approveLabel?: string;
  /** "hold" asks for a press of about a second. For steps that can't be undone. */
  confirm?: "click" | "hold";
  /** 0 to 1 while the button is held, to drive something else with it. */
  onHold?: (progress: number) => void;
  onApprove?: () => void;
  onReject?: (reason?: string) => void;
  /** Replaces the plain list of changes. DiffView goes here. */
  children?: ReactNode;
}

const outcomes = {
  approved: { icon: <CheckIcon />, text: "You approved this" },
  rejected: { icon: <CrossIcon />, text: "You rejected this" },
  expired: { icon: <ClockIcon />, text: "This request expired. Nothing was done." },
  cancelled: { icon: <MinusIcon />, text: "The run was stopped before you decided. Nothing was done." },
} satisfies Record<Exclude<ApprovalStatus, "pending">, { icon: ReactNode; text: string }>;

function useTimeLeft(expiresAt: number | undefined, active: boolean): number | undefined {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (expiresAt === undefined || !active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt, active]);
  return expiresAt === undefined ? undefined : Math.max(0, expiresAt - now);
}

function Change({ entry }: { entry: DiffEntry }) {
  if (entry.kind === "text") return <>{entry.after}</>;
  const after = entry.after === null ? "removed" : formatQuantity(entry.after, entry.unit);
  const isNew = entry.before === null || entry.before === 0;
  return isNew ? <>{after}</> : <>{formatQuantity(entry.before ?? "", entry.unit)} to {after}</>;
}

/**
 * Holds a step until a person decides.
 *
 * It says what will happen, who it reaches and what it costs before it
 * offers a button. It never takes focus when it appears: someone typing
 * elsewhere could press Enter and approve an order by accident.
 */
export function ApprovalCard({
  request, status, reason, expiresAt, approveLabel = "Approve", confirm = "click", onHold, onApprove, onReject, children,
}: ApprovalCardProps) {
  const [isRejecting, setIsRejecting] = useState(false);
  const [note, setNote] = useState("");
  const titleId = useId();
  const noteId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const outcomeRef = useRef<HTMLParagraphElement>(null);
  const rejectRef = useRef<HTMLButtonElement>(null);
  const decidedHere = useRef(false);

  const isPending = status === "pending";
  const timeLeft = useTimeLeft(expiresAt, isPending);
  const isLocked = timeLeft === 0;

  // The pressed button is gone once a decision lands. Without this, keyboard
  // focus would fall back to the top of the page.
  useEffect(() => {
    if (!isPending && decidedHere.current) {
      decidedHere.current = false;
      outcomeRef.current?.focus({ preventScroll: true });
    }
  }, [isPending]);

  // The form is taller than the buttons it replaces. Keep its own buttons in sight.
  useEffect(() => { if (isRejecting) formRef.current?.scrollIntoView({ block: "nearest" }); }, [isRejecting]);

  // Decided. If the card is ever asked again, it starts fresh.
  if (!isPending && isRejecting) {
    setIsRejecting(false);
    setNote("");
  }

  const approve = () => {
    decidedHere.current = true;
    onApprove?.();
  };

  const reject = (event: FormEvent) => {
    event.preventDefault();
    decidedHere.current = true;
    onReject?.(note.trim() || undefined);
  };

  const closeNote = () => {
    setIsRejecting(false);
    requestAnimationFrame(() => rejectRef.current?.focus());
  };

  const onNoteKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") closeNote();
  };

  return (
    <section className="aui-approval" data-status={status} aria-labelledby={titleId}>
      <h3 id={titleId}>{request.summary}</h3>

      <dl className="aui-approval-facts">
        <div><dt>Goes to</dt><dd>{request.target}</dd></div>
        {request.amount && <div><dt>Total</dt><dd className="aui-approval-amount">{formatMoney(request.amount)}</dd></div>}
      </dl>

      {children ?? (request.diff && (
        <dl className="aui-approval-changes">
          {request.diff.map((entry) => (
            <div key={entry.label}><dt>{entry.label}</dt><dd><Change entry={entry} /></dd></div>
          ))}
        </dl>
      ))}

      {status !== "pending" ? (
        <div className="aui-approval-outcome">
          <p ref={outcomeRef} tabIndex={-1}>{outcomes[status].icon}{outcomes[status].text}</p>
          {status === "rejected" && reason && <blockquote>{reason}</blockquote>}
        </div>
      ) : isRejecting ? (
        <form className="aui-approval-form" ref={formRef} onSubmit={reject} onKeyDown={onNoteKeyDown}>
          <label htmlFor={noteId}>What should change?</label>
          <textarea id={noteId} rows={2} value={note} autoFocus onChange={(e) => setNote(e.target.value)} />
          <div className="aui-approval-actions">
            <button type="submit" className="aui-button" data-variant="danger" disabled={isLocked}>Reject</button>
            <button type="button" className="aui-button" onClick={closeNote}>Back</button>
          </div>
        </form>
      ) : (
        <>
          <div className="aui-approval-actions">
            {confirm === "hold"
              ? <HoldButton label={approveLabel} disabled={isLocked} onProgress={onHold} onDone={approve} />
              : <button type="button" className="aui-button" data-variant="primary" onClick={approve} disabled={isLocked}>{approveLabel}</button>}
            <button type="button" className="aui-button" ref={rejectRef} onClick={() => setIsRejecting(true)} disabled={isLocked}>Reject</button>
          </div>
          <p className="aui-approval-terms">
            {!request.reversible && <span>Can't be undone</span>}
            {timeLeft !== undefined && <span><ClockIcon /><span className="aui-sr-only">Expires in </span><span className="aui-numbers" role="timer">{formatCountdown(timeLeft)}</span></span>}
          </p>
        </>
      )}
    </section>
  );
}

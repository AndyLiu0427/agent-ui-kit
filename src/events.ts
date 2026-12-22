/**
 * AgentEvent: the one event format every component reads.
 *
 * The replay on the demo page and a live Claude API run both turn into
 * this same list of events, so the components never know which one
 * they are showing. A live adapter (week 3) maps Claude's streaming
 * events onto these: content_block_delta(text) -> text_delta,
 * content_block_start(tool_use) -> tool_call_start, and so on.
 */

/** Shared by every event. */
interface EventBase {
  /** Which run this event belongs to. */
  runId: string;
  /** Increases by 1 per event inside a run, so order never depends on timing. */
  seq: number;
}

// ---------- run ----------

export interface RunStartEvent extends EventBase {
  type: "run_start";
  /** What the user asked for, shown at the top of the run. */
  title: string;
}

export interface RunEndEvent extends EventBase {
  type: "run_end";
  status: "completed" | "failed" | "stopped";
}

/** "Thinking" or a short status line between steps (StreamingMessage, RunTimeline). */
export interface StatusEvent extends EventBase {
  type: "status";
  label: string;
}

// ---------- assistant text (StreamingMessage) ----------

export interface MessageStartEvent extends EventBase {
  type: "message_start";
  messageId: string;
}

export interface TextDeltaEvent extends EventBase {
  type: "text_delta";
  messageId: string;
  text: string;
}

export interface MessageEndEvent extends EventBase {
  type: "message_end";
  messageId: string;
  /** "stopped" = the user pressed Stop; "interrupted" = the stream broke. */
  reason: "end_turn" | "tool_use" | "stopped" | "interrupted";
}

// ---------- tools (ToolCallCard) ----------

export interface ToolCallStartEvent extends EventBase {
  type: "tool_call_start";
  callId: string;
  name: string;
  input: Record<string, unknown>;
  /** 1 on the first try, 2 on the first retry, and so on. */
  attempt: number;
}

export interface ToolCallEndEvent extends EventBase {
  type: "tool_call_end";
  callId: string;
  durationMs: number;
  result:
    | { ok: true; output: unknown }
    | { ok: false; error: AgentError };
}

export interface AgentError {
  message: string;
  /** Whether the UI should offer a Retry button. */
  retryable: boolean;
}

/** A run-level error that is not tied to one tool call. */
export interface ErrorEvent extends EventBase {
  type: "error";
  error: AgentError;
}

// ---------- approval (ApprovalCard + DiffView) ----------

export type DiffEntry =
  | { kind: "field"; label: string; before: string | number | null; after: string | number | null; unit?: string }
  | { kind: "text"; label: string; before: string; after: string };

export interface Money {
  /** Whole units, e.g. 9000 for NT$9,000. Format with Intl.NumberFormat. */
  value: number;
  currency: string;
}

export interface ApprovalRequestEvent extends EventBase {
  type: "approval_request";
  approvalId: string;
  /** The tool the agent wants to run once approved. */
  toolName: string;
  /** One sentence: what will happen. */
  summary: string;
  /** Who it reaches. */
  target: string;
  amount?: Money;
  /** False when the step cannot be undone after approval. */
  reversible: boolean;
  diff?: DiffEntry[];
  /** Milliseconds after this event before the request expires. */
  expiresInMs?: number;
}

export interface ApprovalResolvedEvent extends EventBase {
  type: "approval_resolved";
  approvalId: string;
  decision: "approved" | "rejected" | "expired";
  /** Optional note the user typed when rejecting. */
  reason?: string;
}

export type AgentEvent =
  | RunStartEvent
  | RunEndEvent
  | StatusEvent
  | MessageStartEvent
  | TextDeltaEvent
  | MessageEndEvent
  | ToolCallStartEvent
  | ToolCallEndEvent
  | ErrorEvent
  | ApprovalRequestEvent
  | ApprovalResolvedEvent;

export type AgentEventType = AgentEvent["type"];

// ---------- replay ----------

/** An event without its runId and seq; the replay player fills those in. */
export type ReplayEvent = AgentEvent extends infer E
  ? E extends AgentEvent
    ? Omit<E, "runId" | "seq">
    : never
  : never;

export interface ReplayStep {
  /** Wait this long after the previous step (time mode); scroll mode ignores it. */
  delayMs: number;
  event: ReplayEvent;
}

/**
 * A recorded run. It plays `steps`, stops at the approval request,
 * then plays one branch depending on what the viewer presses.
 */
export interface ReplayScript {
  id: string;
  title: string;
  steps: ReplayStep[];
  afterApproval: {
    approved: ReplayStep[];
    rejected: ReplayStep[];
  };
}

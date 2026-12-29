/**
 * Turns the stream of AgentEvents into what the screen shows.
 *
 * This is a pure function on purpose. The components stay free of
 * event handling, every state can be tested without a browser, and
 * replaying the first N events always gives the same screen.
 */
import type { AgentError, AgentEvent, ApprovalRequestEvent } from "./events";

export type MessageStatus = "thinking" | "streaming" | "done" | "stopped" | "interrupted";
export type ToolStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired" | "cancelled";

export interface MessageItem {
  kind: "message";
  id: string;
  text: string;
  status: MessageStatus;
}

export interface FailedAttempt {
  attempt: number;
  durationMs: number;
  error: AgentError;
}

export interface ToolItem {
  kind: "tool";
  id: string;
  name: string;
  input: Record<string, unknown>;
  status: ToolStatus;
  /** The try that is running, or the last one that ran. */
  attempt: number;
  /** Kept after a retry succeeds, so nobody has to guess why a step was slow. */
  failures: FailedAttempt[];
  durationMs?: number;
  output?: unknown;
}

export type ApprovalRequest = Omit<ApprovalRequestEvent, "type" | "runId" | "seq">;

export interface ApprovalItem {
  kind: "approval";
  id: string;
  request: ApprovalRequest;
  status: ApprovalStatus;
  reason?: string;
}

export interface ErrorItem {
  kind: "error";
  id: string;
  error: AgentError;
}

export type RunItem = MessageItem | ToolItem | ApprovalItem | ErrorItem;

export interface RunState {
  runId: string | null;
  lastSeq: number;
  title: string;
  status: "idle" | "running" | "completed" | "failed" | "stopped";
  /** Short line about the current step, e.g. "Reading inventory". */
  label: string;
  items: RunItem[];
}

export const emptyRun: RunState = {
  runId: null,
  lastSeq: 0,
  title: "",
  status: "idle",
  label: "",
  items: [],
};

function patch<K extends RunItem["kind"]>(
  items: RunItem[],
  kind: K,
  id: string,
  change: (item: Extract<RunItem, { kind: K }>) => RunItem,
): RunItem[] {
  return items.map((item) =>
    item.kind === kind && item.id === id ? change(item as Extract<RunItem, { kind: K }>) : item,
  );
}

/** When a run ends early, nothing may keep spinning or keep asking. */
function settle(item: RunItem): RunItem {
  switch (item.kind) {
    case "message":
      return item.status === "thinking" || item.status === "streaming" ? { ...item, status: "stopped" } : item;
    case "tool":
      return item.status === "queued" || item.status === "running" ? { ...item, status: "cancelled" } : item;
    case "approval":
      return item.status === "pending" ? { ...item, status: "cancelled" } : item;
    case "error":
      return item;
  }
}

export function reduceRun(state: RunState, event: AgentEvent): RunState {
  if (event.type === "run_start") {
    return { ...emptyRun, runId: event.runId, lastSeq: event.seq, title: event.title, status: "running" };
  }
  // A reconnecting stream can send events twice, and an old run can still be
  // sending while a new one starts. Both are dropped here, once.
  if (event.runId !== state.runId || event.seq <= state.lastSeq) return state;

  const next: RunState = { ...state, lastSeq: event.seq };
  const { items } = state;

  switch (event.type) {
    case "status":
      return { ...next, label: event.label };

    case "message_start":
      return {
        ...next,
        label: "",
        items: [...items, { kind: "message", id: event.messageId, text: "", status: "thinking" }],
      };

    case "text_delta":
      return {
        ...next,
        items: patch(items, "message", event.messageId, (m) => ({
          ...m,
          text: m.text + event.text,
          status: "streaming",
        })),
      };

    case "message_end": {
      const status: MessageStatus =
        event.reason === "stopped" || event.reason === "interrupted" ? event.reason : "done";
      return { ...next, items: patch(items, "message", event.messageId, (m) => ({ ...m, status })) };
    }

    case "tool_call_start": {
      const isRetry = items.some((item) => item.kind === "tool" && item.id === event.callId);
      if (isRetry) {
        return {
          ...next,
          items: patch(items, "tool", event.callId, (t) => ({
            ...t,
            input: event.input,
            status: "running",
            attempt: event.attempt,
          })),
        };
      }
      return {
        ...next,
        items: [
          ...items,
          {
            kind: "tool",
            id: event.callId,
            name: event.name,
            input: event.input,
            status: "running",
            attempt: event.attempt,
            failures: [],
          },
        ],
      };
    }

    case "tool_call_end": {
      const { result, durationMs } = event;
      return {
        ...next,
        label: "",
        items: patch(items, "tool", event.callId, (t) =>
          result.ok
            ? { ...t, status: "succeeded", durationMs, output: result.output }
            : {
                ...t,
                status: "failed",
                durationMs,
                failures: [...t.failures, { attempt: t.attempt, durationMs, error: result.error }],
              },
        ),
      };
    }

    case "approval_request":
      return {
        ...next,
        label: "",
        items: [
          ...items,
          {
            kind: "approval",
            id: event.approvalId,
            request: {
              approvalId: event.approvalId,
              toolName: event.toolName,
              summary: event.summary,
              target: event.target,
              amount: event.amount,
              reversible: event.reversible,
              diff: event.diff,
              expiresInMs: event.expiresInMs,
            },
            status: "pending",
          },
        ],
      };

    case "approval_resolved":
      return {
        ...next,
        items: patch(items, "approval", event.approvalId, (a) => ({
          ...a,
          status: event.decision,
          reason: event.reason,
        })),
      };

    case "error":
      return { ...next, items: [...items, { kind: "error", id: `error-${event.seq}`, error: event.error }] };

    case "run_end":
      return { ...next, label: "", status: event.status, items: items.map(settle) };
  }
}

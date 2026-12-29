import { useEffect, useState, type ReactNode } from "react";
import { ApprovalCard, StreamingMessage, ToolCallCard } from "../components";
import type { ReplayScript, ReplayStep } from "../events";
import { coffeeRestock } from "../replays/coffee-restock";
import type { ApprovalRequest, ApprovalStatus, FailedAttempt, MessageItem, MessageStatus, ToolStatus } from "../run-state";
import { useReplay } from "../use-replay";

// ---------- shared pieces ----------

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <button type="button" className="aui-button copy" onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied" : state === "failed" ? "Select it to copy" : "Copy code"}
    </button>
  );
}

interface SpecimenProps<S extends string> {
  name: string;
  about: string;
  states: Record<S, string>;
  current: S;
  onSelect: (state: S) => void;
  code: string;
  children: ReactNode;
}

function Specimen<S extends string>({ name, about, states, current, onSelect, code, children }: SpecimenProps<S>) {
  return (
    <section className="specimen" aria-label={name}>
      <header>
        <h3>{name}</h3>
        <p>{about}</p>
      </header>
      <div className="specimen-states" role="group" aria-label={`${name} states`}>
        {(Object.keys(states) as S[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === current} onClick={() => onSelect(key)}>{states[key]}</button>
        ))}
      </div>
      <div className="specimen-stage">{children}</div>
      <div className="specimen-code">
        <pre tabIndex={0} aria-label={`${name} code`}><code>{code}</code></pre>
        <CopyButton text={code} />
      </div>
    </section>
  );
}

// ---------- StreamingMessage ----------

const reply =
  "Three items are short for the week. Whole milk is the urgent one: 6 bottles left and about 40 needed, so I put it first on the order.";

const streamOnly: ReplayScript = {
  id: "message-only",
  title: "",
  steps: [
    { delayMs: 0, event: { type: "run_start", title: "" } },
    { delayMs: 0, event: { type: "message_start", messageId: "g1" } },
    // Uneven pieces on purpose: real models send them that way.
    ...(reply.match(/.{1,7}/g) ?? []).map((text, i): ReplayStep => ({
      delayMs: i === 0 ? 700 : 30 + (i % 4) * 25,
      event: { type: "text_delta", messageId: "g1", text },
    })),
    { delayMs: 80, event: { type: "message_end", messageId: "g1", reason: "end_turn" } },
  ],
  afterApproval: { approved: [], rejected: [] },
};

function MessageSpecimen() {
  const [state, setState] = useState<MessageStatus>("done");
  const { run, play, stop } = useReplay(streamOnly);
  const live = run.items.find((item): item is MessageItem => item.kind === "message");

  const select = (next: MessageStatus) => {
    setState(next);
    if (next === "streaming") play();
  };
  const restart = () => select("streaming");
  const cut = reply.slice(0, 74);

  return (
    <Specimen
      name="StreamingMessage"
      about="Text appears as it arrives, and the lines above it stay where they are."
      states={{ thinking: "Thinking", streaming: "Streaming", stopped: "Stopped", done: "Done", interrupted: "Interrupted" }}
      current={state}
      onSelect={select}
      code={`<StreamingMessage
  text={message.text}
  status={message.status}
  onStop={stop}
  onRetry={retry}
/>`}
    >
      {state === "streaming" ? (
        <StreamingMessage text={live?.text ?? ""} status={live?.status ?? "thinking"} onStop={stop} onRetry={restart} />
      ) : (
        <StreamingMessage
          text={state === "thinking" ? "" : state === "done" ? reply : cut}
          status={state}
          onStop={() => setState("stopped")}
          onRetry={restart}
        />
      )}
    </Specimen>
  );
}

// ---------- ToolCallCard ----------

const timeout: FailedAttempt = {
  attempt: 1,
  durationMs: 1500,
  error: { message: "Forecast service timed out after 1.5 s", retryable: true },
};
const forecast = [
  { item: "Whole milk", expected: 40, unit: "bottle" },
  { item: "Oat milk", expected: 22, unit: "carton" },
  { item: "House blend beans", expected: 7, unit: "kg" },
];

function ToolSpecimen() {
  const [state, setState] = useState<ToolStatus>("succeeded");
  const [isRetry, setIsRetry] = useState(false);

  const select = (next: ToolStatus) => {
    setIsRetry(false);
    setState(next);
  };

  // Retry in the demo: run for a moment, then succeed with the first failure still listed.
  useEffect(() => {
    if (!isRetry || state !== "running") return;
    const timer = setTimeout(() => setState("succeeded"), 1100);
    return () => clearTimeout(timer);
  }, [isRetry, state]);

  return (
    <Specimen
      name="ToolCallCard"
      about="Which tool ran, what it was sent, how long it took and what came back. Failed tries stay on the card."
      states={{ queued: "Queued", running: "Running", succeeded: "Done", failed: "Failed", cancelled: "Cancelled" }}
      current={state}
      onSelect={select}
      code={`<ToolCallCard
  name={tool.name}
  input={tool.input}
  status={tool.status}
  attempt={tool.attempt}
  failures={tool.failures}
  durationMs={tool.durationMs}
  output={tool.output}
  onRetry={retry}
/>`}
    >
      <ToolCallCard
        name="get_sales_forecast"
        input={{ days: 7 }}
        status={state}
        attempt={isRetry ? 2 : 1}
        failures={isRetry || state === "failed" ? [timeout] : []}
        durationMs={650}
        output={forecast}
        onRetry={() => {
          setIsRetry(true);
          setState("running");
        }}
        defaultOpen
      />
    </Specimen>
  );
}

// ---------- ApprovalCard ----------

const request = coffeeRestock.steps
  .map((step) => step.event)
  .find((event): event is ApprovalRequest & { type: "approval_request" } => event.type === "approval_request");

function ApprovalSpecimen() {
  const [state, setState] = useState<ApprovalStatus>("pending");
  const [reason, setReason] = useState<string>();
  if (!request) return null;

  const select = (next: ApprovalStatus) => {
    setReason(next === "rejected" ? "Halve the milk, we close on Friday." : undefined);
    setState(next);
  };

  return (
    <Specimen
      name="ApprovalCard"
      about="Holds a step that can't be undone until a person has seen what it does, who it reaches and what it costs."
      states={{ pending: "Waiting", approved: "Approved", rejected: "Rejected", expired: "Expired", cancelled: "Cancelled" }}
      current={state}
      onSelect={select}
      code={`<ApprovalCard
  request={approval.request}
  status={approval.status}
  reason={approval.reason}
  expiresAt={expiresAt}
  approveLabel="Send order"
  onApprove={() => decide("approved")}
  onReject={(why) => decide("rejected", why)}
/>`}
    >
      <ApprovalCard
        request={request}
        status={state}
        reason={reason}
        approveLabel="Send order"
        onApprove={() => setState("approved")}
        onReject={(why) => {
          setReason(why);
          setState("rejected");
        }}
      />
    </Specimen>
  );
}

export function Gallery() {
  return (
    <div className="gallery">
      <MessageSpecimen />
      <ToolSpecimen />
      <ApprovalSpecimen />
    </div>
  );
}

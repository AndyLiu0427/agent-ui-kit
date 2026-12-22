import type { ReplayScript, ReplayStep } from "../events";

/**
 * Demo replay: a restock agent for a fictional coffee shop.
 * Every name, number and price here is made up for the demo.
 * English on purpose: the demo page is for overseas reviewers.
 */

/** Splits a sentence into small chunks so the replay streams like a model would. */
function streamText(messageId: string, text: string, chunkSize = 6, delayMs = 35): ReplayStep[] {
  const steps: ReplayStep[] = [];
  for (let i = 0; i < text.length; i += chunkSize) {
    steps.push({ delayMs, event: { type: "text_delta", messageId, text: text.slice(i, i + chunkSize) } });
  }
  return steps;
}

const intro =
  "I'll check this week's stock against the sales forecast, then draft a purchase order for anything below its safety level.";

const findings =
  "Three items are short for the week: whole milk (6 left, about 40 needed), oat milk (10 left, 22 needed) and house blend beans (2.5 kg left, 7 kg needed). Paper cups are fine. I've drafted one order with all three items. It needs your approval before I send it.";

export const coffeeRestock: ReplayScript = {
  id: "coffee-restock",
  title: "Restock for the week at Alley Coffee (fictional)",
  steps: [
    { delayMs: 0, event: { type: "run_start", title: "Restock for the week" } },
    { delayMs: 300, event: { type: "message_start", messageId: "m1" } },
    ...streamText("m1", intro),
    { delayMs: 100, event: { type: "message_end", messageId: "m1", reason: "tool_use" } },

    // Tool 1: inventory, succeeds first time.
    { delayMs: 200, event: { type: "status", label: "Reading inventory" } },
    {
      delayMs: 150,
      event: { type: "tool_call_start", callId: "t1", name: "get_inventory", input: { store: "alley-coffee-demo" }, attempt: 1 },
    },
    {
      delayMs: 900,
      event: {
        type: "tool_call_end",
        callId: "t1",
        durationMs: 840,
        result: {
          ok: true,
          output: [
            { item: "Whole milk", onHand: 6, unit: "bottle", safetyLevel: 24 },
            { item: "Oat milk", onHand: 10, unit: "carton", safetyLevel: 12 },
            { item: "House blend beans", onHand: 2.5, unit: "kg", safetyLevel: 5 },
            { item: "Paper cups (12 oz)", onHand: 800, unit: "cup", safetyLevel: 500 },
          ],
        },
      },
    },

    // Tool 2: forecast, times out once, then succeeds on retry.
    { delayMs: 200, event: { type: "status", label: "Checking the 7-day sales forecast" } },
    {
      delayMs: 150,
      event: { type: "tool_call_start", callId: "t2", name: "get_sales_forecast", input: { days: 7 }, attempt: 1 },
    },
    {
      delayMs: 1500,
      event: {
        type: "tool_call_end",
        callId: "t2",
        durationMs: 1500,
        result: { ok: false, error: { message: "Forecast service timed out after 1.5 s", retryable: true } },
      },
    },
    {
      delayMs: 600,
      event: { type: "tool_call_start", callId: "t2", name: "get_sales_forecast", input: { days: 7 }, attempt: 2 },
    },
    {
      delayMs: 700,
      event: {
        type: "tool_call_end",
        callId: "t2",
        durationMs: 650,
        result: {
          ok: true,
          output: [
            { item: "Whole milk", expected: 40, unit: "bottle" },
            { item: "Oat milk", expected: 22, unit: "carton" },
            { item: "House blend beans", expected: 7, unit: "kg" },
            { item: "Paper cups (12 oz)", expected: 450, unit: "cup" },
          ],
        },
      },
    },

    // Tool 3: draft the order (nothing is sent yet).
    {
      delayMs: 200,
      event: {
        type: "tool_call_start",
        callId: "t3",
        name: "draft_purchase_order",
        input: { supplier: "Riverside Supply (fictional)", lines: 3 },
        attempt: 1,
      },
    },
    {
      delayMs: 600,
      event: { type: "tool_call_end", callId: "t3", durationMs: 540, result: { ok: true, output: { draftId: "PO-DEMO-001" } } },
    },

    { delayMs: 200, event: { type: "message_start", messageId: "m2" } },
    ...streamText("m2", findings),
    { delayMs: 100, event: { type: "message_end", messageId: "m2", reason: "tool_use" } },

    // The stop point: the replay waits here for the viewer.
    {
      delayMs: 300,
      event: {
        type: "approval_request",
        approvalId: "a1",
        toolName: "send_purchase_order",
        summary: "Send purchase order PO-DEMO-001 to Riverside Supply",
        target: "Riverside Supply (fictional supplier)",
        amount: { value: 9000, currency: "TWD" },
        reversible: false,
        diff: [
          { kind: "field", label: "Whole milk", before: 0, after: 36, unit: "bottle" },
          { kind: "field", label: "Oat milk", before: 0, after: 12, unit: "carton" },
          { kind: "field", label: "House blend beans", before: 0, after: 5, unit: "kg" },
          { kind: "field", label: "Delivery", before: null, after: "Wed morning" },
        ],
        expiresInMs: 10 * 60 * 1000,
      },
    },
  ],

  afterApproval: {
    approved: [
      { delayMs: 0, event: { type: "approval_resolved", approvalId: "a1", decision: "approved" } },
      {
        delayMs: 150,
        event: { type: "tool_call_start", callId: "t4", name: "send_purchase_order", input: { draftId: "PO-DEMO-001" }, attempt: 1 },
      },
      {
        delayMs: 800,
        event: { type: "tool_call_end", callId: "t4", durationMs: 760, result: { ok: true, output: { status: "sent" } } },
      },
      { delayMs: 200, event: { type: "message_start", messageId: "m3" } },
      ...streamText("m3", "Sent. Riverside Supply has the order for Wednesday morning."),
      { delayMs: 100, event: { type: "message_end", messageId: "m3", reason: "end_turn" } },
      { delayMs: 100, event: { type: "run_end", status: "completed" } },
    ],
    rejected: [
      { delayMs: 0, event: { type: "approval_resolved", approvalId: "a1", decision: "rejected" } },
      { delayMs: 200, event: { type: "message_start", messageId: "m3" } },
      ...streamText("m3", "OK, nothing was sent. The draft stays saved if you want to change it."),
      { delayMs: 100, event: { type: "message_end", messageId: "m3", reason: "end_turn" } },
      { delayMs: 100, event: { type: "run_end", status: "stopped" } },
    ],
  },
};

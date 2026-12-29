import type { ApprovalItem, RunState, ToolItem } from "../run-state";

export type ItemShape = "bottle" | "carton" | "bag" | "cup";

export interface StockLine {
  item: string;
  shape: ItemShape;
  unit: string;
  onHand?: number;
  needed?: number;
  /** Units on the order that is being drafted, waiting or sent. */
  incoming: number;
  isSent: boolean;
}

const shelf: { item: string; shape: ItemShape; unit: string }[] = [
  { item: "Whole milk", shape: "bottle", unit: "bottle" },
  { item: "Oat milk", shape: "carton", unit: "carton" },
  { item: "House blend beans", shape: "bag", unit: "kg" },
  { item: "Paper cups (12 oz)", shape: "cup", unit: "cup" },
];

function outputOf(run: RunState, name: string): Record<string, unknown>[] {
  const tool = run.items.find((i): i is ToolItem => i.kind === "tool" && i.name === name && i.status === "succeeded");
  return Array.isArray(tool?.output) ? tool.output : [];
}

/** The shelf reads the same run state as the chat panel. It has no data of its own. */
export function readStock(run: RunState): StockLine[] {
  const counted = outputOf(run, "get_inventory");
  const forecast = outputOf(run, "get_sales_forecast");
  const approval = run.items.find((i): i is ApprovalItem => i.kind === "approval");
  const isOpen = approval?.status === "pending" || approval?.status === "approved";
  const isSent = run.items.some((i) => i.kind === "tool" && i.name === "send_purchase_order" && i.status === "succeeded");

  return shelf.map((line) => {
    const onHand = counted.find((row) => row.item === line.item)?.onHand;
    const needed = forecast.find((row) => row.item === line.item)?.expected;
    const ordered = isOpen ? approval.request.diff?.find((entry) => entry.label === line.item)?.after : undefined;
    return {
      ...line,
      onHand: typeof onHand === "number" ? onHand : undefined,
      needed: typeof needed === "number" ? needed : undefined,
      incoming: typeof ordered === "number" ? ordered : 0,
      isSent,
    };
  });
}

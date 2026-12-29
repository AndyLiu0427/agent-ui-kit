import { formatQuantity } from "../format";
import type { RunState } from "../run-state";
import { readStock, type ItemShape, type StockLine } from "./stock";

const PER_ROW = 8;

function Shape({ shape }: { shape: ItemShape }) {
  switch (shape) {
    case "bottle":
      return (
        <g>
          <path className="body" d="M13 4h10v8c0 4 6 6 6 13v25a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V25c0-7 6-9 6-13z" />
          <path className="mark" d="M7 32h22v11H7z" />
          <path className="cap" d="M12 2h12v6H12z" />
        </g>
      );
    case "carton":
      return (
        <g>
          <path className="body" d="M5 20 11 8h14l6 12v31a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" />
          <path className="mark" d="M5 30h26v13H5z" />
          <path className="cap" d="M11 3h14v5H11z" />
        </g>
      );
    case "bag":
      return (
        <g>
          <path className="body" d="M7 10h22l3 9-2 33a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L4 19z" />
          <path className="cap" d="M7 4h22v7H7z" />
          <ellipse className="mark" cx="18" cy="35" rx="6" ry="8.5" />
          <path className="seam" d="M18 27c-3 5 3 10 0 16" />
        </g>
      );
    case "cup":
      return (
        <g>
          <path className="body" d="M7 16h22l-3 36a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2z" />
          <path className="mark" d="m8.3 27 1.1 13h17.2l1.1-13z" />
          <path className="cap" d="M5 11h26v5H5z" />
        </g>
      );
  }
}

const share = (amount: number, of: number | undefined) => (of ? Math.min(100, (amount / of) * 100) : 0);

function describe({ onHand, needed, unit, incoming, isSent }: StockLine): string {
  if (onHand === undefined) return "Not counted yet";
  if (needed === undefined) return `${formatQuantity(onHand, unit)} on the shelf`;
  const base = `${formatQuantity(onHand, unit)} here, ${needed} needed`;
  if (incoming === 0) return base;
  return `${base}, ${incoming} ${isSent ? "on the way" : "on the draft order"}`;
}

/** One row per product: solid is on the shelf, faded is on the order, outline is missing. */
export function StockShelf({ run }: { run: RunState }) {
  return (
    <ul className="shelf" aria-label="Stock at Alley Coffee">
      {readStock(run).map((line) => {
        const have = line.onHand === undefined ? 0 : line.needed === undefined ? 100 : share(line.onHand, line.needed);
        const soon = line.incoming === 0 ? 0 : share((line.onHand ?? 0) + line.incoming, line.needed);
        const layer = (name: string, percent: number) => (
          <svg className={`shelf-layer ${name}`} viewBox="0 0 320 56" aria-hidden="true" style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}>
            {Array.from({ length: PER_ROW }, (_, i) => (
              <g key={i} transform={`translate(${i * 40 + 2} 0)`}><Shape shape={line.shape} /></g>
            ))}
          </svg>
        );
        return (
          <li key={line.item} data-shape={line.shape} data-sent={line.isSent}>
            <div className="shelf-row">
              {layer("is-empty", 100)}
              {layer("is-coming", soon)}
              {layer("is-here", have)}
            </div>
            <p><strong>{line.item}</strong> <span>{describe(line)}</span></p>
          </li>
        );
      })}
    </ul>
  );
}

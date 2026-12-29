type Row = Record<string, string | number | boolean | null>;

const isPlain = (value: unknown) => value === null || ["string", "number", "boolean"].includes(typeof value);

const isRow = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.values(value).every(isPlain);

const isTable = (value: unknown): value is Row[] =>
  Array.isArray(value) && value.length > 0 && value.every(isRow);

/** "onHand" -> "On hand" */
const heading = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Tool data a person can read: lists become a table, flat objects become pairs, the rest stays JSON. */
export function DataView({ value }: { value: unknown }) {
  if (isTable(value)) {
    const keys = Object.keys(value[0]);
    return (
      <div className="aui-scroll">
        <table className="aui-table">
          <thead>
            <tr>{keys.map((key) => <th key={key} scope="col" data-number={typeof value[0][key] === "number" || undefined}>{heading(key)}</th>)}</tr>
          </thead>
          <tbody>
            {value.map((row, i) => (
              <tr key={i}>
                {keys.map((key) => <td key={key} data-number={typeof row[key] === "number" || undefined}>{String(row[key] ?? "")}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (isRow(value)) {
    return (
      <dl className="aui-pairs">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}><dt>{heading(key)}</dt><dd>{String(item)}</dd></div>
        ))}
      </dl>
    );
  }
  return <pre className="aui-scroll aui-json">{JSON.stringify(value, null, 2) ?? "Nothing returned"}</pre>;
}

/** One stroke weight, one size, drawn here so the kit has no icon dependency. */
const base = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const CheckIcon = () => <svg {...base}><path d="m3.5 8.5 3 3 6-7" /></svg>;
export const CrossIcon = () => <svg {...base}><path d="m4.5 4.5 7 7m0-7-7 7" /></svg>;
export const ClockIcon = () => <svg {...base}><circle cx="8" cy="8" r="5.75" /><path d="M8 5v3.25l2 1.25" /></svg>;
export const MinusIcon = () => <svg {...base}><path d="M4 8h8" /></svg>;
export const ChevronIcon = () => <svg {...base}><path d="m4.5 6.25 3.5 3.5 3.5-3.5" /></svg>;
export const RetryIcon = () => <svg {...base}><path d="M12.75 8a4.75 4.75 0 1 1-1.5-3.45M12.75 2.5v2.75H10" /></svg>;
export const SpinnerIcon = () => (
  <svg {...base} className="aui-spin">
    <circle cx="8" cy="8" r="5.75" opacity="0.25" />
    <path d="M8 2.25A5.75 5.75 0 0 1 13.75 8" />
  </svg>
);

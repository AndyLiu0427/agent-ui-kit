import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useHold } from "./use-hold";

export interface HoldButtonProps {
  label: string;
  milliseconds?: number;
  disabled?: boolean;
  onProgress?: (progress: number) => void;
  onDone: () => void;
}

const isPressKey = (event: KeyboardEvent) => event.key === " " || event.key === "Enter";

/** VoiceOver and TalkBack send a pointer that has no size, and then a click. */
const isScreenReader = ({ width, height, pressure, pointerType }: PointerEvent) =>
  (width === 0 && height === 0) || (width === 1 && height === 1 && pressure === 0 && pointerType === "mouse");

/**
 * A button for a step that can't be undone. A short press does nothing, so
 * nobody sends an order by accident. Works with a finger, a mouse, Space and
 * Enter. Holding is hard with a screen reader, so there a plain click is enough.
 */
export function HoldButton({ label, milliseconds = 1100, disabled, onProgress, onDone }: HoldButtonProps) {
  const fill = useRef<HTMLSpanElement>(null);
  const pressedBy = useRef<"nobody" | "hand" | "reader">("nobody");
  const { press, letGo } = useHold({
    milliseconds,
    onDone,
    onProgress: (progress) => {
      // At rest the value comes from outside, so something else can fill the button too.
      if (progress > 0) fill.current?.style.setProperty("--aui-hold-progress", String(progress));
      else fill.current?.style.removeProperty("--aui-hold-progress");
      onProgress?.(progress);
    },
  });

  return (
    <button
      type="button"
      className="aui-button aui-hold"
      data-variant="primary"
      disabled={disabled}
      onPointerDown={(event) => {
        if (event.button !== 0 || event.ctrlKey) return;
        pressedBy.current = isScreenReader(event) ? "reader" : "hand";
        if (pressedBy.current === "reader") return;
        // A finger stays tied to the button it touched. Untie it, so sliding off cancels.
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        press();
      }}
      onPointerUp={letGo}
      onPointerLeave={() => {
        letGo();
        if (pressedBy.current === "hand") pressedBy.current = "nobody";
      }}
      onPointerCancel={letGo}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (!isPressKey(event)) return;
        // Stops the click that a button makes from a key.
        event.preventDefault();
        if (!event.repeat) press();
      }}
      onKeyUp={(event) => {
        if (!isPressKey(event)) return;
        event.preventDefault();
        letGo();
      }}
      onBlur={letGo}
      onClick={(event) => {
        if (pressedBy.current === "reader" || (pressedBy.current === "nobody" && event.detail === 0)) onDone();
        pressedBy.current = "nobody";
      }}
    >
      <span className="aui-hold-fill" ref={fill} aria-hidden="true" />
      <span className="aui-hold-label">{label}</span>
    </button>
  );
}

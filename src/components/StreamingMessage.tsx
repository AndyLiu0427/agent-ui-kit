import type { ReactNode } from "react";
import { stableText } from "../format";
import type { MessageStatus } from "../run-state";
import { RetryIcon } from "./icons";
import { useTyping } from "./use-typing";

export interface StreamingMessageProps {
  text: string;
  status: MessageStatus;
  /** Shown until the first word is there. The default is the word "Thinking". */
  waiting?: ReactNode;
  /** Shows a Stop button while the text is arriving. */
  onStop?: () => void;
  /** Shows a Retry button after the stream was cut off. */
  onRetry?: () => void;
}

/** Ends the shown part after a letter, never after a space or in the middle of an emoji. */
function endAt(text: string, count: number): number {
  const isHalf = /[\uDC00-\uDFFF]/.test(text.charAt(count));
  return text.slice(0, isHalf ? count + 1 : count).trimEnd().length;
}

/**
 * Text that arrives a piece at a time without moving what is already there.
 *
 * - Unfinished words are held back (stableText), so no word jumps to the
 *   next line while it is being read.
 * - The rest is laid out at once but typed letter by letter (useTyping).
 * - The caret hangs on the last typed letter. It is part of that letter and
 *   takes no width, so it is always where the text ends.
 * - Not a live region: RunAnnouncer reads the text once, when it is done.
 */
export function StreamingMessage({ text, status, waiting, onStop, onRetry }: StreamingMessageProps) {
  const isLive = status === "thinking" || status === "streaming";
  const ready = status === "streaming" ? stableText(text) : text;
  const typed = useTyping(ready.length, isLive);
  const end = endAt(ready, typed);
  const hasCaret = status === "streaming" || typed < ready.length;
  // An emoji or an accented letter can be more than one character long.
  const tip = hasCaret ? (/\P{M}\p{M}*$/u.exec(ready.slice(0, end))?.[0] ?? "") : "";

  return (
    <div className="aui-message" data-status={status} aria-busy={isLive}>
      <p className="aui-message-text">
        {isLive && ready === "" ? (
          waiting ?? <span className="aui-thinking">Thinking</span>
        ) : (
          <>
            {ready.slice(0, end - tip.length)}
            {/* key: the caret blinks only while it waits, so each new letter starts its clock again */}
            {tip && <span className="aui-tip" key={end}>{tip}</span>}
            {end < ready.length && <span className="aui-untyped">{ready.slice(end)}</span>}
          </>
        )}
      </p>

      {isLive && onStop && (
        <div className="aui-message-foot">
          <button type="button" className="aui-button" onClick={onStop}>Stop</button>
        </div>
      )}
      {status === "stopped" && (
        <div className="aui-message-foot">
          <span className="aui-note">You stopped this reply.</span>
          {onRetry && <button type="button" className="aui-button" onClick={onRetry}><RetryIcon />Start again</button>}
        </div>
      )}
      {status === "interrupted" && (
        <div className="aui-message-foot">
          <span className="aui-note" data-tone="bad">The connection dropped before this reply was finished.</span>
          {onRetry && <button type="button" className="aui-button" onClick={onRetry}><RetryIcon />Retry</button>}
        </div>
      )}
    </div>
  );
}

import { stableText } from "../format";
import type { MessageStatus } from "../run-state";
import { RetryIcon } from "./icons";

export interface StreamingMessageProps {
  text: string;
  status: MessageStatus;
  /** Shows a Stop button while the text is arriving. */
  onStop?: () => void;
  /** Shows a Retry button after the stream was cut off. */
  onRetry?: () => void;
}

/**
 * Text that arrives a piece at a time without moving what is already there.
 *
 * - Unfinished words are held back (stableText), so no word jumps to the
 *   next line while it is being read.
 * - The caret takes no width, so it can never push a word down either.
 * - Not a live region: RunAnnouncer reads the text once, when it is done.
 */
export function StreamingMessage({ text, status, onStop, onRetry }: StreamingMessageProps) {
  const isLive = status === "thinking" || status === "streaming";
  const shown = status === "streaming" ? stableText(text) : text;
  const isWaitingForText = isLive && shown === "";

  return (
    <div className="aui-message" data-status={status} aria-busy={isLive}>
      <p className="aui-message-text">
        {isWaitingForText ? (
          <span className="aui-thinking">Thinking</span>
        ) : (
          <>
            {/* Each word is its own span so that only new words fade in. */}
            {shown.split(/(?<=\s)/).map((word, i) => (
              <span key={i} className="aui-word">{word}</span>
            ))}
            {status === "streaming" && <span className="aui-caret" aria-hidden="true" />}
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

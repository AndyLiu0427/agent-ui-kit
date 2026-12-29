import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { BoxIcon, ChartIcon, ChatIcon, GitHubIcon, PauseIcon, PlayIcon, ReplayIcon, ReceiptIcon, StampIcon } from "./icons";
import type { ShopView } from "./shop/story";
import { CUES, LENGTH } from "./shop/timeline";
import type { ShopPhase } from "./shop/use-shop-run";

/** The moments worth jumping to. */
const stops = [
  { at: 0, name: "Hello", icon: <ChatIcon /> },
  { at: CUES.count, name: "Count the shelves", icon: <BoxIcon /> },
  { at: CUES.forecast, name: "Check the forecast", icon: <ChartIcon /> },
  { at: CUES.order, name: "Draft the order", icon: <ReceiptIcon /> },
  { at: LENGTH, name: "Ask for approval", icon: <StampIcon /> },
];
const LAST = stops.length - 1;

/**
 * The stops stand at equal distances, so each is easy to hit. The bar counts
 * in stops: 1.5 is halfway between the second and the third.
 */
const toTime = (place: number) => {
  const i = Math.min(LAST - 1, Math.floor(place));
  return stops[i].at + (stops[i + 1].at - stops[i].at) * (place - i);
};
const toPlace = (time: number) => {
  const i = Math.max(0, Math.min(LAST - 1, stops.findLastIndex((stop) => time >= stop.at)));
  return i + (time - stops[i].at) / (stops[i + 1].at - stops[i].at);
};
const nameAt = (time: number) => stops.findLast((stop) => time >= stop.at - 0.01)?.name ?? stops[0].name;

interface DockProps {
  repo: string;
  view: RefObject<ShopView>;
  listeners: RefObject<Set<(now: number) => void>>;
  phase: ShopPhase;
  isPlaying: boolean;
  /** Shows a moment and stops there. */
  onSeek: (time: number) => void;
  /** Shows a moment and plays on. */
  onJump: (time: number) => void;
  onTogglePlay: () => void;
  onReplay: () => void;
}

/** Runs the agent like a video: play, pause, drag, or jump to a moment. */
export function Dock({ repo, view, listeners, phase, isPlaying, onSeek, onJump, onTogglePlay, onReplay }: DockProps) {
  const rail = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const drag = useRef<{ startX: number; hasMoved: boolean; wasPlaying: boolean } | null>(null);
  const isLocked = phase === "decided" || phase === "done";
  const canReplay = isLocked || phase === "waiting";

  useEffect(() => {
    const frames = listeners.current;
    let last = -1;
    const onFrame = () => {
      const { time } = view.current;
      if (time === last || !rail.current || !slider.current) return;
      last = time;
      const place = toPlace(time);
      rail.current.style.setProperty("--place", String(place / LAST));
      slider.current.value = String(place);
      slider.current.setAttribute("aria-valuetext", nameAt(time));
    };
    frames.add(onFrame);
    return () => { frames.delete(onFrame); };
  }, [view, listeners]);

  // The whole rail takes the finger, icons included. A tap goes to a stop, a drag to any moment.
  const placeUnder = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientX - left) / width)) * LAST;
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (isLocked || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, hasMoved: false, wasPlaying: isPlaying };
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    if (Math.abs(event.clientX - drag.current.startX) > 4) drag.current.hasMoved = true;
    if (drag.current.hasMoved) onSeek(toTime(placeUnder(event)));
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const { hasMoved, wasPlaying } = drag.current;
    drag.current = null;
    if (!hasMoved) onJump(stops[Math.round(placeUnder(event))].at);
    else if (wasPlaying) onJump(toTime(placeUnder(event)));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const change = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25 }[event.key];
    if (change === undefined) return;
    event.preventDefault();
    onSeek(toTime(Math.min(LAST, Math.max(0, event.currentTarget.valueAsNumber + change))));
  };

  return (
    <div className="dock" role="group" aria-label="Run">
      <button type="button" className="dock-play" onClick={canReplay ? onReplay : onTogglePlay} aria-label={canReplay ? "Run again" : isPlaying ? "Pause" : "Play"}>
        {canReplay ? <ReplayIcon /> : isPlaying ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div
        className="dock-rail" ref={rail} data-locked={isLocked}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = null; }}
      >
        <input
          ref={slider} type="range" min={0} max={LAST} step={0.01} defaultValue={0} disabled={isLocked} aria-label="Moment in the run"
          onInput={(event) => onSeek(toTime(event.currentTarget.valueAsNumber))} onKeyDown={onKeyDown}
        />
        <span className="dock-line"><span className="dock-fill" /></span>
        <span className="dock-head" />
        {stops.map(({ at, name, icon }, i) => (
          <button
            key={name} type="button" className="dock-stop" style={{ insetInlineStart: `${(i / LAST) * 100}%` }}
            // A tap is handled by the rail. This is for the keyboard and for screen readers.
            disabled={isLocked} title={name} aria-label={name} onClick={(event) => { if (event.detail === 0) onJump(at); }}
          >
            {icon}
          </button>
        ))}
      </div>
      <a className="icon-button" href={repo} aria-label="agent-ui-kit on GitHub" title="GitHub"><GitHubIcon /></a>
    </div>
  );
}

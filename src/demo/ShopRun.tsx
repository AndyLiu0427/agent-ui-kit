import { useLayoutEffect, useRef, type PointerEvent } from "react";
import { useHold } from "../components/use-hold";
import { Dock } from "./Dock";
import { RunPanel } from "./RunPanel";
import { ShopScene } from "./shop/ShopScene";
import { useShopRun } from "./shop/use-shop-run";
import type { ShopWorld } from "./shop/world";

/** A run of the agent, with the shop it works in. Everything is on the first screen. */
export function ShopRun({ repo }: { repo: string }) {
  const { stage, view, listeners, phase, isPlaying, run, expiresAt, seek, jump, togglePlay, hold, decide, replay, open } = useShopRun();
  const world = useRef<ShopWorld>(null);
  const isWaiting = phase === "waiting";

  // The stamp itself can be pressed too, not only the button.
  const { press, letGo } = useHold({ milliseconds: 1100, onDone: () => decide("approved"), onProgress: (progress) => {
    hold(progress);
    // The button fills up with it.
    stage.current?.style.setProperty("--aui-hold-progress", String(progress));
  } });
  const start = useRef({ x: 0, y: 0 });
  const isOverStamp = (event: PointerEvent<HTMLElement>) => {
    if (!isWaiting || !world.current) return false;
    const box = event.currentTarget.getBoundingClientRect();
    const { x, y, radius } = world.current.stampOnScreen();
    return Math.hypot(event.clientX - box.left - x, event.clientY - box.top - y) < radius;
  };

  // Some buttons go away when they have done their job. Hand the keyboard focus
  // to what comes next, or it would fall back to the top of the page.
  const hadFocus = useRef(false);
  useLayoutEffect(() => {
    if (!hadFocus.current || document.activeElement !== document.body) return;
    stage.current?.querySelector<HTMLElement>(".run-log")?.focus({ preventScroll: true });
  }, [stage, phase]);

  return (
    <section
      className="stage"
      ref={stage}
      data-phase={phase}
      aria-label="Demo run"
      onFocus={() => { hadFocus.current = true; }}
      onBlur={(event) => { hadFocus.current = event.currentTarget.contains(event.relatedTarget); }}
    >
      <h1 className="aui-sr-only">agent-ui-kit: agents that ask first</h1>

      <div
        className="view"
        onPointerMove={(event) => {

          const { x, y } = start.current;
          // The stamp moves away from under the finger while it is held, so measure from where the press began.
          if (Math.hypot(event.clientX - x, event.clientY - y) > 60) letGo();
          event.currentTarget.style.cursor = isOverStamp(event) ? "grab" : "";
        }}
        onPointerDown={(event) => {
          if (event.button === 0 && !event.ctrlKey && isOverStamp(event)) {
            start.current = { x: event.clientX, y: event.clientY };
            press();
          }
        }}
        onPointerUp={letGo}
        onPointerLeave={letGo}
        onPointerCancel={letGo}
        onContextMenu={(event) => { event.preventDefault(); letGo(); }}
      >
        <ShopScene view={view} listeners={listeners} world={world} onOpen={open} />
      </div>

      <Dock repo={repo} view={view} listeners={listeners} phase={phase} isPlaying={isPlaying} onSeek={seek} onJump={jump} onTogglePlay={togglePlay} onReplay={replay} />
      <RunPanel run={run} phase={phase} expiresAt={expiresAt} onHold={hold} onDecide={decide} />
    </section>
  );
}

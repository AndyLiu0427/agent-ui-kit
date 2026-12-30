import { memo, useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { BrewLoader } from "./BrewLoader";
import type { ShopView } from "./story";
import type { ShopWorld } from "./world";

const base = `${import.meta.env.BASE_URL}shop/`;
/** More pixels than the pictures have would only cost time. */
const MOST_PIXELS = 3_400_000;

/** The shop is painted with the page's font. After two seconds it is painted without. */
const font = () => Promise.race([
  document.fonts.load('800 20px "Schibsted Grotesk"').catch(() => { /* The fallback font will do. */ }),
  new Promise((resolve) => { setTimeout(resolve, 2000); }),
]);

/** The 3D library is only downloaded here, so the page itself is there without it. */
async function openShop(canvas: HTMLCanvasElement, isWanted: () => boolean, onProgress: (part: number) => void) {
  const [{ WebGLRenderer }, { loadShop }, { createShopWorld }] = await Promise.all([import("three"), import("./load"), import("./world")]);
  const [assets] = await Promise.all([loadShop(base, (part) => onProgress(part * 0.8)), font()]);
  if (!isWanted()) return null;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  return { renderer, world: await createShopWorld(renderer, assets, (part) => onProgress(0.8 + part * 0.19)) };
}

/**
 * Smooth comes before sharp. When frames take long, try fewer pixels. If that
 * does not help (Safari and a phone saving its battery draw 30 a second
 * whatever we do), go back to the sharp picture and leave it.
 */
function createSharpness(apply: (scale: number) => void) {
  let scale = 1;
  let slowBefore = 0;
  let frames = 0;
  let time = 0;
  let isSettled = false;
  return (milliseconds: number) => {
    if (isSettled || milliseconds > 90) return;
    frames += 1;
    time += milliseconds;
    if (frames < 40) return;
    const average = time / frames;
    frames = 0;
    time = 0;
    if (slowBefore > 0 && average > slowBefore * 0.85) {
      scale /= 0.8;
      isSettled = true;
      apply(scale);
    } else if (average > 20 && scale > 0.5) {
      slowBefore = average;
      scale *= 0.8;
      apply(scale);
    } else {
      slowBefore = 0;
    }
  };
}

interface ShopSceneProps {
  view: RefObject<ShopView>;
  listeners: RefObject<Set<(now: number) => void>>;
  /** Lets the stage ask where the stamp is. */
  world: RefObject<ShopWorld | null>;
  /** Called once, when the shop is open or will not open. */
  onOpen: () => void;
}

export const ShopScene = memo(function ShopScene({ view, listeners, world: worldRef, onOpen }: ShopSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const freeRef = useRef<HTMLSpanElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  /** The glass is filled by the files as they arrive. */
  const progress = useRef(0);
  const open = useCallback(() => {
    setStatus("ready");
    onOpen();
  }, [onOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const free = freeRef.current;
    if (!canvas || !free) return;
    const frames = listeners.current;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stops: (() => void)[] = [];
    let isAlive = true;

    openShop(canvas, () => isAlive, (part) => { progress.current = part; }).then((shop) => {
      if (!shop) return;
      const { renderer, world } = shop;
      stops.push(() => {
        if (worldRef.current === world) worldRef.current = null;
        world.dispose();
        renderer.dispose();
      });
      if (!isAlive) return stops.forEach((stop) => stop());
      worldRef.current = world;

      let shown: ShopView | null = null;
      let isMoving = false;
      let last = performance.now();
      let sharpness = 1;
      const pointer = { x: 0, y: 0 };
      const head = { x: 0, y: 0 };

      const draw = () => {
        shown = view.current;
        world.render(shown, { pointer: head, isCalm: calm.matches });
      };
      // Changing the size empties the canvas, so draw again at once and not a frame later.
      const fit = () => {
        const { clientWidth: width, clientHeight: height } = canvas;
        if (width === 0 || height === 0) return;
        const most = Math.sqrt(MOST_PIXELS / (width * height));
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, most) * sharpness);
        world.resize(width, height, { right: width - free.clientWidth, bottom: height - free.clientHeight });
        draw();
      };
      const measure = createSharpness((scale) => {
        sharpness = scale;
        fit();
      });
      const resize = new ResizeObserver(fit);
      resize.observe(canvas);
      resize.observe(free);

      const onRestored = () => {
        world.restore();
        shown = null;
      };
      canvas.addEventListener("webglcontextrestored", onRestored);
      const onPointer = (event: PointerEvent) => {
        if (event.pointerType !== "mouse" || calm.matches) return;
        pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
        pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      const onFrame = (now: number) => {
        const milliseconds = now - last;
        last = now;
        const ease = 1 - Math.exp((-Math.min(100, milliseconds) / 1000) * 5);
        const dx = (pointer.x - head.x) * ease;
        const dy = (pointer.y - head.y) * ease;
        // Nothing moved, nothing to draw. This keeps a laptop cool while someone reads.
        if (shown === view.current && Math.abs(dx) + Math.abs(dy) < 0.0006) {
          isMoving = false;
          return;
        }
        head.x += dx;
        head.y += dy;
        draw();
        if (isMoving) measure(milliseconds);
        isMoving = true;
      };
      frames.add(onFrame);

      stops.push(
        () => frames.delete(onFrame),
        () => resize.disconnect(),
        () => canvas.removeEventListener("webglcontextrestored", onRestored),
        () => window.removeEventListener("pointermove", onPointer),
      );
      // The last drop. The lights go on when the glass is full.
      progress.current = 1;
    }).catch(() => {
      // No WebGL, or a file did not arrive. The agent works without the shop.
      if (!isAlive) return;
      setStatus("failed");
      onOpen();
    });

    return () => {
      isAlive = false;
      stops.splice(0).reverse().forEach((stop) => stop());
    };
  }, [view, listeners, worldRef, onOpen]);

  return (
    <div className="shop" data-status={status}>
      {/* The first camera position. It is there at once, and stays if 3D does not work. */}
      <img src={`${base}still.webp`} alt="A coffee shop counter in front of a green tiled wall with four shelves. A lit sign says: Agents that ask first." />
      <canvas className="shop-view" ref={canvasRef} aria-hidden="true" />
      {/* The part that nothing covers. CSS decides how large it is, and the camera aims at its middle. */}
      <span className="shop-free" ref={freeRef} />
      {/* Until everything is here the shop is still dark, and the first coffee is being made. */}
      <div className="shop-dark"><BrewLoader progress={progress} onFull={open} /></div>
    </div>
  );
});

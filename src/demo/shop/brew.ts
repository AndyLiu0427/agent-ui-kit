/**
 * The loading picture: a glass that fills with coffee. Blender rendered it in
 * steps, from empty to full, onto one sheet. The page, the screen in the shop
 * and the "thinking" state of a message all use the same sheet.
 */
const COLUMNS = 7;
const FRAMES = 28;
export const BREW_WIDTH = 288;
export const BREW_HEIGHT = 432;

let sheet: Promise<HTMLImageElement> | undefined;

/** Fetched once, however many places want it. */
export function loadBrew(): Promise<HTMLImageElement> {
  sheet ??= (async () => {
    const image = new Image();
    image.src = `${import.meta.env.BASE_URL}shop/brew.webp`;
    await image.decode();
    return image;
  })();
  return sheet;
}

/** Draws the glass. `level` is how full it is, 0 to 1. Between two steps both are drawn, so it rises evenly. */
export function drawBrew(c: CanvasRenderingContext2D, image: CanvasImageSource, level: number, x: number, y: number, height: number) {
  const place = Math.min(1, Math.max(0, level)) * (FRAMES - 1);
  const first = Math.floor(place);
  const draw = (frame: number, alpha: number) => {
    c.globalAlpha = alpha;
    // Two rows less, or the pour of the step below on the sheet would show at the bottom.
    c.drawImage(
      image,
      (frame % COLUMNS) * BREW_WIDTH, Math.floor(frame / COLUMNS) * BREW_HEIGHT + 2, BREW_WIDTH, BREW_HEIGHT - 4,
      x, y, height * (BREW_WIDTH / BREW_HEIGHT), height,
    );
  };
  draw(first, 1);
  if (place > first) draw(first + 1, place - first);
  c.globalAlpha = 1;
}

/** Everything in the shop that has words on it is drawn here, on small 2D canvases. */
import { BREW_HEIGHT, BREW_WIDTH, drawBrew } from "./brew";
import type { Screen, TagState } from "./story";

const FONT = '"Schibsted Grotesk", system-ui, sans-serif';
const INK = "#1b211e";

export type MakeCanvas = (width: number, height: number) => HTMLCanvasElement;

function begin(canvas: HTMLCanvasElement, background?: string) {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("2D canvas is not available");
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (background) {
    c.fillStyle = background;
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  return c;
}

// ---------- shelf labels, like the electronic ones in shops ----------

const NEED = ["40", "22", "7", "450"];
const HAVE = ["6", "10", "2.5", "800"];
const LATER = ["42", "22", "7.5", "800"];

export function paintTag(canvas: HTMLCanvasElement, row: number, state: TagState) {
  const isShort = state === "short";
  const c = begin(canvas, isShort ? "#d8321c" : state === "filled" ? "#12694c" : "#ffffff");
  if (state === "blank") return;
  const { width: w, height: h } = canvas;
  c.fillStyle = isShort || state === "filled" ? "#ffffff" : INK;
  c.font = `800 ${h * 0.74}px ${FONT}`;
  const number = state === "filled" ? LATER[row] : HAVE[row];
  c.textBaseline = "middle";
  if (state === "counted") {
    c.textAlign = "center";
    c.fillText(number, w / 2, h * 0.54);
    return;
  }
  const need = `/${NEED[row]}`;
  const big = c.measureText(number).width;
  c.font = `600 ${h * 0.44}px ${FONT}`;
  const small = c.measureText(need).width;
  const left = (w - big - small - 6) / 2;
  c.globalAlpha = 0.82;
  c.fillText(need, left + big + 6, h * 0.6);
  c.globalAlpha = 1;
  c.font = `800 ${h * 0.74}px ${FONT}`;
  c.fillText(number, left, h * 0.54);
}

// ---------- forecast ----------

const FORECAST = [0.42, 0.5, 0.46, 0.62, 0.78, 1, 0.84];
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

export function paintScreen(canvas: HTMLCanvasElement, { state, amount }: Screen, brew: CanvasImageSource) {
  const c = begin(canvas, "#0b1512");
  const { width: w, height: h } = canvas;
  if (state === "idle") return;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = h * 0.035;
  const x = w / 2;
  const y = h / 2;
  const r = h * 0.13;
  if (state === "loading" || state === "failed") {
    // The pour starts at the upper edge of the screen.
    const tall = h * 0.92;
    drawBrew(c, brew, amount, x - (tall * BREW_WIDTH) / BREW_HEIGHT / 2, 0, tall);
    if (state === "loading") return;
    c.fillStyle = "rgb(11 21 18 / 0.72)";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#ff8b77";
    c.beginPath();
    c.moveTo(x - r, y - r);
    c.lineTo(x + r, y + r);
    c.moveTo(x + r, y - r);
    c.lineTo(x - r, y + r);
    c.stroke();
    return;
  }
  if (state === "delivered") {
    c.strokeStyle = "#86dcb9";
    c.beginPath();
    c.moveTo(x - r * 1.1, y - h * 0.05);
    c.lineTo(x - r * 0.25, y - h * 0.05 + r * 0.85);
    c.lineTo(x + r * 1.3, y - h * 0.05 - r * 0.9);
    c.stroke();
    c.fillStyle = "#d9ebe3";
    c.font = `700 ${h * 0.085}px ${FONT}`;
    c.textAlign = "center";
    c.fillText("Wednesday", x, y + h * 0.27);
    return;
  }
  const slot = (w * 0.86) / FORECAST.length;
  c.textAlign = "center";
  FORECAST.forEach((value, i) => {
    const grown = Math.min(1, Math.max(0, amount * 1.7 - i * 0.1));
    const height = Math.max(h * 0.012, h * 0.7 * value * grown);
    c.fillStyle = value > 0.7 ? "#ffb37a" : "#86dcb9";
    c.beginPath();
    c.roundRect(w * 0.07 + i * slot + slot * 0.14, h * 0.84 - height, slot * 0.72, height, Math.min(height / 2, h * 0.02));
    c.fill();
    c.fillStyle = "#8fa69c";
    c.font = `600 ${h * 0.062}px ${FONT}`;
    c.fillText(DAYS[i], w * 0.07 + (i + 0.5) * slot, h * 0.935);
  });
}

// ---------- order ----------

const LINES = [["Whole milk", "36"], ["Oat milk", "12"], ["House blend", "5 kg"]];

export function paintPaper(canvas: HTMLCanvasElement, mark: "APPROVED" | "REJECTED" | null) {
  const c = begin(canvas, "#ffffff");
  const { width: w, height: h } = canvas;
  const left = w * 0.1;
  const right = w * 0.9;
  c.fillStyle = INK;
  c.font = `800 ${w * 0.108}px ${FONT}`;
  c.fillText("Riverside Supply", left, h * 0.115, right - left);

  c.strokeStyle = "#c3cac6";
  c.lineWidth = 3;
  const rule = (y: number) => {
    c.beginPath();
    c.moveTo(left, h * y);
    c.lineTo(right, h * y);
    c.stroke();
  };
  rule(0.165);
  LINES.forEach(([item, amount], i) => {
    const y = h * (0.25 + i * 0.085);
    c.font = `500 ${w * 0.074}px ${FONT}`;
    c.textAlign = "left";
    c.fillText(item, left, y);
    c.font = `700 ${w * 0.074}px ${FONT}`;
    c.textAlign = "right";
    c.fillText(amount, right, y);
  });
  rule(0.475);
  c.font = `800 ${w * 0.125}px ${FONT}`;
  c.fillText("NT$9,000", right, h * 0.585);

  const x = w * 0.668;
  const y = h * 0.817;
  if (!mark) {
    // The stamp has a place to land.
    c.strokeStyle = "#a9b4ae";
    c.setLineDash([12, 12]);
    c.beginPath();
    c.roundRect(x - w * 0.24, y - h * 0.078, w * 0.48, h * 0.156, 14);
    c.stroke();
    c.setLineDash([]);
    return;
  }

  const color = mark === "APPROVED" ? "#0d5a43" : "#c22d18";
  c.save();
  c.translate(x, y);
  c.rotate(-0.07);
  c.scale(1.24, 1.24);
  c.globalAlpha = 0.9;
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 9;
  c.strokeRect(-w * 0.2, -h * 0.05, w * 0.4, h * 0.1);
  c.font = `800 ${w * 0.066}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(mark, 0, h * 0.004, w * 0.36);
  // A rubber stamp never prints evenly.
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 150; i += 1) {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const b = Math.sin(i * 78.233) * 12543.123;
    c.globalAlpha = 0.55;
    c.beginPath();
    c.arc((a - Math.floor(a) - 0.5) * w * 0.42, (b - Math.floor(b) - 0.5) * h * 0.11, 1 + (i % 4), 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  c.globalCompositeOperation = "destination-over";
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "source-over";
}

// ---------- shadow ----------

export function paintShade(canvas: HTMLCanvasElement) {
  const c = begin(canvas);
  const { width: w, height: h } = canvas;
  const shade = c.createRadialGradient(w / 2, h / 2, w * 0.12, w / 2, h / 2, w * 0.5);
  shade.addColorStop(0, "rgb(28 22 14 / 1)");
  shade.addColorStop(0.5, "rgb(28 22 14 / 0.5)");
  shade.addColorStop(1, "rgb(28 22 14 / 0)");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
}

/** The soft dark edge under a sheet of paper. The sheet itself covers the middle. */
export function paintEdgeShade(canvas: HTMLCanvasElement) {
  const c = begin(canvas);
  const { width: w, height: h } = canvas;
  c.shadowColor = "rgb(28 22 14 / 1)";
  c.shadowBlur = w * 0.1;
  // Only the shadow should land on the canvas, so the sheet is drawn far outside it.
  c.shadowOffsetX = w * 4;
  c.fillRect(w * 0.09 - w * 4, -h * 0.2, w * 0.82, h * 1.11);
}

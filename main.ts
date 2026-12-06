// main.ts — "THE WORLD IN ONE DAY — Sunday 6 December 2026"
// Deterministic front-page renderer for make.fun news-image-20261206.
// Node 22, standard library only, no network at run time.
// Draws a 1024x1024 editorial front page with a 5x7 bitmap font and writes
// entry.png to MAKEFUN_OUTPUT_DIR (or /output). Same input, same bytes.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import * as crypto from "node:crypto";

export const W = 1024;
export const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER: RGB = [246, 241, 229];
const INK: RGB = [22, 22, 22];
const NAVY: RGB = [20, 33, 61];
const RED: RGB = [185, 28, 28];
const GOLD: RGB = [201, 162, 39];
const WHITE: RGB = [255, 255, 255];
const DECK: RGB = [55, 62, 72]; // FIX-1: deck type far darker than the old grey [107,114,128]
const LIGHT: RGB = [231, 224, 208];
const TEAL: RGB = [15, 118, 110];
const BLUE: RGB = [29, 78, 216];
const PURPLE: RGB = [124, 58, 237];
const ORANGE: RGB = [180, 83, 9];
const GREEN: RGB = [21, 128, 61];
const DARK: RGB = [51, 65, 85];

type RGB = [number, number, number];

// ------------------------------------------------------- 5x7 bitmap font
// Each glyph is 7 rows of 5 bits, most-significant bit = leftmost pixel.
// All text is set in capitals; every glyph below was drawn for this entry.
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ",": [0, 0, 0, 0, 12, 4, 8],
  ":": [0, 12, 12, 0, 12, 12, 0],
  ";": [0, 12, 12, 0, 12, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  "-": [0, 0, 0, 14, 0, 0, 0],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "?": [14, 17, 1, 6, 4, 0, 4],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "/": [1, 2, 2, 4, 8, 8, 16],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "%": [25, 26, 2, 4, 8, 11, 19],
  $: [4, 15, 20, 14, 5, 30, 4],
  "+": [0, 4, 4, 31, 4, 4, 0],
  "=": [0, 0, 31, 0, 31, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "*": [0, 21, 14, 21, 0, 0, 0],
  "#": [10, 10, 31, 10, 31, 10, 10],
  "<": [2, 4, 8, 16, 8, 4, 2],
  ">": [8, 4, 2, 1, 2, 4, 8],
};

// ------------------------------------------------------------------ canvas
class Canvas {
  buf: Uint8Array;
  constructor() {
    this.buf = new Uint8Array(W * H * 3);
    this.fill(PAPER);
  }
  fill(c: RGB): void {
    for (let i = 0; i < W * H; i++) {
      this.buf[i * 3] = c[0];
      this.buf[i * 3 + 1] = c[1];
      this.buf[i * 3 + 2] = c[2];
    }
  }
  px(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(W, Math.ceil(x + w));
    const y1 = Math.min(H, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.px(xx, yy, c);
    }
  }
  frame(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    const rr = Math.round(r);
    for (let dy = -rr; dy <= rr; dy++) {
      const dx = Math.floor(Math.sqrt(Math.max(0, rr * rr - dy * dy)));
      for (let xx = -dx; xx <= dx; xx++) this.px(cx + xx, cy + dy, c);
    }
  }
  ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
    for (let a = 0; a < 360; a += 2) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++) {
        this.px(
          Math.round(cx + (r - k) * Math.cos(rad)),
          Math.round(cy + (r - k) * Math.sin(rad)),
          c,
        );
      }
    }
  }
  // Filled triangle by scanline interpolation.
  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (d === 0) return;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
        const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
        const g = 1 - a - b;
        if (a >= 0 && b >= 0 && g >= 0) this.px(x, y, c);
      }
    }
  }
  // Straight line by DDA, thickness t.
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      this.rect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
    }
  }
  char(ch: string, x: number, y: number, s: number, c: RGB): void {
    const g = FONT[ch] ?? FONT[" "];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if ((g[r] >> (4 - col)) & 1) this.rect(x + col * s, y + r * s, s, s, c);
      }
    }
  }
  text(str: string, x: number, y: number, s: number, c: RGB): number {
    let cx = x;
    for (const ch of str.toUpperCase()) {
      this.char(ch, cx, y, s, c);
      cx += 6 * s;
    }
    return cx;
  }
  textWidth(str: string, s: number): number {
    return str.length * 6 * s - s;
  }
  center(str: string, y: number, s: number, c: RGB, x0 = 0, x1 = W): number {
    const w = this.textWidth(str, s);
    const x = Math.round(x0 + (x1 - x0 - w) / 2);
    return this.text(str, x, y, s, c);
  }
}

// Greedy word wrap to a maximum character count per line.
function wrap(text: string, maxChars: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// Block of wrapped lines at a scale, inside a box of pixel width.
function textBlock(
  cv: Canvas,
  text: string,
  x: number,
  y: number,
  s: number,
  c: RGB,
  boxW: number,
  maxLines = 3,
): number {
  const maxChars = Math.max(1, Math.floor(boxW / (6 * s)));
  const lines = wrap(text, maxChars).slice(0, maxLines);
  let yy = y;
  for (const ln of lines) {
    cv.text(ln, x, yy, s, c);
    yy += 8 * s;
  }
  return yy;
}

// ------------------------------------------------------------- scene art
// Every hero panel gets a small pictogram scene drawn from rectangles,
// circles, triangles and lines — no photographs, no copied artwork.
function artExecution(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [31, 41, 55]);
  cv.rect(x, y + h - 26, w, 26, [17, 24, 39]);
  cv.circle(x + w - 46, y + 34, 22, [185, 28, 28]);
  // Three standing figures.
  for (let i = 0; i < 3; i++) {
    const fx = x + 34 + i * 46;
    cv.circle(fx + 8, y + h - 78, 9, [226, 232, 240]);
    cv.rect(fx, y + h - 66, 16, 40, [15, 23, 42]);
    cv.line(fx + 22, y + h - 62, fx + 34, y + h - 44, [226, 232, 240], 3);
  }
  cv.rect(x, y + h - 26, w, 3, [185, 28, 28]);
}
function artMine(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [217, 160, 84]);
  cv.tri(x, y + h, x + w * 0.35, y + 18, x + w * 0.7, y + h, [120, 72, 20]);
  cv.tri(x + w * 0.45, y + h, x + w * 0.75, y + 34, x + w, y + h, [146, 94, 32]);
  cv.rect(x + w - 62, y + 16, 6, h - 16, [60, 40, 16]);
  cv.line(x + w - 62, y + 16, x + w - 92, y + h - 30, [60, 40, 16], 4);
  cv.line(x + w - 56, y + 16, x + w - 26, y + h - 30, [60, 40, 16], 4);
  cv.circle(x + 40, y + 30, 12, [255, 255, 255]);
  cv.rect(x + 28, y + 44, 24, 4, [255, 255, 255]);
}
function artTunnel(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [17, 24, 39]);
  // Tunnel portal: rectangular mouth fitted to the art box (a circle
  // centred on the bottom edge would spill into the headline band).
  cv.rect(x + w / 2 - 46, y + h - 46, 92, 46, [55, 65, 81]);
  cv.rect(x + w / 2 - 32, y + h - 32, 64, 32, [15, 23, 42]);
  // Flames inside the mouth.
  cv.tri(x + w * 0.42, y + h - 4, x + w * 0.5, y + h - 30, x + w * 0.58, y + h - 4, [234, 88, 12]);
  cv.tri(x + w * 0.3, y + h - 4, x + w * 0.38, y + h - 22, x + w * 0.46, y + h - 4, [250, 204, 21]);
  cv.tri(x + w * 0.56, y + h - 4, x + w * 0.64, y + h - 24, x + w * 0.72, y + h - 4, [250, 204, 21]);
  cv.circle(x + w * 0.2, y + 22, 12, [100, 116, 139]);
  cv.circle(x + w * 0.32, y + 16, 9, [100, 116, 139]);
  cv.rect(x, y + h - 6, w, 6, [100, 116, 139]);
}
function artDoha(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // Skyline sized to fit the art box: towers rise from its bottom edge.
  cv.rect(x, y, w, h, [8, 47, 73]);
  cv.circle(x + w - 40, y + 14, 11, [250, 204, 21]);
  const base = y + h;
  cv.rect(x + 18, base - 26, 26, 26, [15, 118, 110]);
  cv.rect(x + 52, base - 36, 22, 36, [13, 148, 136]);
  cv.tri(x + 52, base - 36, x + 63, base - 46, x + 74, base - 36, [13, 148, 136]);
  cv.rect(x + 84, base - 20, 30, 20, [201, 162, 39]);
  cv.rect(x + 122, base - 30, 24, 30, [15, 118, 110]);
  cv.rect(x + 154, base - 16, 34, 16, [201, 162, 39]);
  cv.rect(x, base - 5, w, 5, [250, 204, 21]);
  // Tiny windows.
  for (let i = 0; i < 4; i++) cv.rect(x + 24 + i * 4, base - 20, 2, 4, [255, 255, 255]);
}
function artF1(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [153, 27, 27]);
  // Chequered flag band.
  for (let i = 0; i < 12; i++) {
    cv.rect(x + i * 22, y, 22, 14, i % 2 === 0 ? WHITE : INK);
  }
  // Race car: body, wing, wheels — all inside the art box.
  const cy = y + h - 20;
  cv.rect(x + 26, cy - 10, 150, 12, [255, 255, 255]);
  cv.rect(x + 60, cy - 20, 70, 10, [255, 255, 255]);
  cv.rect(x + 18, cy - 16, 10, 20, [255, 255, 255]);
  cv.circle(x + 52, cy + 4, 11, INK);
  cv.circle(x + 52, cy + 4, 5, [201, 162, 39]);
  cv.circle(x + 150, cy + 4, 11, INK);
  cv.circle(x + 150, cy + 4, 5, [201, 162, 39]);
  cv.line(x + 196, cy - 8, x + 226, cy - 8, WHITE, 3);
  cv.line(x + 196, cy + 2, x + 232, cy + 2, WHITE, 3);
  cv.rect(x, y + h - 8, w, 8, INK);
}
function artJet(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [125, 211, 252]);
  cv.circle(x + w - 44, y + 12, 10, [255, 255, 255]);
  // Jet silhouette, kept inside the art box.
  cv.tri(x + 30, y + 12, x + 150, y + 24, x + 30, y + 36, [30, 41, 59]);
  cv.tri(x + 70, y + 24, x + 110, y + 8, x + 118, y + 24, [30, 41, 59]);
  cv.tri(x + 70, y + 24, x + 108, y + 40, x + 118, y + 24, [30, 41, 59]);
  // Sea and rescue boat.
  cv.rect(x, y + h - 14, w, 14, [8, 47, 73]);
  cv.rect(x + 30, y + h - 22, 64, 10, [234, 88, 12]);
  cv.rect(x + 52, y + h - 30, 6, 8, [234, 88, 12]);
  cv.circle(x + 150, y + h - 7, 5, WHITE);
  cv.circle(x + 178, y + h - 6, 4, WHITE);
}
function artHouthi(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [254, 215, 170]);
  cv.tri(x, y + h, x + w * 0.4, y + h - 40, x + w * 0.8, y + h, [194, 120, 44]);
  cv.line(x + 20, y + h - 30, x + w - 30, y + 30, [100, 116, 139], 3);
  cv.circle(x + w - 40, y + 34, 16, [234, 88, 12]);
  cv.circle(x + w - 40, y + 34, 8, [250, 204, 21]);
  cv.rect(x + 24, y + h - 44, 30, 14, [120, 72, 20]);
  cv.rect(x + 30, y + h - 56, 4, 12, [120, 72, 20]);
}

// Small square icons for the scenes strip (icon area 40x40).
function iconSun(cv: Canvas, x: number, y: number): void {
  cv.circle(x + 20, y + 20, 10, [234, 88, 12]);
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    cv.line(
      x + 20 + Math.round(14 * Math.cos(rad)),
      y + 20 + Math.round(14 * Math.sin(rad)),
      x + 20 + Math.round(19 * Math.cos(rad)),
      y + 20 + Math.round(19 * Math.sin(rad)),
      [234, 88, 12],
      2,
    );
  }
}
function iconGavel(cv: Canvas, x: number, y: number): void {
  cv.rect(x + 8, y + 8, 24, 8, [120, 72, 20]);
  cv.rect(x + 18, y + 16, 4, 18, [120, 72, 20]);
  cv.rect(x + 8, y + 34, 24, 4, [120, 72, 20]);
}
function iconSpeech(cv: Canvas, x: number, y: number): void {
  cv.rect(x + 6, y + 8, 28, 18, [15, 118, 110]);
  cv.tri(x + 10, y + 26, x + 18, y + 26, x + 10, y + 34, [15, 118, 110]);
  cv.rect(x + 11, y + 14, 18, 2, WHITE);
  cv.rect(x + 11, y + 19, 12, 2, WHITE);
}
function iconBall(cv: Canvas, x: number, y: number): void {
  cv.circle(x + 20, y + 20, 14, WHITE);
  cv.ring(x + 20, y + 20, 14, INK, 2);
  cv.tri(x + 20, y + 8, x + 30, y + 20, x + 20, y + 32, INK);
  cv.tri(x + 20, y + 8, x + 10, y + 20, x + 20, y + 32, WHITE);
}
function iconTrophy(cv: Canvas, x: number, y: number): void {
  cv.rect(x + 12, y + 8, 16, 14, [201, 162, 39]);
  cv.rect(x + 6, y + 10, 6, 8, [201, 162, 39]);
  cv.rect(x + 28, y + 10, 6, 8, [201, 162, 39]);
  cv.rect(x + 18, y + 22, 4, 8, [201, 162, 39]);
  cv.rect(x + 10, y + 30, 20, 4, [201, 162, 39]);
}
function iconGame(cv: Canvas, x: number, y: number): void {
  cv.rect(x + 6, y + 12, 28, 16, [124, 58, 237]);
  cv.circle(x + 6, y + 20, 6, [124, 58, 237]);
  cv.circle(x + 34, y + 20, 6, [124, 58, 237]);
  cv.circle(x + 28, y + 18, 2, WHITE);
  cv.circle(x + 28, y + 24, 2, WHITE);
}
function iconCoin(cv: Canvas, x: number, y: number): void {
  cv.circle(x + 20, y + 20, 14, [201, 162, 39]);
  cv.ring(x + 20, y + 20, 14, [146, 94, 32], 2);
  cv.rect(x + 18, y + 10, 4, 20, [146, 94, 32]);
  cv.rect(x + 13, y + 14, 14, 3, [146, 94, 32]);
  cv.rect(x + 13, y + 23, 14, 3, [146, 94, 32]);
}
function iconPlane(cv: Canvas, x: number, y: number): void {
  cv.tri(x + 6, y + 20, x + 34, y + 12, x + 34, y + 28, [29, 78, 216]);
  cv.tri(x + 20, y + 20, x + 30, y + 8, x + 32, y + 20, [29, 78, 216]);
  cv.tri(x + 20, y + 20, x + 30, y + 32, x + 32, y + 20, [29, 78, 216]);
}
function iconShield(cv: Canvas, x: number, y: number): void {
  cv.rect(x + 10, y + 8, 20, 18, [21, 128, 61]);
  cv.tri(x + 10, y + 26, x + 30, y + 26, x + 20, y + 36, [21, 128, 61]);
  cv.text("+", x + 14, y + 12, 2, WHITE);
}
function iconFlag(cv: Canvas, x: number, y: number): void {
  cv.rect(x + 10, y + 6, 3, 30, [51, 65, 85]);
  cv.rect(x + 13, y + 6, 20, 12, [185, 28, 28]);
  cv.rect(x + 13, y + 6, 20, 4, WHITE);
}
function iconRocket(cv: Canvas, x: number, y: number): void {
  cv.tri(x + 20, y + 4, x + 28, y + 22, x + 12, y + 22, [185, 28, 28]);
  cv.rect(x + 14, y + 22, 12, 8, [185, 28, 28]);
  cv.tri(x + 20, y + 30, x + 25, y + 38, x + 15, y + 38, [234, 88, 12]);
  cv.circle(x + 20, y + 16, 3, WHITE);
}
function iconBolt(cv: Canvas, x: number, y: number): void {
  cv.tri(x + 22, y + 4, x + 12, y + 22, x + 20, y + 22, [250, 204, 21]);
  cv.tri(x + 18, y + 20, x + 28, y + 38, x + 20, y + 20, [250, 204, 21]);
}

// ---------------------------------------------------------------- stories
// Twenty-nine stories, every one verified live on 6 December 2026 from a
// real source (Reuters, AP, BBC, Al Jazeera, Doha Forum wires, Dateline
// Wire, SimpleLife daily digest). FIX-1 cut the count from 53 to 29 so
// every story gets room to breathe: bigger headlines, darker deck type,
// legible at a 300px preview. Headlines are short so they stay legible.
type Story = { region: string; color: RGB; head: string; deck: string };
const HEROES: Story[] = [
  {
    region: "USA",
    color: BLUE,
    head: "US ARMY EXECUTES FORT HOOD GUNMAN",
    deck: "Firing squad at Fort Hood, Texas. Nidal Hasan killed 13 in 2009; the Supreme Court let it proceed.",
  },
  {
    region: "PAKISTAN",
    color: RED,
    head: "MINE SIEGE ENDS: 8 HOSTAGES DEAD",
    deck: "All gunmen killed at the Reko Diq mine in Balochistan; an Australian was among the dead.",
  },
  {
    region: "CHINA",
    color: ORANGE,
    head: "TUNNEL FIRE KILLS 26 IN FUJIAN",
    deck: "A truck blaze in the Jikeng tunnel on the Shenyang-Haikou expressway; 26 people dead.",
  },
];
const MEDIUM: Story[] = [
  {
    region: "DOHA FORUM",
    color: TEAL,
    head: "MI6: 600,000 RUSSIANS KILLED",
    deck: "Chief Blaise Metreweli: 1.6m casualties; AI peril is real; war is not inevitable.",
  },
  {
    region: "ABU DHABI",
    color: RED,
    head: "HADJAR'S MAIDEN F1 POLE",
    deck: "Red Bull rookie tops qualifying, 1:23.956. Champion Antonelli 2nd; Hamilton 6th for Ferrari.",
  },
  {
    region: "YEMEN",
    color: ORANGE,
    head: "SAUDI COALITION HITS HOUTHIS",
    deck: "Strikes answer Houthi threats to Riyadh and Jeddah as the Red Sea standoff widens.",
  },
  {
    region: "GULF",
    color: BLUE,
    head: "F-16 DOWN NEAR HORMUZ",
    deck: "US jet crashes near the strait; the pilot is rescued by an unmanned boat.",
  },
];
type Scene = { icon: (cv: Canvas, x: number, y: number) => void; cap: string };
const SCENES: Scene[] = [
  { icon: iconSun, cap: "HEATWAVE: 40C+ IN EAST AUSTRALIA" },
  { icon: iconGavel, cap: "BOLTON JAILED 6 MONTHS" },
  { icon: iconSpeech, cap: "ARAGHCHI: US WAR GOALS FAILED" },
  { icon: iconBall, cap: "BRENTFORD HOLD MAN CITY 1-1" },
  { icon: iconTrophy, cap: "SIXERS WIN WBBL TITLE" },
  { icon: iconPlane, cap: "FLYDUBAI RESUMES ISRAEL FLIGHTS" },
];
const GRID: Story[] = [
  { region: "N AMERICA", color: BLUE, head: "WALTZ TO BE PRESS SECRETARY", deck: "Trump names UN envoy Mike Waltz; he takes the podium on 1 January." },
  { region: "N AMERICA", color: BLUE, head: "MANGIONE LAWYERS SEEK 25-YEAR MAX", deck: "Defence asks the court to cap the sentence at 25 years." },
  { region: "N AMERICA", color: BLUE, head: "FLORIDA BAR SHOOTING KILLS 3", deck: "Three dead, two hurt in an early-Sunday shooting in Winter Haven." },
  { region: "EUROPE", color: PURPLE, head: "FAKE MACRON CALL EXPOSED BY MI6", deck: "Russia pushed a bogus Burnham-Macron transcript, spy chief says." },
  { region: "EUROPE", color: PURPLE, head: "KYIV: STRIKE NEAR OPERA HOUSE", deck: "People flee in panic as a Russian strike lands close by." },
  { region: "EUROPE", color: PURPLE, head: "CHELSEA BEAT LIVERPOOL 3-0", deck: "Caicedo shines as Chelsea sweep Liverpool aside." },
  { region: "ASIA", color: ORANGE, head: "CHINA TESTS SATELLITE MISSILE SHIELD", deck: "Reuters reports a satellite-based interception test." },
  { region: "ASIA", color: ORANGE, head: "NEPAL CONFIRMS MORE FLOOD DEAD", deck: "Thousands more deaths confirmed from the August floods." },
  { region: "MIDEAST", color: RED, head: "HEZBOLLAH PROTESTS ENTER DAY 5", deck: "Open-ended protests as unrest grips Beirut." },
  { region: "MIDEAST", color: RED, head: "UN: WAR-CRIME CLAIMS IN LEBANON", deck: "Report says Israel and Hezbollah may have committed war crimes." },
  { region: "S AMERICA", color: GREEN, head: "PARAGUAY EX-FIRST LADY CHARGED", deck: "Charged in a bank scandal, prosecutors say." },
  { region: "TECH", color: DARK, head: "OPENAI, ANTHROPIC FIND NET FLAWS", deck: "Their discovery prompted a US encryption warning." },
];
const TICKER: string[] = [
  "TRUMP MEDIA BORROWS $450M",
  "NVIDIA DELAYS 10-Q",
  "POPE CONDEMNS ATTACKS",
  "TSZYU'S US DEBUT IN VEGAS",
];
const HERO_ART = [artExecution, artMine, artTunnel];
const MEDIUM_ART = [artDoha, artF1, artHouthi, artJet];

// ---------------------------------------------------------------- layout
function heroPanel(cv: Canvas, x: number, y: number, w: number, h: number, s: Story, art: (cv: Canvas, x: number, y: number, w: number, h: number) => void): void {
  // FIX-1: taller panel, art 120, region at scale 3, headline at scale 3,
  // deck at scale 1.5 in the much darker DECK tone.
  cv.rect(x, y, w, h, WHITE);
  cv.frame(x, y, w, h, INK, 1);
  art(cv, x + 1, y + 1, w - 2, 120);
  cv.text(s.region, x + 10, y + 128, 3, s.color);
  textBlock(cv, s.head, x + 10, y + 156, 3, INK, w - 20, 2);
  textBlock(cv, s.deck, x + 10, y + 208, 1.5, DECK, w - 20, 3);
}
function mediumPanel(cv: Canvas, x: number, y: number, w: number, h: number, s: Story, art: (cv: Canvas, x: number, y: number, w: number, h: number) => void): void {
  // FIX-1: taller panel, region at scale 2, full deck at scale 1.5 in DECK.
  cv.rect(x, y, w, h, WHITE);
  cv.frame(x, y, w, h, INK, 1);
  art(cv, x + 1, y + 1, w - 2, 64);
  cv.text(s.region, x + 8, y + 70, 2, s.color);
  textBlock(cv, s.head, x + 8, y + 90, 2, INK, w - 16, 3);
  textBlock(cv, s.deck, x + 8, y + 126, 1.5, DECK, w - 16, 4);
}
function sceneTile(cv: Canvas, x: number, y: number, w: number, h: number, sc: Scene): void {
  // FIX-1: wide tile, caption at scale 2 (was 1.5) so it reads at preview.
  cv.rect(x, y, w, h, WHITE);
  cv.frame(x, y, w, h, LIGHT, 1);
  sc.icon(cv, x + 4, y + 2);
  textBlock(cv, sc.cap, x + 50, y + 6, 2, INK, w - 56, 2);
}
function drawMap(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, LIGHT);
  cv.frame(x, y, w, h, INK, 1);
  // Legend on the left, at scale 1.5 (was 1) so it reads at preview.
  cv.text("WHERE IT HAPPENED", x + 14, y + 8, 2, NAVY);
  cv.text("BLUE N AMERICA", x + 14, y + 26, 1.5, BLUE);
  cv.text("PURPLE EUROPE", x + 14, y + 40, 1.5, PURPLE);
  cv.text("ORANGE ASIA", x + 176, y + 26, 1.5, ORANGE);
  cv.text("RED MIDEAST", x + 176, y + 40, 1.5, RED);
  cv.text("GREEN S AMERICA", x + 300, y + 26, 1.5, GREEN);
  cv.text("TEAL DOHA", x + 300, y + 40, 1.5, TEAL);
  // Mini world map on the right: ocean, continents, red dots.
  const mx = x + 470;
  const my = y + 4;
  const mw = w - 486;
  const mh = h - 8;
  cv.rect(mx, my, mw, mh, [188, 216, 232]);
  const land: RGB = [138, 154, 91];
  cv.rect(mx + 18, my + 6, 74, 14, land); // North America
  cv.circle(mx + 55, my + 13, 9, land);
  cv.rect(mx + 66, my + 26, 26, 12, land); // South America
  cv.rect(mx + 200, my + 6, 30, 10, land); // Europe
  cv.rect(mx + 210, my + 20, 34, 14, land); // Africa
  cv.rect(mx + 248, my + 18, 24, 10, land); // Middle East
  cv.rect(mx + 276, my + 6, 92, 14, land); // Asia
  cv.rect(mx + 300, my + 22, 48, 10, land);
  cv.circle(mx + 400, my + 34, 7, land); // Oceania
  const dots: [number, number][] = [
    [55, 13], [79, 32], [215, 11], [227, 27], [260, 23], [320, 13], [400, 34],
  ];
  for (const [dx, dy] of dots) cv.circle(mx + dx, my + dy, 3, RED);
}

function draw(): Canvas {
  const cv = new Canvas();
  // Masthead.
  cv.rect(0, 0, W, 104, NAVY);
  cv.center("THE WORLD IN ONE DAY", 10, 5, WHITE);
  cv.rect(212, 56, 600, 3, GOLD);
  cv.center("SUNDAY 6 DECEMBER 2026", 66, 3, GOLD);
  cv.text("29 STORIES", 16, 70, 2, WHITE);
  const r6 = "6 REGIONS";
  cv.text(r6, W - 28 - cv.textWidth(r6, 2), 70, 2, WHITE);
  // Three big heroes, taller than before (248, was 188).
  for (let i = 0; i < 3; i++) {
    heroPanel(cv, 8 + i * 339, 112, 330, 248, HEROES[i], HERO_ART[i]);
  }
  // Four medium heroes, taller than before (184, was 132).
  for (let i = 0; i < 4; i++) {
    mediumPanel(cv, 8 + i * 255, 368, 247, 184, MEDIUM[i], MEDIUM_ART[i]);
  }
  // Six scene tiles, two rows of three, wide enough to read.
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    sceneTile(cv, 8 + col * 339, 560 + row * 48, 330, 44, SCENES[i]);
  }
  // Map strip.
  drawMap(cv, 8, 656, 1008, 54);
  // Story grid: 3 columns x 4 rows, headlines at scale 2.5 (was 2),
  // each cell 52 tall (was 36) with an 8px colour bar (was 6).
  for (let i = 0; i < GRID.length; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const gx = 8 + col * 339;
    const gy = 718 + row * 52;
    const g = GRID[i];
    cv.rect(gx, gy, 330, 52, WHITE);
    cv.frame(gx, gy, 330, 52, LIGHT, 1);
    cv.rect(gx, gy, 8, 52, g.color);
    textBlock(cv, g.head, gx + 12, gy + 6, 2.5, INK, 316, 2);
  }
  // Ticker.
  cv.rect(8, 932, 1008, 2, GOLD);
  cv.text("ALSO TODAY: " + TICKER.slice(0, 2).join(" * "), 8, 938, 2, RED);
  cv.text(TICKER.slice(2).join(" * "), 8, 956, 2, INK);
  // Footer.
  cv.rect(0, 970, W, 54, NAVY);
  cv.center("ALL STORIES VERIFIED FROM LIVE REPORTS, 6 DECEMBER 2026", 978, 2, WHITE);
  cv.center("REUTERS - AP - BBC - AL JAZEERA - DOHA FORUM - DATELINE WIRE", 998, 1.5, GOLD);
  return cv;
}

// ------------------------------------------------------------ PNG encoder
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}
function encodePNG(cv: Canvas): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    Buffer.from(cv.buf.buffer, cv.buf.byteOffset + y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------- main
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const cv = draw();
  const png = encodePNG(cv);
  const out = path.join(outDir, "entry.png");
  fs.writeFileSync(out, png);
  const stories = HEROES.length + MEDIUM.length + SCENES.length + GRID.length + TICKER.length;
  console.log(`stories=${stories} wrote ${out} ${png.length} bytes 1024x1024`);
  // Read-back self-check: re-read the file we just wrote, verify the PNG
  // header describes 1024x1024 RGB, and report its sha256.
  const back = fs.readFileSync(out);
  const magicOk = back.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const bw = back.readUInt32BE(16);
  const bh = back.readUInt32BE(20);
  const depth = back[24];
  const ctype = back[25];
  const sha = crypto.createHash("sha256").update(back).digest("hex");
  console.log(`selfcheck: magic=${magicOk} dims=${bw}x${bh} depth=${depth} colortype=${ctype} bytes=${back.length} sha256=${sha}`);
  if (!magicOk || bw !== W || bh !== H || depth !== 8 || ctype !== 2 || back.length > 1048576) {
    throw new Error("self-check failed: entry.png is not a valid 1024x1024 RGB PNG under 1 MiB");
  }
}
main();

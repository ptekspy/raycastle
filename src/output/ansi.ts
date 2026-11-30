import { type Bitmap, resizeNearest } from '../core/bitmap';
import { clamp } from '../core/math';

export type AnsiColorMode = 'truecolor' | '256' | 'ascii';

export interface AnsiOptions {
  mode?: AnsiColorMode;
  /** End each row with a colour reset (always on) and this line ending. */
  newline?: string;
}

const ESC = '\u001b[';
export const ANSI_RESET = `${ESC}0m`;
export const ANSI_HOME = `${ESC}H`;
export const ANSI_CLEAR = `${ESC}2J`;
export const ANSI_HIDE_CURSOR = `${ESC}?25l`;
export const ANSI_SHOW_CURSOR = `${ESC}?25h`;

const UPPER_HALF_BLOCK = '▀';
const ASCII_RAMP = ' .:-=+*#%@';

/**
 * Nearest colour in the xterm 256-colour palette: the 6x6x6 colour cube
 * (16-231) or the 24-step grey ramp (232-255), whichever is closer.
 */
export function rgbTo256(r: number, g: number, b: number): number {
  const cubeLevel = (v: number): number => (v < 48 ? 0 : v < 115 ? 1 : Math.floor((v - 35) / 40));
  const cubeValue = (level: number): number => (level === 0 ? 0 : 55 + level * 40);
  const cr = cubeLevel(r);
  const cg = cubeLevel(g);
  const cb = cubeLevel(b);
  const cubeError = (r - cubeValue(cr)) ** 2 + (g - cubeValue(cg)) ** 2 + (b - cubeValue(cb)) ** 2;

  const average = (r + g + b) / 3;
  const greyStep = clamp(Math.round((average - 8) / 10), 0, 23);
  const greyValue = 8 + greyStep * 10;
  const greyError = (r - greyValue) ** 2 + (g - greyValue) ** 2 + (b - greyValue) ** 2;

  return greyError < cubeError ? 232 + greyStep : 16 + 36 * cr + 6 * cg + cb;
}

function colorCode(mode: AnsiColorMode, layer: 38 | 48, r: number, g: number, b: number): string {
  return mode === 'truecolor' ? `${layer};2;${r};${g};${b}` : `${layer};5;${rgbTo256(r, g, b)}`;
}

/**
 * Converts an image to terminal text. Each character cell shows two
 * vertically stacked pixels using the upper-half-block glyph: the foreground
 * colour paints the top pixel, the background the bottom one. An odd final
 * row is paired with black. `ascii` mode instead maps each pixel pair's
 * brightness to a plain character, for terminals without colour.
 *
 * Colour escape codes are only emitted when a colour changes along a row.
 */
export function bitmapToAnsi(image: Bitmap, options: AnsiOptions = {}): string {
  const mode = options.mode ?? 'truecolor';
  const newline = options.newline ?? '\n';
  const { width, height, data } = image;
  const lines: string[] = [];
  for (let y = 0; y < height; y += 2) {
    let line = '';
    let lastFg = '';
    let lastBg = '';
    for (let x = 0; x < width; x++) {
      const top = (y * width + x) * 4;
      const bottom = y + 1 < height ? ((y + 1) * width + x) * 4 : -1;
      const tr = data[top] as number;
      const tg = data[top + 1] as number;
      const tb = data[top + 2] as number;
      const br = bottom < 0 ? 0 : (data[bottom] as number);
      const bg = bottom < 0 ? 0 : (data[bottom + 1] as number);
      const bb = bottom < 0 ? 0 : (data[bottom + 2] as number);
      if (mode === 'ascii') {
        const luma = (0.299 * (tr + br) + 0.587 * (tg + bg) + 0.114 * (tb + bb)) / 2;
        line += ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor((luma / 256) * ASCII_RAMP.length))];
        continue;
      }
      const fg = colorCode(mode, 38, tr, tg, tb);
      const bgCode = colorCode(mode, 48, br, bg, bb);
      if (fg !== lastFg || bgCode !== lastBg) {
        const parts: string[] = [];
        if (fg !== lastFg) parts.push(fg);
        if (bgCode !== lastBg) parts.push(bgCode);
        line += `${ESC}${parts.join(';')}m`;
        lastFg = fg;
        lastBg = bgCode;
      }
      line += UPPER_HALF_BLOCK;
    }
    lines.push(mode === 'ascii' ? line : line + ANSI_RESET);
  }
  return lines.join(newline);
}

/**
 * The render size, in pixels, that fills a terminal of `columns` x `rows`
 * character cells (two pixels per cell vertically), leaving `reservedRows`
 * lines free for a status line.
 */
export function terminalRenderSize(columns: number, rows: number, reservedRows = 1): { width: number; height: number } {
  return { width: Math.max(8, columns), height: Math.max(4, (rows - reservedRows) * 2) };
}

/** Scales an image to fit the given pixel size and converts it to terminal text. */
export function fitBitmapToAnsi(image: Bitmap, width: number, height: number, options?: AnsiOptions): string {
  const fitted = image.width === width && image.height === height ? image : resizeNearest(image, width, height);
  return bitmapToAnsi(fitted, options);
}

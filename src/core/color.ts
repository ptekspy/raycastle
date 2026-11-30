import { clamp } from './math';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/**
 * A colour packed into one 32-bit integer in the byte order of a
 * little-endian `Uint32Array` laid over RGBA bytes: 0xAABBGGRR.
 */
export type Packed = number;

export function pack(r: number, g: number, b: number, a = 255): Packed {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

export function packRgb(color: Rgb, a = 255): Packed {
  return pack(color.r, color.g, color.b, a);
}

export function red(color: Packed): number {
  return color & 0xff;
}

export function green(color: Packed): number {
  return (color >>> 8) & 0xff;
}

export function blue(color: Packed): number {
  return (color >>> 16) & 0xff;
}

export function alpha(color: Packed): number {
  return color >>> 24;
}

export function unpack(color: Packed): Rgb {
  return { r: red(color), g: green(color), b: blue(color) };
}

/** Parses `#rgb` or `#rrggbb` (the hash is optional). Returns null when malformed. */
export function parseHex(text: string): Rgb | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!match) return null;
  let digits = match[1] as string;
  if (digits.length === 3) {
    digits = digits
      .split('')
      .map((d) => d + d)
      .join('');
  }
  const value = parseInt(digits, 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

export function toHex(color: Rgb): string {
  const value = (color.r << 16) | (color.g << 8) | color.b;
  return `#${value.toString(16).padStart(6, '0')}`;
}

export function packedToHex(color: Packed): string {
  return toHex(unpack(color));
}

/** Multiplies the colour channels by `factor`, keeping alpha. */
export function scalePacked(color: Packed, factor: number): Packed {
  const r = clamp(Math.round(red(color) * factor), 0, 255);
  const g = clamp(Math.round(green(color) * factor), 0, 255);
  const b = clamp(Math.round(blue(color) * factor), 0, 255);
  return pack(r, g, b, alpha(color));
}

/** Linear blend from `a` (t = 0) to `b` (t = 1); the result takes `a`'s alpha. */
export function mixPacked(a: Packed, b: Packed, t: number): Packed {
  if (t <= 0) return a;
  if (t >= 1) return ((b & 0x00ffffff) | (a & 0xff000000)) >>> 0;
  const r = Math.round(red(a) + (red(b) - red(a)) * t);
  const g = Math.round(green(a) + (green(b) - green(a)) * t);
  const bl = Math.round(blue(a) + (blue(b) - blue(a)) * t);
  return pack(r, g, bl, alpha(a));
}

/** Largest per-channel difference between two colours (alpha ignored). */
export function channelDistance(a: Packed, b: Packed): number {
  return Math.max(
    Math.abs(red(a) - red(b)),
    Math.abs(green(a) - green(b)),
    Math.abs(blue(a) - blue(b)),
  );
}

/** Rec. 601 luma in [0, 255]. */
export function luminance(color: Packed): number {
  return 0.299 * red(color) + 0.587 * green(color) + 0.114 * blue(color);
}

/** Hue in degrees, saturation and value in [0, 1]. */
export function hsvToRgb(hue: number, saturation: number, value: number): Rgb {
  const h = (((hue % 360) + 360) % 360) / 60;
  const c = value * saturation;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = value - c;
  let rgb: [number, number, number];
  if (h < 1) rgb = [c, x, 0];
  else if (h < 2) rgb = [x, c, 0];
  else if (h < 3) rgb = [0, c, x];
  else if (h < 4) rgb = [0, x, c];
  else if (h < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return {
    r: Math.round((rgb[0] + m) * 255),
    g: Math.round((rgb[1] + m) * 255),
    b: Math.round((rgb[2] + m) * 255),
  };
}

export const BLACK: Packed = pack(0, 0, 0);
export const WHITE: Packed = pack(255, 255, 255);
export const TRANSPARENT: Packed = 0;

import type { Packed } from './color';

/**
 * A decoded image: tightly packed 8-bit RGBA, row-major, top row first.
 * Textures, floor plans, heightmaps and golden frames all use this shape.
 */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

export function createBitmap(width: number, height: number, fill: Packed = 0): Bitmap {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`Bitmap size must be positive integers, got ${width}x${height}`);
  }
  const data = new Uint8Array(width * height * 4);
  if (fill !== 0) new Uint32Array(data.buffer).fill(fill);
  return { width, height, data };
}

/** Reads a pixel as a packed colour. Coordinates must be in range. */
export function getPixel(bitmap: Bitmap, x: number, y: number): Packed {
  const i = (y * bitmap.width + x) * 4;
  const d = bitmap.data;
  return (((d[i + 3] as number) << 24) | ((d[i + 2] as number) << 16) | ((d[i + 1] as number) << 8) | (d[i] as number)) >>> 0;
}

export function setPixel(bitmap: Bitmap, x: number, y: number, color: Packed): void {
  if (x < 0 || y < 0 || x >= bitmap.width || y >= bitmap.height) return;
  const i = (y * bitmap.width + x) * 4;
  const d = bitmap.data;
  d[i] = color & 0xff;
  d[i + 1] = (color >>> 8) & 0xff;
  d[i + 2] = (color >>> 16) & 0xff;
  d[i + 3] = color >>> 24;
}

export function fillBitmapRect(bitmap: Bitmap, x: number, y: number, w: number, h: number, color: Packed): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(bitmap.width, x + w);
  const y1 = Math.min(bitmap.height, y + h);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) setPixel(bitmap, px, py, color);
  }
}

/** Builds a bitmap by evaluating `shader` once per pixel. */
export function bitmapFromFunction(
  width: number,
  height: number,
  shader: (x: number, y: number) => Packed,
): Bitmap {
  const bitmap = createBitmap(width, height);
  const pixels = new Uint32Array(bitmap.data.buffer);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels[y * width + x] = shader(x, y);
  }
  return bitmap;
}

export function cloneBitmap(bitmap: Bitmap): Bitmap {
  return { width: bitmap.width, height: bitmap.height, data: new Uint8Array(bitmap.data) };
}

export function bitmapsEqual(a: Bitmap, b: Bitmap): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.data.length; i++) {
    if (a.data[i] !== b.data[i]) return false;
  }
  return true;
}

/** Nearest-neighbour resize, used for terminal output and minimap scaling. */
export function resizeNearest(source: Bitmap, width: number, height: number): Bitmap {
  const out = createBitmap(width, height);
  const src = new Uint32Array(source.data.buffer, source.data.byteOffset, source.width * source.height);
  const dst = new Uint32Array(out.data.buffer);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(source.height - 1, Math.floor(((y + 0.5) * source.height) / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(source.width - 1, Math.floor(((x + 0.5) * source.width) / width));
      dst[y * width + x] = src[sy * source.width + sx] as number;
    }
  }
  return out;
}

/** Whether every pixel is fully opaque. */
export function isOpaque(bitmap: Bitmap): boolean {
  for (let i = 3; i < bitmap.data.length; i += 4) {
    if (bitmap.data[i] !== 255) return false;
  }
  return true;
}

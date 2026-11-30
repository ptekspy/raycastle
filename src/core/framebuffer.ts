import type { Bitmap } from './bitmap';
import { type Packed, type Rgb, unpack } from './color';

/**
 * The render target. Pixels live in one RGBA byte buffer that is exposed two
 * ways: `data` (bytes, directly usable as canvas ImageData) and `pixels`
 * (one little-endian 32-bit word per pixel, for fast writes of packed colours).
 */
export class Framebuffer implements Bitmap {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly pixels: Uint32Array;

  constructor(width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new RangeError(`Framebuffer size must be positive integers, got ${width}x${height}`);
    }
    this.width = width;
    this.height = height;
    const buffer = new ArrayBuffer(width * height * 4);
    this.data = new Uint8ClampedArray(buffer);
    this.pixels = new Uint32Array(buffer);
  }

  clear(color: Packed): void {
    this.pixels.fill(color);
  }

  /** Writes one pixel; out-of-range coordinates are ignored. */
  setPixel(x: number, y: number, color: Packed): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.pixels[y * this.width + x] = color;
  }

  /** Reads one pixel; out-of-range coordinates read as transparent black. */
  getPixel(x: number, y: number): Packed {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.pixels[y * this.width + x] as number;
  }

  getRgb(x: number, y: number): Rgb {
    return unpack(this.getPixel(x, y));
  }

  /** Fills rows `y0` (inclusive) to `y1` (exclusive) of one column, clipped. */
  verticalLine(x: number, y0: number, y1: number, color: Packed): void {
    if (x < 0 || x >= this.width) return;
    const start = Math.max(0, y0);
    const end = Math.min(this.height, y1);
    const w = this.width;
    const pixels = this.pixels;
    for (let i = start * w + x, last = end * w + x; i < last; i += w) pixels[i] = color;
  }

  /** Fills columns `x0` (inclusive) to `x1` (exclusive) of one row, clipped. */
  horizontalLine(y: number, x0: number, x1: number, color: Packed): void {
    if (y < 0 || y >= this.height) return;
    const start = Math.max(0, x0);
    const end = Math.min(this.width, x1);
    if (end > start) this.pixels.fill(color, y * this.width + start, y * this.width + end);
  }

  fillRect(x: number, y: number, w: number, h: number, color: Packed): void {
    const y0 = Math.max(0, y);
    const y1 = Math.min(this.height, y + h);
    for (let row = y0; row < y1; row++) this.horizontalLine(row, x, x + w, color);
  }

  /** Bresenham line between two integer points, clipped per pixel. */
  line(x0: number, y0: number, x1: number, y1: number, color: Packed): void {
    let x = Math.round(x0);
    let y = Math.round(y0);
    const ex = Math.round(x1);
    const ey = Math.round(y1);
    const dx = Math.abs(ex - x);
    const dy = -Math.abs(ey - y);
    const sx = x < ex ? 1 : -1;
    const sy = y < ey ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.setPixel(x, y, color);
      if (x === ex && y === ey) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  fillCircle(cx: number, cy: number, radius: number, color: Packed): void {
    const r2 = radius * radius;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) this.setPixel(x, y, color);
      }
    }
  }

  /**
   * Copies `source` with its top-left corner at (dx, dy). Pixels whose alpha
   * is below 128 are skipped, which is all the blending the engine needs.
   */
  blit(source: Bitmap, dx: number, dy: number): void {
    const src = source.data;
    for (let y = 0; y < source.height; y++) {
      const ty = dy + y;
      if (ty < 0 || ty >= this.height) continue;
      for (let x = 0; x < source.width; x++) {
        const tx = dx + x;
        if (tx < 0 || tx >= this.width) continue;
        const i = (y * source.width + x) * 4;
        if ((src[i + 3] as number) < 128) continue;
        const o = (ty * this.width + tx) * 4;
        this.data[o] = src[i] as number;
        this.data[o + 1] = src[i + 1] as number;
        this.data[o + 2] = src[i + 2] as number;
        this.data[o + 3] = 255;
      }
    }
  }

  /** An independent copy of the current contents as a plain bitmap. */
  toBitmap(): Bitmap {
    return { width: this.width, height: this.height, data: new Uint8Array(this.data) };
  }

  /**
   * Content hash (two independent FNV-1a passes, 64 bits as hex). Two frames
   * hash equal exactly when their size and every byte match, bar collisions.
   */
  hash(): string {
    let a = 0x811c9dc5;
    let b = 0x01000193 ^ this.width;
    const data = this.data;
    for (let i = 0; i < data.length; i++) {
      const byte = data[i] as number;
      a = Math.imul(a ^ byte, 0x01000193);
      b = Math.imul(b + byte, 0x85ebca6b) ^ (b >>> 13);
    }
    a = (a ^ this.height) >>> 0;
    b >>>= 0;
    return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  }
}

/** True when typed arrays are little-endian, which the packed-colour layout assumes. */
export function isLittleEndian(): boolean {
  return new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
}

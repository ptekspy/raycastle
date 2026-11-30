import { PngError } from '../core/errors';

export const FILTER_NONE = 0;
export const FILTER_SUB = 1;
export const FILTER_UP = 2;
export const FILTER_AVERAGE = 3;
export const FILTER_PAETH = 4;

export function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/**
 * Reverses PNG scanline filtering.
 *
 * `filtered` holds `height` rows, each one filter-type byte followed by
 * `stride` data bytes. `bpp` is the filter unit: bytes per complete pixel,
 * rounded up to 1. Returns the raw rows without the filter bytes.
 */
export function unfilterScanlines(filtered: Uint8Array, stride: number, height: number, bpp: number): Uint8Array {
  const expected = (stride + 1) * height;
  if (filtered.length < expected) {
    throw new PngError(`Image data is too short: expected ${expected} bytes, got ${filtered.length}`);
  }
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const type = filtered[y * (stride + 1)] as number;
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    const prev = dst - stride;
    for (let i = 0; i < stride; i++) {
      const raw = filtered[src + i] as number;
      const left = i >= bpp ? (out[dst + i - bpp] as number) : 0;
      const up = y > 0 ? (out[prev + i] as number) : 0;
      let value: number;
      switch (type) {
        case FILTER_NONE:
          value = raw;
          break;
        case FILTER_SUB:
          value = raw + left;
          break;
        case FILTER_UP:
          value = raw + up;
          break;
        case FILTER_AVERAGE:
          value = raw + ((left + up) >> 1);
          break;
        case FILTER_PAETH: {
          const upLeft = y > 0 && i >= bpp ? (out[prev + i - bpp] as number) : 0;
          value = raw + paethPredictor(left, up, upLeft);
          break;
        }
        default:
          throw new PngError(`Unknown filter type ${type} on row ${y}`);
      }
      out[dst + i] = value & 0xff;
    }
  }
  return out;
}

/**
 * Applies one filter type to a row. `prev` is the unfiltered previous row or
 * null for the first row. Writes `cur.length` bytes into `out` at `outOffset`.
 */
export function filterRow(
  type: number,
  cur: Uint8Array,
  prev: Uint8Array | null,
  bpp: number,
  out: Uint8Array,
  outOffset: number,
): void {
  for (let i = 0; i < cur.length; i++) {
    const raw = cur[i] as number;
    const left = i >= bpp ? (cur[i - bpp] as number) : 0;
    const up = prev ? (prev[i] as number) : 0;
    let value: number;
    switch (type) {
      case FILTER_NONE:
        value = raw;
        break;
      case FILTER_SUB:
        value = raw - left;
        break;
      case FILTER_UP:
        value = raw - up;
        break;
      case FILTER_AVERAGE:
        value = raw - ((left + up) >> 1);
        break;
      case FILTER_PAETH: {
        const upLeft = prev && i >= bpp ? (prev[i - bpp] as number) : 0;
        value = raw - paethPredictor(left, up, upLeft);
        break;
      }
      default:
        throw new PngError(`Unknown filter type ${type}`);
    }
    out[outOffset + i] = value & 0xff;
  }
}

/** Sum of absolute values treating bytes as signed: the usual filter-choice heuristic. */
export function filterCost(row: Uint8Array, start: number, length: number): number {
  let sum = 0;
  for (let i = start; i < start + length; i++) {
    const v = row[i] as number;
    sum += v < 128 ? v : 256 - v;
  }
  return sum;
}

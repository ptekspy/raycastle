import { deflateSync } from 'node:zlib';
import type { Bitmap } from '../core/bitmap';
import { PngError } from '../core/errors';
import { type PngChunk, writeChunks, writeU32 } from './chunks';
import { COLOR_GREY, COLOR_PALETTE, COLOR_RGB, COLOR_RGBA } from './decode';
import { FILTER_NONE, FILTER_PAETH, filterCost, filterRow } from './filters';

export type PngColorMode = 'auto' | 'grey' | 'rgb' | 'rgba' | 'palette';
export type PngFilterMode = 'none' | 'sub' | 'up' | 'average' | 'paeth' | 'adaptive';

export interface PngEncodeOptions {
  /**
   * Pixel layout to write. `auto` picks the smallest lossless layout:
   * greyscale, then palette, then RGB, then RGBA.
   */
  color?: PngColorMode;
  /** Scanline filter; `adaptive` picks the cheapest filter per row. */
  filter?: PngFilterMode;
  /** zlib level 0-9. */
  level?: number;
}

interface Layout {
  colorType: number;
  bitDepth: number;
  /** Unfiltered scanlines, `stride` bytes per row. */
  rows: Uint8Array;
  stride: number;
  /** Bytes per pixel for filtering purposes. */
  bpp: number;
  extraChunks: PngChunk[];
}

const FILTER_IDS: Record<Exclude<PngFilterMode, 'adaptive'>, number> = {
  none: 0,
  sub: 1,
  up: 2,
  average: 3,
  paeth: 4,
};

interface Survey {
  opaque: boolean;
  grey: boolean;
  /** Distinct RGBA colours in first-seen order, or null when there are more than 256. */
  colors: number[] | null;
}

function survey(bitmap: Bitmap): Survey {
  const d = bitmap.data;
  let opaque = true;
  let grey = true;
  const seen = new Map<number, number>();
  let colors: number[] | null = [];
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] as number;
    const g = d[i + 1] as number;
    const b = d[i + 2] as number;
    const a = d[i + 3] as number;
    if (a !== 255) opaque = false;
    if (r !== g || g !== b) grey = false;
    if (colors) {
      const key = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
      if (!seen.has(key)) {
        if (colors.length === 256) colors = null;
        else {
          seen.set(key, colors.length);
          colors.push(key);
        }
      }
    }
  }
  return { opaque, grey, colors };
}

function layoutDirect(bitmap: Bitmap, colorType: number, channels: number): Layout {
  const { width, height, data } = bitmap;
  const stride = width * channels;
  const rows = new Uint8Array(stride * height);
  for (let p = 0, o = 0; p < data.length; p += 4) {
    for (let c = 0; c < channels; c++) rows[o++] = data[p + c] as number;
  }
  return { colorType, bitDepth: 8, rows, stride, bpp: channels, extraChunks: [] };
}

function layoutPalette(bitmap: Bitmap, colors: number[]): Layout {
  const { width, height, data } = bitmap;
  const bitDepth = colors.length <= 2 ? 1 : colors.length <= 4 ? 2 : colors.length <= 16 ? 4 : 8;
  const stride = Math.ceil((width * bitDepth) / 8);
  const rows = new Uint8Array(stride * height);
  const indexOf = new Map<number, number>();
  colors.forEach((color, index) => indexOf.set(color, index));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const key =
        (((data[p + 3] as number) << 24) | ((data[p + 2] as number) << 16) | ((data[p + 1] as number) << 8) | (data[p] as number)) >>> 0;
      const index = indexOf.get(key) as number;
      const bit = x * bitDepth;
      const at = y * stride + (bit >> 3);
      rows[at] = (rows[at] as number) | (index << (8 - bitDepth - (bit & 7)));
    }
  }
  const plte = new Uint8Array(colors.length * 3);
  const trns = new Uint8Array(colors.length);
  let lastTransparent = -1;
  colors.forEach((color, index) => {
    plte[index * 3] = color & 0xff;
    plte[index * 3 + 1] = (color >>> 8) & 0xff;
    plte[index * 3 + 2] = (color >>> 16) & 0xff;
    trns[index] = color >>> 24;
    if (trns[index] !== 255) lastTransparent = index;
  });
  const extraChunks: PngChunk[] = [{ type: 'PLTE', data: plte }];
  if (lastTransparent >= 0) extraChunks.push({ type: 'tRNS', data: trns.subarray(0, lastTransparent + 1) });
  return { colorType: COLOR_PALETTE, bitDepth, rows, stride, bpp: 1, extraChunks };
}

function chooseLayout(bitmap: Bitmap, mode: PngColorMode): Layout {
  const info = survey(bitmap);
  let resolved = mode;
  if (mode === 'auto') {
    if (info.opaque && info.grey) resolved = 'grey';
    else if (info.colors) resolved = 'palette';
    else resolved = info.opaque ? 'rgb' : 'rgba';
  }
  switch (resolved) {
    case 'grey':
      if (!info.opaque || !info.grey) throw new PngError('Cannot encode as greyscale: image has colour or transparency');
      return layoutDirect(bitmap, COLOR_GREY, 1);
    case 'rgb':
      if (!info.opaque) throw new PngError('Cannot encode as RGB: image has transparency');
      return layoutDirect(bitmap, COLOR_RGB, 3);
    case 'palette':
      if (!info.colors) throw new PngError('Cannot encode as palette: image has more than 256 colours');
      return layoutPalette(bitmap, info.colors);
    default:
      return layoutDirect(bitmap, COLOR_RGBA, 4);
  }
}

function filterImage(layout: Layout, height: number, mode: PngFilterMode): Uint8Array {
  const { rows, stride, bpp } = layout;
  const out = new Uint8Array((stride + 1) * height);
  const scratch = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const cur = rows.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? rows.subarray((y - 1) * stride, y * stride) : null;
    const outRow = y * (stride + 1);
    let chosen: number;
    if (mode === 'adaptive') {
      chosen = FILTER_NONE;
      let best = Infinity;
      for (let type = FILTER_NONE; type <= FILTER_PAETH; type++) {
        filterRow(type, cur, prev, bpp, scratch, 0);
        const cost = filterCost(scratch, 0, stride);
        if (cost < best) {
          best = cost;
          chosen = type;
        }
      }
    } else {
      chosen = FILTER_IDS[mode];
    }
    out[outRow] = chosen;
    filterRow(chosen, cur, prev, bpp, out, outRow + 1);
  }
  return out;
}

/** Encodes an RGBA bitmap as a PNG file. Output is deterministic for given input and options. */
export function encodePng(bitmap: Bitmap, options: PngEncodeOptions = {}): Uint8Array {
  if (bitmap.data.length !== bitmap.width * bitmap.height * 4) {
    throw new PngError(`Bitmap data length ${bitmap.data.length} does not match ${bitmap.width}x${bitmap.height} RGBA`);
  }
  const layout = chooseLayout(bitmap, options.color ?? 'auto');
  // Sub-byte palette rows gain nothing from filtering, so adaptive mode skips them.
  const filterMode = options.filter ?? (layout.bitDepth < 8 ? 'none' : 'adaptive');
  const filtered = filterImage(layout, bitmap.height, filterMode);

  const ihdr = new Uint8Array(13);
  writeU32(ihdr, 0, bitmap.width);
  writeU32(ihdr, 4, bitmap.height);
  ihdr[8] = layout.bitDepth;
  ihdr[9] = layout.colorType;

  const compressed = deflateSync(filtered, { level: options.level ?? 9 });
  return writeChunks([
    { type: 'IHDR', data: ihdr },
    ...layout.extraChunks,
    { type: 'IDAT', data: new Uint8Array(compressed.buffer, compressed.byteOffset, compressed.length) },
    { type: 'IEND', data: new Uint8Array(0) },
  ]);
}

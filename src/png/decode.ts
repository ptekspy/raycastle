import { inflateSync } from 'node:zlib';
import type { Bitmap } from '../core/bitmap';
import { PngError } from '../core/errors';
import { readChunks, readU32 } from './chunks';
import { unfilterScanlines } from './filters';

export const COLOR_GREY = 0;
export const COLOR_RGB = 2;
export const COLOR_PALETTE = 3;
export const COLOR_GREY_ALPHA = 4;
export const COLOR_RGBA = 6;

export interface PngHeader {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlaced: boolean;
}

const CHANNELS: Record<number, number> = {
  [COLOR_GREY]: 1,
  [COLOR_RGB]: 3,
  [COLOR_PALETTE]: 1,
  [COLOR_GREY_ALPHA]: 2,
  [COLOR_RGBA]: 4,
};

const ALLOWED_DEPTHS: Record<number, readonly number[]> = {
  [COLOR_GREY]: [1, 2, 4, 8],
  [COLOR_RGB]: [8],
  [COLOR_PALETTE]: [1, 2, 4, 8],
  [COLOR_GREY_ALPHA]: [8],
  [COLOR_RGBA]: [8],
};

export function parseHeader(data: Uint8Array): PngHeader {
  if (data.length !== 13) throw new PngError(`IHDR must be 13 bytes, got ${data.length}`);
  const header: PngHeader = {
    width: readU32(data, 0),
    height: readU32(data, 4),
    bitDepth: data[8] as number,
    colorType: data[9] as number,
    interlaced: data[12] === 1,
  };
  if (header.width === 0 || header.height === 0) throw new PngError('Image has zero width or height');
  const depths = ALLOWED_DEPTHS[header.colorType];
  if (!depths) throw new PngError(`Unsupported colour type ${header.colorType}`);
  if (header.bitDepth === 16) {
    throw new PngError('16-bit PNGs are not supported; re-save the image with 8 bits per channel');
  }
  if (!depths.includes(header.bitDepth)) {
    throw new PngError(`Bit depth ${header.bitDepth} is not valid for colour type ${header.colorType}`);
  }
  if (data[10] !== 0 || data[11] !== 0) throw new PngError('Unknown compression or filter method');
  if (header.interlaced) {
    throw new PngError('Interlaced (Adam7) PNGs are not supported; re-save the image without interlacing');
  }
  return header;
}

/** Reads the `index`-th `bitDepth`-wide sample of a packed scanline. */
function packedSample(row: Uint8Array, rowStart: number, index: number, bitDepth: number): number {
  if (bitDepth === 8) return row[rowStart + index] as number;
  const bit = index * bitDepth;
  const byte = row[rowStart + (bit >> 3)] as number;
  const shift = 8 - bitDepth - (bit & 7);
  return (byte >> shift) & ((1 << bitDepth) - 1);
}

/**
 * Decodes a PNG file into an RGBA bitmap.
 *
 * Supports non-interlaced greyscale (1/2/4/8 bit), greyscale with alpha,
 * RGB, RGBA and palette (1/2/4/8 bit, with tRNS transparency) images and all
 * five scanline filters. Every chunk CRC is verified.
 */
export function decodePng(bytes: Uint8Array): Bitmap {
  const chunks = readChunks(bytes);
  const first = chunks[0];
  if (!first || first.type !== 'IHDR') throw new PngError('First chunk must be IHDR');
  const header = parseHeader(first.data);

  let palette: Uint8Array | null = null;
  let transparency: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (const chunk of chunks) {
    if (chunk.type === 'PLTE') {
      if (chunk.data.length % 3 !== 0) throw new PngError('PLTE length is not a multiple of 3');
      palette = chunk.data;
    } else if (chunk.type === 'tRNS') {
      transparency = chunk.data;
    } else if (chunk.type === 'IDAT') {
      idat.push(chunk.data);
    }
  }
  if (idat.length === 0) throw new PngError('PNG has no IDAT chunk');
  if (header.colorType === COLOR_PALETTE && !palette) throw new PngError('Palette image has no PLTE chunk');

  let inflated: Uint8Array;
  try {
    inflated = inflateSync(Buffer.concat(idat));
  } catch (cause) {
    throw new PngError(`Could not decompress image data: ${(cause as Error).message}`);
  }

  const channels = CHANNELS[header.colorType] as number;
  const bitsPerPixel = channels * header.bitDepth;
  const stride = Math.ceil((header.width * bitsPerPixel) / 8);
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const raw = unfilterScanlines(inflated, stride, header.height, bpp);
  return { width: header.width, height: header.height, data: expandToRgba(raw, stride, header, palette, transparency) };
}

function expandToRgba(
  raw: Uint8Array,
  stride: number,
  header: PngHeader,
  palette: Uint8Array | null,
  transparency: Uint8Array | null,
): Uint8Array {
  const { width, height, bitDepth, colorType } = header;
  const out = new Uint8Array(width * height * 4);
  const greyScale = 255 / ((1 << bitDepth) - 1);
  // For greyscale and RGB, tRNS names a single fully transparent colour.
  const keyGrey = colorType === COLOR_GREY && transparency && transparency.length >= 2 ? (transparency[1] as number) : -1;
  const keyRgb =
    colorType === COLOR_RGB && transparency && transparency.length >= 6
      ? [transparency[1] as number, transparency[3] as number, transparency[5] as number]
      : null;

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      switch (colorType) {
        case COLOR_GREY: {
          const sample = packedSample(raw, rowStart, x, bitDepth);
          const grey = Math.round(sample * greyScale);
          out[o] = out[o + 1] = out[o + 2] = grey;
          out[o + 3] = sample === keyGrey ? 0 : 255;
          break;
        }
        case COLOR_GREY_ALPHA: {
          const grey = raw[rowStart + x * 2] as number;
          out[o] = out[o + 1] = out[o + 2] = grey;
          out[o + 3] = raw[rowStart + x * 2 + 1] as number;
          break;
        }
        case COLOR_RGB: {
          const i = rowStart + x * 3;
          out[o] = raw[i] as number;
          out[o + 1] = raw[i + 1] as number;
          out[o + 2] = raw[i + 2] as number;
          const keyed = keyRgb && out[o] === keyRgb[0] && out[o + 1] === keyRgb[1] && out[o + 2] === keyRgb[2];
          out[o + 3] = keyed ? 0 : 255;
          break;
        }
        case COLOR_RGBA: {
          const i = rowStart + x * 4;
          out[o] = raw[i] as number;
          out[o + 1] = raw[i + 1] as number;
          out[o + 2] = raw[i + 2] as number;
          out[o + 3] = raw[i + 3] as number;
          break;
        }
        default: {
          const index = packedSample(raw, rowStart, x, bitDepth);
          const pal = palette as Uint8Array;
          if (index * 3 + 2 >= pal.length) {
            throw new PngError(`Palette index ${index} at (${x}, ${y}) is outside the ${pal.length / 3}-entry palette`);
          }
          out[o] = pal[index * 3] as number;
          out[o + 1] = pal[index * 3 + 1] as number;
          out[o + 2] = pal[index * 3 + 2] as number;
          out[o + 3] = transparency && index < transparency.length ? (transparency[index] as number) : 255;
        }
      }
    }
  }
  return out;
}

/** Reads just the IHDR of a PNG without decompressing the pixels. */
export function readPngHeader(bytes: Uint8Array): PngHeader {
  const chunks = readChunks(bytes);
  const first = chunks[0];
  if (!first || first.type !== 'IHDR') throw new PngError('First chunk must be IHDR');
  return parseHeader(first.data);
}

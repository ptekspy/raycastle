import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Bitmap } from '../core/bitmap';
import { PngError } from '../core/errors';
import { decodePng } from './decode';
import { encodePng, type PngEncodeOptions } from './encode';

/** Reads and decodes a PNG from disk, prefixing any decode error with the path. */
export function readPngFile(path: string): Bitmap {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(path);
  } catch (cause) {
    throw new PngError(`Could not read ${path}: ${(cause as Error).message}`);
  }
  try {
    return decodePng(bytes);
  } catch (cause) {
    if (cause instanceof PngError) throw new PngError(`${path}: ${cause.message}`);
    throw cause;
  }
}

/** Encodes and writes a PNG, creating parent directories as needed. */
export function writePngFile(path: string, bitmap: Bitmap, options?: PngEncodeOptions): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(bitmap, options));
}

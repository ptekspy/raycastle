import type { Bitmap } from '../core/bitmap';
import { mod } from '../core/math';

/**
 * Terrain elevation samples. One sample per world unit: sample (i, j) is the
 * ground for the world square [i, i+1) x [j, j+1). The field repeats in both
 * directions, so any world coordinate is valid.
 */
export interface Heightfield {
  width: number;
  height: number;
  /** Raw 0-255 samples, row-major. */
  samples: Uint8Array;
  /** World altitude of a sample is `sample * heightScale`. */
  heightScale: number;
}

/** Builds a heightfield from a greyscale image (the red channel is read). */
export function heightfieldFromBitmap(image: Bitmap, heightScale: number): Heightfield {
  const samples = new Uint8Array(image.width * image.height);
  for (let i = 0; i < samples.length; i++) samples[i] = image.data[i * 4] as number;
  return { width: image.width, height: image.height, samples, heightScale };
}

/** World altitude of the ground under (x, y), nearest sample, wrapping at the edges. */
export function groundHeight(field: Heightfield, x: number, y: number): number {
  const i = mod(Math.floor(x), field.width);
  const j = mod(Math.floor(y), field.height);
  return (field.samples[j * field.width + i] as number) * field.heightScale;
}

/** Bilinearly interpolated altitude, for smooth camera following. */
export function groundHeightSmooth(field: Heightfield, x: number, y: number): number {
  const fx = x - 0.5;
  const fy = y - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const h00 = groundHeight(field, x0 + 0.5, y0 + 0.5);
  const h10 = groundHeight(field, x0 + 1.5, y0 + 0.5);
  const h01 = groundHeight(field, x0 + 0.5, y0 + 1.5);
  const h11 = groundHeight(field, x0 + 1.5, y0 + 1.5);
  return (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
}

/** Highest altitude anywhere in the field. */
export function maxGroundHeight(field: Heightfield): number {
  let max = 0;
  for (let i = 0; i < field.samples.length; i++) max = Math.max(max, field.samples[i] as number);
  return max * field.heightScale;
}

import { type Bitmap, bitmapFromFunction } from '../core/bitmap';
import { type Packed, pack } from '../core/color';
import { clamp, mod } from '../core/math';
import { Prng } from '../core/prng';
import { FractalNoise } from './noise';

export const TERRAIN_SIZE = 256;

/** Height sample (0-255) below which the terrain is flattened into water. */
export const SEA_LEVEL = 70;

/**
 * A tiling island-and-valley heightmap: fractal noise, sharpened so peaks
 * stand out, with everything under sea level flattened into lakes. The red,
 * green and blue channels all carry the height.
 */
export function terrainHeightmap(seed: string, size = TERRAIN_SIZE): Bitmap {
  const noise = new FractalNoise(new Prng(seed), 3, 6, 0.5);
  return bitmapFromFunction(size, size, (x, y) => {
    const n = noise.sample(x / size, y / size);
    // Stretch the middle of the range, then square to widen valleys.
    const stretched = clamp((n - 0.25) / 0.5, 0, 1);
    const shaped = stretched * stretched * 255;
    const h = Math.max(SEA_LEVEL, Math.round(shaped * 0.75 + 255 * 0.2));
    return pack(h, h, h);
  });
}

interface Band {
  /** Band applies to heights below this sample value. */
  below: number;
  color: [number, number, number];
}

const BANDS: readonly Band[] = [
  { below: SEA_LEVEL + 1, color: [45, 95, 160] },
  { below: 80, color: [205, 190, 130] },
  { below: 110, color: [95, 150, 70] },
  { below: 145, color: [60, 115, 55] },
  { below: 185, color: [120, 105, 90] },
  { below: 215, color: [150, 145, 140] },
  { below: 256, color: [240, 240, 245] },
];

const SHADE_LEVELS = [0.62, 0.8, 1, 1.12, 1.22];

/**
 * Colours a heightmap by altitude band and bakes in directional lighting:
 * slopes facing the north-west light are brightened, those facing away are
 * darkened. Shading is quantised to a few levels so the image stays within
 * a small palette.
 */
export function terrainColormap(heightmap: Bitmap): Bitmap {
  const { width, height, data } = heightmap;
  const heightAt = (x: number, y: number): number => data[(mod(y, height) * width + mod(x, width)) * 4] as number;
  return bitmapFromFunction(width, height, (x, y): Packed => {
    const h = heightAt(x, y);
    const band = BANDS.find((b) => h < b.below) as Band;
    const slope = heightAt(x + 1, y + 1) - heightAt(x - 1, y - 1);
    const level = h <= SEA_LEVEL ? 2 : clamp(Math.round(slope / 4) + 2, 0, SHADE_LEVELS.length - 1);
    const light = SHADE_LEVELS[level] as number;
    return pack(
      clamp(Math.round(band.color[0] * light), 0, 255),
      clamp(Math.round(band.color[1] * light), 0, 255),
      clamp(Math.round(band.color[2] * light), 0, 255),
    );
  });
}

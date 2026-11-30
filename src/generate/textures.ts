import { type Bitmap, bitmapFromFunction } from '../core/bitmap';
import { type Packed, pack } from '../core/color';
import { clamp } from '../core/math';
import { Prng } from '../core/prng';
import { FractalNoise } from './noise';

export const TEXTURE_SIZE = 64;

/** Scales an RGB triple by `light` and packs it, clamping each channel. */
function lit(r: number, g: number, b: number, light: number): Packed {
  return pack(
    clamp(Math.round(r * light), 0, 255),
    clamp(Math.round(g * light), 0, 255),
    clamp(Math.round(b * light), 0, 255),
  );
}

/** Running-bond brickwork with mortar lines and per-brick colour variation. */
export function brickTexture(seed: string): Bitmap {
  const prng = new Prng(seed);
  const grain = new FractalNoise(prng.fork('grain'), 8, 3);
  const brickW = 16;
  const brickH = 8;
  const tones = new Map<number, number>();
  return bitmapFromFunction(TEXTURE_SIZE, TEXTURE_SIZE, (x, y) => {
    const row = Math.floor(y / brickH);
    const shifted = (x + (row % 2 === 0 ? 0 : brickW / 2)) % TEXTURE_SIZE;
    const column = Math.floor(shifted / brickW);
    const mortar = shifted % brickW === 0 || y % brickH === 0;
    const noise = grain.sample(x / TEXTURE_SIZE, y / TEXTURE_SIZE);
    if (mortar) return lit(150, 145, 135, 0.8 + noise * 0.3);
    const key = row * 16 + column;
    let tone = tones.get(key);
    if (tone === undefined) {
      tone = prng.fork(`brick-${key}`).range(0.8, 1.1);
      tones.set(key, tone);
    }
    return lit(165, 70, 50, tone * (0.85 + noise * 0.3));
  });
}

/** Irregular stone blocks: a coarse grid with jittered joints and mottling. */
export function stoneTexture(seed: string): Bitmap {
  const prng = new Prng(seed);
  const mottle = new FractalNoise(prng.fork('mottle'), 4, 4);
  const block = 16;
  const offsets: number[] = [];
  for (let row = 0; row < TEXTURE_SIZE / block; row++) offsets.push(prng.int(0, block - 1));
  return bitmapFromFunction(TEXTURE_SIZE, TEXTURE_SIZE, (x, y) => {
    const row = Math.floor(y / block);
    const shifted = (x + (offsets[row] as number)) % TEXTURE_SIZE;
    const joint = shifted % block === 0 || y % block === 0;
    const noise = mottle.sample(x / TEXTURE_SIZE, y / TEXTURE_SIZE);
    const blockTone = 0.85 + (((row * 7 + Math.floor(shifted / block) * 13) % 5) / 5) * 0.25;
    const light = joint ? 0.55 : blockTone * (0.7 + noise * 0.5);
    return lit(140, 142, 150, light);
  });
}

/** Vertical wooden planks with stretched grain and dark seams. */
export function woodTexture(seed: string): Bitmap {
  const prng = new Prng(seed);
  const grain = new FractalNoise(prng.fork('grain'), 4, 4);
  const plank = 16;
  return bitmapFromFunction(TEXTURE_SIZE, TEXTURE_SIZE, (x, y) => {
    const index = Math.floor(x / plank);
    const seam = x % plank === 0;
    // Stretch the noise along y so it reads as grain running down the plank.
    const noise = grain.sample((x * 4) / TEXTURE_SIZE + index * 0.37, y / (TEXTURE_SIZE * 4));
    const tone = 0.85 + (index % 3) * 0.08;
    return lit(150, 105, 60, seam ? 0.5 : tone * (0.7 + noise * 0.5));
  });
}

/** A riveted metal door: frame, two recessed panels and a handle on the right. */
export function doorTexture(seed: string): Bitmap {
  const prng = new Prng(seed);
  const scuff = new FractalNoise(prng.fork('scuff'), 8, 3);
  return bitmapFromFunction(TEXTURE_SIZE, TEXTURE_SIZE, (x, y) => {
    const noise = scuff.sample(x / TEXTURE_SIZE, y / TEXTURE_SIZE);
    const edge = Math.min(x, y, TEXTURE_SIZE - 1 - x, TEXTURE_SIZE - 1 - y);
    const handle = x >= 52 && x <= 56 && y >= 28 && y <= 36;
    if (handle) return lit(215, 190, 90, 0.9 + noise * 0.2);
    if (edge < 3) return lit(70, 75, 85, 0.9 + noise * 0.2);
    const rivet = (x % 12 === 6 && (y === 5 || y === TEXTURE_SIZE - 6)) || (y % 12 === 6 && (x === 5 || x === TEXTURE_SIZE - 6));
    if (rivet) return lit(190, 195, 205, 1);
    const inPanel = x >= 10 && x <= 53 && ((y >= 10 && y <= 28) || (y >= 35 && y <= 53));
    return lit(95, 110, 130, (inPanel ? 0.8 : 1) * (0.85 + noise * 0.3));
  });
}

/** Square floor tiles in two alternating tones with thin grout lines. */
export function floorTexture(seed: string): Bitmap {
  const prng = new Prng(seed);
  const wear = new FractalNoise(prng.fork('wear'), 8, 3);
  const tile = TEXTURE_SIZE / 2;
  return bitmapFromFunction(TEXTURE_SIZE, TEXTURE_SIZE, (x, y) => {
    const noise = wear.sample(x / TEXTURE_SIZE, y / TEXTURE_SIZE);
    if (x % tile === 0 || y % tile === 0) return lit(40, 40, 44, 1);
    const dark = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0;
    return dark ? lit(90, 84, 78, 0.8 + noise * 0.4) : lit(150, 140, 125, 0.8 + noise * 0.4);
  });
}

/** Coffered ceiling panels: dark beams around lighter recessed squares. */
export function ceilingTexture(seed: string): Bitmap {
  const prng = new Prng(seed);
  const stain = new FractalNoise(prng.fork('stain'), 4, 3);
  const panel = TEXTURE_SIZE / 2;
  return bitmapFromFunction(TEXTURE_SIZE, TEXTURE_SIZE, (x, y) => {
    const noise = stain.sample(x / TEXTURE_SIZE, y / TEXTURE_SIZE);
    const px = x % panel;
    const py = y % panel;
    const beam = px < 3 || py < 3 || px >= panel - 3 || py >= panel - 3;
    return beam ? lit(60, 45, 35, 0.9 + noise * 0.2) : lit(110, 100, 120, 0.75 + noise * 0.4);
  });
}

/** Sprite: a banded wooden barrel on a transparent background. */
export function barrelSprite(seed: string): Bitmap {
  const prng = new Prng(seed);
  const grain = new FractalNoise(prng.fork('grain'), 8, 3);
  const size = TEXTURE_SIZE;
  return bitmapFromFunction(size, size, (x, y) => {
    const v = (y + 0.5) / size;
    // The barrel bulges in the middle: half-width follows a shallow arc.
    const halfWidth = size * (0.3 + 0.12 * Math.sin(Math.PI * v));
    const dx = x + 0.5 - size / 2;
    if (Math.abs(dx) > halfWidth || y < 4) return 0;
    const curve = Math.sqrt(1 - (dx / halfWidth) ** 2);
    const band = (y >= 10 && y < 14) || (y >= 30 && y < 34) || (y >= 52 && y < 56);
    const noise = grain.sample(x / size, y / size);
    if (band) return lit(90, 95, 105, 0.5 + curve * 0.6);
    const stave = Math.floor(x / 6) % 2 === 0 ? 1 : 0.9;
    return lit(160, 105, 55, stave * (0.45 + curve * 0.55) * (0.85 + noise * 0.3));
  });
}

/** Sprite: a tall stone pillar with a capital and a base. */
export function pillarSprite(seed: string): Bitmap {
  const prng = new Prng(seed);
  const mottle = new FractalNoise(prng.fork('mottle'), 8, 3);
  const width = TEXTURE_SIZE / 2;
  const height = TEXTURE_SIZE;
  return bitmapFromFunction(width, height, (x, y) => {
    const flare = y < 6 || y >= height - 6;
    const halfWidth = flare ? width * 0.47 : width * 0.3;
    const dx = x + 0.5 - width / 2;
    if (Math.abs(dx) > halfWidth) return 0;
    const curve = Math.sqrt(1 - (dx / halfWidth) ** 2);
    const flute = flare ? 1 : 0.9 + 0.1 * Math.cos(dx * 1.6);
    const noise = mottle.sample(x / width, y / height);
    return lit(200, 196, 185, flute * (0.4 + curve * 0.6) * (0.85 + noise * 0.3));
  });
}

/** Sprite: a hanging lamp, meant to be anchored to the ceiling. */
export function lampSprite(seed: string): Bitmap {
  const prng = new Prng(seed);
  const flicker = new FractalNoise(prng.fork('flicker'), 4, 2);
  const size = TEXTURE_SIZE / 2;
  return bitmapFromFunction(size, size, (x, y) => {
    const dx = x + 0.5 - size / 2;
    if (y < 12) return Math.abs(dx) < 1 ? lit(60, 60, 65, 1) : 0;
    const dy = y + 0.5 - 22;
    const r = Math.hypot(dx, dy);
    if (r > 10) return 0;
    if (r > 8) return lit(80, 70, 50, 1);
    const glow = 1 - r / 10;
    return lit(255, 215, 120, 0.7 + glow * 0.3 + flicker.sample(x / size, y / size) * 0.1);
  });
}

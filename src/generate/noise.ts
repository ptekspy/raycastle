import { lerp, mod, smoothstep } from '../core/math';
import type { Prng } from '../core/prng';

/**
 * Seamlessly tiling value noise: random values on a `period` x `period`
 * lattice, smoothly interpolated. Sampling at x and x + period gives the same
 * value, so textures and terrain built from it wrap without a seam.
 */
export class TilingNoise {
  private readonly lattice: Float32Array;

  constructor(
    prng: Prng,
    readonly period: number,
  ) {
    this.lattice = new Float32Array(period * period);
    for (let i = 0; i < this.lattice.length; i++) this.lattice[i] = prng.next();
  }

  private at(ix: number, iy: number): number {
    return this.lattice[mod(iy, this.period) * this.period + mod(ix, this.period)] as number;
  }

  /** Noise value in [0, 1] at lattice-space coordinates. */
  sample(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const tx = smoothstep(x - ix);
    const ty = smoothstep(y - iy);
    const top = lerp(this.at(ix, iy), this.at(ix + 1, iy), tx);
    const bottom = lerp(this.at(ix, iy + 1), this.at(ix + 1, iy + 1), tx);
    return lerp(top, bottom, ty);
  }
}

/**
 * Fractal noise: `octaves` layers of tiling value noise, each at double the
 * frequency and `gain` times the amplitude of the last. The result tiles
 * over the unit square and is normalised to [0, 1].
 */
export class FractalNoise {
  private readonly layers: TilingNoise[] = [];

  constructor(
    prng: Prng,
    basePeriod: number,
    octaves: number,
    private readonly gain = 0.5,
  ) {
    for (let i = 0; i < octaves; i++) {
      this.layers.push(new TilingNoise(prng.fork(`octave-${i}`), basePeriod << i));
    }
  }

  /** Samples at (u, v) where the pattern repeats every 1.0 in both directions. */
  sample(u: number, v: number): number {
    let amplitude = 1;
    let total = 0;
    let norm = 0;
    for (const layer of this.layers) {
      total += amplitude * layer.sample(u * layer.period, v * layer.period);
      norm += amplitude;
      amplitude *= this.gain;
    }
    return total / norm;
  }
}

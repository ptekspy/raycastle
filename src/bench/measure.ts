import { Framebuffer } from '../core/framebuffer';
import type { FeatureFlags } from '../render/features';
import { Renderer } from '../render/renderer';
import type { Scene } from '../scene/types';
import { SceneRunner } from '../world/simulation';

export interface BenchOptions {
  width: number;
  height: number;
  /** Timed frames. */
  frames: number;
  /** Untimed frames rendered first so the JIT settles. Default 20. */
  warmup?: number;
  features?: Partial<FeatureFlags>;
  /** Clock in milliseconds; injectable for tests. Defaults to `performance.now`. */
  now?: () => number;
}

export interface BenchResult {
  frames: number;
  width: number;
  height: number;
  totalMs: number;
  /** Frames per second over the timed frames. */
  fps: number;
  minMs: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
}

/** The value at fraction `q` (0-1) of an ascending-sorted list, nearest rank. */
export function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[index] as number;
}

/**
 * Times single-threaded rendering of a scene. Frames sweep the scene's
 * camera path once from start to end so the measurement covers varied views; only the `render` call is timed, not the simulation.
 */
export function measureRender(scene: Scene, options: BenchOptions): BenchResult {
  const now = options.now ?? (() => performance.now());
  const warmup = options.warmup ?? 20;
  const renderer = new Renderer({ features: options.features });
  const target = new Framebuffer(options.width, options.height);
  const runner = new SceneRunner(scene, renderer.features);
  const stepSeconds = runner.duration > 0 ? runner.duration / Math.max(1, options.frames) : 0;

  for (let i = 0; i < warmup; i++) renderer.render(target, scene, runner.camera);

  const samples: number[] = [];
  let totalMs = 0;
  for (let i = 0; i < options.frames; i++) {
    if (stepSeconds > 0) runner.advanceTo(i * stepSeconds);
    const start = now();
    renderer.render(target, scene, runner.camera);
    const elapsed = now() - start;
    samples.push(elapsed);
    totalMs += elapsed;
  }
  samples.sort((a, b) => a - b);
  return {
    frames: options.frames,
    width: options.width,
    height: options.height,
    totalMs,
    fps: totalMs > 0 ? (options.frames * 1000) / totalMs : Infinity,
    minMs: samples[0] ?? 0,
    medianMs: quantile(samples, 0.5),
    p95Ms: quantile(samples, 0.95),
    maxMs: samples[samples.length - 1] ?? 0,
  };
}

export function formatBenchResult(label: string, result: BenchResult): string {
  const ms = (value: number): string => value.toFixed(3);
  return [
    `${label}: ${result.frames} frames at ${result.width}x${result.height}`,
    `  ${result.fps.toFixed(1)} frames per second on one core`,
    `  frame time ms: min ${ms(result.minMs)}  median ${ms(result.medianMs)}  p95 ${ms(result.p95Ms)}  max ${ms(result.maxMs)}`,
  ].join('\n');
}

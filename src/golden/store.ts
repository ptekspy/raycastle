import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Bitmap } from '../core/bitmap';
import type { FeatureFlags } from '../render/features';
import { renderSequence } from '../output/sequence';
import { readPngFile, writePngFile } from '../png/file';
import type { Scene } from '../scene/types';
import { type DiffOptions, type DiffResult, diffBitmaps, renderDiffImage } from './diff';

/** The fixed shape of a golden recording, so goldens are comparable across machines. */
export interface GoldenSpec {
  width: number;
  height: number;
  /** Frames sampled evenly across the scene's camera path, both ends included. */
  frames: number;
}

export const GOLDEN_SPEC: Readonly<GoldenSpec> = { width: 160, height: 100, frames: 6 };

/** Default per-channel tolerance when comparing against goldens. */
export const GOLDEN_TOLERANCE = 2;

export function goldenFrameName(index: number): string {
  return `frame-${String(index).padStart(3, '0')}.png`;
}

export function goldenDir(root: string, sceneId: string): string {
  return join(root, sceneId);
}

/**
 * Renders the frames a golden recording consists of. A scene without a
 * camera path yields a single frame from its start pose.
 */
export function renderGoldenFrames(
  scene: Scene,
  spec: GoldenSpec = GOLDEN_SPEC,
  features?: Partial<FeatureFlags>,
): Bitmap[] {
  const duration = scene.path ? (scene.path.keyframes[scene.path.keyframes.length - 1]?.t ?? 0) : 0;
  const frames = duration > 0 ? spec.frames : 1;
  const fps = frames > 1 ? (frames - 1) / duration : 1;
  const out: Bitmap[] = [];
  for (const frame of renderSequence(scene, { width: spec.width, height: spec.height, fps, frames, features })) {
    out.push(frame.framebuffer.toBitmap());
  }
  return out;
}

/** Lists the golden frame files recorded for a scene, in frame order. */
export function listGoldenFrames(root: string, sceneId: string): string[] {
  const dir = goldenDir(root, sceneId);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^frame-\d{3}\.png$/.test(name))
    .sort();
}

/** Replaces a scene's golden frames on disk with `frames`. Returns the files written. */
export function recordGoldens(root: string, sceneId: string, frames: readonly Bitmap[]): string[] {
  const dir = goldenDir(root, sceneId);
  for (const stale of listGoldenFrames(root, sceneId)) rmSync(join(dir, stale));
  mkdirSync(dir, { recursive: true });
  return frames.map((frame, index) => {
    const path = join(dir, goldenFrameName(index));
    writePngFile(path, frame);
    return path;
  });
}

export interface GoldenFrameReport {
  index: number;
  status: 'match' | 'mismatch' | 'missing' | 'unexpected';
  diff: DiffResult | null;
  /** Where a diff image was written, when one was requested and needed. */
  diffImage: string | null;
}

export interface GoldenReport {
  sceneId: string;
  ok: boolean;
  frames: GoldenFrameReport[];
}

export interface CompareOptions extends DiffOptions {
  /** Directory to write `<scene>-frame-NNN-diff.png` (and the actual frame) into for mismatches. */
  diffDir?: string;
}

/**
 * Compares freshly rendered frames with a scene's goldens on disk.
 *
 * Each rendered frame is `match`, `mismatch`, or `missing` (no golden file).
 * Golden files beyond the rendered frame count are reported as `unexpected`.
 * A scene with no goldens at all is not ok.
 */
export function compareGoldens(
  root: string,
  sceneId: string,
  frames: readonly Bitmap[],
  options: CompareOptions = {},
): GoldenReport {
  const dir = goldenDir(root, sceneId);
  const recorded = listGoldenFrames(root, sceneId);
  const reports: GoldenFrameReport[] = [];
  frames.forEach((frame, index) => {
    const name = goldenFrameName(index);
    if (!recorded.includes(name)) {
      reports.push({ index, status: 'missing', diff: null, diffImage: null });
      return;
    }
    const expected = readPngFile(join(dir, name));
    const diff = diffBitmaps(frame, expected, options);
    let diffImage: string | null = null;
    if (!diff.match && options.diffDir) {
      const stem = join(options.diffDir, `${sceneId}-${name.replace('.png', '')}`);
      writePngFile(`${stem}-actual.png`, frame);
      if (!diff.sizeMismatch) {
        diffImage = `${stem}-diff.png`;
        writePngFile(diffImage, renderDiffImage(frame, expected, options.tolerance ?? 0));
      }
    }
    reports.push({ index, status: diff.match ? 'match' : 'mismatch', diff, diffImage });
  });
  for (let index = frames.length; index < recorded.length; index++) {
    reports.push({ index, status: 'unexpected', diff: null, diffImage: null });
  }
  return { sceneId, ok: reports.length > 0 && reports.every((r) => r.status === 'match'), frames: reports };
}

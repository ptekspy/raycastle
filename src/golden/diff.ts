import { type Bitmap, createBitmap } from '../core/bitmap';

export interface DiffOptions {
  /** Largest per-channel difference (0-255) that still counts as equal. Default 0. */
  tolerance?: number;
  /** How many differing pixels are allowed before the images count as different. Default 0. */
  maxDifferentPixels?: number;
}

export interface DiffResult {
  /** True when the images are the same size and within the allowed differences. */
  match: boolean;
  sizeMismatch: boolean;
  /** Pixels whose worst channel differs by more than the tolerance. */
  differentPixels: number;
  totalPixels: number;
  /** Largest single-channel difference found anywhere. */
  maxDelta: number;
  /** Mean of each pixel's worst channel difference. */
  meanDelta: number;
  /** Location of the first differing pixel in row-major order, if any. */
  firstDifference: { x: number; y: number } | null;
}

function pixelDelta(a: Bitmap, b: Bitmap, i: number): number {
  let worst = 0;
  for (let c = 0; c < 4; c++) {
    const d = Math.abs((a.data[i + c] as number) - (b.data[i + c] as number));
    if (d > worst) worst = d;
  }
  return worst;
}

/** Compares two images pixel by pixel across all four channels. */
export function diffBitmaps(actual: Bitmap, expected: Bitmap, options: DiffOptions = {}): DiffResult {
  const tolerance = options.tolerance ?? 0;
  const allowed = options.maxDifferentPixels ?? 0;
  if (actual.width !== expected.width || actual.height !== expected.height) {
    return {
      match: false,
      sizeMismatch: true,
      differentPixels: 0,
      totalPixels: actual.width * actual.height,
      maxDelta: 0,
      meanDelta: 0,
      firstDifference: null,
    };
  }
  const totalPixels = actual.width * actual.height;
  let differentPixels = 0;
  let maxDelta = 0;
  let sum = 0;
  let firstDifference: DiffResult['firstDifference'] = null;
  for (let p = 0; p < totalPixels; p++) {
    const delta = pixelDelta(actual, expected, p * 4);
    sum += delta;
    if (delta > maxDelta) maxDelta = delta;
    if (delta > tolerance) {
      differentPixels++;
      if (!firstDifference) firstDifference = { x: p % actual.width, y: Math.floor(p / actual.width) };
    }
  }
  return {
    match: differentPixels <= allowed,
    sizeMismatch: false,
    differentPixels,
    totalPixels,
    maxDelta,
    meanDelta: sum / totalPixels,
    firstDifference,
  };
}

/**
 * Builds a picture of where two same-sized images differ: matching pixels
 * are shown as a dimmed greyscale of the expected image, differing pixels in
 * red whose brightness grows with the size of the difference.
 */
export function renderDiffImage(actual: Bitmap, expected: Bitmap, tolerance = 0): Bitmap {
  if (actual.width !== expected.width || actual.height !== expected.height) {
    throw new RangeError(
      `Cannot diff images of different sizes (${actual.width}x${actual.height} vs ${expected.width}x${expected.height})`,
    );
  }
  const out = createBitmap(actual.width, actual.height);
  for (let i = 0; i < out.data.length; i += 4) {
    const delta = pixelDelta(actual, expected, i);
    if (delta > tolerance) {
      out.data[i] = 128 + Math.min(127, delta);
      out.data[i + 1] = 0;
      out.data[i + 2] = 0;
    } else {
      const grey =
        (0.299 * (expected.data[i] as number) + 0.587 * (expected.data[i + 1] as number) + 0.114 * (expected.data[i + 2] as number)) / 3;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = Math.round(grey);
    }
    out.data[i + 3] = 255;
  }
  return out;
}

/** One-line human summary of a diff, for CLI output and assertion messages. */
export function describeDiff(result: DiffResult): string {
  if (result.sizeMismatch) return 'image sizes differ';
  if (result.differentPixels === 0) return 'identical within tolerance';
  const percent = ((100 * result.differentPixels) / result.totalPixels).toFixed(2);
  const first = result.firstDifference;
  return (
    `${result.differentPixels} of ${result.totalPixels} pixels differ (${percent}%), ` +
    `max channel delta ${result.maxDelta}` +
    (first ? `, first at (${first.x}, ${first.y})` : '')
  );
}

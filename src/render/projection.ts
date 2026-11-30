import type { Camera } from '../camera/camera';

/** Focal length in pixels: the distance to the projection plane. */
export function focalLength(screenWidth: number, fov: number): number {
  return screenWidth / 2 / Math.tan(fov / 2);
}

/**
 * Horizontal position of a screen column on the camera plane, from -1 (left
 * edge) to +1 (right edge), measured at the column's pixel centre.
 */
export function columnOffset(column: number, screenWidth: number): number {
  return (2 * (column + 0.5)) / screenWidth - 1;
}

/** Precomputed view vectors for one frame. */
export interface ViewBasis {
  /** Unit view direction. */
  dirX: number;
  dirY: number;
  /**
   * Camera plane: the viewer's right vector scaled by tan(fov / 2). The ray
   * through a column is `dir + plane * columnOffset(column)`; a hit at ray
   * parameter t along it is at perpendicular depth t.
   */
  planeX: number;
  planeY: number;
  focal: number;
}

export function viewBasis(camera: Camera, screenWidth: number): ViewBasis {
  const dirX = Math.cos(camera.angle);
  const dirY = Math.sin(camera.angle);
  const half = Math.tan(camera.fov / 2);
  return { dirX, dirY, planeX: -dirY * half, planeY: dirX * half, focal: focalLength(screenWidth, camera.fov) };
}

export interface ScreenPoint {
  /** Fractional screen column of the point. */
  x: number;
  /** Perpendicular distance in front of the camera; not visible when <= 0. */
  depth: number;
}

/** Projects a world position onto the screen's horizontal axis. */
export function projectPoint(camera: Camera, screenWidth: number, wx: number, wy: number): ScreenPoint {
  const dx = wx - camera.x;
  const dy = wy - camera.y;
  const cos = Math.cos(camera.angle);
  const sin = Math.sin(camera.angle);
  const depth = dx * cos + dy * sin;
  const lateral = -dx * sin + dy * cos;
  return { x: screenWidth / 2 + (focalLength(screenWidth, camera.fov) * lateral) / depth, depth };
}

/**
 * Screen rows covered by something spanning world heights `low`..`high`
 * (0 = floor, 1 = ceiling) at perpendicular distance `depth`, for an eye at
 * height 0.5 and the horizon at mid-screen. Fractional and unclipped.
 */
export function verticalSpan(
  depth: number,
  focal: number,
  screenHeight: number,
  low = 0,
  high = 1,
): { top: number; bottom: number } {
  const horizon = screenHeight / 2;
  return { top: horizon - ((high - 0.5) * focal) / depth, bottom: horizon + ((0.5 - low) * focal) / depth };
}

/** First row whose pixel centre is at or below fractional row `edge`. */
export function firstRow(edge: number): number {
  return Math.ceil(edge - 0.5);
}

/** The horizon row for a terrain camera. */
export function horizonRow(camera: Camera, screenHeight: number): number {
  return screenHeight / 2 + camera.pitch * screenHeight;
}

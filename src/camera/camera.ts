import { degToRad } from '../core/math';

/**
 * The viewpoint for one frame.
 *
 * World conventions (shared by every renderer):
 * - `angle` is in radians, 0 looks along +x (east) and grows clockwise when
 *   the map is viewed with +y pointing down, so PI/2 looks along +y (south).
 * - The view direction is `d = (cos angle, sin angle)` and the viewer's right
 *   is `r = (-sin angle, cos angle)`.
 * - `fov` is the full horizontal field of view in radians. The focal length
 *   in pixels is `(width / 2) / tan(fov / 2)`; the same value scales vertical
 *   projection, so pixels are square.
 *
 * Grid scenes fix the eye at half wall height and ignore `height` and
 * `pitch`. Terrain scenes use both: `height` is the eye's world altitude and
 * `pitch` moves the horizon row to `screenHeight / 2 + pitch * screenHeight`
 * (positive pitch looks up, sliding the landscape down the screen).
 */
export interface Camera {
  x: number;
  y: number;
  angle: number;
  fov: number;
  height: number;
  pitch: number;
}

/** Position and orientation without the lens. */
export type CameraPose = Omit<Camera, 'fov'>;

export const DEFAULT_FOV = degToRad(66);

export function createCamera(init: Partial<Camera> = {}): Camera {
  return {
    x: init.x ?? 0,
    y: init.y ?? 0,
    angle: init.angle ?? 0,
    fov: init.fov ?? DEFAULT_FOV,
    height: init.height ?? 0.5,
    pitch: init.pitch ?? 0,
  };
}

/** Copies a pose onto an existing camera, leaving its field of view alone. */
export function applyPose(camera: Camera, pose: CameraPose): void {
  camera.x = pose.x;
  camera.y = pose.y;
  camera.angle = pose.angle;
  camera.height = pose.height;
  camera.pitch = pose.pitch;
}

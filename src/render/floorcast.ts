import type { Camera } from '../camera/camera';
import { NotImplementedError } from '../core/errors';
import type { Framebuffer } from '../core/framebuffer';
import type { GridScene } from '../scene/types';

/**
 * Fills the frame with a perspective-correct floor and ceiling. NOT IMPLEMENTED.
 *
 * Runs before walls are drawn, so it may fill every pixel; walls overdraw it.
 *
 * Contract:
 * - The floor is the plane at height 0, the ceiling the plane at height 1,
 *   the eye is at height 0.5 and the horizon is the row `height / 2`.
 * - With `focal = (width / 2) / tan(fov / 2)`, a pixel centre at row
 *   `r + 0.5` that is `p = |r + 0.5 - height / 2|` rows from the horizon
 *   shows a point at perpendicular depth `0.5 * focal / p`. Rows below the
 *   horizon show the floor, rows above it the ceiling.
 * - The world point seen at column c is
 *   `camera position + depth * (dir + plane * columnOffset(c))`, with `dir`
 *   and `plane` as in `viewBasis`.
 * - Each surface is drawn from its `SurfaceStyle`: its texture, mapped as
 *   documented there (repeating every `textureScale` world units, origin at
 *   the world origin, nearest-neighbour), or its flat `color` when it has no
 *   texture.
 * - Fog from `scene.lighting.fog` applies by the depth above; side shading
 *   does not apply.
 */
export function castFloorAndCeiling(target: Framebuffer, scene: GridScene, camera: Camera): void {
  void [target, scene, camera];
  throw new NotImplementedError('floorCeiling', 'floor and ceiling casting');
}

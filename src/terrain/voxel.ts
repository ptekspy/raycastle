import type { Camera } from '../camera/camera';
import { NotImplementedError } from '../core/errors';
import type { Framebuffer } from '../core/framebuffer';
import type { TerrainScene } from '../scene/types';

/**
 * Renders a heightmap landscape with the voxel-space technique. NOT IMPLEMENTED.
 *
 * The classic algorithm: for each screen column, march away from the camera
 * in steps of depth, look up the terrain height and colour under the ray,
 * project the height to a screen row, and draw a vertical run from that row
 * down to the highest row already drawn in the column (front-to-back with a
 * per-column "y-buffer"). Whatever is left above is sky.
 *
 * Contract:
 * - Fill every pixel of `target`: `scene.sky` where no terrain is visible.
 * - View vectors are as in `viewBasis`: the sample under column c at
 *   perpendicular depth z is at world position
 *   `camera + z * (dir + plane * columnOffset(c))`. Depth is perpendicular
 *   to the camera plane, so on flat ground every column shows the same
 *   depth on the same row.
 * - Heights and colours use nearest sampling and wrap around the map edges:
 *   `groundHeight(scene.heightfield, x, y)` and the `colormap` texel at the
 *   same wrapped integer coordinates.
 * - With `focal = (width / 2) / tan(fov / 2)` and the horizon at row
 *   `H = height / 2 + camera.pitch * height`, terrain of altitude `a` at
 *   depth `z` projects to row `H + (camera.height - a) * focal / z`.
 * - Terrain is drawn for depths from just in front of the camera out to
 *   `scene.drawDistance` and no further.
 * - Accuracy: the depth step may grow with distance for speed, but must stay
 *   at or below 1 world unit out to depth 100 and at or below 4 beyond that.
 * - `scene.fog`, when set, blends terrain colours towards the fog colour by
 *   depth (see `fogAmount`); the sky is not fogged.
 */
export function renderTerrain(target: Framebuffer, scene: TerrainScene, camera: Camera): void {
  void [target, scene, camera];
  throw new NotImplementedError('terrain', 'voxel-space terrain rendering');
}

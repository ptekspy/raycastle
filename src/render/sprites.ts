import type { Camera } from '../camera/camera';
import { NotImplementedError } from '../core/errors';
import type { Framebuffer } from '../core/framebuffer';
import type { GridScene, Sprite } from '../scene/types';

/** Where a sprite lands on screen. All values are fractional and unclipped. */
export interface SpriteProjection {
  /** Perpendicular distance from the camera plane. */
  depth: number;
  /** Screen column of the sprite's centre line. */
  centerX: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Projects a billboard sprite to its screen rectangle. NOT IMPLEMENTED.
 *
 * Contract:
 * - Returns null when the sprite's centre is not in front of the camera
 *   (perpendicular depth <= a small epsilon).
 * - `depth` is the perpendicular distance of the sprite's position;
 *   `centerX = width / 2 + focal * lateral / depth`, where `lateral` is the
 *   position's offset along the viewer's right vector.
 * - The billboard is parallel to the camera plane. Its world height is
 *   `style.scale`; its world width is `scale * texture.width /
 *   texture.height` (or `scale` for an untextured sprite). On screen that is
 *   `focal * size / depth` pixels each way.
 * - Vertical placement by `style.anchor`, with the floor at world height 0,
 *   the ceiling at 1 and the eye at 0.5: `floor` spans heights
 *   [0, scale], `ceiling` spans [1 - scale, 1], `center` spans
 *   [0.5 - scale / 2, 0.5 + scale / 2]. A world height h projects to row
 *   `height / 2 + (0.5 - h) * focal / depth`.
 */
export function projectSprite(
  sprite: Sprite,
  camera: Camera,
  screenWidth: number,
  screenHeight: number,
): SpriteProjection | null {
  void [sprite, camera, screenWidth, screenHeight];
  throw new NotImplementedError('sprites', 'sprite projection');
}

/**
 * Draws every sprite in the scene over the finished walls. NOT IMPLEMENTED.
 *
 * Contract:
 * - Sprites are drawn farthest first, so nearer sprites cover farther ones.
 *   The order of `scene.sprites` must not affect the picture (ties in depth
 *   may fall back to array order).
 * - Per-column occlusion: a sprite's pixels in screen column c are drawn only
 *   if the sprite's depth is less than `zBuffer[c]`, the depth of the wall or
 *   door drawn in that column. A sprite is clipped at the exact column where
 *   a nearer wall begins.
 * - Texels with alpha below 128 are skipped, leaving what was behind them.
 * - The texture is not mirrored: its left edge is on the sprite's left on
 *   screen. Sampling is nearest-neighbour, texel = floor(fraction * size).
 * - A pixel is covered when its centre lies inside the projected rectangle.
 * - Lighting: fog by the sprite's depth; no side shading.
 * - `zBuffer` must not be modified.
 */
export function renderSprites(
  target: Framebuffer,
  scene: GridScene,
  camera: Camera,
  zBuffer: Float64Array,
): void {
  void [target, scene, camera, zBuffer];
  throw new NotImplementedError('sprites', 'sprite rendering');
}

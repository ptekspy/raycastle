import type { Bitmap } from '../core/bitmap';
import { NotImplementedError } from '../core/errors';
import type { Framebuffer } from '../core/framebuffer';
import type { ColumnLight } from './light';
import type { RayHit } from './raycast';

/**
 * Horizontal texture coordinate for a wall or door hit. NOT IMPLEMENTED.
 *
 * Contract:
 * - Returns u in [0, 1): the fractional position of the hit across the one
 *   cell-wide surface, derived from `hit.along`.
 * - Textures are never mirrored. Standing in front of any wall face and
 *   looking straight at it, u = 0 is at the face's left edge on screen and u
 *   grows to the right, whichever of the four directions the face points.
 *   The same holds for both sides of a door panel. Which way "right" runs in
 *   world coordinates depends on which side of the surface the ray came
 *   from, hence the ray direction parameters.
 * - For a door, the texture slides with the panel: the texel at the panel's
 *   leading edge when closed stays on that edge as the door opens.
 */
export function wallTextureU(hit: RayHit, rayDirX: number, rayDirY: number): number {
  void [hit, rayDirX, rayDirY];
  throw new NotImplementedError('textures', 'wall texture coordinates');
}

/**
 * Draws one screen column of a textured wall. NOT IMPLEMENTED.
 *
 * Contract:
 * - `top` and `bottom` are the fractional, unclipped screen rows of the
 *   wall's top and bottom edges (`bottom > top`); they may lie far outside
 *   the screen when the wall is close. Fill exactly the rows whose pixel
 *   centre (row + 0.5) falls in [top, bottom) and is on screen.
 * - The texture's v axis runs down the wall: v = 0 at `top`, v = 1 at
 *   `bottom`. Row r samples v = (r + 0.5 - top) / (bottom - top).
 * - Sample texel column floor(u * texture.width) and texel row
 *   floor(v * texture.height) (nearest neighbour), clamped to the texture.
 * - Apply `light` to every texel (see `shadeColor`) and write opaque pixels.
 * - Must not allocate per pixel; this is the hottest loop in the renderer.
 */
export function drawTexturedWallColumn(
  target: Framebuffer,
  column: number,
  top: number,
  bottom: number,
  texture: Bitmap,
  u: number,
  light: ColumnLight,
): void {
  void [target, column, top, bottom, texture, u, light];
  throw new NotImplementedError('textures', 'textured wall columns');
}

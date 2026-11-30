import type { Camera } from '../camera/camera';
import { type Packed, mixPacked, scalePacked } from '../core/color';
import type { Framebuffer } from '../core/framebuffer';
import { DEFAULT_DOOR_COLOR, defaultWallColor } from '../scene/assemble';
import type { GridScene } from '../scene/types';
import type { FeatureFlags } from './features';
import { castFloorAndCeiling } from './floorcast';
import { columnLight, fogAmount } from './light';
import { columnOffset, firstRow, viewBasis } from './projection';
import { type RayHit, castRay, createRayHit } from './raycast';
import { renderSprites } from './sprites';
import { drawTexturedWallColumn, wallTextureU } from './textures';

/** Rays give up after this many world units; nothing farther is drawn. */
export const MAX_RAY_DISTANCE = 64;

/** Per-renderer scratch state, reused between frames. */
export interface GridRenderState {
  /**
   * Perpendicular depth of the wall or door drawn in each screen column, or
   * Infinity where the ray hit nothing. Refreshed on every frame.
   */
  zBuffer: Float64Array;
  hit: RayHit;
}

export function createGridRenderState(width: number): GridRenderState {
  return { zBuffer: new Float64Array(width).fill(Infinity), hit: createRayHit() };
}

/** Flat floor and ceiling: one colour per row, fogged by that row's floor distance. */
function drawFlatBackground(target: Framebuffer, scene: GridScene, focal: number): void {
  const { width, height } = target;
  const horizon = height / 2;
  const fog = scene.lighting.fog;
  for (let y = 0; y < height; y++) {
    const offset = y + 0.5 - horizon;
    const base = offset < 0 ? scene.ceiling.color : scene.floor.color;
    let color: Packed = base;
    if (fog) {
      const distance = (0.5 * focal) / Math.max(Math.abs(offset), 1e-6);
      color = mixPacked(base, fog.color, fogAmount(fog, distance));
    }
    target.pixels.fill(color, y * width, (y + 1) * width);
  }
}

function flatColorOf(scene: GridScene, hit: RayHit): Packed {
  if (hit.kind === 'door') return scene.doorStyles[hit.wallType]?.color ?? DEFAULT_DOOR_COLOR;
  return scene.walls[hit.wallType]?.color ?? defaultWallColor(hit.wallType);
}

/**
 * Renders a grid scene: background, then one DDA ray and one wall slice per
 * screen column, then sprites. Fills `state.zBuffer` as it goes.
 *
 * The flat-colour path is complete. Textures, floor/ceiling casting, sprites
 * and dynamic doors are delegated to their (currently stubbed) modules when
 * the scene uses them and the matching feature flag is on.
 */
export function renderGridScene(
  target: Framebuffer,
  scene: GridScene,
  camera: Camera,
  state: GridRenderState,
  features: FeatureFlags,
): void {
  const { width, height } = target;
  if (state.zBuffer.length !== width) state.zBuffer = new Float64Array(width);
  const { zBuffer, hit } = state;
  const view = viewBasis(camera, width);
  const horizon = height / 2;
  const { sideShade, fog } = scene.lighting;

  if (features.floorCeiling && (scene.floor.texture || scene.ceiling.texture)) {
    castFloorAndCeiling(target, scene, camera);
  } else {
    drawFlatBackground(target, scene, view.focal);
  }

  const dynamicDoors = features.doors && scene.map.doors.length > 0;
  for (let x = 0; x < width; x++) {
    const offset = columnOffset(x, width);
    const rayX = view.dirX + view.planeX * offset;
    const rayY = view.dirY + view.planeY * offset;
    castRay(scene.map, camera.x, camera.y, rayX, rayY, MAX_RAY_DISTANCE, dynamicDoors, hit);
    if (hit.kind === 'none') {
      zBuffer[x] = Infinity;
      continue;
    }
    const distance = Math.max(hit.distance, 1e-6);
    zBuffer[x] = distance;
    const half = (0.5 * view.focal) / distance;
    const top = horizon - half;
    const bottom = horizon + half;
    const shade = hit.side === 1 ? sideShade : 1;

    const style = hit.kind === 'door' ? scene.doorStyles[hit.wallType] : scene.walls[hit.wallType];
    if (features.textures && style?.texture) {
      const u = wallTextureU(hit, rayX, rayY);
      drawTexturedWallColumn(target, x, top, bottom, style.texture, u, columnLight(shade, fog, distance));
      continue;
    }
    let color = flatColorOf(scene, hit);
    if (shade !== 1) color = scalePacked(color, shade);
    if (fog) color = mixPacked(color, fog.color, fogAmount(fog, distance));
    target.verticalLine(x, firstRow(top), firstRow(bottom), color);
  }

  if (features.sprites && scene.sprites.length > 0) {
    renderSprites(target, scene, camera, zBuffer);
  }
}

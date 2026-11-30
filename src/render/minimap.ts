import type { Camera } from '../camera/camera';
import { resizeNearest } from '../core/bitmap';
import { type Packed, pack } from '../core/color';
import type { Framebuffer } from '../core/framebuffer';
import { mod } from '../core/math';
import { DEFAULT_DOOR_COLOR, defaultWallColor } from '../scene/assemble';
import type { GridScene, TerrainScene } from '../scene/types';

export interface MinimapOptions {
  /** Draw the two edges of the field of view. */
  showFov?: boolean;
  background?: Packed;
  playerColor?: Packed;
}

const SPRITE_DOT: Packed = pack(255, 220, 90);
const VIEW_LINE: Packed = pack(255, 255, 255);

/**
 * Draws a top-down view of a grid scene, scaled to fill `target`: walls in
 * their flat colours, doors (shortened as they open), sprites as dots, and
 * the camera with its heading. Pure framebuffer drawing, so it works
 * headless as well as in the browser.
 */
export function drawGridMinimap(target: Framebuffer, scene: GridScene, camera: Camera, options: MinimapOptions = {}): void {
  const { map } = scene;
  const cell = Math.max(1, Math.floor(Math.min(target.width / map.width, target.height / map.height)));
  const originX = Math.floor((target.width - cell * map.width) / 2);
  const originY = Math.floor((target.height - cell * map.height) / 2);
  target.clear(options.background ?? pack(16, 16, 20));

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const wallType = map.cells[y * map.width + x] as number;
      if (wallType === 0) continue;
      const color = scene.walls[wallType]?.color ?? defaultWallColor(wallType);
      target.fillRect(originX + x * cell, originY + y * cell, cell, cell, color);
    }
  }
  for (const door of map.doors) {
    const color = scene.doorStyles[door.doorType]?.color ?? DEFAULT_DOOR_COLOR;
    const closed = Math.round(cell * (1 - door.open));
    const thickness = Math.max(1, Math.round(cell / 3));
    const inset = Math.floor((cell - thickness) / 2);
    const px = originX + door.cellX * cell;
    const py = originY + door.cellY * cell;
    if (door.axis === 'x') target.fillRect(px + cell - closed, py + inset, closed, thickness, color);
    else target.fillRect(px + inset, py + cell - closed, thickness, closed, color);
  }
  const dot = Math.max(1, cell / 5);
  for (const sprite of scene.sprites) {
    target.fillCircle(originX + sprite.x * cell, originY + sprite.y * cell, dot, SPRITE_DOT);
  }
  drawViewer(target, originX + camera.x * cell, originY + camera.y * cell, camera, cell * 1.5, options);
}

function drawViewer(
  target: Framebuffer,
  px: number,
  py: number,
  camera: Camera,
  reach: number,
  options: MinimapOptions,
): void {
  if (options.showFov ?? true) {
    for (const edge of [-camera.fov / 2, camera.fov / 2]) {
      const a = camera.angle + edge;
      target.line(px, py, px + Math.cos(a) * reach * 2, py + Math.sin(a) * reach * 2, pack(120, 120, 130));
    }
  }
  target.line(px, py, px + Math.cos(camera.angle) * reach, py + Math.sin(camera.angle) * reach, VIEW_LINE);
  target.fillCircle(px, py, Math.max(1.5, reach / 6), options.playerColor ?? pack(80, 220, 120));
}

/**
 * Draws a terrain scene's colour map from above with the camera marked.
 * Doubles as the terrain view while the 3D terrain renderer is unavailable.
 */
export function drawTerrainMap(target: Framebuffer, scene: TerrainScene, camera: Camera, options: MinimapOptions = {}): void {
  const size = Math.min(target.width, target.height);
  const scaled = resizeNearest(scene.colormap, size, size);
  target.clear(options.background ?? pack(16, 16, 20));
  const originX = Math.floor((target.width - size) / 2);
  const originY = Math.floor((target.height - size) / 2);
  target.blit(scaled, originX, originY);
  const px = originX + (mod(camera.x, scene.colormap.width) / scene.colormap.width) * size;
  const py = originY + (mod(camera.y, scene.colormap.height) / scene.colormap.height) * size;
  drawViewer(target, px, py, camera, size / 8, options);
}

import type { CameraPose } from '../camera/camera';
import type { CameraPath } from '../camera/path';
import { type Packed, hsvToRgb, packRgb } from '../core/color';
import { SceneError } from '../core/errors';
import type { FloorPlan } from '../map/floorplan';
import { doorAt } from '../map/grid';
import type { DoorStyle, GridScene, Lighting, Sprite, SpriteStyle, SurfaceStyle, WallStyle } from './types';

export const DEFAULT_DOOR_COLOR: Packed = packRgb({ r: 122, g: 82, b: 48 });

/** A stable, distinct colour for a wall type that has no style of its own. */
export function defaultWallColor(wallType: number): Packed {
  return packRgb(hsvToRgb((wallType * 67) % 360, 0.45, 0.8));
}

export interface GridSceneParts {
  name: string;
  fov: number;
  walls: (WallStyle | undefined)[];
  doorStyles: (DoorStyle | undefined)[];
  spriteStyles: Record<string, SpriteStyle>;
  floor: SurfaceStyle;
  ceiling: SurfaceStyle;
  lighting: Lighting;
  /** Overrides for the map's player start. */
  start?: Partial<CameraPose>;
  path: CameraPath | null;
}

/**
 * Joins a validated floor plan with its styling to make a runtime scene:
 * spawns sprites, applies door speeds, and cross-checks that everything the
 * map and the camera path refer to actually exists.
 */
export function assembleGridScene(plan: FloorPlan, parts: GridSceneParts): GridScene {
  const sprites: Sprite[] = plan.sprites.map((spawn) => {
    const style = parts.spriteStyles[spawn.sprite];
    if (!style) {
      const known = Object.keys(parts.spriteStyles);
      throw new SceneError(
        `scene.sprites.${spawn.sprite}`,
        `the map places a sprite named "${spawn.sprite}" at (${Math.floor(spawn.x)}, ${Math.floor(spawn.y)}) ` +
          `but the scene does not define it (defined: ${known.length ? known.join(', ') : 'none'})`,
      );
    }
    return { x: spawn.x, y: spawn.y, style };
  });

  for (const door of plan.map.doors) {
    const style = parts.doorStyles[door.doorType];
    if (style) door.openSeconds = style.openSeconds;
  }

  parts.path?.events.forEach((event, index) => {
    if (!doorAt(plan.map, event.cellX, event.cellY)) {
      throw new SceneError(
        `scene.path.events[${index}].cell`,
        `there is no door at cell (${event.cellX}, ${event.cellY})`,
      );
    }
  });

  return {
    type: 'grid',
    name: parts.name,
    fov: parts.fov,
    map: plan.map,
    walls: parts.walls,
    doorStyles: parts.doorStyles,
    sprites,
    floor: parts.floor,
    ceiling: parts.ceiling,
    lighting: parts.lighting,
    start: {
      x: parts.start?.x ?? plan.player.x,
      y: parts.start?.y ?? plan.player.y,
      angle: parts.start?.angle ?? plan.player.angle,
      height: 0.5,
      pitch: 0,
    },
    path: parts.path,
  };
}

import { type Bitmap, createBitmap, getPixel, setPixel } from '../core/bitmap';
import { packRgb, toHex, unpack } from '../core/color';
import { MapError, type MapIssue } from '../core/errors';
import { type Door, type GridMap, addDoor, createGridMap } from './grid';
import { type Legend, type LegendEntry, describeEntry, nearestEntry } from './legend';
import { findDoorAxis, validateDraft } from './validate';

/** Where a sprite should be created, in world coordinates (cell centre). */
export interface SpriteSpawn {
  x: number;
  y: number;
  sprite: string;
}

export interface PlayerStart {
  x: number;
  y: number;
  /** Radians, clockwise from east. */
  angle: number;
}

/** A validated floor plan: the grid plus everything that was placed on it. */
export interface FloorPlan {
  map: GridMap;
  sprites: SpriteSpawn[];
  player: PlayerStart;
}

/** What each cell means, before validation. Null marks a cell that could not be read. */
export interface PlanDraft {
  width: number;
  height: number;
  cells: (LegendEntry | null)[];
}

export interface FloorPlanOptions {
  /** Seconds doors take to open; scenes override this per door type. */
  doorOpenSeconds?: number;
}

const MAX_REPORTED_UNKNOWN = 8;

/**
 * Reads a floor-plan image: one pixel per cell, each pixel's exact colour
 * looked up in the legend. Throws a `MapError` listing every problem found
 * (unknown colours, missing player start, leaks to the map edge, bad doors).
 */
export function loadFloorPlan(image: Bitmap, legend: Legend, options: FloorPlanOptions = {}): FloorPlan {
  const issues: MapIssue[] = [];
  const draft: PlanDraft = { width: image.width, height: image.height, cells: [] };
  let unknown = 0;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const pixel = getPixel(image, x, y);
      const entry = legend.byColor.get((pixel | 0xff000000) >>> 0) ?? null;
      draft.cells.push(entry);
      if (entry) continue;
      unknown++;
      if (unknown > MAX_REPORTED_UNKNOWN) continue;
      const color = unpack(pixel);
      const nearest = nearestEntry(legend, color);
      issues.push({
        code: 'unknown-colour',
        x,
        y,
        message:
          `Pixel (${x}, ${y}) has colour ${toHex(color)}, which is not in the legend. ` +
          `The closest legend colour is ${toHex(nearest.color)} (${describeEntry(nearest)}). ` +
          'Floor plans must use exact legend colours; check for anti-aliasing or lossy export.',
      });
    }
  }
  if (unknown > MAX_REPORTED_UNKNOWN) {
    issues.push({
      code: 'unknown-colour',
      message: `...and ${unknown - MAX_REPORTED_UNKNOWN} more pixels with colours that are not in the legend.`,
    });
  }
  return finishFloorPlan(draft, issues, options);
}

/** Validates a draft and builds the final plan; shared by the image and text loaders. */
export function finishFloorPlan(draft: PlanDraft, issues: MapIssue[], options: FloorPlanOptions = {}): FloorPlan {
  issues.push(...validateDraft(draft));
  if (issues.length > 0) throw new MapError(issues);

  const map = createGridMap(draft.width, draft.height);
  const sprites: SpriteSpawn[] = [];
  let player: PlayerStart | null = null;
  const doorCells: { x: number; y: number; doorType: number }[] = [];
  for (let y = 0; y < draft.height; y++) {
    for (let x = 0; x < draft.width; x++) {
      const entry = draft.cells[y * draft.width + x] as LegendEntry;
      if (entry.kind === 'wall') map.cells[y * draft.width + x] = entry.wallType;
      else if (entry.kind === 'sprite') sprites.push({ x: x + 0.5, y: y + 0.5, sprite: entry.sprite });
      else if (entry.kind === 'player') player = { x: x + 0.5, y: y + 0.5, angle: entry.angle };
      else if (entry.kind === 'door') doorCells.push({ x, y, doorType: entry.doorType });
    }
  }
  for (const cell of doorCells) {
    const door: Door = {
      cellX: cell.x,
      cellY: cell.y,
      axis: findDoorAxis(draft, cell.x, cell.y) ?? 'x',
      doorType: cell.doorType,
      open: 0,
      motion: 'closed',
      openSeconds: options.doorOpenSeconds ?? 1,
    };
    addDoor(map, door);
  }
  return { map, sprites, player: player as PlayerStart };
}

/**
 * Draws a floor plan back into a legend-coloured image, the inverse of
 * `loadFloorPlan`. The asset generator uses this to produce the map PNGs.
 */
export function floorPlanToBitmap(plan: FloorPlan, legend: Legend): Bitmap {
  const find = (predicate: (entry: LegendEntry) => boolean, what: string): LegendEntry => {
    const entry = legend.entries.find(predicate);
    if (!entry) throw new RangeError(`Legend has no entry for ${what}`);
    return entry;
  };
  const { map } = plan;
  const floor = packRgb(find((e) => e.kind === 'floor', 'floor').color);
  const image = createBitmap(map.width, map.height, floor);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const wallType = map.cells[y * map.width + x] as number;
      if (wallType !== 0) {
        const entry = find((e) => e.kind === 'wall' && e.wallType === wallType, `wall type ${wallType}`);
        setPixel(image, x, y, packRgb(entry.color));
      }
    }
  }
  for (const door of map.doors) {
    const entry = find((e) => e.kind === 'door' && e.doorType === door.doorType, `door type ${door.doorType}`);
    setPixel(image, door.cellX, door.cellY, packRgb(entry.color));
  }
  for (const spawn of plan.sprites) {
    const entry = find((e) => e.kind === 'sprite' && e.sprite === spawn.sprite, `sprite "${spawn.sprite}"`);
    setPixel(image, Math.floor(spawn.x), Math.floor(spawn.y), packRgb(entry.color));
  }
  const start = find((e) => e.kind === 'player', 'the player start');
  setPixel(image, Math.floor(plan.player.x), Math.floor(plan.player.y), packRgb(start.color));
  return image;
}

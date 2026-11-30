import type { Door, GridMap } from '../map/grid';
import { intersectDoor } from '../world/doors';

/**
 * What a ray ran into. One instance is reused across a whole frame to keep
 * the inner loop allocation-free; copy the fields you need to keep.
 */
export interface RayHit {
  /** `none` when the ray left the map or exceeded the maximum distance. */
  kind: 'none' | 'wall' | 'door';
  cellX: number;
  cellY: number;
  /**
   * Which kind of grid line the surface lies on: 0 for a line of constant x
   * (a face running north-south), 1 for a line of constant y (east-west).
   * Door panels report the orientation of their plane the same way.
   */
  side: 0 | 1;
  /**
   * Ray parameter t at the hit: the hit point is `origin + t * direction`.
   * For a unit direction this is the Euclidean distance; for the renderer's
   * `dir + plane * offset` rays it is the perpendicular depth.
   */
  distance: number;
  /** Wall type for walls, door type for doors. */
  wallType: number;
  /** World coordinate of the hit point along the surface (y for side 0, x for side 1). */
  along: number;
  /** The door that was hit, when `kind` is `door`. */
  door: Door | null;
}

export function createRayHit(): RayHit {
  return { kind: 'none', cellX: 0, cellY: 0, side: 0, distance: Infinity, wallType: 0, along: 0, door: null };
}

/**
 * Walks a ray through the grid with DDA until it hits something solid.
 *
 * Walls are hit on the boundary of their cell. Door cells depend on
 * `dynamicDoors`: when false every door is a solid block the size of its cell
 * (reported with kind `door`); when true the door's thin sliding panel is
 * tested with `intersectDoor`, and the ray carries on if it misses.
 *
 * Returns `out` for convenience.
 */
export function castRay(
  map: GridMap,
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  maxDistance: number,
  dynamicDoors: boolean,
  out: RayHit,
): RayHit {
  let cellX = Math.floor(originX);
  let cellY = Math.floor(originY);
  const deltaX = dirX === 0 ? Infinity : Math.abs(1 / dirX);
  const deltaY = dirY === 0 ? Infinity : Math.abs(1 / dirY);
  const stepX = dirX < 0 ? -1 : 1;
  const stepY = dirY < 0 ? -1 : 1;
  let sideDistX = dirX < 0 ? (originX - cellX) * deltaX : (cellX + 1 - originX) * deltaX;
  let sideDistY = dirY < 0 ? (originY - cellY) * deltaY : (cellY + 1 - originY) * deltaY;
  const { width, height, cells, doorIndex, doors } = map;

  out.kind = 'none';
  out.door = null;
  out.distance = Infinity;
  out.wallType = 0;

  for (;;) {
    let side: 0 | 1;
    let distance: number;
    if (sideDistX < sideDistY) {
      distance = sideDistX;
      sideDistX += deltaX;
      cellX += stepX;
      side = 0;
    } else {
      distance = sideDistY;
      sideDistY += deltaY;
      cellY += stepY;
      side = 1;
    }
    if (distance > maxDistance || cellX < 0 || cellY < 0 || cellX >= width || cellY >= height) return out;

    const index = cellY * width + cellX;
    const wallType = cells[index] as number;
    const doorSlot = doorIndex[index] as number;
    if (wallType === 0 && doorSlot < 0) continue;

    if (wallType === 0) {
      const door = doors[doorSlot] as Door;
      if (dynamicDoors) {
        if (intersectDoor(door, originX, originY, dirX, dirY, out)) return out;
        continue;
      }
      out.kind = 'door';
      out.door = door;
      out.wallType = door.doorType;
    } else {
      out.kind = 'wall';
      out.wallType = wallType;
    }
    out.cellX = cellX;
    out.cellY = cellY;
    out.side = side;
    out.distance = distance;
    out.along = side === 0 ? originY + distance * dirY : originX + distance * dirX;
    return out;
  }
}

/** Whether the straight segment between two points is free of walls and solid doors. */
export function hasLineOfSight(map: GridMap, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  if (length === 0) return true;
  const hit = castRay(map, ax, ay, dx / length, dy / length, length, false, createRayHit());
  return hit.kind === 'none' || hit.distance >= length;
}

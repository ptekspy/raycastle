import { NotImplementedError } from '../core/errors';
import type { Door } from '../map/grid';
import type { RayHit } from '../render/raycast';

/**
 * A door lets the player through once it is at least this far open; below
 * this it blocks movement like a wall.
 */
export const DOOR_PASSABLE_OPENNESS = 0.8;

/**
 * Tests a ray against a door's sliding panel. NOT IMPLEMENTED.
 *
 * See `Door` in `src/map/grid.ts` for the geometry. In short, for a door with
 * `axis: 'x'` in cell (cx, cy) the panel is the segment of the plane
 * `y = cy + 0.5` from `x = cx + door.open` to `x = cx + 1`; for `axis: 'y'`
 * it is the segment of `x = cx + 0.5` from `y = cy + door.open` to
 * `y = cy + 1`.
 *
 * Contract:
 * - The ray is `origin + t * dir` with t > 0; `dir` need not be unit length.
 * - If the ray crosses the door's plane inside the door's cell at a point the
 *   panel covers, fill `out` and return true:
 *   - `kind = 'door'`, `door = door`, `wallType = door.doorType`,
 *     `cellX`/`cellY` = the door's cell,
 *   - `distance` = the ray parameter t of the crossing,
 *   - `side` = 1 for `axis: 'x'` (the plane has constant y), 0 for `axis: 'y'`,
 *   - `along` = the world coordinate of the crossing along the door's axis.
 * - Otherwise (the ray is parallel to the plane, crosses it outside the cell,
 *   or crosses it in the open gap) return false and leave the ray to continue
 *   through the grid. A fully open door (`open >= 1`) never returns true.
 *
 * Called by `castRay` whenever a ray enters a door cell with dynamic doors on.
 */
export function intersectDoor(
  door: Door,
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  out: RayHit,
): boolean {
  void [door, originX, originY, dirX, dirY, out];
  throw new NotImplementedError('doors', 'ray intersection with a sliding door panel');
}

/**
 * Starts or reverses a door's motion. NOT IMPLEMENTED.
 *
 * Contract (by current `door.motion`):
 * - `closed` or `closing` becomes `opening`,
 * - `open` or `opening` becomes `closing`.
 * `door.open` is not changed here; `updateDoors` moves it.
 */
export function triggerDoor(door: Door): void {
  void door;
  throw new NotImplementedError('doors', 'door triggering');
}

/**
 * Advances every moving door by `dt` seconds. NOT IMPLEMENTED.
 *
 * Contract:
 * - An `opening` door's `open` grows by `dt / door.openSeconds`; on reaching
 *   1 it is clamped to exactly 1 and `motion` becomes `open`.
 * - A `closing` door's `open` shrinks at the same rate; on reaching 0 it is
 *   clamped to exactly 0 and `motion` becomes `closed`.
 * - `open` and `closed` doors do not change.
 * The result must depend only on the doors' state and `dt` (no wall clock),
 * so that scripted runs are deterministic.
 */
export function updateDoors(doors: readonly Door[], dt: number): void {
  void [doors, dt];
  throw new NotImplementedError('doors', 'door animation');
}

/**
 * Whether a door currently blocks the player. NOT IMPLEMENTED.
 *
 * Contract: true while `door.open < DOOR_PASSABLE_OPENNESS`, whatever the
 * door's motion; false otherwise.
 */
export function doorBlocksMovement(door: Door): boolean {
  void door;
  throw new NotImplementedError('doors', 'door collision');
}

/** Puts every door back to fully closed and at rest. */
export function resetDoors(doors: readonly Door[]): void {
  for (const door of doors) {
    door.open = 0;
    door.motion = 'closed';
  }
}

/** The direction a door panel extends (and slides) within its cell. */
export type DoorAxis = 'x' | 'y';

export type DoorMotion = 'closed' | 'opening' | 'open' | 'closing';

/**
 * A sliding door occupying one grid cell.
 *
 * Geometry: the panel is an infinitely thin slab through the middle of the
 * cell. With `axis: 'x'` it lies in the plane `y = cellY + 0.5` and, when
 * closed, spans x from `cellX` to `cellX + 1`; the two cells at x - 1 and
 * x + 1 are walls. With `axis: 'y'` swap the roles of x and y.
 *
 * `open` is how far the panel has slid into the wall on its high-coordinate
 * side: at openness `o` the panel covers `[cell + o, cell + 1]` along its
 * axis, leaving `[cell, cell + o)` clear. 0 is fully closed, 1 fully open.
 */
export interface Door {
  cellX: number;
  cellY: number;
  axis: DoorAxis;
  /** Key into the scene's door styles. */
  doorType: number;
  open: number;
  motion: DoorMotion;
  /** Seconds a full open or close takes. */
  openSeconds: number;
}

/**
 * The world grid. Cell (x, y) covers the world square [x, x+1) x [y, y+1).
 * `cells` holds 0 for walkable space and a wall type (1-250) for solid cells.
 * Door cells hold 0 in `cells` and an index into `doors` in `doorIndex`.
 */
export interface GridMap {
  width: number;
  height: number;
  cells: Uint8Array;
  /** Per cell: index into `doors`, or -1. */
  doorIndex: Int16Array;
  doors: Door[];
}

export const MAX_WALL_TYPE = 250;

export function createGridMap(width: number, height: number): GridMap {
  return {
    width,
    height,
    cells: new Uint8Array(width * height),
    doorIndex: new Int16Array(width * height).fill(-1),
    doors: [],
  };
}

export function inBounds(map: GridMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

/** Wall type at a cell, 0 for open space. Everything outside the map is open. */
export function wallAt(map: GridMap, x: number, y: number): number {
  return inBounds(map, x, y) ? (map.cells[y * map.width + x] as number) : 0;
}

/** Whether a cell is solid wall. Cells outside the map count as solid for collision. */
export function isWall(map: GridMap, x: number, y: number): boolean {
  return !inBounds(map, x, y) || map.cells[y * map.width + x] !== 0;
}

export function doorAt(map: GridMap, x: number, y: number): Door | null {
  if (!inBounds(map, x, y)) return null;
  const index = map.doorIndex[y * map.width + x] as number;
  return index >= 0 ? (map.doors[index] as Door) : null;
}

/** Registers a door in the grid. The cell must currently be open space. */
export function addDoor(map: GridMap, door: Door): void {
  const at = door.cellY * map.width + door.cellX;
  if (!inBounds(map, door.cellX, door.cellY) || map.cells[at] !== 0 || map.doorIndex[at] !== -1) {
    throw new RangeError(`Cannot place a door at (${door.cellX}, ${door.cellY})`);
  }
  map.doorIndex[at] = map.doors.length;
  map.doors.push(door);
}

/** Renders the grid as text: `#`/digits for walls, `D` for doors, `.` for floor. */
export function gridToText(map: GridMap): string[] {
  const rows: string[] = [];
  for (let y = 0; y < map.height; y++) {
    let row = '';
    for (let x = 0; x < map.width; x++) {
      const wall = map.cells[y * map.width + x] as number;
      if (wall === 1) row += '#';
      else if (wall > 1) row += wall < 10 ? String(wall) : '+';
      else row += map.doorIndex[y * map.width + x] !== -1 ? 'D' : '.';
    }
    rows.push(row);
  }
  return rows;
}

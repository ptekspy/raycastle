import type { MapIssue } from '../core/errors';
import type { PlanDraft } from './floorplan';
import type { DoorAxis } from './grid';

const MAX_REPORTED_LEAKS = 4;

function kindAt(draft: PlanDraft, x: number, y: number): string | null {
  if (x < 0 || y < 0 || x >= draft.width || y >= draft.height) return null;
  return draft.cells[y * draft.width + x]?.kind ?? null;
}

/**
 * Works out which way a door panel runs from its surroundings: it must have
 * walls on exactly one pair of opposite sides. Returns null when it has
 * neither pair (a door in open space) or both (a door sealed in a pocket).
 */
export function findDoorAxis(draft: PlanDraft, x: number, y: number): DoorAxis | null {
  const alongX = kindAt(draft, x - 1, y) === 'wall' && kindAt(draft, x + 1, y) === 'wall';
  const alongY = kindAt(draft, x, y - 1) === 'wall' && kindAt(draft, x, y + 1) === 'wall';
  if (alongX === alongY) return null;
  return alongX ? 'x' : 'y';
}

/**
 * Structural checks on a floor plan. Returns every issue found:
 *
 * - `too-small`: under 3x3 cells.
 * - `no-player-start` / `multiple-player-starts`.
 * - `unenclosed`: open space reachable from the player start touches the
 *   map edge, so rays and the player could leave the map.
 * - `bad-door`: a door without walls on exactly one pair of opposite sides.
 */
export function validateDraft(draft: PlanDraft): MapIssue[] {
  const issues: MapIssue[] = [];
  const { width, height } = draft;
  if (width < 3 || height < 3) {
    issues.push({ code: 'too-small', message: `Map is ${width}x${height} cells; the minimum is 3x3.` });
    return issues;
  }

  const starts: { x: number; y: number }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const kind = kindAt(draft, x, y);
      if (kind === 'player') starts.push({ x, y });
      if (kind === 'door' && findDoorAxis(draft, x, y) === null) {
        issues.push({
          code: 'bad-door',
          x,
          y,
          message:
            `Door at (${x}, ${y}) must sit in a doorway: wall cells on its left and right, ` +
            'or above and below it, but not both pairs.',
        });
      }
    }
  }

  if (starts.length === 0) {
    issues.push({
      code: 'no-player-start',
      message: 'Map has no player start. Paint exactly one pixel in the legend\'s "player" colour.',
    });
  } else if (starts.length > 1) {
    const where = starts.map((s) => `(${s.x}, ${s.y})`).join(', ');
    issues.push({
      code: 'multiple-player-starts',
      x: (starts[1] as { x: number }).x,
      y: (starts[1] as { y: number }).y,
      message: `Map has ${starts.length} player starts at ${where}; exactly one is allowed.`,
    });
  }

  const start = starts[0];
  if (start) issues.push(...findLeaks(draft, start.x, start.y));
  return issues;
}

/** Flood-fills walkable space from the start and reports edge cells it reaches. */
function findLeaks(draft: PlanDraft, startX: number, startY: number): MapIssue[] {
  const { width, height } = draft;
  const seen = new Uint8Array(width * height);
  const stack = [startY * width + startX];
  seen[stack[0] as number] = 1;
  const leaks: MapIssue[] = [];
  let leakCount = 0;
  while (stack.length > 0) {
    const index = stack.pop() as number;
    const x = index % width;
    const y = (index - x) / width;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
      leakCount++;
      if (leakCount <= MAX_REPORTED_LEAKS) {
        leaks.push({
          code: 'unenclosed',
          x,
          y,
          message:
            `Map is not enclosed: the open cell at (${x}, ${y}) is on the map edge and can be reached ` +
            `from the player start at (${startX}, ${startY}). Close the gap with a wall pixel.`,
        });
      }
      // Keep filling so the count of leaking cells is complete.
    }
    const neighbours = [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const;
    for (const [nx, ny] of neighbours) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const next = ny * width + nx;
      if (seen[next]) continue;
      const kind = kindAt(draft, nx, ny);
      // Unreadable cells are reported separately; treat them as solid here.
      if (kind === 'wall' || kind === null) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }
  if (leakCount > MAX_REPORTED_LEAKS) {
    leaks.push({
      code: 'unenclosed',
      message: `...and ${leakCount - MAX_REPORTED_LEAKS} more open edge cells.`,
    });
  }
  return leaks;
}

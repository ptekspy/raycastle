import type { MapIssue } from '../core/errors';
import { degToRad } from '../core/math';
import { type FloorPlan, type FloorPlanOptions, type PlanDraft, finishFloorPlan } from './floorplan';
import type { LegendEntry } from './legend';

export interface TextPlanOptions extends FloorPlanOptions {
  /** Maps single characters to sprite names, e.g. `{ b: 'barrel' }`. */
  sprites?: Record<string, string>;
}

const NO_COLOR = { r: 0, g: 0, b: 0 };
const PLAYER_ANGLES: Record<string, number> = { '>': 0, v: 90, '<': 180, '^': 270, P: 0 };

/**
 * Builds a floor plan from rows of text, handy for tests and small scenes.
 *
 * - `#` wall type 1, digits `1`-`9` wall types 1-9
 * - `.` or space: floor
 * - `D` door (type 1)
 * - `>` `v` `<` `^` player start facing east, south, west, north (`P` = east)
 * - any character listed in `options.sprites`: a sprite spawn
 *
 * Rows must all have the same length. The result goes through the same
 * validation as an image floor plan.
 */
export function floorPlanFromText(rows: readonly string[], options: TextPlanOptions = {}): FloorPlan {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const issues: MapIssue[] = [];
  const draft: PlanDraft = { width, height, cells: [] };
  rows.forEach((row, y) => {
    if (row.length !== width) {
      issues.push({
        code: 'ragged-rows',
        y,
        message: `Row ${y} has ${row.length} cells but row 0 has ${width}; all rows must be the same length.`,
      });
    }
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? ' ';
      const entry = entryForChar(ch, options.sprites);
      draft.cells.push(entry);
      if (!entry) {
        issues.push({ code: 'unknown-character', x, y, message: `Unknown map character "${ch}" at (${x}, ${y}).` });
      }
    }
  });
  return finishFloorPlan(draft, issues, options);
}

function entryForChar(ch: string, sprites: Record<string, string> | undefined): LegendEntry | null {
  if (sprites && ch in sprites) return { kind: 'sprite', color: NO_COLOR, sprite: sprites[ch] as string };
  if (ch === '#') return { kind: 'wall', color: NO_COLOR, wallType: 1 };
  if (ch >= '1' && ch <= '9') return { kind: 'wall', color: NO_COLOR, wallType: Number(ch) };
  if (ch === '.' || ch === ' ') return { kind: 'floor', color: NO_COLOR };
  if (ch === 'D') return { kind: 'door', color: NO_COLOR, doorType: 1 };
  if (ch in PLAYER_ANGLES) return { kind: 'player', color: NO_COLOR, angle: degToRad(PLAYER_ANGLES[ch] as number) };
  return null;
}

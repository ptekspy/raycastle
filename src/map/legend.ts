import { type Packed, type Rgb, packRgb, parseHex, toHex } from '../core/color';
import { SceneError } from '../core/errors';
import { degToRad } from '../core/math';
import { MAX_WALL_TYPE } from './grid';

export type LegendEntry =
  | { kind: 'floor'; color: Rgb }
  | { kind: 'wall'; color: Rgb; wallType: number }
  | { kind: 'door'; color: Rgb; doorType: number }
  | { kind: 'sprite'; color: Rgb; sprite: string }
  | { kind: 'player'; color: Rgb; angle: number };

/** Maps exact pixel colours of a floor-plan image to what they mean. */
export interface Legend {
  entries: LegendEntry[];
  byColor: Map<Packed, LegendEntry>;
}

const FACINGS: Record<string, number> = { east: 0, south: 90, west: 180, north: 270 };

function fail(path: string, message: string): never {
  throw new SceneError(path, message);
}

function positiveInt(value: unknown, path: string, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    fail(path, `expected an integer from 1 to ${max}, got ${JSON.stringify(value)}`);
  }
  return value;
}

/**
 * Validates a legend document:
 *
 * ```json
 * { "entries": [
 *   { "color": "#000000", "kind": "floor" },
 *   { "color": "#ffffff", "kind": "wall", "wallType": 1 },
 *   { "color": "#ffff00", "kind": "door", "doorType": 1 },
 *   { "color": "#ff00ff", "kind": "sprite", "sprite": "barrel" },
 *   { "color": "#00ff00", "kind": "player", "facing": "east" }
 * ] }
 * ```
 *
 * `facing` is a compass word or a clockwise angle in degrees from east.
 */
export function parseLegend(json: unknown, path = 'legend'): Legend {
  if (typeof json !== 'object' || json === null || !Array.isArray((json as { entries?: unknown }).entries)) {
    fail(path, 'expected an object with an "entries" array');
  }
  const entries: LegendEntry[] = [];
  const byColor = new Map<Packed, LegendEntry>();
  (json as { entries: unknown[] }).entries.forEach((raw, index) => {
    const at = `${path}.entries[${index}]`;
    if (typeof raw !== 'object' || raw === null) fail(at, 'expected an object');
    const item = raw as Record<string, unknown>;
    const color = typeof item.color === 'string' ? parseHex(item.color) : null;
    if (!color) fail(`${at}.color`, `expected a hex colour such as "#ff8800", got ${JSON.stringify(item.color)}`);
    let entry: LegendEntry;
    switch (item.kind) {
      case 'floor':
        entry = { kind: 'floor', color };
        break;
      case 'wall':
        entry = { kind: 'wall', color, wallType: positiveInt(item.wallType, `${at}.wallType`, MAX_WALL_TYPE) };
        break;
      case 'door':
        entry = { kind: 'door', color, doorType: positiveInt(item.doorType ?? 1, `${at}.doorType`, MAX_WALL_TYPE) };
        break;
      case 'sprite':
        if (typeof item.sprite !== 'string' || item.sprite === '') fail(`${at}.sprite`, 'expected a sprite name');
        entry = { kind: 'sprite', color, sprite: item.sprite };
        break;
      case 'player': {
        const facing = item.facing ?? 'east';
        let degrees: number;
        if (typeof facing === 'number' && Number.isFinite(facing)) degrees = facing;
        else if (typeof facing === 'string' && facing in FACINGS) degrees = FACINGS[facing] as number;
        else fail(`${at}.facing`, 'expected "east", "south", "west", "north" or an angle in degrees');
        entry = { kind: 'player', color, angle: degToRad(degrees) };
        break;
      }
      default:
        fail(`${at}.kind`, `expected "floor", "wall", "door", "sprite" or "player", got ${JSON.stringify(item.kind)}`);
    }
    const key = packRgb(color);
    if (byColor.has(key)) fail(`${at}.color`, `colour ${toHex(color)} is used by more than one entry`);
    byColor.set(key, entry);
    entries.push(entry);
  });
  if (entries.length === 0) fail(`${path}.entries`, 'legend has no entries');
  return { entries, byColor };
}

/** Short human-readable description of an entry, used in error messages. */
export function describeEntry(entry: LegendEntry): string {
  switch (entry.kind) {
    case 'wall':
      return `wall ${entry.wallType}`;
    case 'door':
      return `door ${entry.doorType}`;
    case 'sprite':
      return `sprite "${entry.sprite}"`;
    case 'player':
      return 'player start';
    default:
      return 'floor';
  }
}

/** The legend entry whose colour is closest (by squared RGB distance) to `color`. */
export function nearestEntry(legend: Legend, color: Rgb): LegendEntry {
  let best = legend.entries[0] as LegendEntry;
  let bestDistance = Infinity;
  for (const entry of legend.entries) {
    const d = (entry.color.r - color.r) ** 2 + (entry.color.g - color.g) ** 2 + (entry.color.b - color.b) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = entry;
    }
  }
  return best;
}

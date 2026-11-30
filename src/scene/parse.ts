import { parseHex } from '../core/color';
import { FEATURE_NAMES, SceneError } from '../core/errors';
import { MAX_WALL_TYPE } from '../map/grid';
import type {
  CameraDescription,
  DoorDescription,
  FogDescription,
  GridSceneDescription,
  KeyframeDescription,
  PathDescription,
  PathEventDescription,
  SceneDescription,
  SceneIndexEntry,
  SpriteDescription,
  SurfaceDescription,
  TerrainSceneDescription,
  WallDescription,
} from './description';

type Json = Record<string, unknown>;

interface NumberRule {
  min?: number;
  max?: number;
  /** Exclusive lower bound. */
  above?: number;
  integer?: boolean;
}

function fail(path: string, message: string): never {
  throw new SceneError(path, message);
}

function show(value: unknown): string {
  const text = JSON.stringify(value);
  return text === undefined ? String(value) : text.length > 40 ? `${text.slice(0, 37)}...` : text;
}

/** Asserts `value` is a plain object and that it has no keys outside `allowed`. */
function object(value: unknown, path: string, allowed: readonly string[]): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, `expected an object, got ${show(value)}`);
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      fail(`${path}.${key}`, `unknown field; allowed fields are ${allowed.join(', ')}`);
    }
  }
  return value as Json;
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string' || value === '') fail(path, `expected a non-empty string, got ${show(value)}`);
  return value;
}

function number(value: unknown, path: string, rule: NumberRule = {}): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, `expected a number, got ${show(value)}`);
  if (rule.integer && !Number.isInteger(value)) fail(path, `expected a whole number, got ${value}`);
  if (rule.min !== undefined && value < rule.min) fail(path, `must be at least ${rule.min}, got ${value}`);
  if (rule.max !== undefined && value > rule.max) fail(path, `must be at most ${rule.max}, got ${value}`);
  if (rule.above !== undefined && value <= rule.above) fail(path, `must be greater than ${rule.above}, got ${value}`);
  return value;
}

function optionalNumber(value: unknown, path: string, rule?: NumberRule): number | undefined {
  return value === undefined ? undefined : number(value, path, rule);
}

function color(value: unknown, path: string): string {
  if (typeof value !== 'string' || !parseHex(value)) {
    fail(path, `expected a hex colour such as "#3a7bd5", got ${show(value)}`);
  }
  return value;
}

function assetPath(value: unknown, path: string): string {
  const text = string(value, path);
  if (text.startsWith('/') || text.includes('\\') || text.split('/').includes('..')) {
    fail(path, `asset paths must be relative to the assets root and use forward slashes, got ${show(value)}`);
  }
  return text;
}

function optionalAsset(value: unknown, path: string): string | undefined {
  return value === undefined ? undefined : assetPath(value, path);
}

function oneOf<T extends string>(value: unknown, path: string, choices: readonly T[]): T {
  if (typeof value !== 'string' || !choices.includes(value as T)) {
    fail(path, `expected one of ${choices.map((c) => `"${c}"`).join(', ')}, got ${show(value)}`);
  }
  return value as T;
}

/** Parses a `{ "1": {...}, "2": {...} }` table keyed by a type number. */
function typeTable<T>(value: unknown, path: string, parseItem: (item: unknown, path: string) => T): Record<string, T> {
  const out: Record<string, T> = {};
  if (value === undefined) return out;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'expected an object keyed by type number');
  for (const [key, item] of Object.entries(value)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 1 || id > MAX_WALL_TYPE) {
      fail(`${path}.${key}`, `keys must be type numbers from 1 to ${MAX_WALL_TYPE}`);
    }
    out[String(id)] = parseItem(item, `${path}.${key}`);
  }
  return out;
}

function parseFog(value: unknown, path: string): FogDescription | undefined {
  if (value === undefined || value === null) return undefined;
  const o = object(value, path, ['color', 'start', 'end']);
  const start = number(o.start, `${path}.start`, { min: 0 });
  const end = number(o.end, `${path}.end`, { above: start });
  return { color: color(o.color, `${path}.color`), start, end };
}

function parseWall(value: unknown, path: string): WallDescription {
  const o = object(value, path, ['color', 'texture']);
  return { color: color(o.color, `${path}.color`), texture: optionalAsset(o.texture, `${path}.texture`) };
}

function parseDoor(value: unknown, path: string): DoorDescription {
  const o = object(value, path, ['color', 'texture', 'openSeconds']);
  return {
    color: color(o.color, `${path}.color`),
    texture: optionalAsset(o.texture, `${path}.texture`),
    openSeconds: optionalNumber(o.openSeconds, `${path}.openSeconds`, { above: 0 }) ?? 1,
  };
}

function parseSprite(value: unknown, path: string): SpriteDescription {
  const o = object(value, path, ['color', 'texture', 'scale', 'anchor']);
  return {
    color: o.color === undefined ? '#ff00ff' : color(o.color, `${path}.color`),
    texture: optionalAsset(o.texture, `${path}.texture`),
    scale: optionalNumber(o.scale, `${path}.scale`, { above: 0, max: 4 }) ?? 1,
    anchor: o.anchor === undefined ? 'floor' : oneOf(o.anchor, `${path}.anchor`, ['floor', 'center', 'ceiling']),
  };
}

function parseSurface(value: unknown, path: string, fallback: string): SurfaceDescription {
  if (value === undefined) return { color: fallback, textureScale: 1 };
  const o = object(value, path, ['color', 'texture', 'textureScale']);
  return {
    color: color(o.color, `${path}.color`),
    texture: optionalAsset(o.texture, `${path}.texture`),
    textureScale: optionalNumber(o.textureScale, `${path}.textureScale`, { above: 0 }) ?? 1,
  };
}

function parseCamera(value: unknown, path: string): CameraDescription | undefined {
  if (value === undefined) return undefined;
  const o = object(value, path, ['x', 'y', 'angle', 'height', 'pitch']);
  return {
    x: optionalNumber(o.x, `${path}.x`),
    y: optionalNumber(o.y, `${path}.y`),
    angle: optionalNumber(o.angle, `${path}.angle`),
    height: optionalNumber(o.height, `${path}.height`),
    pitch: optionalNumber(o.pitch, `${path}.pitch`, { min: -2, max: 2 }),
  };
}

function parsePath(value: unknown, path: string): PathDescription | undefined {
  if (value === undefined) return undefined;
  const o = object(value, path, ['interpolation', 'keyframes', 'events']);
  if (!Array.isArray(o.keyframes) || o.keyframes.length === 0) {
    fail(`${path}.keyframes`, 'expected a non-empty array of keyframes');
  }
  let previous = -1;
  const keyframes = o.keyframes.map((raw, index): KeyframeDescription => {
    const at = `${path}.keyframes[${index}]`;
    const k = object(raw, at, ['t', 'x', 'y', 'angle', 'height', 'pitch']);
    const t = number(k.t, `${at}.t`, { min: 0 });
    if (index === 0 && t !== 0) fail(`${at}.t`, 'the first keyframe must be at t = 0');
    if (t <= previous) fail(`${at}.t`, `keyframe times must increase; ${t} does not come after ${previous}`);
    previous = t;
    return {
      t,
      x: number(k.x, `${at}.x`),
      y: number(k.y, `${at}.y`),
      angle: number(k.angle, `${at}.angle`),
      height: optionalNumber(k.height, `${at}.height`),
      pitch: optionalNumber(k.pitch, `${at}.pitch`, { min: -2, max: 2 }),
    };
  });
  const rawEvents = o.events ?? [];
  if (!Array.isArray(rawEvents)) fail(`${path}.events`, 'expected an array');
  let previousEvent = 0;
  const events = rawEvents.map((raw, index): PathEventDescription => {
    const at = `${path}.events[${index}]`;
    const e = object(raw, at, ['t', 'type', 'cell']);
    const t = number(e.t, `${at}.t`, { min: previousEvent });
    previousEvent = t;
    if (!Array.isArray(e.cell) || e.cell.length !== 2) fail(`${at}.cell`, 'expected [x, y] cell coordinates');
    return {
      t,
      type: oneOf(e.type, `${at}.type`, ['toggleDoor']),
      cell: [
        number(e.cell[0], `${at}.cell[0]`, { min: 0, integer: true }),
        number(e.cell[1], `${at}.cell[1]`, { min: 0, integer: true }),
      ],
    };
  });
  return {
    interpolation: o.interpolation === undefined ? 'linear' : oneOf(o.interpolation, `${path}.interpolation`, ['linear', 'smooth', 'catmull']),
    keyframes,
    events,
  };
}

const COMMON_FIELDS = ['version', 'name', 'type', 'fov', 'camera', 'path'];

function parseGrid(o: Json): GridSceneDescription {
  object(o, 'scene', [...COMMON_FIELDS, 'map', 'walls', 'doors', 'sprites', 'floor', 'ceiling', 'lighting']);
  const map = object(o.map, 'scene.map', ['image', 'legend']);
  const lighting = object(o.lighting ?? {}, 'scene.lighting', ['sideShade', 'fog']);
  const sprites: Record<string, SpriteDescription> = {};
  if (o.sprites !== undefined) {
    const table = typeof o.sprites === 'object' && o.sprites !== null ? o.sprites : {};
    for (const [name, item] of Object.entries(object(o.sprites, 'scene.sprites', Object.keys(table)))) {
      sprites[name] = parseSprite(item, `scene.sprites.${name}`);
    }
  }
  return {
    version: 1,
    type: 'grid',
    name: string(o.name, 'scene.name'),
    fov: optionalNumber(o.fov, 'scene.fov', { min: 20, max: 140 }) ?? 66,
    camera: parseCamera(o.camera, 'scene.camera'),
    path: parsePath(o.path, 'scene.path'),
    map: { image: assetPath(map.image, 'scene.map.image'), legend: assetPath(map.legend, 'scene.map.legend') },
    walls: typeTable(o.walls, 'scene.walls', parseWall),
    doors: typeTable(o.doors, 'scene.doors', parseDoor),
    sprites,
    floor: parseSurface(o.floor, 'scene.floor', '#3b3b3b'),
    ceiling: parseSurface(o.ceiling, 'scene.ceiling', '#1e1e24'),
    lighting: {
      sideShade: optionalNumber(lighting.sideShade, 'scene.lighting.sideShade', { min: 0, max: 1 }) ?? 0.75,
      fog: parseFog(lighting.fog, 'scene.lighting.fog'),
    },
  };
}

function parseTerrain(o: Json): TerrainSceneDescription {
  object(o, 'scene', [...COMMON_FIELDS, 'terrain']);
  const t = object(o.terrain, 'scene.terrain', ['heightmap', 'colormap', 'heightScale', 'drawDistance', 'sky', 'fog']);
  const camera = parseCamera(o.camera, 'scene.camera');
  if (!camera || camera.x === undefined || camera.y === undefined) {
    fail('scene.camera', 'terrain scenes need a camera with at least x and y');
  }
  return {
    version: 1,
    type: 'terrain',
    name: string(o.name, 'scene.name'),
    fov: optionalNumber(o.fov, 'scene.fov', { min: 20, max: 140 }) ?? 90,
    camera,
    path: parsePath(o.path, 'scene.path'),
    terrain: {
      heightmap: assetPath(t.heightmap, 'scene.terrain.heightmap'),
      colormap: assetPath(t.colormap, 'scene.terrain.colormap'),
      heightScale: optionalNumber(t.heightScale, 'scene.terrain.heightScale', { above: 0 }) ?? 1,
      drawDistance: optionalNumber(t.drawDistance, 'scene.terrain.drawDistance', { above: 0 }) ?? 400,
      sky: t.sky === undefined ? '#8fb8e8' : color(t.sky, 'scene.terrain.sky'),
      fog: parseFog(t.fog, 'scene.terrain.fog'),
    },
  };
}

/**
 * Validates a parsed JSON document as a scene description and fills in
 * defaults. Errors are `SceneError`s whose message starts with the path of
 * the offending field, for example `scene.walls.3.color: expected a hex colour`.
 */
export function parseSceneDescription(json: unknown): SceneDescription {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    fail('scene', `expected an object, got ${show(json)}`);
  }
  const o = json as Json;
  if (o.version !== 1) fail('scene.version', `unsupported version ${show(o.version)}; this build reads version 1`);
  const type = oneOf(o.type, 'scene.type', ['grid', 'terrain']);
  return type === 'grid' ? parseGrid(o) : parseTerrain(o);
}

/** Validates `scenes/index.json`. */
export function parseSceneIndex(json: unknown): SceneIndexEntry[] {
  const o = object(json, 'index', ['scenes']);
  if (!Array.isArray(o.scenes)) fail('index.scenes', 'expected an array');
  const seen = new Set<string>();
  return o.scenes.map((raw, index): SceneIndexEntry => {
    const at = `index.scenes[${index}]`;
    const e = object(raw, at, ['id', 'title', 'file', 'requires']);
    const id = string(e.id, `${at}.id`);
    if (!/^[a-z0-9-]+$/.test(id)) fail(`${at}.id`, 'ids may only contain lowercase letters, digits and dashes');
    if (seen.has(id)) fail(`${at}.id`, `duplicate scene id "${id}"`);
    seen.add(id);
    const requires = e.requires ?? [];
    if (!Array.isArray(requires)) fail(`${at}.requires`, 'expected an array of feature names');
    return {
      id,
      title: string(e.title, `${at}.title`),
      file: assetPath(e.file, `${at}.file`),
      requires: requires.map((r, i) => oneOf(r, `${at}.requires[${i}]`, FEATURE_NAMES)),
    };
  });
}

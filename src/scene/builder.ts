import type { CameraPose } from '../camera/camera';
import type { CameraPath } from '../camera/path';
import { type Bitmap, createBitmap } from '../core/bitmap';
import { type Packed, pack } from '../core/color';
import { degToRad } from '../core/math';
import { type TextPlanOptions, floorPlanFromText } from '../map/text';
import type { Heightfield } from '../terrain/heightfield';
import { DEFAULT_DOOR_COLOR, assembleGridScene } from './assemble';
import type { DoorStyle, Fog, GridScene, Lighting, SpriteStyle, SurfaceStyle, TerrainScene, WallStyle } from './types';

export interface GridSceneSpec {
  /** Text map rows; see `floorPlanFromText` for the characters. */
  rows: readonly string[];
  name?: string;
  /** Horizontal field of view in degrees. */
  fovDegrees?: number;
  /** Wall styles keyed by wall type. */
  walls?: Record<number, Partial<WallStyle>>;
  door?: Partial<DoorStyle>;
  /** Map characters that spawn sprites, e.g. `{ b: 'barrel' }`. */
  spriteChars?: TextPlanOptions['sprites'];
  /** Sprite styles keyed by name. */
  sprites?: Record<string, Partial<Omit<SpriteStyle, 'name'>>>;
  floor?: Partial<SurfaceStyle>;
  ceiling?: Partial<SurfaceStyle>;
  /** Defaults to no fog and no side shading, so colours come out exact. */
  lighting?: Partial<Lighting>;
  path?: CameraPath;
}

/**
 * Builds a grid scene in memory from a text map, without touching the
 * filesystem. Unspecified styling takes neutral defaults; lighting defaults
 * to "off" (no fog, no side shading), which suits analytical tests.
 */
export function buildGridScene(spec: GridSceneSpec): GridScene {
  const plan = floorPlanFromText(spec.rows, { sprites: spec.spriteChars });
  const walls: (WallStyle | undefined)[] = [];
  for (const [key, wall] of Object.entries(spec.walls ?? {})) {
    walls[Number(key)] = { color: wall.color ?? pack(200, 200, 200), texture: wall.texture ?? null };
  }
  const spriteStyles: Record<string, SpriteStyle> = {};
  for (const [name, sprite] of Object.entries(spec.sprites ?? {})) {
    spriteStyles[name] = {
      name,
      texture: sprite.texture ?? null,
      color: sprite.color ?? pack(255, 0, 255),
      scale: sprite.scale ?? 1,
      anchor: sprite.anchor ?? 'floor',
    };
  }
  const door: DoorStyle = {
    color: spec.door?.color ?? DEFAULT_DOOR_COLOR,
    texture: spec.door?.texture ?? null,
    openSeconds: spec.door?.openSeconds ?? 1,
  };
  const surface = (part: Partial<SurfaceStyle> | undefined, fallback: Packed): SurfaceStyle => ({
    color: part?.color ?? fallback,
    texture: part?.texture ?? null,
    textureScale: part?.textureScale ?? 1,
  });
  return assembleGridScene(plan, {
    name: spec.name ?? 'untitled',
    fov: degToRad(spec.fovDegrees ?? 66),
    walls,
    doorStyles: [undefined, door],
    spriteStyles,
    floor: surface(spec.floor, pack(60, 60, 60)),
    ceiling: surface(spec.ceiling, pack(30, 30, 36)),
    lighting: { sideShade: spec.lighting?.sideShade ?? 1, fog: spec.lighting?.fog ?? null },
    path: spec.path ?? null,
  });
}

export interface TerrainSceneSpec {
  /** Side length of the square, tiling terrain in world units. */
  size: number;
  /** Raw 0-255 height sample for the world square at (x, y). */
  height: (x: number, y: number) => number;
  /** Ground colour for the world square at (x, y). */
  color: (x: number, y: number) => Packed;
  heightScale?: number;
  drawDistance?: number;
  sky?: Packed;
  fog?: Fog | null;
  fovDegrees?: number;
  start?: Partial<CameraPose>;
  name?: string;
  path?: CameraPath;
}

/** Builds a terrain scene in memory from two per-cell functions. */
export function buildTerrainScene(spec: TerrainSceneSpec): TerrainScene {
  const { size } = spec;
  const samples = new Uint8Array(size * size);
  const colormap: Bitmap = createBitmap(size, size);
  const pixels = new Uint32Array(colormap.data.buffer);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      samples[y * size + x] = Math.max(0, Math.min(255, Math.round(spec.height(x, y))));
      pixels[y * size + x] = spec.color(x, y);
    }
  }
  const heightfield: Heightfield = { width: size, height: size, samples, heightScale: spec.heightScale ?? 1 };
  return {
    type: 'terrain',
    name: spec.name ?? 'untitled terrain',
    fov: degToRad(spec.fovDegrees ?? 90),
    heightfield,
    colormap,
    drawDistance: spec.drawDistance ?? 400,
    sky: spec.sky ?? pack(140, 180, 230),
    fog: spec.fog ?? null,
    start: {
      x: spec.start?.x ?? size / 2,
      y: spec.start?.y ?? size / 2,
      angle: spec.start?.angle ?? 0,
      height: spec.start?.height ?? 50,
      pitch: spec.start?.pitch ?? 0,
    },
    path: spec.path ?? null,
  };
}

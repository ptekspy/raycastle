import type { CameraPath } from '../camera/path';
import type { Bitmap } from '../core/bitmap';
import { type Packed, packRgb, parseHex } from '../core/color';
import { MapError, SceneError } from '../core/errors';
import { degToRad } from '../core/math';
import { loadFloorPlan } from '../map/floorplan';
import { parseLegend } from '../map/legend';
import { heightfieldFromBitmap } from '../terrain/heightfield';
import { assembleGridScene } from './assemble';
import type {
  FogDescription,
  GridSceneDescription,
  PathDescription,
  SceneDescription,
  SceneIndexEntry,
  SurfaceDescription,
  TerrainSceneDescription,
} from './description';
import { parseSceneDescription, parseSceneIndex } from './parse';
import type { DoorStyle, Fog, GridScene, Scene, SpriteStyle, SurfaceStyle, TerrainScene, WallStyle } from './types';

/**
 * Where scene files, images and legends come from. Paths are relative to the
 * assets root. Node reads the filesystem; the browser fetches over HTTP.
 */
export interface AssetSource {
  bitmap(path: string): Promise<Bitmap>;
  json(path: string): Promise<unknown>;
}

function hex(text: string): Packed {
  // Descriptions are validated before loading, so the colour always parses.
  return packRgb(parseHex(text) ?? { r: 255, g: 0, b: 255 });
}

function fogOf(fog: FogDescription | undefined): Fog | null {
  return fog ? { color: hex(fog.color), start: fog.start, end: fog.end } : null;
}

function pathOf(path: PathDescription | undefined, defaultHeight: number): CameraPath | null {
  if (!path) return null;
  return {
    interpolation: path.interpolation,
    keyframes: path.keyframes.map((k) => ({
      t: k.t,
      x: k.x,
      y: k.y,
      angle: degToRad(k.angle),
      height: k.height ?? defaultHeight,
      pitch: k.pitch ?? 0,
    })),
    events: path.events.map((e) => ({ t: e.t, type: e.type, cellX: e.cell[0], cellY: e.cell[1] })),
  };
}

/** Caches bitmaps so a texture shared by several styles is decoded once. */
class TextureCache {
  private readonly pending = new Map<string, Promise<Bitmap>>();

  constructor(private readonly assets: AssetSource) {}

  get(path: string | undefined): Promise<Bitmap | null> {
    if (path === undefined) return Promise.resolve(null);
    let loading = this.pending.get(path);
    if (!loading) {
      loading = this.assets.bitmap(path);
      this.pending.set(path, loading);
    }
    return loading;
  }
}

async function surfaceOf(surface: SurfaceDescription, textures: TextureCache): Promise<SurfaceStyle> {
  return {
    color: hex(surface.color),
    texture: await textures.get(surface.texture),
    textureScale: surface.textureScale,
  };
}

async function loadGridScene(desc: GridSceneDescription, assets: AssetSource): Promise<GridScene> {
  const textures = new TextureCache(assets);
  const [image, legendJson] = await Promise.all([assets.bitmap(desc.map.image), assets.json(desc.map.legend)]);
  const legend = parseLegend(legendJson, desc.map.legend);
  let plan;
  try {
    plan = loadFloorPlan(image, legend);
  } catch (cause) {
    if (cause instanceof MapError) {
      throw new MapError(cause.issues.map((issue) => ({ ...issue, message: `${desc.map.image}: ${issue.message}` })));
    }
    throw cause;
  }

  const walls: (WallStyle | undefined)[] = [];
  for (const [key, wall] of Object.entries(desc.walls)) {
    walls[Number(key)] = { color: hex(wall.color), texture: await textures.get(wall.texture) };
  }
  const doorStyles: (DoorStyle | undefined)[] = [];
  for (const [key, door] of Object.entries(desc.doors)) {
    doorStyles[Number(key)] = {
      color: hex(door.color),
      texture: await textures.get(door.texture),
      openSeconds: door.openSeconds,
    };
  }
  const spriteStyles: Record<string, SpriteStyle> = {};
  for (const [name, sprite] of Object.entries(desc.sprites)) {
    spriteStyles[name] = {
      name,
      color: hex(sprite.color),
      texture: await textures.get(sprite.texture),
      scale: sprite.scale,
      anchor: sprite.anchor,
    };
  }

  return assembleGridScene(plan, {
    name: desc.name,
    fov: degToRad(desc.fov),
    walls,
    doorStyles,
    spriteStyles,
    floor: await surfaceOf(desc.floor, textures),
    ceiling: await surfaceOf(desc.ceiling, textures),
    lighting: { sideShade: desc.lighting.sideShade, fog: fogOf(desc.lighting.fog) },
    start: {
      x: desc.camera?.x,
      y: desc.camera?.y,
      angle: desc.camera?.angle === undefined ? undefined : degToRad(desc.camera.angle),
    },
    path: pathOf(desc.path, 0.5),
  });
}

async function loadTerrainScene(desc: TerrainSceneDescription, assets: AssetSource): Promise<TerrainScene> {
  const [heightmap, colormap] = await Promise.all([
    assets.bitmap(desc.terrain.heightmap),
    assets.bitmap(desc.terrain.colormap),
  ]);
  if (heightmap.width !== colormap.width || heightmap.height !== colormap.height) {
    throw new SceneError(
      'scene.terrain.colormap',
      `colour map is ${colormap.width}x${colormap.height} but the heightmap is ${heightmap.width}x${heightmap.height}; they must match`,
    );
  }
  const camera = desc.camera ?? {};
  const height = camera.height ?? 50;
  return {
    type: 'terrain',
    name: desc.name,
    fov: degToRad(desc.fov),
    heightfield: heightfieldFromBitmap(heightmap, desc.terrain.heightScale),
    colormap,
    drawDistance: desc.terrain.drawDistance,
    sky: hex(desc.terrain.sky),
    fog: fogOf(desc.terrain.fog),
    start: {
      x: camera.x ?? 0,
      y: camera.y ?? 0,
      angle: degToRad(camera.angle ?? 0),
      height,
      pitch: camera.pitch ?? 0,
    },
    path: pathOf(desc.path, height),
  };
}

/** Resolves a validated description into a runtime scene, loading its images. */
export function loadScene(description: SceneDescription, assets: AssetSource): Promise<Scene> {
  return description.type === 'grid' ? loadGridScene(description, assets) : loadTerrainScene(description, assets);
}

/** Reads, validates and loads a scene file. */
export async function loadSceneFile(file: string, assets: AssetSource): Promise<Scene> {
  return loadScene(parseSceneDescription(await assets.json(file)), assets);
}

export async function loadSceneIndex(assets: AssetSource): Promise<SceneIndexEntry[]> {
  return parseSceneIndex(await assets.json('scenes/index.json'));
}

/** Loads a scene by its id in `scenes/index.json`, with a helpful error for unknown ids. */
export async function loadSceneById(id: string, assets: AssetSource): Promise<Scene> {
  const index = await loadSceneIndex(assets);
  const entry = index.find((e) => e.id === id);
  if (!entry) {
    throw new SceneError('scene', `unknown scene "${id}"; available scenes: ${index.map((e) => e.id).join(', ')}`);
  }
  return loadSceneFile(entry.file, assets);
}

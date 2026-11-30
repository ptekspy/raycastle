import type { Bitmap } from '../core/bitmap';
import { Prng } from '../core/prng';
import { floorPlanToBitmap } from '../map/floorplan';
import { LEGEND_JSON, courtyardMap, gatehouseMap, keepMap, mazeMap, sharedLegend } from './maps';
import { allScenes } from './scenes';
import { terrainColormap, terrainHeightmap } from './terrain';
import {
  barrelSprite,
  brickTexture,
  ceilingTexture,
  doorTexture,
  floorTexture,
  lampSprite,
  pillarSprite,
  stoneTexture,
  woodTexture,
} from './textures';

/** The single seed every generated asset derives from. */
export const ASSET_SEED = 'raycastle-assets-v1';

export type GeneratedAsset =
  | { path: string; kind: 'png'; bitmap: Bitmap }
  | { path: string; kind: 'json'; value: unknown };

/** Serialises a JSON asset exactly as it is written to disk. */
export function assetJsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/**
 * Produces every file under `assets/`: map images and their legend,
 * textures, sprites, the terrain pair, and the scene descriptions with their
 * index. Fully deterministic; `npm run generate` writes the result to disk
 * and a unit test checks the checked-in files still match.
 */
export function generateAssets(seed: string = ASSET_SEED): GeneratedAsset[] {
  const root = new Prng(seed);
  const tag = (name: string): string => `${seed}/${name}`;
  const legend = sharedLegend();
  const maps = {
    keep: keepMap(),
    maze: mazeMap(root.fork('maze'), 10, 7),
    courtyard: courtyardMap(),
    gatehouse: gatehouseMap(),
  };
  const heightmap = terrainHeightmap(tag('terrain'));
  const assets: GeneratedAsset[] = [
    { path: 'maps/legend.json', kind: 'json', value: LEGEND_JSON },
    { path: 'maps/keep.png', kind: 'png', bitmap: floorPlanToBitmap(maps.keep.plan, legend) },
    { path: 'maps/maze.png', kind: 'png', bitmap: floorPlanToBitmap(maps.maze.plan, legend) },
    { path: 'maps/courtyard.png', kind: 'png', bitmap: floorPlanToBitmap(maps.courtyard.plan, legend) },
    { path: 'maps/gatehouse.png', kind: 'png', bitmap: floorPlanToBitmap(maps.gatehouse.plan, legend) },
    { path: 'textures/brick.png', kind: 'png', bitmap: brickTexture(tag('brick')) },
    { path: 'textures/stone.png', kind: 'png', bitmap: stoneTexture(tag('stone')) },
    { path: 'textures/wood.png', kind: 'png', bitmap: woodTexture(tag('wood')) },
    { path: 'textures/door.png', kind: 'png', bitmap: doorTexture(tag('door')) },
    { path: 'textures/floor.png', kind: 'png', bitmap: floorTexture(tag('floor')) },
    { path: 'textures/ceiling.png', kind: 'png', bitmap: ceilingTexture(tag('ceiling')) },
    { path: 'textures/barrel.png', kind: 'png', bitmap: barrelSprite(tag('barrel')) },
    { path: 'textures/pillar.png', kind: 'png', bitmap: pillarSprite(tag('pillar')) },
    { path: 'textures/lamp.png', kind: 'png', bitmap: lampSprite(tag('lamp')) },
    { path: 'terrain/valley-height.png', kind: 'png', bitmap: heightmap },
    { path: 'terrain/valley-color.png', kind: 'png', bitmap: terrainColormap(heightmap) },
  ];
  const scenes = allScenes(maps);
  for (const scene of scenes) {
    assets.push({ path: scene.entry.file, kind: 'json', value: scene.description });
  }
  assets.push({ path: 'scenes/index.json', kind: 'json', value: { scenes: scenes.map((scene) => scene.entry) } });
  return assets;
}

import { type Keyframe, type Waypoint, keyframesFromWaypoints, sampleCameraPath } from '../camera/path';
import { radToDeg } from '../core/math';
import type { FloorPlan } from '../map/floorplan';
import type {
  GridSceneDescription,
  KeyframeDescription,
  PathDescription,
  PathEventDescription,
  SceneIndexEntry,
  TerrainSceneDescription,
} from '../scene/description';
import type { AuthoredMap } from './maps';
import { TERRAIN_SIZE } from './terrain';

const round = (value: number): number => Math.round(value * 1000) / 1000;

function describeKeyframes(frames: readonly Keyframe[], withAltitude: boolean): KeyframeDescription[] {
  return frames.map((frame) => {
    const out: KeyframeDescription = { t: round(frame.t), x: round(frame.x), y: round(frame.y), angle: round(radToDeg(frame.angle)) };
    if (withAltitude) {
      out.height = round(frame.height);
      out.pitch = round(frame.pitch);
    }
    return out;
  });
}

/**
 * Schedules a door to open as the touring camera approaches it and to close
 * again once the camera has moved on, by sampling the tour for the first
 * moment it comes within `reach` cells of each door.
 */
export function doorEventsForTour(plan: FloorPlan, frames: readonly Keyframe[], reach = 2.2, holdSeconds = 4.5): PathEventDescription[] {
  const duration = (frames[frames.length - 1] as Keyframe).t;
  const path = { keyframes: [...frames], interpolation: 'linear' as const, events: [] };
  const events: PathEventDescription[] = [];
  for (const door of plan.map.doors) {
    for (let t = 0; t <= duration; t += 0.05) {
      const pose = sampleCameraPath(path, t);
      if (Math.hypot(pose.x - (door.cellX + 0.5), pose.y - (door.cellY + 0.5)) > reach) continue;
      events.push({ t: round(t), type: 'toggleDoor', cell: [door.cellX, door.cellY] });
      if (t + holdSeconds < duration) {
        events.push({ t: round(t + holdSeconds), type: 'toggleDoor', cell: [door.cellX, door.cellY] });
      }
      break;
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

function tourPath(map: AuthoredMap, speed: number, withDoors: boolean): PathDescription {
  const frames = keyframesFromWaypoints(map.tour, speed);
  return {
    interpolation: 'linear',
    keyframes: describeKeyframes(frames, false),
    events: withDoors ? doorEventsForTour(map.plan, frames) : [],
  };
}

const WALL_COLORS: Record<string, string> = { '1': '#9a9aa2', '2': '#a8452f', '3': '#96693c', '4': '#4a66b8' };
const WALL_TEXTURES: Record<string, string> = {
  '1': 'textures/stone.png',
  '2': 'textures/brick.png',
  '3': 'textures/wood.png',
  '4': 'textures/stone.png',
};

interface GridSceneRecipe {
  name: string;
  mapImage: string;
  map: AuthoredMap;
  speed: number;
  textures?: boolean;
  surfaces?: boolean;
  sprites?: boolean;
  doors?: boolean;
  fog?: { color: string; start: number; end: number };
}

/** Builds a grid scene description from a map and a list of features to dress it with. */
export function gridSceneDescription(recipe: GridSceneRecipe): GridSceneDescription {
  const walls: GridSceneDescription['walls'] = {};
  for (const [type, color] of Object.entries(WALL_COLORS)) {
    walls[type] = recipe.textures ? { color, texture: WALL_TEXTURES[type] } : { color };
  }
  const scene: GridSceneDescription = {
    version: 1,
    name: recipe.name,
    type: 'grid',
    fov: 66,
    map: { image: recipe.mapImage, legend: 'maps/legend.json' },
    walls,
    doors: {},
    sprites: {},
    floor: recipe.surfaces
      ? { color: '#5a544e', texture: 'textures/floor.png', textureScale: 2 }
      : { color: '#5a544e', textureScale: 1 },
    ceiling: recipe.surfaces
      ? { color: '#3c3644', texture: 'textures/ceiling.png', textureScale: 2 }
      : { color: '#3c3644', textureScale: 1 },
    lighting: { sideShade: 0.72, fog: recipe.fog },
    path: tourPath(recipe.map, recipe.speed, recipe.doors ?? false),
  };
  if (recipe.doors) {
    scene.doors['1'] = { color: '#5f6e82', texture: recipe.textures ? 'textures/door.png' : undefined, openSeconds: 1 };
  }
  if (recipe.sprites) {
    scene.sprites = {
      barrel: { color: '#a0693a', texture: 'textures/barrel.png', scale: 0.55, anchor: 'floor' },
      pillar: { color: '#c8c4b9', texture: 'textures/pillar.png', scale: 1, anchor: 'floor' },
      lamp: { color: '#ffd778', texture: 'textures/lamp.png', scale: 0.4, anchor: 'ceiling' },
    };
  }
  return scene;
}

/** The fly-over scene for the generated terrain: one loop around the map at altitude. */
export function valleySceneDescription(): TerrainSceneDescription {
  const s = TERRAIN_SIZE;
  const loop: Waypoint[] = [
    { x: s * 0.2, y: s * 0.2, height: 150, pitch: -0.12 },
    { x: s * 0.8, y: s * 0.25, height: 135, pitch: -0.16 },
    { x: s * 0.85, y: s * 0.75, height: 150, pitch: -0.1 },
    { x: s * 0.3, y: s * 0.85, height: 140, pitch: -0.18 },
    { x: s * 0.2, y: s * 0.2, height: 150, pitch: -0.12 },
  ];
  const frames = keyframesFromWaypoints(loop, 40, 0);
  const first = frames[0] as Keyframe;
  return {
    version: 1,
    name: 'Valley fly-over',
    type: 'terrain',
    fov: 90,
    camera: { x: first.x, y: first.y, angle: round(radToDeg(first.angle)), height: first.height, pitch: first.pitch },
    terrain: {
      heightmap: 'terrain/valley-height.png',
      colormap: 'terrain/valley-color.png',
      heightScale: 0.45,
      drawDistance: 420,
      sky: '#8fb8e8',
      fog: { color: '#8fb8e8', start: 220, end: 420 },
    },
    path: { interpolation: 'catmull', keyframes: describeKeyframes(frames, true), events: [] },
  };
}

export interface SceneFile {
  entry: SceneIndexEntry;
  description: GridSceneDescription | TerrainSceneDescription;
}

/** Every scene shipped under `assets/scenes`, in the order the viewers list them. */
export function allScenes(maps: { keep: AuthoredMap; maze: AuthoredMap; courtyard: AuthoredMap; gatehouse: AuthoredMap }): SceneFile[] {
  const fog = { color: '#0c0c12', start: 3, end: 16 };
  const grid = (id: string, title: string, requires: string[], recipe: GridSceneRecipe): SceneFile => ({
    entry: { id, title, file: `scenes/${id}.json`, requires },
    description: gridSceneDescription(recipe),
  });
  return [
    grid('flat-keep', 'Keep (flat walls)', [], { name: 'Keep', mapImage: 'maps/keep.png', map: maps.keep, speed: 2.5, fog }),
    grid('flat-maze', 'Maze (flat walls)', [], { name: 'Maze', mapImage: 'maps/maze.png', map: maps.maze, speed: 3, fog }),
    grid('textured-keep', 'Keep (textured walls)', ['textures'], {
      name: 'Textured keep',
      mapImage: 'maps/keep.png',
      map: maps.keep,
      speed: 2.5,
      textures: true,
      fog,
    }),
    grid('tiled-keep', 'Keep (floor and ceiling)', ['textures', 'floorCeiling'], {
      name: 'Tiled keep',
      mapImage: 'maps/keep.png',
      map: maps.keep,
      speed: 2.5,
      textures: true,
      surfaces: true,
      fog,
    }),
    grid('courtyard', 'Courtyard (sprites)', ['textures', 'floorCeiling', 'sprites'], {
      name: 'Courtyard',
      mapImage: 'maps/courtyard.png',
      map: maps.courtyard,
      speed: 2.5,
      textures: true,
      surfaces: true,
      sprites: true,
      fog,
    }),
    grid('gatehouse', 'Gatehouse (doors)', ['textures', 'floorCeiling', 'sprites', 'doors'], {
      name: 'Gatehouse',
      mapImage: 'maps/gatehouse.png',
      map: maps.gatehouse,
      speed: 1.8,
      textures: true,
      surfaces: true,
      sprites: true,
      doors: true,
      fog,
    }),
    {
      entry: { id: 'valley', title: 'Valley fly-over (terrain)', file: 'scenes/valley.json', requires: ['terrain'] },
      description: valleySceneDescription(),
    },
  ];
}

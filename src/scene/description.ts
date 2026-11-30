import type { PathInterpolation } from '../camera/path';
import type { SpriteAnchor } from './types';

/**
 * The on-disk scene format (JSON), after validation and default-filling by
 * `parseSceneDescription`. Angles are in degrees and colours are hex strings
 * here; asset paths are relative to the assets root. `loadScene` turns a
 * description into a runtime `Scene`.
 */
export type SceneDescription = GridSceneDescription | TerrainSceneDescription;

export interface CameraDescription {
  x?: number;
  y?: number;
  /** Degrees clockwise from east. */
  angle?: number;
  height?: number;
  pitch?: number;
}

export interface KeyframeDescription {
  t: number;
  x: number;
  y: number;
  angle: number;
  height?: number;
  pitch?: number;
}

export interface PathEventDescription {
  t: number;
  type: 'toggleDoor';
  cell: [number, number];
}

export interface PathDescription {
  interpolation: PathInterpolation;
  keyframes: KeyframeDescription[];
  events: PathEventDescription[];
}

export interface FogDescription {
  color: string;
  start: number;
  end: number;
}

export interface WallDescription {
  color: string;
  texture?: string;
}

export interface DoorDescription {
  color: string;
  texture?: string;
  openSeconds: number;
}

export interface SpriteDescription {
  color: string;
  texture?: string;
  scale: number;
  anchor: SpriteAnchor;
}

export interface SurfaceDescription {
  color: string;
  texture?: string;
  textureScale: number;
}

interface DescriptionCommon {
  version: 1;
  name: string;
  /** Horizontal field of view in degrees. */
  fov: number;
  camera?: CameraDescription;
  path?: PathDescription;
}

export interface GridSceneDescription extends DescriptionCommon {
  type: 'grid';
  map: { image: string; legend: string };
  /** Keyed by wall type ("1", "2", ...). */
  walls: Record<string, WallDescription>;
  /** Keyed by door type. */
  doors: Record<string, DoorDescription>;
  /** Keyed by the sprite names used in the map legend. */
  sprites: Record<string, SpriteDescription>;
  floor: SurfaceDescription;
  ceiling: SurfaceDescription;
  lighting: { sideShade: number; fog?: FogDescription };
}

export interface TerrainSceneDescription extends DescriptionCommon {
  type: 'terrain';
  terrain: {
    heightmap: string;
    colormap: string;
    heightScale: number;
    drawDistance: number;
    sky: string;
    fog?: FogDescription;
  };
}

/** One row of `scenes/index.json`, the list the viewers and CLIs offer. */
export interface SceneIndexEntry {
  id: string;
  title: string;
  /** Scene file path relative to the assets root. */
  file: string;
  /** Stubbed features the scene needs to render in full. */
  requires: string[];
}

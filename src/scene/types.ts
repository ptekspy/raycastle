import type { CameraPose } from '../camera/camera';
import type { CameraPath } from '../camera/path';
import type { Bitmap } from '../core/bitmap';
import type { Packed } from '../core/color';
import type { GridMap } from '../map/grid';
import type { Heightfield } from '../terrain/heightfield';

/** How one wall type looks. `texture` is used when the textures feature is on. */
export interface WallStyle {
  color: Packed;
  texture: Bitmap | null;
}

/** How one door type looks and how fast it moves. */
export interface DoorStyle {
  color: Packed;
  texture: Bitmap | null;
  openSeconds: number;
}

/**
 * The floor or the ceiling. With a texture, the texel shown at world point
 * (wx, wy) is `texture[floor(fract(wx / textureScale) * width),
 * floor(fract(wy / textureScale) * height)]`: the texture repeats every
 * `textureScale` world units and its top-left texel sits at the world origin.
 */
export interface SurfaceStyle {
  color: Packed;
  texture: Bitmap | null;
  textureScale: number;
}

export type SpriteAnchor = 'floor' | 'center' | 'ceiling';

/** A kind of billboard sprite. */
export interface SpriteStyle {
  name: string;
  /** Billboard image; texels with alpha below 128 are see-through. Null draws a solid `color` quad. */
  texture: Bitmap | null;
  color: Packed;
  /** World height of the billboard, in wall heights. Width follows the texture's aspect ratio. */
  scale: number;
  /** `floor` stands the sprite on the floor, `ceiling` hangs it, `center` floats it at eye level. */
  anchor: SpriteAnchor;
}

/** One billboard in the world. */
export interface Sprite {
  x: number;
  y: number;
  style: SpriteStyle;
}

/** Linear distance fog: none before `start`, full `color` from `end` on. */
export interface Fog {
  color: Packed;
  start: number;
  end: number;
}

export interface Lighting {
  /**
   * Brightness multiplier for wall faces that run east-west (hit by a ray
   * crossing a horizontal grid line); faces running north-south stay at full
   * brightness. 1 disables side shading.
   */
  sideShade: number;
  fog: Fog | null;
}

interface SceneCommon {
  name: string;
  /** Full horizontal field of view in radians. */
  fov: number;
  /** Where the camera starts. */
  start: CameraPose;
  path: CameraPath | null;
}

export interface GridScene extends SceneCommon {
  type: 'grid';
  map: GridMap;
  /** Indexed by wall type; missing entries fall back to a generated colour. */
  walls: (WallStyle | undefined)[];
  /** Indexed by door type. */
  doorStyles: (DoorStyle | undefined)[];
  sprites: Sprite[];
  floor: SurfaceStyle;
  ceiling: SurfaceStyle;
  lighting: Lighting;
}

export interface TerrainScene extends SceneCommon {
  type: 'terrain';
  heightfield: Heightfield;
  /** Ground colour per heightfield sample; same dimensions as the heightfield. */
  colormap: Bitmap;
  /** Farthest depth, in world units, at which terrain is drawn. */
  drawDistance: number;
  sky: Packed;
  fog: Fog | null;
}

export type Scene = GridScene | TerrainScene;

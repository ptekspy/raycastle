import type { Camera } from '../camera/camera';
import type { Framebuffer } from '../core/framebuffer';
import type { Scene } from '../scene/types';
import { renderTerrain } from '../terrain/voxel';
import { type FeatureFlags, resolveFeatures } from './features';
import { type GridRenderState, createGridRenderState, renderGridScene } from './grid-renderer';
import { drawTerrainMap } from './minimap';

export interface RenderOptions {
  /** Feature switches; anything omitted is on. */
  features?: Partial<FeatureFlags>;
}

/**
 * Renders frames of any scene type into a framebuffer and keeps the scratch
 * buffers (notably the z-buffer) alive between frames.
 */
export class Renderer {
  readonly features: FeatureFlags;
  private grid: GridRenderState | null = null;

  constructor(options: RenderOptions = {}) {
    this.features = resolveFeatures(options.features);
  }

  /**
   * Per-column wall depth from the most recent grid frame; empty before the
   * first one. Indexed by screen column.
   */
  get zBuffer(): Float64Array {
    return this.grid ? this.grid.zBuffer : new Float64Array(0);
  }

  /** Draws one frame. Every pixel of `target` is overwritten. */
  render(target: Framebuffer, scene: Scene, camera: Camera): void {
    if (scene.type === 'terrain') {
      if (this.features.terrain) renderTerrain(target, scene, camera);
      else drawTerrainMap(target, scene, camera);
      return;
    }
    if (!this.grid) this.grid = createGridRenderState(target.width);
    renderGridScene(target, scene, camera, this.grid, this.features);
  }
}

/** One-shot convenience wrapper around `Renderer`. */
export function renderFrame(target: Framebuffer, scene: Scene, camera: Camera, options: RenderOptions = {}): void {
  new Renderer(options).render(target, scene, camera);
}

/** Which stubbed features a scene would exercise when rendered with everything on. */
export function featuresUsedBy(scene: Scene): (keyof FeatureFlags)[] {
  if (scene.type === 'terrain') return ['terrain'];
  const used: (keyof FeatureFlags)[] = [];
  const textured =
    scene.walls.some((wall) => wall?.texture) ||
    (scene.map.doors.length > 0 && scene.doorStyles.some((door) => door?.texture));
  if (textured) used.push('textures');
  if (scene.floor.texture || scene.ceiling.texture) used.push('floorCeiling');
  if (scene.sprites.length > 0) used.push('sprites');
  if (scene.map.doors.length > 0) used.push('doors');
  return used;
}

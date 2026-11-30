import { Framebuffer } from '../core/framebuffer';
import type { FeatureFlags } from '../render/features';
import { Renderer } from '../render/renderer';
import type { Scene } from '../scene/types';
import { SceneRunner } from '../world/simulation';

export interface SequenceOptions {
  width: number;
  height: number;
  /** Frames per second of the output; frame i shows time i / fps. */
  fps: number;
  /** Number of frames; defaults to the whole path (at least one frame). */
  frames?: number;
  features?: Partial<FeatureFlags>;
}

export interface SequenceFrame {
  index: number;
  time: number;
  /** Reused between frames: copy it (`toBitmap`) to keep it. */
  framebuffer: Framebuffer;
}

/** How many frames cover a scene's whole path at `fps`, inclusive of both ends. */
export function frameCountFor(scene: Scene, fps: number): number {
  const duration = scene.path ? (scene.path.keyframes[scene.path.keyframes.length - 1]?.t ?? 0) : 0;
  return Math.max(1, Math.floor(duration * fps + 1e-9) + 1);
}

/**
 * Renders a scene along its camera path, yielding one frame at a time.
 * Scenes without a path yield frames from the start pose. The run is fully
 * deterministic: same scene and options, same pixels.
 */
export function* renderSequence(scene: Scene, options: SequenceOptions): Generator<SequenceFrame> {
  const renderer = new Renderer({ features: options.features });
  const runner = new SceneRunner(scene, renderer.features);
  const framebuffer = new Framebuffer(options.width, options.height);
  const count = options.frames ?? frameCountFor(scene, options.fps);
  for (let index = 0; index < count; index++) {
    const time = index / options.fps;
    runner.advanceTo(time);
    renderer.render(framebuffer, scene, runner.camera);
    yield { index, time, framebuffer };
  }
}

/** Renders a sequence and returns the content hash of every frame. */
export function sequenceHashes(scene: Scene, options: SequenceOptions): string[] {
  const hashes: string[] = [];
  for (const frame of renderSequence(scene, options)) hashes.push(frame.framebuffer.hash());
  return hashes;
}

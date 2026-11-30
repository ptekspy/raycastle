import { type Camera, applyPose, createCamera } from '../camera/camera';
import { type PathEvent, pathDuration, sampleCameraPath } from '../camera/path';
import { doorAt } from '../map/grid';
import type { FeatureFlags } from '../render/features';
import type { Scene } from '../scene/types';
import { resetDoors, triggerDoor, updateDoors } from './doors';

/** Scene time advances in fixed steps of this size, whatever the frame rate. */
export const SIMULATION_STEP = 1 / 60;

/** Nearest door within `reach` cells in front of the camera, for the "use" key. */
export function doorInFront(scene: Scene, camera: Camera, reach = 1.5) {
  if (scene.type !== 'grid') return null;
  const steps = Math.ceil(reach / 0.25);
  for (let i = 1; i <= steps; i++) {
    const d = (reach * i) / steps;
    const door = doorAt(scene.map, Math.floor(camera.x + Math.cos(camera.angle) * d), Math.floor(camera.y + Math.sin(camera.angle) * d));
    if (door) return door;
  }
  return null;
}

/**
 * Plays a scene's scripted camera path: owns the clock, fires path events
 * and steps door animation. Time only moves in whole `SIMULATION_STEP`s, so
 * a run produces the same states regardless of how often frames are drawn.
 *
 * Constructing a runner rewinds the scene's doors to closed, so two runners
 * over the same scene replay identically.
 */
export class SceneRunner {
  readonly scene: Scene;
  readonly camera: Camera;
  private readonly dynamicDoors: boolean;
  private steps = 0;
  private nextEvent = 0;

  constructor(scene: Scene, features: Pick<FeatureFlags, 'doors'> = { doors: true }) {
    this.scene = scene;
    this.camera = createCamera({ ...scene.start, fov: scene.fov });
    this.dynamicDoors = features.doors && scene.type === 'grid' && scene.map.doors.length > 0;
    if (scene.type === 'grid') resetDoors(scene.map.doors);
  }

  /** Simulated seconds elapsed. */
  get time(): number {
    return this.steps * SIMULATION_STEP;
  }

  /** Length of the scripted path in seconds; 0 when the scene has none. */
  get duration(): number {
    return this.scene.path ? pathDuration(this.scene.path) : 0;
  }

  /**
   * Advances the simulation to `time` (rounded to the nearest whole step)
   * and moves the camera to the path pose for that moment. Time cannot go
   * backwards; earlier times leave the state as it is.
   */
  advanceTo(time: number): void {
    const target = Math.round(time / SIMULATION_STEP);
    while (this.steps < target) {
      this.steps++;
      this.fireEvents();
      if (this.dynamicDoors && this.scene.type === 'grid') updateDoors(this.scene.map.doors, SIMULATION_STEP);
    }
    if (this.scene.path) applyPose(this.camera, sampleCameraPath(this.scene.path, this.time));
  }

  private fireEvents(): void {
    const events: readonly PathEvent[] = this.scene.path?.events ?? [];
    while (this.nextEvent < events.length && (events[this.nextEvent] as PathEvent).t <= this.time + 1e-9) {
      const event = events[this.nextEvent++] as PathEvent;
      if (!this.dynamicDoors || this.scene.type !== 'grid') continue;
      const door = doorAt(this.scene.map, event.cellX, event.cellY);
      if (door) triggerDoor(door);
    }
  }
}

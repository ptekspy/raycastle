import { type Camera, createCamera } from '../camera/camera';
import { type Collider, type MoveInput, gridCollider, stepFlyCamera, stepPlayer } from '../camera/player';
import type { FeatureName } from '../core/errors';
import type { Framebuffer } from '../core/framebuffer';
import { FallbackRenderer } from '../render/fallback';
import type { FeatureFlags } from '../render/features';
import type { Scene } from '../scene/types';
import { resetDoors, triggerDoor, updateDoors } from './doors';
import { doorInFront } from './simulation';

/**
 * One interactive visit to a scene, shared by the browser and terminal
 * viewers: a free camera driven by `MoveInput`, door interaction, and a
 * renderer that degrades gracefully while features are unimplemented.
 */
export class InteractiveSession {
  readonly scene: Scene;
  readonly camera: Camera;
  readonly renderer: FallbackRenderer;
  private readonly solidCollider: Collider | null;
  private readonly doorCollider: Collider | null;

  constructor(scene: Scene, features?: Partial<FeatureFlags>) {
    this.scene = scene;
    this.camera = createCamera({ ...scene.start, fov: scene.fov });
    this.renderer = new FallbackRenderer(features);
    if (scene.type === 'grid') {
      resetDoors(scene.map.doors);
      this.solidCollider = gridCollider(scene.map, false);
      this.doorCollider = gridCollider(scene.map, true);
    } else {
      this.solidCollider = null;
      this.doorCollider = null;
    }
  }

  /** Features the scene wanted that turned out to be unimplemented. */
  get unavailable(): readonly FeatureName[] {
    return this.renderer.unavailable;
  }

  private get dynamicDoors(): boolean {
    return this.scene.type === 'grid' && this.scene.map.doors.length > 0 && this.renderer.features.doors;
  }

  /** Advances doors and moves the camera by `dt` seconds of input. */
  step(input: MoveInput, dt: number): void {
    const { scene, camera } = this;
    if (scene.type === 'terrain') {
      stepFlyCamera(camera, input, dt, scene.heightfield);
      return;
    }
    if (this.dynamicDoors) this.renderer.guard(() => updateDoors(scene.map.doors, dt), undefined);
    const before = { x: camera.x, y: camera.y, angle: camera.angle };
    const moved = this.renderer.guard(() => {
      stepPlayer(camera, input, dt, (this.dynamicDoors ? this.doorCollider : this.solidCollider) as Collider);
      return true;
    }, false);
    if (!moved) {
      // Door collision turned out to be unimplemented mid-step: redo the step with solid doors.
      Object.assign(camera, before);
      stepPlayer(camera, input, dt, this.solidCollider as Collider);
    }
  }

  /** The "use" action: opens or closes the door the camera is facing. Returns whether one was triggered. */
  use(): boolean {
    if (!this.dynamicDoors) return false;
    const door = doorInFront(this.scene, this.camera);
    if (!door) return false;
    return this.renderer.guard(() => {
      triggerDoor(door);
      return true;
    }, false);
  }

  render(target: Framebuffer): void {
    this.renderer.render(target, this.scene, this.camera);
  }
}

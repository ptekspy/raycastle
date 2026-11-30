import type { Camera } from '../camera/camera';
import { type FeatureName, NotImplementedError } from '../core/errors';
import type { Framebuffer } from '../core/framebuffer';
import type { Scene } from '../scene/types';
import { type FeatureFlags, resolveFeatures } from './features';
import { Renderer } from './renderer';

/**
 * A renderer for interactive viewers that must keep working while features
 * are missing. When a stubbed feature throws `NotImplementedError`, that
 * feature is switched off, remembered in `unavailable`, and the frame is
 * drawn again without it. Any other error propagates.
 */
export class FallbackRenderer {
  /** Features that turned out to be unimplemented, in the order discovered. */
  readonly unavailable: FeatureName[] = [];
  private flags: FeatureFlags;
  private renderer: Renderer;

  constructor(features?: Partial<FeatureFlags>) {
    this.flags = resolveFeatures(features);
    this.renderer = new Renderer({ features: this.flags });
  }

  get features(): Readonly<FeatureFlags> {
    return this.flags;
  }

  get zBuffer(): Float64Array {
    return this.renderer.zBuffer;
  }

  /** Turns a feature on or off by hand (a feature known to be unavailable stays off). */
  setFeature(feature: FeatureName, enabled: boolean): void {
    if (enabled && this.unavailable.includes(feature)) return;
    if (this.flags[feature] === enabled) return;
    this.flags = { ...this.flags, [feature]: enabled };
    this.renderer = new Renderer({ features: this.flags });
  }

  /**
   * Runs `action`; if it hits an unimplemented feature, disables the feature
   * and returns `fallback` instead. Use it around non-rendering calls into
   * stubbed code, such as door collision.
   */
  guard<T>(action: () => T, fallback: T): T {
    try {
      return action();
    } catch (error) {
      if (!(error instanceof NotImplementedError)) throw error;
      this.markUnavailable(error.feature);
      return fallback;
    }
  }

  render(target: Framebuffer, scene: Scene, camera: Camera): void {
    // Each retry disables one more feature, so this ends within a few passes.
    for (;;) {
      try {
        this.renderer.render(target, scene, camera);
        return;
      } catch (error) {
        if (!(error instanceof NotImplementedError) || !this.flags[error.feature]) throw error;
        this.markUnavailable(error.feature);
      }
    }
  }

  private markUnavailable(feature: FeatureName): void {
    if (!this.unavailable.includes(feature)) this.unavailable.push(feature);
    this.setFeature(feature, false);
  }
}

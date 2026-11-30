import { applyPose } from '../camera/camera';
import { inputFromKeys } from '../camera/controls';
import { type FeatureName, FEATURE_NAMES } from '../core/errors';
import { Framebuffer } from '../core/framebuffer';
import { FpsCounter } from '../output/fps';
import { drawGridMinimap, drawTerrainMap } from '../render/minimap';
import { featuresUsedBy } from '../render/renderer';
import type { Scene } from '../scene/types';
import { InteractiveSession } from '../world/session';
import { SceneRunner } from '../world/simulation';

export interface ViewerElements {
  view: HTMLCanvasElement;
  minimap: HTMLCanvasElement;
  fps: HTMLElement;
  notice: HTMLElement;
  features: HTMLElement;
}

const FEATURE_LABELS: Record<FeatureName, string> = {
  textures: 'Textured walls',
  floorCeiling: 'Floor and ceiling',
  sprites: 'Sprites',
  doors: 'Sliding doors',
  terrain: '3D terrain',
};

/** Longest simulation step, so a background tab does not teleport the player on return. */
const MAX_STEP_SECONDS = 0.1;

/**
 * The browser front end: owns the animation loop, turns key state into
 * camera movement, and copies the software framebuffer to a 2D canvas with
 * `putImageData`. All rendering happens in `InteractiveSession`; nothing
 * here touches WebGL.
 */
export class Viewer {
  private readonly viewContext: CanvasRenderingContext2D;
  private readonly mapContext: CanvasRenderingContext2D;
  private readonly keys = new Set<string>();
  private readonly fpsCounter = new FpsCounter();
  private session: InteractiveSession | null = null;
  private tour: SceneRunner | null = null;
  private tourStart = 0;
  private target: Framebuffer;
  private readonly mapTarget: Framebuffer;
  private lastTime = 0;
  private shownUnavailable = '';

  constructor(private readonly elements: ViewerElements) {
    this.viewContext = contextOf(elements.view);
    this.mapContext = contextOf(elements.minimap);
    this.target = new Framebuffer(elements.view.width, elements.view.height);
    this.mapTarget = new Framebuffer(elements.minimap.width, elements.minimap.height);
    window.addEventListener('keydown', (event) => this.onKey(event, true));
    window.addEventListener('keyup', (event) => this.onKey(event, false));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Switches to a new scene and rebuilds the feature checkboxes for it. */
  setScene(scene: Scene): void {
    this.session = new InteractiveSession(scene);
    this.tour = null;
    this.shownUnavailable = '';
    this.fpsCounter.reset();
    this.buildFeatureToggles(scene);
    this.updateNotice();
  }

  setResolution(width: number, height: number): void {
    this.elements.view.width = width;
    this.elements.view.height = height;
    this.target = new Framebuffer(width, height);
  }

  /** Starts or stops playing the scene's scripted camera path. */
  setTour(enabled: boolean): void {
    const session = this.session;
    if (!enabled || !session || !session.scene.path) {
      this.tour = null;
      return;
    }
    this.tour = new SceneRunner(session.scene, session.renderer.features);
    this.tourStart = performance.now();
  }

  start(): void {
    const frame = (now: number): void => {
      this.frame(now);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private frame(now: number): void {
    const session = this.session;
    if (!session) return;
    const dt = Math.min(MAX_STEP_SECONDS, this.lastTime === 0 ? 0 : (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.tour) this.stepTour(session, now);
    else session.step(inputFromKeys(this.keys), dt);

    session.render(this.target);
    this.viewContext.putImageData(new ImageData(this.target.data, this.target.width, this.target.height), 0, 0);

    if (session.scene.type === 'grid') drawGridMinimap(this.mapTarget, session.scene, session.camera);
    else drawTerrainMap(this.mapTarget, session.scene, session.camera);
    this.mapContext.putImageData(new ImageData(this.mapTarget.data, this.mapTarget.width, this.mapTarget.height), 0, 0);

    this.elements.fps.textContent = `${this.fpsCounter.tick(now).toFixed(0)} fps`;
    if (session.unavailable.join() !== this.shownUnavailable) this.updateNotice();
  }

  private stepTour(session: InteractiveSession, now: number): void {
    const tour = this.tour as SceneRunner;
    const elapsed = ((now - this.tourStart) / 1000) % Math.max(tour.duration, 0.001);
    if (elapsed < tour.time) {
      // The path looped: start a fresh run so doors and events replay.
      this.tour = new SceneRunner(session.scene, session.renderer.features);
    }
    const advanced = session.renderer.guard(() => {
      (this.tour as SceneRunner).advanceTo(elapsed);
      return true;
    }, false);
    if (!advanced) {
      this.tour = new SceneRunner(session.scene, session.renderer.features);
      this.tour.advanceTo(elapsed);
    }
    applyPose(session.camera, (this.tour as SceneRunner).camera);
  }

  private onKey(event: KeyboardEvent, down: boolean): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') || key === ' ') event.preventDefault();
    if (key === ' ') {
      if (down && !event.repeat) this.session?.use();
      return;
    }
    if (down) this.keys.add(key);
    else this.keys.delete(key);
  }

  private buildFeatureToggles(scene: Scene): void {
    const used = featuresUsedBy(scene);
    const box = this.elements.features;
    for (const label of Array.from(box.querySelectorAll('label'))) label.remove();
    for (const feature of FEATURE_NAMES) {
      if (!used.includes(feature)) continue;
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = true;
      input.dataset.feature = feature;
      input.addEventListener('change', () => {
        this.session?.renderer.setFeature(feature, input.checked);
        input.checked = this.session?.renderer.features[feature] ?? false;
      });
      label.append(input, ` ${FEATURE_LABELS[feature]}`);
      box.append(label);
    }
    box.hidden = used.length === 0;
  }

  private updateNotice(): void {
    const unavailable = this.session?.unavailable ?? [];
    this.shownUnavailable = unavailable.join();
    const notice = this.elements.notice;
    notice.hidden = unavailable.length === 0;
    notice.textContent =
      unavailable.length === 0
        ? ''
        : `Not implemented yet: ${unavailable.map((f) => FEATURE_LABELS[f].toLowerCase()).join(', ')}. ` +
          'Showing the flat-colour fallback for this scene.';
    for (const input of Array.from(this.elements.features.querySelectorAll('input'))) {
      const feature = input.dataset.feature as FeatureName;
      if (!unavailable.includes(feature)) continue;
      input.checked = false;
      input.disabled = true;
      input.parentElement?.classList.add('unavailable');
    }
  }
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot create a 2D canvas context');
  return context;
}

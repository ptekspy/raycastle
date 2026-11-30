import { catmullRom, clamp, lerp, lerpAngle, smoothstep } from '../core/math';
import type { CameraPose } from './camera';

export type PathInterpolation = 'linear' | 'smooth' | 'catmull';

/** A camera pose pinned to a time in seconds. */
export interface Keyframe extends CameraPose {
  t: number;
}

/** Something that happens to the scene at a point on the path's timeline. */
export interface PathEvent {
  t: number;
  type: 'toggleDoor';
  /** The door's cell. */
  cellX: number;
  cellY: number;
}

/**
 * A scripted camera move for headless runs: keyframes sorted by time, an
 * interpolation mode, and timed scene events.
 *
 * - `linear`: straight segments at constant speed.
 * - `smooth`: straight segments with ease-in/ease-out on each.
 * - `catmull`: a Catmull-Rom spline through the keyframe positions (and
 *   heights); angles and pitch still blend linearly along the shorter arc.
 */
export interface CameraPath {
  keyframes: Keyframe[];
  interpolation: PathInterpolation;
  events: PathEvent[];
}

export function pathDuration(path: CameraPath): number {
  const last = path.keyframes[path.keyframes.length - 1];
  return last ? last.t : 0;
}

/** Checks the invariants `sampleCameraPath` relies on; returns a message or null. */
export function checkPath(path: CameraPath): string | null {
  if (path.keyframes.length === 0) return 'path has no keyframes';
  for (let i = 0; i < path.keyframes.length; i++) {
    const frame = path.keyframes[i] as Keyframe;
    if (!Number.isFinite(frame.t) || frame.t < 0) return `keyframe ${i} has an invalid time`;
    const prev = path.keyframes[i - 1];
    if (prev && frame.t <= prev.t) return `keyframe ${i} (t=${frame.t}) is not after keyframe ${i - 1} (t=${prev.t})`;
  }
  if ((path.keyframes[0] as Keyframe).t !== 0) return 'the first keyframe must be at t=0';
  for (let i = 1; i < path.events.length; i++) {
    if ((path.events[i] as PathEvent).t < (path.events[i - 1] as PathEvent).t) return 'events must be sorted by time';
  }
  return null;
}

/** Index of the last keyframe at or before `t` (binary search). */
function segmentIndex(keyframes: readonly Keyframe[], t: number): number {
  let lo = 0;
  let hi = keyframes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((keyframes[mid] as Keyframe).t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * The camera pose at time `t`. Times before the first keyframe or after the
 * last clamp to the end poses.
 */
export function sampleCameraPath(path: CameraPath, t: number): CameraPose {
  const frames = path.keyframes;
  const first = frames[0];
  if (!first) throw new RangeError('Cannot sample a camera path with no keyframes');
  const last = frames[frames.length - 1] as Keyframe;
  if (t <= first.t || frames.length === 1) return poseOf(first);
  if (t >= last.t) return poseOf(last);

  const i = segmentIndex(frames, t);
  const a = frames[i] as Keyframe;
  const b = frames[i + 1] as Keyframe;
  let u = clamp((t - a.t) / (b.t - a.t), 0, 1);
  if (path.interpolation === 'smooth') u = smoothstep(u);

  const pose: CameraPose = {
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    angle: lerpAngle(a.angle, b.angle, u),
    height: lerp(a.height, b.height, u),
    pitch: lerp(a.pitch, b.pitch, u),
  };
  if (path.interpolation === 'catmull') {
    const before = frames[i - 1] ?? a;
    const after = frames[i + 2] ?? b;
    pose.x = catmullRom(before.x, a.x, b.x, after.x, u);
    pose.y = catmullRom(before.y, a.y, b.y, after.y, u);
    pose.height = catmullRom(before.height, a.height, b.height, after.height, u);
  }
  return pose;
}

function poseOf(frame: Keyframe): CameraPose {
  return { x: frame.x, y: frame.y, angle: frame.angle, height: frame.height, pitch: frame.pitch };
}

export interface Waypoint {
  x: number;
  y: number;
  /** Altitude for terrain paths. */
  height?: number;
  pitch?: number;
  /** Seconds to hold still on arriving here. */
  pause?: number;
}

/**
 * Turns a list of waypoints into keyframes: the camera travels between them
 * at `speed` world units per second, always facing its direction of travel,
 * with a short in-place turn at each corner.
 */
export function keyframesFromWaypoints(points: readonly Waypoint[], speed: number, turnSeconds = 0.4): Keyframe[] {
  if (points.length < 2) throw new RangeError('A waypoint path needs at least two points');
  const frames: Keyframe[] = [];
  let t = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i] as Waypoint;
    const to = points[i + 1] as Waypoint;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const previous = frames[frames.length - 1];
    if (previous && Math.abs(lerpAngle(previous.angle, angle, 1) - previous.angle) > 1e-6) {
      t += turnSeconds;
    }
    if (!previous || previous.t !== t) {
      frames.push({ t, x: from.x, y: from.y, angle, height: from.height ?? 0.5, pitch: from.pitch ?? 0 });
    }
    t += length / speed;
    frames.push({ t, x: to.x, y: to.y, angle, height: to.height ?? 0.5, pitch: to.pitch ?? 0 });
    if (to.pause) {
      t += to.pause;
      frames.push({ t, x: to.x, y: to.y, angle, height: to.height ?? 0.5, pitch: to.pitch ?? 0 });
    }
  }
  return frames;
}

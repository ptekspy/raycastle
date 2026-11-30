export const TAU = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Where `value` sits between `a` and `b`, as a fraction (not clamped). */
export function inverseLerp(a: number, b: number, value: number): number {
  return a === b ? 0 : (value - a) / (b - a);
}

/** Hermite ease-in/ease-out on [0, 1]. */
export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Fractional part, always in [0, 1) even for negative input. */
export function fract(value: number): number {
  return value - Math.floor(value);
}

/** Modulo whose result takes the sign of the divisor, so it wraps negatives. */
export function mod(value: number, divisor: number): number {
  const r = value % divisor;
  // Adding zero turns a negative-zero remainder into plain zero.
  return r < 0 ? r + divisor : r + 0;
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function radToDeg(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** Wraps an angle into (-PI, PI]. */
export function wrapAngle(angle: number): number {
  const wrapped = mod(angle + Math.PI, TAU) - Math.PI;
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/** Signed shortest rotation that takes `from` to `to`, in (-PI, PI]. */
export function angleDelta(from: number, to: number): number {
  return wrapAngle(to - from);
}

/** Interpolates between two angles along the shorter arc. */
export function lerpAngle(from: number, to: number, t: number): number {
  return from + angleDelta(from, to) * t;
}

export function approxEqual(a: number, b: number, epsilon = 1e-9): boolean {
  return Math.abs(a - b) <= epsilon;
}

/** Catmull-Rom spline through p1..p2 with neighbours p0 and p3, t in [0, 1]. */
export function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

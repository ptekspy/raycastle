import { type Packed, mixPacked, scalePacked } from '../core/color';
import type { Fog } from '../scene/types';

/** How much fog covers something at `distance`: 0 = none, 1 = fully fogged. */
export function fogAmount(fog: Fog | null, distance: number): number {
  if (!fog || distance <= fog.start) return 0;
  if (distance >= fog.end) return 1;
  return (distance - fog.start) / (fog.end - fog.start);
}

/**
 * The lighting applied to one wall column or sprite: a brightness multiplier
 * followed by a blend towards the fog colour. Compute it once per column and
 * apply it to every texel with `shadeColor`.
 */
export interface ColumnLight {
  /** Brightness multiplier, 1 = unchanged. */
  shade: number;
  /** Blend towards `fogColor`, 0-1. */
  fog: number;
  fogColor: Packed;
}

export function columnLight(shade: number, fog: Fog | null, distance: number): ColumnLight {
  return { shade, fog: fogAmount(fog, distance), fogColor: fog ? fog.color : 0 };
}

export function shadeColor(color: Packed, light: ColumnLight): Packed {
  const shaded = light.shade === 1 ? color : scalePacked(color, light.shade);
  return light.fog === 0 ? shaded : mixPacked(shaded, light.fogColor, light.fog);
}

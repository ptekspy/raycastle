import { FEATURE_NAMES, type FeatureName, UsageError } from '../core/errors';

/**
 * Switches for the advanced rendering features. Each one defaults to on; with
 * a feature off the renderer falls back to the flat-colour behaviour:
 *
 * - `textures` off: walls and doors use their style colour.
 * - `floorCeiling` off: floor and ceiling are flat colours with distance fog.
 * - `sprites` off: sprites are not drawn.
 * - `doors` off: every door is a solid, door-coloured block that never opens.
 * - `terrain` off: terrain scenes render a top-down map instead of a 3D view.
 */
export type FeatureFlags = Record<FeatureName, boolean>;

export function allFeatures(enabled = true): FeatureFlags {
  return { textures: enabled, floorCeiling: enabled, sprites: enabled, doors: enabled, terrain: enabled };
}

export function resolveFeatures(partial: Partial<FeatureFlags> | undefined): FeatureFlags {
  return { ...allFeatures(), ...partial };
}

/**
 * Parses a command-line feature list: `all`, `none` (alias `flat`), or a
 * comma-separated list of feature names to enable.
 */
export function parseFeatureList(text: string): FeatureFlags {
  const trimmed = text.trim();
  if (trimmed === 'all') return allFeatures(true);
  if (trimmed === 'none' || trimmed === 'flat') return allFeatures(false);
  const flags = allFeatures(false);
  for (const name of trimmed.split(',').map((part) => part.trim())) {
    if (!FEATURE_NAMES.includes(name as FeatureName)) {
      throw new UsageError(`Unknown feature "${name}"; expected all, none, or a list of: ${FEATURE_NAMES.join(', ')}`);
    }
    flags[name as FeatureName] = true;
  }
  return flags;
}

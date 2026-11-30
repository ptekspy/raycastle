/** The rendering features that ship as stubs in the starter codebase. */
export type FeatureName = 'textures' | 'floorCeiling' | 'sprites' | 'doors' | 'terrain';

export const FEATURE_NAMES: readonly FeatureName[] = [
  'textures',
  'floorCeiling',
  'sprites',
  'doors',
  'terrain',
];

/**
 * Thrown by every stubbed feature entry point. Callers that want to degrade
 * gracefully (the browser and terminal viewers do) can inspect `feature` and
 * retry with that feature switched off.
 */
export class NotImplementedError extends Error {
  readonly feature: FeatureName;

  constructor(feature: FeatureName, what: string) {
    super(`Not implemented: ${what} (feature "${feature}")`);
    this.name = 'NotImplementedError';
    this.feature = feature;
  }
}

/** Malformed or unsupported PNG data. */
export class PngError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PngError';
  }
}

export interface MapIssue {
  /** Stable machine-readable identifier, e.g. `no-player-start`. */
  code: string;
  message: string;
  /** Cell coordinates the issue refers to, when it has a location. */
  x?: number;
  y?: number;
}

/** A floor plan failed validation. Carries every issue found, not just the first. */
export class MapError extends Error {
  readonly issues: readonly MapIssue[];

  constructor(issues: readonly MapIssue[]) {
    const lines = issues.map((issue) => `  - ${issue.message}`);
    super(`Invalid floor plan (${issues.length} issue${issues.length === 1 ? '' : 's'}):\n${lines.join('\n')}`);
    this.name = 'MapError';
    this.issues = issues;
  }
}

/** A scene description failed validation. `path` points at the offending field. */
export class SceneError extends Error {
  readonly path: string;

  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = 'SceneError';
    this.path = path;
  }
}

/** Bad command-line usage; the CLI prints the message and exits with status 2. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

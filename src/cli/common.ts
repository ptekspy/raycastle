import { NotImplementedError } from '../core/errors';
import { type FeatureFlags, parseFeatureList } from '../render/features';
import { type AssetSource, loadSceneById, loadSceneFile } from '../scene/load';
import { nodeAssets } from '../scene/node-assets';
import type { Scene } from '../scene/types';
import type { FlagSpecs, ParsedArgs } from './args';

/** Where a command writes its output; injectable so commands can be tested. */
export interface CliIo {
  stdout(text: string): void;
  stderr(text: string): void;
}

/** A command's entry point. Resolves to the process exit status. */
export type Command = (argv: readonly string[], io: CliIo) => Promise<number>;

export const EXIT_OK = 0;
export const EXIT_FAILURE = 1;
export const EXIT_USAGE = 2;
export const EXIT_NOT_IMPLEMENTED = 3;

/** Flags every scene-rendering command accepts. */
export const SCENE_FLAGS: FlagSpecs = {
  scene: { type: 'string', description: 'Scene id from scenes/index.json, or a scene .json path under the assets root', default: 'flat-keep' },
  assets: { type: 'string', description: 'Assets root directory (defaults to the repository assets/ folder)' },
  features: { type: 'string', description: 'Features to enable: all, none, or a comma-separated list', default: 'all' },
};

export function assetsFrom(flags: ParsedArgs['flags']): AssetSource {
  return nodeAssets(typeof flags.assets === 'string' ? flags.assets : undefined);
}

export function featuresFrom(flags: ParsedArgs['flags']): FeatureFlags {
  return parseFeatureList(String(flags.features ?? 'all'));
}

/** Loads a scene named either by index id or by its `.json` path. */
export function loadSceneArg(scene: string, assets: AssetSource): Promise<Scene> {
  return scene.endsWith('.json') ? loadSceneFile(scene, assets) : loadSceneById(scene, assets);
}

/** A file-system friendly name for a scene argument. */
export function sceneSlug(scene: string): string {
  const base = scene.replace(/\.json$/, '').split('/').pop() ?? scene;
  return base.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
}

/** The message shown when a command runs into a stubbed feature. */
export function notImplementedMessage(error: NotImplementedError, scene: string): string {
  return (
    `Scene "${scene}" needs the "${error.feature}" feature, which is not implemented yet ` +
    `(${error.message}).\n` +
    'Re-run with --features none to render it with the flat-colour fallbacks.'
  );
}

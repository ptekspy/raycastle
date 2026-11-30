import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SceneError } from '../core/errors';
import { decodePng } from '../png/decode';
import type { AssetSource } from './load';

/** The repository's `assets/` directory, located relative to this module. */
export function defaultAssetsRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets');
}

/** Reads assets from a directory on disk, decoding PNGs with the in-repo decoder. */
export function nodeAssets(root: string = defaultAssetsRoot()): AssetSource {
  const read = async (path: string): Promise<Buffer> => {
    try {
      return await readFile(join(root, path));
    } catch {
      throw new SceneError(path, 'asset file not found under the assets root (run `npm run generate` to rebuild assets)');
    }
  };
  return {
    async bitmap(path) {
      const bytes = await read(path);
      try {
        return decodePng(bytes);
      } catch (cause) {
        throw new SceneError(path, (cause as Error).message);
      }
    },
    async json(path) {
      const bytes = await read(path);
      try {
        return JSON.parse(bytes.toString('utf8')) as unknown;
      } catch (cause) {
        throw new SceneError(path, `invalid JSON: ${(cause as Error).message}`);
      }
    },
  };
}

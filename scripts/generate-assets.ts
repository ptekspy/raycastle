// Regenerates everything under assets/ from the seeded generators in
// src/generate. Run with `npm run generate`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { assetJsonText, generateAssets } from '../src/generate/assets';
import { encodePng } from '../src/png/encode';
import { defaultAssetsRoot } from '../src/scene/node-assets';

const root = defaultAssetsRoot();
for (const asset of generateAssets()) {
  const file = join(root, asset.path);
  mkdirSync(dirname(file), { recursive: true });
  const bytes = asset.kind === 'png' ? encodePng(asset.bitmap) : assetJsonText(asset.value);
  writeFileSync(file, bytes);
  console.log(`wrote assets/${asset.path} (${bytes.length} bytes)`);
}

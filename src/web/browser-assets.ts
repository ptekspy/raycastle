import type { Bitmap } from '../core/bitmap';
import { SceneError } from '../core/errors';
import type { AssetSource } from '../scene/load';

/**
 * Decodes an image URL to RGBA using the browser's own decoder and a
 * scratch 2D canvas. Colour management is turned off where the browser
 * allows, so floor-plan colours arrive bit-exact.
 */
export async function loadBitmapFromUrl(url: string): Promise<Bitmap> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new SceneError(url, 'image could not be loaded or decoded');
  }
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  if (!context) throw new SceneError(url, 'this browser cannot create a 2D canvas context');
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  return { width: pixels.width, height: pixels.height, data: new Uint8Array(pixels.data.buffer) };
}

/** Fetches assets over HTTP relative to `baseUrl` (the assets root as served). */
export function browserAssets(baseUrl: string): AssetSource {
  const resolve = (path: string): string => new URL(path, new URL(baseUrl, window.location.href)).toString();
  return {
    bitmap: (path) => loadBitmapFromUrl(resolve(path)),
    async json(path) {
      const response = await fetch(resolve(path));
      if (!response.ok) throw new SceneError(path, `request failed with status ${response.status}`);
      try {
        return (await response.json()) as unknown;
      } catch (cause) {
        throw new SceneError(path, `invalid JSON: ${(cause as Error).message}`);
      }
    },
  };
}

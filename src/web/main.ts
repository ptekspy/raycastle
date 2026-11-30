import { isLittleEndian } from '../core/framebuffer';
import { loadSceneFile, loadSceneIndex } from '../scene/load';
import { browserAssets } from './browser-assets';
import { Viewer } from './viewer';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} element`);
  return found as T;
}

async function main(): Promise<void> {
  const notice = element<HTMLElement>('notice');
  const fail = (message: string): void => {
    notice.hidden = false;
    notice.textContent = message;
  };
  if (!isLittleEndian()) {
    fail('This renderer assumes a little-endian machine and cannot run here.');
    return;
  }

  const assets = browserAssets(import.meta.env.BASE_URL);
  const viewer = new Viewer({
    view: element<HTMLCanvasElement>('view'),
    minimap: element<HTMLCanvasElement>('minimap'),
    fps: element('fps'),
    notice,
    features: element('features'),
  });
  const picker = element<HTMLSelectElement>('scene-picker');
  const resolution = element<HTMLSelectElement>('resolution-picker');
  const tour = element<HTMLInputElement>('tour-toggle');

  const index = await loadSceneIndex(assets);
  for (const entry of index) {
    const option = document.createElement('option');
    option.value = entry.file;
    option.textContent = entry.title;
    picker.append(option);
  }

  const show = async (file: string): Promise<void> => {
    try {
      const scene = await loadSceneFile(file, assets);
      viewer.setScene(scene);
      tour.disabled = !scene.path;
      viewer.setTour(tour.checked);
    } catch (error) {
      fail(`Could not load ${file}: ${(error as Error).message}`);
    }
  };

  picker.addEventListener('change', () => void show(picker.value));
  resolution.addEventListener('change', () => {
    const [width, height] = resolution.value.split('x').map(Number) as [number, number];
    viewer.setResolution(width, height);
  });
  tour.addEventListener('change', () => viewer.setTour(tour.checked));

  const first = index[0];
  if (first) await show(first.file);
  viewer.start();
  element<HTMLCanvasElement>('view').focus();
}

main().catch((error: unknown) => {
  console.error(error);
});

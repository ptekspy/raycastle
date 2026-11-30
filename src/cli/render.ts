import { join } from 'node:path';
import { NotImplementedError } from '../core/errors';
import { frameCountFor, renderSequence } from '../output/sequence';
import { writePngFile } from '../png/file';
import { formatHelp, parseArgs, positiveInt } from './args';
import {
  type Command,
  EXIT_NOT_IMPLEMENTED,
  EXIT_OK,
  SCENE_FLAGS,
  assetsFrom,
  featuresFrom,
  loadSceneArg,
  notImplementedMessage,
  sceneSlug,
} from './common';

const FLAGS = {
  ...SCENE_FLAGS,
  out: { type: 'string', description: 'Output directory (default: out/<scene>)' },
  width: { type: 'number', description: 'Frame width in pixels', default: 320 },
  height: { type: 'number', description: 'Frame height in pixels', default: 200 },
  fps: { type: 'number', description: 'Frames per second along the camera path', default: 12 },
  frames: { type: 'number', description: 'Number of frames (default: the whole path)' },
} as const;

/** `render`: plays a scene's camera path and writes numbered PNG frames. */
export const renderCommand: Command = async (argv, io) => {
  const args = parseArgs(argv, FLAGS);
  if (args.help) {
    io.stdout(formatHelp('npm run render -- [options]', 'Render a scene along its camera path to numbered PNG frames.', FLAGS));
    return EXIT_OK;
  }
  const sceneName = String(args.flags.scene);
  const scene = await loadSceneArg(sceneName, assetsFrom(args.flags));
  const width = positiveInt(args.flags, 'width');
  const height = positiveInt(args.flags, 'height');
  const fps = positiveInt(args.flags, 'fps');
  const frames = args.flags.frames === undefined ? frameCountFor(scene, fps) : positiveInt(args.flags, 'frames');
  const outDir = typeof args.flags.out === 'string' ? args.flags.out : join('out', sceneSlug(sceneName));

  const started = performance.now();
  let written = 0;
  try {
    for (const frame of renderSequence(scene, { width, height, fps, frames, features: featuresFrom(args.flags) })) {
      writePngFile(join(outDir, `frame-${String(frame.index).padStart(4, '0')}.png`), frame.framebuffer);
      written++;
    }
  } catch (error) {
    if (!(error instanceof NotImplementedError)) throw error;
    io.stderr(notImplementedMessage(error, sceneName));
    return EXIT_NOT_IMPLEMENTED;
  }
  const seconds = (performance.now() - started) / 1000;
  io.stdout(`Rendered ${written} frame${written === 1 ? '' : 's'} of "${scene.name}" at ${width}x${height} to ${outDir} in ${seconds.toFixed(2)}s`);
  return EXIT_OK;
};

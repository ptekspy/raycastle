import { formatBenchResult, measureRender } from '../bench/measure';
import { NotImplementedError } from '../core/errors';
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
} from './common';

const FLAGS = {
  ...SCENE_FLAGS,
  width: { type: 'number', description: 'Frame width in pixels', default: 320 },
  height: { type: 'number', description: 'Frame height in pixels', default: 200 },
  frames: { type: 'number', description: 'Timed frames', default: 200 },
  warmup: { type: 'number', description: 'Untimed warm-up frames', default: 20 },
  json: { type: 'boolean', description: 'Print the result as JSON', default: false },
} as const;

/** `bench`: reports single-core frames per second for a scene. */
export const benchCommand: Command = async (argv, io) => {
  const args = parseArgs(argv, FLAGS);
  if (args.help) {
    io.stdout(formatHelp('npm run bench -- [options]', 'Measure rendering speed on one core.', FLAGS));
    return EXIT_OK;
  }
  const sceneName = String(args.flags.scene);
  const scene = await loadSceneArg(sceneName, assetsFrom(args.flags));
  try {
    const result = measureRender(scene, {
      width: positiveInt(args.flags, 'width'),
      height: positiveInt(args.flags, 'height'),
      frames: positiveInt(args.flags, 'frames'),
      warmup: Number(args.flags.warmup),
      features: featuresFrom(args.flags),
    });
    io.stdout(args.flags.json ? JSON.stringify({ scene: sceneName, ...result }, null, 2) : formatBenchResult(sceneName, result));
  } catch (error) {
    if (!(error instanceof NotImplementedError)) throw error;
    io.stderr(notImplementedMessage(error, sceneName));
    return EXIT_NOT_IMPLEMENTED;
  }
  return EXIT_OK;
};

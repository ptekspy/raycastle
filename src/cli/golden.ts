import { NotImplementedError, UsageError } from '../core/errors';
import { describeDiff } from '../golden/diff';
import {
  GOLDEN_SPEC,
  GOLDEN_TOLERANCE,
  compareGoldens,
  listGoldenFrames,
  recordGoldens,
  renderGoldenFrames,
} from '../golden/store';
import { loadSceneFile, loadSceneIndex } from '../scene/load';
import { formatHelp, parseArgs } from './args';
import { type Command, EXIT_FAILURE, EXIT_OK, assetsFrom, featuresFrom } from './common';

const FLAGS = {
  assets: { type: 'string', description: 'Assets root directory (defaults to the repository assets/ folder)' },
  features: { type: 'string', description: 'Features to enable: all, none, or a comma-separated list', default: 'all' },
  root: { type: 'string', description: 'Directory holding golden frames', default: 'goldens' },
  tolerance: { type: 'number', description: 'Allowed per-channel difference when comparing', default: GOLDEN_TOLERANCE },
  'diff-dir': { type: 'string', description: 'Where to write actual and diff images for mismatches', default: 'out/golden-diff' },
  all: { type: 'boolean', description: 'compare: require goldens for every scene in the index', default: false },
} as const;

const SUMMARY =
  'Record or compare golden frames.\n\n' +
  '  record [scene...]   render and store goldens (default: every scene in the index)\n' +
  '  compare [scene...]  render and compare with stored goldens (default: every scene that has goldens)\n\n' +
  `Goldens are ${GOLDEN_SPEC.frames} frames at ${GOLDEN_SPEC.width}x${GOLDEN_SPEC.height}, spread evenly over the scene's camera path.`;

/** `golden`: records golden frames or checks the renderer against them. */
export const goldenCommand: Command = async (argv, io) => {
  const args = parseArgs(argv, FLAGS);
  const [action, ...requested] = args.positionals;
  if (args.help || action === undefined) {
    io.stdout(formatHelp('npm run golden -- <record|compare> [scene...] [options]', SUMMARY, FLAGS));
    return args.help ? EXIT_OK : EXIT_FAILURE;
  }
  if (action !== 'record' && action !== 'compare') {
    throw new UsageError(`Unknown golden action "${action}"; expected "record" or "compare"`);
  }
  const assets = assetsFrom(args.flags);
  const features = featuresFrom(args.flags);
  const root = String(args.flags.root);
  const index = await loadSceneIndex(assets);
  for (const id of requested) {
    if (!index.some((entry) => entry.id === id)) {
      throw new UsageError(`Unknown scene "${id}"; available scenes: ${index.map((entry) => entry.id).join(', ')}`);
    }
  }
  let selected = requested.length > 0 ? index.filter((entry) => requested.includes(entry.id)) : index;
  if (action === 'compare' && requested.length === 0 && !args.flags.all) {
    selected = index.filter((entry) => listGoldenFrames(root, entry.id).length > 0);
  }

  let failures = 0;
  for (const entry of selected) {
    const scene = await loadSceneFile(entry.file, assets);
    let frames;
    try {
      frames = renderGoldenFrames(scene, GOLDEN_SPEC, features);
    } catch (error) {
      if (!(error instanceof NotImplementedError)) throw error;
      io.stdout(`${entry.id}: SKIPPED, needs the unimplemented "${error.feature}" feature`);
      // An explicitly requested scene that cannot render is a failure; in a sweep it is only skipped.
      if (requested.length > 0 || args.flags.all) failures++;
      continue;
    }
    if (action === 'record') {
      const files = recordGoldens(root, entry.id, frames);
      io.stdout(`${entry.id}: recorded ${files.length} frame${files.length === 1 ? '' : 's'}`);
      continue;
    }
    const report = compareGoldens(root, entry.id, frames, {
      tolerance: Number(args.flags.tolerance),
      diffDir: String(args.flags['diff-dir']),
    });
    if (report.ok) {
      io.stdout(`${entry.id}: OK (${report.frames.length} frames)`);
      continue;
    }
    failures++;
    io.stdout(`${entry.id}: FAILED`);
    if (report.frames.length === 0) io.stdout('  no golden frames recorded');
    for (const frame of report.frames) {
      if (frame.status === 'match') continue;
      const detail = frame.diff ? `: ${describeDiff(frame.diff)}` : '';
      const where = frame.diffImage ? ` (diff image: ${frame.diffImage})` : '';
      io.stdout(`  frame ${frame.index} ${frame.status}${detail}${where}`);
    }
  }
  if (selected.length === 0) io.stdout('No scenes selected.');
  return failures === 0 ? EXIT_OK : EXIT_FAILURE;
};

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MapError, PngError, SceneError, UsageError } from '../core/errors';
import { benchCommand } from './bench';
import { type CliIo, type Command, EXIT_FAILURE, EXIT_OK, EXIT_USAGE } from './common';
import { goldenCommand } from './golden';
import { inspectCommand } from './inspect';
import { renderCommand } from './render';
import { termCommand } from './term';

export const COMMANDS: Readonly<Record<string, { run: Command; summary: string }>> = {
  render: { run: renderCommand, summary: 'Render a camera path to numbered PNG frames' },
  golden: { run: goldenCommand, summary: 'Record or compare golden frames' },
  bench: { run: benchCommand, summary: 'Measure frames per second on one core' },
  term: { run: termCommand, summary: 'View a scene in the terminal' },
  inspect: { run: inspectCommand, summary: 'Validate a scene and print a summary' },
};

function overview(): string {
  const width = Math.max(...Object.keys(COMMANDS).map((name) => name.length));
  return [
    'Usage: tsx src/cli/main.ts <command> [options]',
    '',
    'Commands:',
    ...Object.entries(COMMANDS).map(([name, command]) => `  ${name.padEnd(width)}  ${command.summary}`),
    '',
    'Run a command with --help for its options.',
  ].join('\n');
}

/**
 * Dispatches to a sub-command and converts the errors users can cause
 * (bad flags, invalid scenes or maps, unreadable images) into a message and
 * a non-zero status instead of a stack trace.
 */
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  const [name, ...rest] = argv;
  if (name === undefined || name === '--help' || name === '-h') {
    io.stdout(overview());
    return name === undefined ? EXIT_USAGE : EXIT_OK;
  }
  const command = COMMANDS[name];
  if (!command) {
    io.stderr(`Unknown command "${name}".\n\n${overview()}`);
    return EXIT_USAGE;
  }
  try {
    return await command.run(rest, io);
  } catch (error) {
    if (error instanceof UsageError) {
      io.stderr(`${error.message}\nRun with --help for usage.`);
      return EXIT_USAGE;
    }
    if (error instanceof SceneError || error instanceof MapError || error instanceof PngError) {
      io.stderr(`Error: ${error.message}`);
      return EXIT_FAILURE;
    }
    throw error;
  }
}

const invokedDirectly = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const io: CliIo = {
    stdout: (text) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`),
    stderr: (text) => process.stderr.write(text.endsWith('\n') ? text : `${text}\n`),
  };
  runCli(process.argv.slice(2), io).then(
    (status) => {
      process.exitCode = status;
    },
    (error: unknown) => {
      console.error(error);
      process.exitCode = EXIT_FAILURE;
    },
  );
}

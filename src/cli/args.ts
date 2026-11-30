import { UsageError } from '../core/errors';

export interface FlagSpec {
  type: 'string' | 'number' | 'boolean';
  description: string;
  default?: string | number | boolean;
}

export type FlagSpecs = Record<string, FlagSpec>;

export interface ParsedArgs {
  flags: Record<string, string | number | boolean | undefined>;
  positionals: string[];
  help: boolean;
}

/**
 * A small command-line parser. Supports `--name value`, `--name=value`,
 * bare boolean flags, `--no-name` to switch a boolean off, `--help`/`-h`,
 * and `--` to end flag parsing. Unknown flags and bad numbers are
 * `UsageError`s.
 */
export function parseArgs(argv: readonly string[], specs: FlagSpecs): ParsedArgs {
  const flags: ParsedArgs['flags'] = {};
  for (const [name, spec] of Object.entries(specs)) flags[name] = spec.default;
  const positionals: string[] = [];
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    let name = equals === -1 ? arg.slice(2) : arg.slice(2, equals);
    let inline = equals === -1 ? undefined : arg.slice(equals + 1);
    let negated = false;
    if (!(name in specs) && name.startsWith('no-') && specs[name.slice(3)]?.type === 'boolean') {
      name = name.slice(3);
      negated = true;
    }
    const spec = specs[name];
    if (!spec) throw new UsageError(`Unknown option --${name}`);

    if (spec.type === 'boolean') {
      if (inline !== undefined && inline !== 'true' && inline !== 'false') {
        throw new UsageError(`Option --${name} is a switch and takes no value`);
      }
      flags[name] = negated ? false : inline !== 'false';
      continue;
    }
    if (inline === undefined) {
      inline = argv[++i];
      if (inline === undefined) throw new UsageError(`Option --${name} needs a value`);
    }
    if (spec.type === 'number') {
      const value = Number(inline);
      if (inline.trim() === '' || !Number.isFinite(value)) {
        throw new UsageError(`Option --${name} needs a number, got "${inline}"`);
      }
      flags[name] = value;
    } else {
      flags[name] = inline;
    }
  }
  return { flags, positionals, help };
}

/** Formats the option list for `--help` output. */
export function formatHelp(usage: string, summary: string, specs: FlagSpecs): string {
  const rows = Object.entries(specs).map(([name, spec]) => {
    const label = spec.type === 'boolean' ? `--${name}` : `--${name} <${spec.type}>`;
    const fallback = spec.default === undefined || spec.type === 'boolean' ? '' : ` (default: ${spec.default})`;
    return [label, `${spec.description}${fallback}`] as const;
  });
  const pad = Math.max(...rows.map(([label]) => label.length), 0) + 2;
  return [`Usage: ${usage}`, '', summary, '', 'Options:', ...rows.map(([label, text]) => `  ${label.padEnd(pad)}${text}`)].join('\n');
}

/** Reads a flag that must be a positive integer. */
export function positiveInt(flags: ParsedArgs['flags'], name: string): number {
  const value = flags[name];
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new UsageError(`Option --${name} must be a positive whole number, got ${String(value)}`);
  }
  return value;
}

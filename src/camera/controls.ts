import type { MoveInput } from './player';

/**
 * Key bindings shared by the browser and terminal viewers. Keys are compared
 * lower-case; arrow keys use the DOM `KeyboardEvent.key` names.
 */
export const KEY_BINDINGS: Readonly<Record<string, Partial<MoveInput>>> = {
  w: { forward: 1 },
  arrowup: { forward: 1 },
  s: { forward: -1 },
  arrowdown: { forward: -1 },
  a: { strafe: -1 },
  d: { strafe: 1 },
  arrowleft: { turn: -1 },
  q: { turn: -1 },
  arrowright: { turn: 1 },
  e: { turn: 1 },
  r: { climb: 1 },
  f: { climb: -1 },
  t: { look: 1 },
  g: { look: -1 },
};

/** Combines every held key into one input; opposing keys cancel out. */
export function inputFromKeys(held: Iterable<string>): MoveInput {
  const input: MoveInput = { forward: 0, strafe: 0, turn: 0, climb: 0, look: 0 };
  const seen = new Set<string>();
  for (const raw of held) {
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const binding = KEY_BINDINGS[key];
    if (!binding) continue;
    for (const axis of Object.keys(binding) as (keyof MoveInput)[]) {
      input[axis] = Math.max(-1, Math.min(1, input[axis] + (binding[axis] as number)));
    }
  }
  return input;
}

/**
 * Translates raw terminal input bytes into the key names used above.
 * Understands ANSI arrow-key escape sequences and plain characters.
 */
export function keysFromTerminalInput(chunk: string): string[] {
  const keys: string[] = [];
  const arrows: Record<string, string> = { A: 'arrowup', B: 'arrowdown', C: 'arrowright', D: 'arrowleft' };
  for (let i = 0; i < chunk.length; i++) {
    const ch = chunk[i] as string;
    if (ch === '\u001b' && (chunk[i + 1] === '[' || chunk[i + 1] === 'O') && chunk[i + 2] !== undefined) {
      const arrow = arrows[chunk[i + 2] as string];
      if (arrow) keys.push(arrow);
      i += 2;
    } else if (ch === '\u001b') {
      keys.push('escape');
    } else if (ch === '\u0003') {
      keys.push('ctrl-c');
    } else if (ch === ' ') {
      keys.push('space');
    } else {
      keys.push(ch.toLowerCase());
    }
  }
  return keys;
}

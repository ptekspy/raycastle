import { inputFromKeys, keysFromTerminalInput } from '../camera/controls';
import { Framebuffer } from '../core/framebuffer';
import { UsageError } from '../core/errors';
import {
  ANSI_CLEAR,
  ANSI_HIDE_CURSOR,
  ANSI_HOME,
  ANSI_RESET,
  ANSI_SHOW_CURSOR,
  type AnsiColorMode,
  bitmapToAnsi,
  terminalRenderSize,
} from '../output/ansi';
import { frameCountFor } from '../output/sequence';
import type { Scene } from '../scene/types';
import { InteractiveSession } from '../world/session';
import { SceneRunner } from '../world/simulation';
import { FallbackRenderer } from '../render/fallback';
import type { FeatureFlags } from '../render/features';
import { formatHelp, parseArgs, positiveInt } from './args';
import { type CliIo, type Command, EXIT_OK, SCENE_FLAGS, assetsFrom, featuresFrom, loadSceneArg } from './common';

const FLAGS = {
  ...SCENE_FLAGS,
  mode: { type: 'string', description: 'Colour mode: truecolor, 256 or ascii', default: 'truecolor' },
  cols: { type: 'number', description: 'Terminal columns to use (default: the terminal width, or 80)' },
  rows: { type: 'number', description: 'Terminal rows to use (default: the terminal height, or 24)' },
  fps: { type: 'number', description: 'Frames per second', default: 12 },
  frames: { type: 'number', description: 'Frames to play in playback mode (default: the whole path)' },
  interactive: { type: 'boolean', description: 'Walk around with the keyboard instead of playing the camera path', default: false },
  animate: { type: 'boolean', description: 'Redraw in place with real-time pacing (--no-animate prints frames one after another)', default: true },
} as const;

/** How long one key press keeps acting, since terminals report no key releases. */
const KEY_HOLD_SECONDS = 0.18;

/**
 * Turns discrete key presses into held keys: each press stays active for a
 * short while, and repeats (the terminal's auto-repeat) keep extending it.
 */
export class ImpulseKeys {
  private readonly expiry = new Map<string, number>();

  constructor(private readonly holdSeconds = KEY_HOLD_SECONDS) {}

  press(key: string, now: number): void {
    this.expiry.set(key, now + this.holdSeconds);
  }

  /** Keys still held at time `now`; expired presses are forgotten. */
  active(now: number): string[] {
    const keys: string[] = [];
    for (const [key, until] of this.expiry) {
      if (until > now) keys.push(key);
      else this.expiry.delete(key);
    }
    return keys;
  }
}

function statusLine(scene: Scene, unavailable: readonly string[], extra: string): string {
  const missing = unavailable.length > 0 ? ` | not implemented: ${unavailable.join(', ')}` : '';
  return `${scene.name}${extra}${missing}`;
}

/** Plays the scene's camera path into the terminal. */
async function playback(
  scene: Scene,
  io: CliIo,
  size: { width: number; height: number },
  mode: AnsiColorMode,
  fps: number,
  frames: number,
  animate: boolean,
  features: FeatureFlags,
): Promise<void> {
  const renderer = new FallbackRenderer(features);
  let runner = new SceneRunner(scene, renderer.features);
  const target = new Framebuffer(size.width, size.height);
  if (animate) io.stdout(ANSI_HIDE_CURSOR + ANSI_CLEAR);
  try {
    for (let i = 0; i < frames; i++) {
      const started = performance.now();
      const advanced = renderer.guard(() => {
        runner.advanceTo(i / fps);
        return true;
      }, false);
      if (!advanced) {
        // Door animation is unimplemented: replay up to this frame with solid doors.
        runner = new SceneRunner(scene, renderer.features);
        runner.advanceTo(i / fps);
      }
      renderer.render(target, scene, runner.camera);
      const text = bitmapToAnsi(target, { mode });
      const status = statusLine(scene, renderer.unavailable, ` | frame ${i + 1}/${frames}`);
      io.stdout(`${animate ? ANSI_HOME : ''}${text}\n${status}\n`);
      if (animate) {
        const wait = 1000 / fps - (performance.now() - started);
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  } finally {
    if (animate) io.stdout(ANSI_RESET + ANSI_SHOW_CURSOR);
  }
}

/** Runs the keyboard-driven viewer until the user quits. Needs an interactive terminal. */
function interactive(
  scene: Scene,
  io: CliIo,
  size: { width: number; height: number },
  mode: AnsiColorMode,
  fps: number,
  features: FeatureFlags,
): Promise<void> {
  const stdin = process.stdin;
  if (!stdin.isTTY) throw new UsageError('--interactive needs a terminal on standard input');
  const session = new InteractiveSession(scene, features);
  const keys = new ImpulseKeys();
  const target = new Framebuffer(size.width, size.height);
  const dt = 1 / fps;

  return new Promise((resolve) => {
    const onData = (chunk: Buffer): void => {
      const now = performance.now() / 1000;
      for (const key of keysFromTerminalInput(chunk.toString('utf8'))) {
        if (key === 'x' || key === 'escape' || key === 'ctrl-c') return finish();
        if (key === 'space') session.use();
        else keys.press(key, now);
      }
    };
    const timer = setInterval(() => {
      session.step(inputFromKeys(keys.active(performance.now() / 1000)), dt);
      session.render(target);
      const help = ' | WASD/arrows move, space opens doors, x quits';
      io.stdout(`${ANSI_HOME}${bitmapToAnsi(target, { mode })}\n${statusLine(scene, session.unavailable, help)}`);
    }, 1000 / fps);
    const finish = (): void => {
      clearInterval(timer);
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      io.stdout(`${ANSI_RESET}${ANSI_SHOW_CURSOR}\n`);
      resolve();
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
    io.stdout(ANSI_HIDE_CURSOR + ANSI_CLEAR);
  });
}

/** `term`: shows a scene in the terminal using ANSI half-block characters. */
export const termCommand: Command = async (argv, io) => {
  const args = parseArgs(argv, FLAGS);
  if (args.help) {
    io.stdout(formatHelp('npm run term -- [options]', 'View a scene in the terminal with ANSI half-block characters.', FLAGS));
    return EXIT_OK;
  }
  const mode = String(args.flags.mode);
  if (mode !== 'truecolor' && mode !== '256' && mode !== 'ascii') {
    throw new UsageError(`Unknown --mode "${mode}"; expected truecolor, 256 or ascii`);
  }
  const cols = args.flags.cols === undefined ? (process.stdout.columns ?? 80) : positiveInt(args.flags, 'cols');
  const rows = args.flags.rows === undefined ? (process.stdout.rows ?? 24) : positiveInt(args.flags, 'rows');
  const fps = positiveInt(args.flags, 'fps');
  const scene = await loadSceneArg(String(args.flags.scene), assetsFrom(args.flags));
  const size = terminalRenderSize(cols, rows, 2);
  const features = featuresFrom(args.flags);

  if (args.flags.interactive) {
    await interactive(scene, io, size, mode, fps, features);
  } else {
    const frames = args.flags.frames === undefined ? frameCountFor(scene, fps) : positiveInt(args.flags, 'frames');
    await playback(scene, io, size, mode, fps, frames, Boolean(args.flags.animate), features);
  }
  return EXIT_OK;
};

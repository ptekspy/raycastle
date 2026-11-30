import { pathDuration } from '../camera/path';
import { packedToHex } from '../core/color';
import { radToDeg } from '../core/math';
import { gridToText } from '../map/grid';
import { featuresUsedBy } from '../render/renderer';
import { maxGroundHeight } from '../terrain/heightfield';
import { formatHelp, parseArgs } from './args';
import { type Command, EXIT_OK, SCENE_FLAGS, assetsFrom, loadSceneArg } from './common';

const FLAGS = { scene: SCENE_FLAGS.scene, assets: SCENE_FLAGS.assets } as const;

/**
 * `inspect`: loads and validates a scene, then prints a summary: the map as
 * text, styles, doors, sprites, the camera path and which stubbed features
 * the scene depends on. Validation problems surface as the usual errors.
 */
export const inspectCommand: Command = async (argv, io) => {
  const args = parseArgs(argv, FLAGS);
  if (args.help) {
    io.stdout(formatHelp('npm run inspect -- [options]', 'Validate a scene and print a summary of it.', FLAGS));
    return EXIT_OK;
  }
  const scene = await loadSceneArg(String(args.flags.scene), assetsFrom(args.flags));
  const lines: string[] = [`${scene.name} (${scene.type} scene)`];
  lines.push(`  field of view: ${radToDeg(scene.fov).toFixed(0)} degrees`);
  lines.push(
    `  start: (${scene.start.x.toFixed(2)}, ${scene.start.y.toFixed(2)}) facing ${radToDeg(scene.start.angle).toFixed(0)} degrees`,
  );
  if (scene.path) {
    lines.push(
      `  camera path: ${scene.path.keyframes.length} keyframes, ${pathDuration(scene.path).toFixed(1)}s, ` +
        `${scene.path.interpolation} interpolation, ${scene.path.events.length} events`,
    );
  } else {
    lines.push('  camera path: none');
  }
  const used = featuresUsedBy(scene);
  lines.push(`  uses features: ${used.length ? used.join(', ') : 'none (flat renderer only)'}`);

  if (scene.type === 'grid') {
    const { map } = scene;
    lines.push(`  map: ${map.width}x${map.height} cells, ${map.doors.length} doors, ${scene.sprites.length} sprites`);
    scene.walls.forEach((wall, type) => {
      if (wall) lines.push(`  wall ${type}: ${packedToHex(wall.color)}${wall.texture ? `, ${wall.texture.width}x${wall.texture.height} texture` : ''}`);
    });
    for (const door of map.doors) {
      lines.push(`  door at (${door.cellX}, ${door.cellY}), panel along ${door.axis}, opens in ${door.openSeconds}s`);
    }
    const counts = new Map<string, number>();
    for (const sprite of scene.sprites) counts.set(sprite.style.name, (counts.get(sprite.style.name) ?? 0) + 1);
    for (const [name, count] of counts) lines.push(`  sprite "${name}" x${count}`);
    lines.push('', ...gridToText(map).map((row) => `  ${row}`));
  } else {
    const field = scene.heightfield;
    lines.push(`  terrain: ${field.width}x${field.height} samples, peak altitude ${maxGroundHeight(field).toFixed(1)}`);
    lines.push(`  draw distance: ${scene.drawDistance}, sky ${packedToHex(scene.sky)}`);
  }
  io.stdout(lines.join('\n'));
  return EXIT_OK;
};

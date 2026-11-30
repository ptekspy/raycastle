import type { Waypoint } from '../camera/path';
import type { Prng } from '../core/prng';
import type { FloorPlan } from '../map/floorplan';
import { type Legend, parseLegend } from '../map/legend';
import { floorPlanFromText } from '../map/text';

/** The legend shared by every generated map, as written to `maps/legend.json`. */
export const LEGEND_JSON = {
  entries: [
    { color: '#000000', kind: 'floor' },
    { color: '#ffffff', kind: 'wall', wallType: 1 },
    { color: '#b04020', kind: 'wall', wallType: 2 },
    { color: '#806040', kind: 'wall', wallType: 3 },
    { color: '#4060c0', kind: 'wall', wallType: 4 },
    { color: '#ffff00', kind: 'door', doorType: 1 },
    { color: '#ff00ff', kind: 'sprite', sprite: 'barrel' },
    { color: '#00ffff', kind: 'sprite', sprite: 'pillar' },
    { color: '#ff8000', kind: 'sprite', sprite: 'lamp' },
    { color: '#00ff00', kind: 'player', facing: 'east' },
  ],
};

export function sharedLegend(): Legend {
  return parseLegend(LEGEND_JSON);
}

const SPRITE_CHARS = { b: 'barrel', p: 'pillar', l: 'lamp' };

export interface AuthoredMap {
  plan: FloorPlan;
  /** A tour of the map through cell centres, used to build its camera path. */
  tour: Waypoint[];
}

function centres(cells: readonly (readonly [number, number])[]): Waypoint[] {
  return cells.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
}

/** A walled keep with four wall types and no doors or sprites. */
export function keepMap(): AuthoredMap {
  const plan = floorPlanFromText([
    '####################',
    '#>.......2.........#',
    '#........2..3333...#',
    '#........2..3..3...#',
    '#...........3..3...#',
    '#........2.....3...#',
    '#222..2222..3333...#',
    '#..................#',
    '#..................#',
    '#4444..444444..4444#',
    '#..................#',
    '#.....44....44.....#',
    '#..................#',
    '####################',
  ]);
  const tour = centres([
    [1, 1],
    [7, 1],
    [7, 4],
    [10, 4],
    [10, 7],
    [17, 7],
    [17, 2],
    [17, 8],
    [5, 8],
    [5, 12],
    [16, 12],
  ]);
  return { plan, tour };
}

/** An open courtyard with a central pavilion, barrels, a pillar and a lamp. */
export function courtyardMap(): AuthoredMap {
  const plan = floorPlanFromText(
    [
      '3333333333333333',
      '3>.............3',
      '3..b........b..3',
      '3....11..11....3',
      '3....1....1....3',
      '3......p.......3',
      '3....1....1....3',
      '3....11..11....3',
      '3..b........b..3',
      '3......l.......3',
      '3..............3',
      '3333333333333333',
    ],
    { sprites: SPRITE_CHARS },
  );
  const tour = centres([
    [1, 1],
    [13, 1],
    [13, 10],
    [1, 10],
    [1, 5],
    [5, 5],
  ]);
  return { plan, tour };
}

/** Five rooms joined by five sliding doors, with sprites in most rooms. */
export function gatehouseMap(): AuthoredMap {
  const plan = floorPlanFromText(
    [
      '222222222222222222',
      '2>....2.....2...p2',
      '2.....2..b..2....2',
      '2.....D.....D....2',
      '2.....2..b..2....2',
      '2.....2.....2....2',
      '2222D2222222222D22',
      '2.......1........2',
      '2..l....1....l...2',
      '2.......D........2',
      '222222222222222222',
    ],
    { sprites: SPRITE_CHARS },
  );
  const tour = centres([
    [1, 1],
    [1, 3],
    [9, 3],
    [15, 3],
    [15, 9],
    [2, 9],
  ]);
  return { plan, tour };
}

/**
 * A perfect maze carved by randomised depth-first search. `cols` x `rows`
 * rooms become a (2 * cols + 1) x (2 * rows + 1) cell grid. The tour runs
 * from the entrance to the room farthest from it.
 */
export function mazeMap(prng: Prng, cols: number, rows: number): AuthoredMap {
  const width = cols * 2 + 1;
  const height = rows * 2 + 1;
  const open = new Uint8Array(width * height);
  const parent = new Int32Array(cols * rows).fill(-1);
  const depth = new Int32Array(cols * rows);
  const visited = new Uint8Array(cols * rows);
  const stack = [0];
  visited[0] = 1;
  open[1 * width + 1] = 1;
  let farthest = 0;
  while (stack.length > 0) {
    const room = stack[stack.length - 1] as number;
    const rx = room % cols;
    const ry = Math.floor(room / cols);
    const options = prng
      .shuffle([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
      .filter(([dx, dy]) => {
        const nx = rx + (dx as number);
        const ny = ry + (dy as number);
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
      });
    const choice = options[0];
    if (!choice) {
      stack.pop();
      continue;
    }
    const [dx, dy] = choice as [number, number];
    const next = (ry + dy) * cols + rx + dx;
    visited[next] = 1;
    parent[next] = room;
    depth[next] = (depth[room] as number) + 1;
    if ((depth[next] as number) > (depth[farthest] as number)) farthest = next;
    open[(ry * 2 + 1 + dy) * width + rx * 2 + 1 + dx] = 1;
    open[((ry + dy) * 2 + 1) * width + (rx + dx) * 2 + 1] = 1;
    stack.push(next);
  }

  const lines: string[] = [];
  for (let y = 0; y < height; y++) {
    let line = '';
    for (let x = 0; x < width; x++) {
      if (x === 1 && y === 1) line += '>';
      else if (open[y * width + x]) line += '.';
      // Wall colour changes across the maze so corridors are tellable apart.
      else line += String(1 + ((x < width / 2 ? 0 : 1) + (y < height / 2 ? 0 : 2)));
    }
    lines.push(line);
  }

  const rooms: number[] = [];
  for (let room = farthest; room !== -1; room = parent[room] as number) rooms.push(room);
  rooms.reverse();
  const tour: Waypoint[] = [];
  rooms.forEach((room, i) => {
    const point = { x: (room % cols) * 2 + 1.5, y: Math.floor(room / cols) * 2 + 1.5 };
    const before = tour[tour.length - 1];
    const afterRoom = rooms[i + 1];
    // Keep only the corners: drop rooms that lie on a straight run.
    if (before && afterRoom !== undefined) {
      const after = { x: (afterRoom % cols) * 2 + 1.5, y: Math.floor(afterRoom / cols) * 2 + 1.5 };
      const prevRoom = rooms[i - 1] as number;
      const prev = { x: (prevRoom % cols) * 2 + 1.5, y: Math.floor(prevRoom / cols) * 2 + 1.5 };
      const straight = (prev.x === point.x && point.x === after.x) || (prev.y === point.y && point.y === after.y);
      if (straight) return;
    }
    tour.push(point);
  });
  return { plan: floorPlanFromText(lines), tour };
}

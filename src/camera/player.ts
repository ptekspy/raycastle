import { clamp, wrapAngle } from '../core/math';
import { type GridMap, isWall } from '../map/grid';
import type { Heightfield } from '../terrain/heightfield';
import { groundHeightSmooth } from '../terrain/heightfield';
import { doorBlocksMovement } from '../world/doors';
import type { Camera } from './camera';

/** Normalised control state for one simulation step; each axis is in [-1, 1]. */
export interface MoveInput {
  /** +1 forwards, -1 backwards. */
  forward: number;
  /** +1 to the right, -1 to the left. */
  strafe: number;
  /** +1 clockwise (turn right), -1 anticlockwise. */
  turn: number;
  /** Terrain only: +1 climb, -1 descend. */
  climb: number;
  /** Terrain only: +1 look up, -1 look down. */
  look: number;
}

export const NO_INPUT: Readonly<MoveInput> = { forward: 0, strafe: 0, turn: 0, climb: 0, look: 0 };

export interface MoveSpeeds {
  /** World units per second. */
  move: number;
  /** Radians per second. */
  turn: number;
}

export const WALK_SPEEDS: Readonly<MoveSpeeds> = { move: 3, turn: 2.2 };
export const FLY_SPEEDS: Readonly<MoveSpeeds> = { move: 40, turn: 1.4 };

/** The walking player's collision radius, in cells. */
export const PLAYER_RADIUS = 0.2;

/** Answers whether a grid cell is solid for movement. */
export type Collider = (cellX: number, cellY: number) => boolean;

/**
 * Collision for a grid map: walls and the outside of the map are solid.
 * Doors follow `dynamicDoors`: when true each door asks `doorBlocksMovement`
 * (so open doors can be walked through); when false every door is solid.
 */
export function gridCollider(map: GridMap, dynamicDoors = true): Collider {
  return (cellX, cellY) => {
    if (isWall(map, cellX, cellY)) return true;
    const slot = map.doorIndex[cellY * map.width + cellX] as number;
    if (slot < 0) return false;
    return dynamicDoors ? doorBlocksMovement(map.doors[slot] as (typeof map.doors)[number]) : true;
  };
}

/** Whether a circle of `radius` at (x, y) overlaps any solid cell. */
export function collides(collider: Collider, x: number, y: number, radius: number): boolean {
  const x0 = Math.floor(x - radius);
  const x1 = Math.floor(x + radius);
  const y0 = Math.floor(y - radius);
  const y1 = Math.floor(y + radius);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (!collider(cx, cy)) continue;
      // Closest point of the cell square to the circle centre.
      const nearestX = clamp(x, cx, cx + 1);
      const nearestY = clamp(y, cy, cy + 1);
      const dx = x - nearestX;
      const dy = y - nearestY;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
  }
  return false;
}

/**
 * Advances a walking camera by `dt` seconds. Movement is resolved one axis
 * at a time, so the player slides along walls instead of sticking, and in
 * sub-steps no longer than half the collision radius so that a long frame
 * cannot tunnel through a wall.
 */
export function stepPlayer(
  camera: Camera,
  input: MoveInput,
  dt: number,
  collider: Collider,
  speeds: MoveSpeeds = WALK_SPEEDS,
  radius: number = PLAYER_RADIUS,
): void {
  camera.angle = wrapAngle(camera.angle + clamp(input.turn, -1, 1) * speeds.turn * dt);
  const forward = clamp(input.forward, -1, 1);
  const strafe = clamp(input.strafe, -1, 1);
  if (forward === 0 && strafe === 0) return;

  const cos = Math.cos(camera.angle);
  const sin = Math.sin(camera.angle);
  let moveX = cos * forward - sin * strafe;
  let moveY = sin * forward + cos * strafe;
  const magnitude = Math.hypot(moveX, moveY);
  if (magnitude > 1) {
    moveX /= magnitude;
    moveY /= magnitude;
  }
  const totalX = moveX * speeds.move * dt;
  const totalY = moveY * speeds.move * dt;
  const steps = Math.max(1, Math.ceil(Math.hypot(totalX, totalY) / (radius * 0.5)));
  for (let i = 0; i < steps; i++) {
    const nextX = camera.x + totalX / steps;
    if (!collides(collider, nextX, camera.y, radius)) camera.x = nextX;
    const nextY = camera.y + totalY / steps;
    if (!collides(collider, camera.x, nextY, radius)) camera.y = nextY;
  }
}

/** Lowest the flying camera may get above the ground. */
export const FLY_CLEARANCE = 4;

/**
 * Advances a free-flying terrain camera by `dt` seconds: move and turn as on
 * foot, plus climb/descend and pitch. The camera is kept at least
 * `FLY_CLEARANCE` above the terrain under it.
 */
export function stepFlyCamera(
  camera: Camera,
  input: MoveInput,
  dt: number,
  field: Heightfield,
  speeds: MoveSpeeds = FLY_SPEEDS,
): void {
  camera.angle = wrapAngle(camera.angle + clamp(input.turn, -1, 1) * speeds.turn * dt);
  const forward = clamp(input.forward, -1, 1) * speeds.move * dt;
  const strafe = clamp(input.strafe, -1, 1) * speeds.move * dt;
  const cos = Math.cos(camera.angle);
  const sin = Math.sin(camera.angle);
  camera.x += cos * forward - sin * strafe;
  camera.y += sin * forward + cos * strafe;
  camera.height += clamp(input.climb, -1, 1) * speeds.move * 0.5 * dt;
  camera.pitch = clamp(camera.pitch + clamp(input.look, -1, 1) * 0.6 * dt, -0.45, 0.45);
  const floor = groundHeightSmooth(field, camera.x, camera.y) + FLY_CLEARANCE;
  if (camera.height < floor) camera.height = floor;
}

import type { Box } from '../util/math';
import { boxOverlap } from '../util/math';
import type { Entity, WorldState } from './types';
import { PLAYER_Y } from './constants';

/** Screen-y of a world-y position given how far the walk has progressed. */
export function screenY(worldY: number, dist: number): number {
  return PLAYER_Y + (dist - worldY);
}

/** Collision box of an entity in (x, worldY) space. */
export function entityBox(e: Entity): Box {
  return { x: e.x, y: e.worldY, hw: e.w / 2, hh: e.h / 2 };
}

/** Is the entity within (a margin of) the visible window right now? */
export function isVisible(e: Entity, dist: number, margin = 120): boolean {
  const sy = screenY(e.worldY, dist);
  return sy > -margin && sy < PLAYER_Y + 260 + margin;
}

/** Has the entity scrolled well past the boy (safe to cull)? */
export function isPassed(e: Entity, dist: number): boolean {
  return screenY(e.worldY, dist) > PLAYER_Y + 320;
}

export function overlaps(a: Box, b: Box): boolean {
  return boxOverlap(a, b);
}

/** The boy's collision box (he sits at worldY === dist). */
export function playerBox(world: WorldState): Box {
  return {
    x: world.player.x,
    y: world.dist,
    hw: 15,
    hh: 18,
  };
}

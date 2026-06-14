import type { Prng } from '../util/prng';

/**
 * The data model for the whole simulation (PRD §5). Everything here is plain
 * data — no DOM, no canvas — so the engine runs head-less in Vitest and is
 * fully deterministic given a seed and an input script.
 *
 * Coordinate convention (PRD §6):
 *   - The boy is drawn at a fixed screen-y (`PLAYER_Y`) and only moves laterally.
 *   - `dist` is how far the walk has progressed (world units). It only grows.
 *   - Every entity has a `worldY`: the `dist` value at which it is level with
 *     the boy. Its screen-y is therefore `PLAYER_Y + (dist - worldY)`, so an
 *     entity ahead (`worldY > dist`) is higher up the screen and approaches as
 *     `dist` rises. A thrown bag keeps a fixed `worldY` — it is left behind in
 *     the world as the boy walks on, which is exactly how a real throw looks.
 */

export type Side = 'left' | 'right';

export type ObstacleType =
  | 'car'
  | 'skater'
  | 'bikeKid'
  | 'soccerKid'
  | 'hydrant'
  | 'cone'
  | 'trashcan'
  | 'puddle'
  | 'sprinkler'
  | 'cat'
  | 'dog'
  | 'squirrel';

/** Critters that make Phoebe lunge on the leash (PRD §7, "obstacles excite the dog"). */
export const EXCITERS: ReadonlySet<ObstacleType> = new Set<ObstacleType>([
  'cat',
  'dog',
  'squirrel',
]);
/** Obstacles a thrown bag can shoo away for points. */
export const SHOOABLE: ReadonlySet<ObstacleType> = new Set<ObstacleType>([
  'cat',
  'dog',
  'squirrel',
]);

export type PickupType = 'bagBundle' | 'treat' | 'bone' | 'heart';

interface EntityBase {
  id: number;
  /** Distance value at which this entity is level with the boy. */
  worldY: number;
  /** Lateral world x of the entity centre. */
  x: number;
  w: number;
  h: number;
}

export interface HouseEntity extends EntityBase {
  kind: 'house';
  side: Side;
  variant: 'friendly' | 'grumpy';
  hue: number; // deterministic colour seed for the renderer
  /** Window struck by a bag (prank if grumpy, annoy if friendly). Latches. */
  windowHit: boolean;
}

export interface BinEntity extends EntityBase {
  kind: 'bin';
  side: Side;
  /** Linked friendly house id (its neighbour). */
  houseId: number;
  filled: boolean; // a bag has been delivered
  /** False once the neighbour cancels (a friendly window was smashed). */
  active: boolean;
}

export interface ObstacleEntity extends EntityBase {
  kind: 'obstacle';
  otype: ObstacleType;
  vx: number; // lateral world-units/s
  vy: number; // worldY drift world-units/s
  wanderAmp: number; // lateral sine wander amplitude
  wanderHz: number; // wander frequency
  baseX: number; // wander origin
  spawnStep: number; // step the obstacle was activated (wander phase zero point)
  /** False until the obstacle scrolls near the screen; only then does it move. */
  activated: boolean;
  alive: boolean; // shooed obstacles go false
  solid: boolean; // true → crash on contact; exciters trip you too
}

export interface PickupEntity extends EntityBase {
  kind: 'pickup';
  ptype: PickupType;
  taken: boolean;
}

export type Entity = HouseEntity | BinEntity | ObstacleEntity | PickupEntity;

export interface Bag {
  id: number;
  x: number;
  worldY: number;
  vx: number;
  ageMs: number;
  dir: Side;
  dead: boolean;
}

export interface Player {
  x: number;
  vx: number;
  facing: Side;
  walkPhase: number; // 0..1 leg cycle for the renderer
  stunMs: number;
  invulnMs: number;
  throwCooldownMs: number;
  /** Brief throw animation timer for the renderer. */
  throwAnimMs: number;
}

export interface Corgi {
  x: number;
  vx: number;
  walkPhase: number;
  barking: boolean;
  barkText: string;
  barkShowMs: number;
  nextBarkMs: number;
  lungeMs: number;
  lungeDir: number; // -1 / 0 / +1
  tailWag: number; // renderer phase
}

/** Held movement keys, read fresh every step. */
export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export function emptyInput(): InputState {
  return { left: false, right: false, up: false, down: false };
}

/** One-shot actions queued between steps. */
export type Command = { type: 'throw'; dir: Side };

export type SimEventName =
  | 'bark'
  | 'throw'
  | 'delivery'
  | 'prank'
  | 'annoy'
  | 'shoo'
  | 'miss'
  | 'crash'
  | 'pickup'
  | 'bundle'
  | 'extraLife'
  | 'lunge'
  | 'noAmmo'
  | 'finish'
  | 'fail';

export interface SimEvent {
  name: SimEventName;
  /** Intensity / sub-type payload (e.g. combo count, pickup type). */
  amount?: number;
  text?: string;
  side?: Side;
}

/** Per-day generation + difficulty knobs (PRD §8). */
export interface DayConfig {
  day: number; // 0-based
  seed: number;
  length: number; // finish distance (world units)
  scrollBase: number;
  friendlyHouses: number;
  grumpyHouses: number;
  /** Mean gap (world units) between obstacle placements; smaller = denser. */
  obstacleGap: number;
  obstacleTypes: ObstacleType[];
  pickupGap: number;
  carChance: number; // share of obstacles that are crossing cars
}

/** The live, mutable simulation state. */
export interface WorldState {
  config: DayConfig;
  day: number;
  dayLength: number;
  dist: number;
  scroll: number;
  targetScroll: number;
  player: Player;
  corgi: Corgi;
  bags: Bag[];
  entities: Entity[];
  score: number;
  combo: number;
  bestCombo: number;
  lives: number;
  ammo: number;
  deliveries: number;
  friendlyTotal: number;
  neighborsActive: number;
  finished: boolean;
  failReason: '' | 'lives' | 'neighbors';
  stepIndex: number;
  prng: Prng;
  /** Drained by the controller each step for audio / HUD feedback. */
  events: SimEvent[];
}

/** End-of-day scoring breakdown the controller shows on the Day-Clear screen. */
export interface DayResult {
  day: number;
  deliveries: number;
  friendlyTotal: number;
  perfectStreet: boolean;
  livesLeft: number;
  bestCombo: number;
  deliveryBonus: number;
  lifeBonus: number;
  perfectBonus: number;
  scoreBefore: number;
  total: number;
}

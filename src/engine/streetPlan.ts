/**
 * Deterministic street generator (PRD §8). Given a day index it produces a
 * fixed difficulty config and, from that config's seed, the entire list of
 * houses, bins, obstacles and pickups for the run. Same seed ⇒ same street,
 * every time — which is what makes replays and tests exact. No `Math.random`
 * here: all jitter comes from the seeded PRNG.
 */
import { mulberry32, randInt, randRange, pick, chance, type Prng } from '../util/prng';
import {
  HOUSE_LEFT_X,
  HOUSE_RIGHT_X,
  LEFT_BIN_X,
  RIGHT_BIN_X,
  HOUSE_W,
  HOUSE_H,
  HOUSE_SPACING,
  PATH_LEFT,
  PATH_RIGHT,
  BIN_W,
  BIN_H,
  WORLD_W,
  START_AMMO,
  BUNDLE_AMMO,
  SCROLL_BASE,
} from './constants';
import type {
  DayConfig,
  Entity,
  HouseEntity,
  BinEntity,
  ObstacleEntity,
  PickupEntity,
  ObstacleType,
  PickupType,
  Side,
} from './types';

/** First content sits this far ahead so the boy starts on a clear stretch. */
const START_AHEAD = 900;
/** Never put two obstacles closer than this in worldY — guarantees a dodge. */
const MIN_OBSTACLE_GAP = 130;

const OBSTACLE_SIZES: Record<ObstacleType, { w: number; h: number }> = {
  car: { w: 96, h: 46 },
  skater: { w: 30, h: 42 },
  bikeKid: { w: 40, h: 46 },
  soccerKid: { w: 32, h: 42 },
  hydrant: { w: 22, h: 30 },
  cone: { w: 24, h: 28 },
  trashcan: { w: 30, h: 38 },
  puddle: { w: 64, h: 28 },
  sprinkler: { w: 40, h: 38 },
  cat: { w: 30, h: 22 },
  dog: { w: 42, h: 28 },
  squirrel: { w: 20, h: 18 },
};

export function dayConfig(day: number): DayConfig {
  const d = Math.max(0, Math.min(6, day));
  const types: ObstacleType[] = ['cone', 'trashcan', 'hydrant', 'puddle', 'cat'];
  if (d >= 1) types.push('skater', 'dog');
  if (d >= 2) types.push('bikeKid', 'sprinkler');
  if (d >= 3) types.push('soccerKid', 'squirrel');
  return {
    day: d,
    seed: 0x9e37 + d * 0x1f1f1f + 101,
    length: 5200 + d * 900,
    scrollBase: SCROLL_BASE + d * 10,
    friendlyHouses: 5 + d,
    grumpyHouses: 3 + d,
    obstacleGap: Math.max(MIN_OBSTACLE_GAP + 30, 360 - d * 26),
    obstacleTypes: types,
    pickupGap: 520 - d * 18,
    carChance: 0.18 + d * 0.03,
  };
}

let nextId = 1;
function id(): number {
  return nextId++;
}

/** Reset the entity id counter (call before building a fresh world for stable ids). */
export function resetIds(): void {
  nextId = 1;
}

function makeHouse(
  side: Side,
  worldY: number,
  variant: 'friendly' | 'grumpy',
  rng: Prng,
): HouseEntity {
  return {
    kind: 'house',
    id: id(),
    side,
    worldY,
    x: side === 'left' ? HOUSE_LEFT_X : HOUSE_RIGHT_X,
    w: HOUSE_W,
    h: HOUSE_H,
    variant,
    hue: randInt(rng, 0, 359),
    windowHit: false,
  };
}

function makeBin(side: Side, worldY: number, houseId: number): BinEntity {
  return {
    kind: 'bin',
    id: id(),
    side,
    worldY,
    x: side === 'left' ? LEFT_BIN_X : RIGHT_BIN_X,
    w: BIN_W,
    h: BIN_H,
    houseId,
    filled: false,
    active: true,
  };
}

function makeObstacle(
  otype: ObstacleType,
  worldY: number,
  x: number,
  rng: Prng,
  isCar: boolean,
): ObstacleEntity {
  const size = OBSTACLE_SIZES[otype];
  const exciter = otype === 'cat' || otype === 'dog' || otype === 'squirrel';
  let vx = 0;
  let baseX = x;
  if (isCar) {
    // Crosses the whole road from one side.
    const fromLeft = chance(rng, 0.5);
    baseX = x = fromLeft ? -size.w : WORLD_W + size.w;
    vx = (fromLeft ? 1 : -1) * randRange(rng, 95, 150);
  } else if (exciter) {
    vx = randRange(rng, -18, 18);
  }
  return {
    kind: 'obstacle',
    id: id(),
    otype,
    worldY,
    x,
    w: size.w,
    h: size.h,
    vx,
    vy: 0,
    wanderAmp: exciter ? randRange(rng, 10, 26) : 0,
    wanderHz: exciter ? randRange(rng, 0.4, 0.9) : 0,
    baseX,
    spawnStep: 0,
    activated: false,
    alive: true,
    solid: true,
  };
}

function makePickup(ptype: PickupType, worldY: number, x: number): PickupEntity {
  return {
    kind: 'pickup',
    id: id(),
    ptype,
    worldY,
    x,
    w: 26,
    h: 26,
    taken: false,
  };
}

/** Build the full entity list for a day. */
export function generateStreet(config: DayConfig): { entities: Entity[]; friendlyTotal: number } {
  const rng = mulberry32(config.seed);
  const entities: Entity[] = [];

  // ── Houses + bins ───────────────────────────────────────────────────
  const total = config.friendlyHouses + config.grumpyHouses;
  const friendlyFlags: boolean[] = [];
  for (let i = 0; i < total; i++) friendlyFlags.push(i < config.friendlyHouses);
  // Fisher–Yates shuffle (seeded) so friendly houses are spread out.
  for (let i = friendlyFlags.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [friendlyFlags[i], friendlyFlags[j]] = [friendlyFlags[j], friendlyFlags[i]];
  }
  // Spread houses across the whole street (not packed at the start) so
  // deliveries and prank targets are interleaved with the obstacle run for the
  // entire day rather than all decided in the first third.
  const length = config.length;
  const firstY = START_AHEAD;
  const lastY = Math.max(firstY + HOUSE_SPACING, length - 620);
  const stepY = total > 1 ? (lastY - firstY) / (total - 1) : 0;
  for (let i = 0; i < total; i++) {
    const side: Side = i % 2 === 0 ? 'left' : 'right';
    const jitter = stepY > 0 ? randRange(rng, -stepY * 0.28, stepY * 0.28) : 0;
    const worldY = Math.max(firstY, Math.min(lastY, firstY + i * stepY + jitter));
    const friendly = friendlyFlags[i];
    const house = makeHouse(side, worldY, friendly ? 'friendly' : 'grumpy', rng);
    entities.push(house);
    if (friendly) entities.push(makeBin(side, worldY + 8, house.id));
  }

  // ── Obstacles ───────────────────────────────────────────────────────
  let y = START_AHEAD + 260; // warm-up clear zone
  let prevY = -Infinity;
  while (y < length - 140) {
    const gap = Math.max(MIN_OBSTACLE_GAP, config.obstacleGap + randRange(rng, -70, 90));
    if (y - prevY >= MIN_OBSTACLE_GAP) {
      const isCar = chance(rng, config.carChance);
      const otype: ObstacleType = isCar ? 'car' : pick(rng, config.obstacleTypes);
      const px = isCar ? 0 : randRange(rng, PATH_LEFT - 6, PATH_RIGHT + 6);
      entities.push(makeObstacle(otype, y, px, rng, isCar));
      prevY = y;
    }
    y += gap;
  }

  // ── Pickups ─────────────────────────────────────────────────────────
  const pickups: PickupEntity[] = [];
  let py = START_AHEAD + 180;
  while (py < length - 200) {
    const r = rng();
    const ptype: PickupType =
      r < 0.6 ? 'bagBundle' : r < 0.82 ? 'treat' : r < 0.95 ? 'bone' : 'heart';
    const px = randRange(rng, PATH_LEFT, PATH_RIGHT);
    pickups.push(makePickup(ptype, py, px));
    py += config.pickupGap + randRange(rng, -60, 90);
  }
  // Guarantee enough ammo to (in principle) deliver to every friendly house.
  let bundles = pickups.filter((p) => p.ptype === 'bagBundle').length;
  const needed = Math.ceil((config.friendlyHouses + 3 - START_AMMO) / BUNDLE_AMMO);
  let spareY = START_AHEAD + 320;
  while (bundles < needed) {
    pickups.push(makePickup('bagBundle', spareY, PATH_LEFT + (bundles % 2 === 0 ? 30 : 160)));
    spareY += 240;
    bundles++;
  }
  entities.push(...pickups);

  entities.sort((a, b) => a.worldY - b.worldY);
  return { entities, friendlyTotal: config.friendlyHouses };
}

import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/world';
import {
  emptyInput,
  type BinEntity,
  type HouseEntity,
  type ObstacleEntity,
  type PickupEntity,
  type PickupType,
} from '../../src/engine/types';
import {
  SCORE_DELIVERY,
  SCORE_PRANK,
  SCORE_SHOO,
  SCORE_TREAT,
  SCORE_BONE,
  BUNDLE_AMMO,
  BAG_SPEED,
  MAX_LIVES,
  START_LIVES,
  PATH_CENTER,
} from '../../src/engine/constants';

const NO = emptyInput();
function run(w: World, steps: number): void {
  for (let i = 0; i < steps; i++) w.step(NO, []);
}
function names(w: World, collected: string[]): void {
  for (const e of w.state.events) collected.push(e.name);
}
function runCollecting(w: World, steps: number): string[] {
  const evs: string[] = [];
  for (let i = 0; i < steps; i++) {
    w.step(NO, []);
    names(w, evs);
  }
  return evs;
}

describe('scoring (PRD §7)', () => {
  it('a clean bag into a friendly bin scores a delivery', () => {
    const w = World.scenario('delivery');
    w.throw('left');
    const evs = runCollecting(w, 40);
    expect(w.state.deliveries).toBe(1);
    expect(w.state.score).toBe(SCORE_DELIVERY);
    expect(evs).toContain('delivery');
  });

  it('a bag through a grumpy window is a prank', () => {
    const w = World.scenario('grumpy');
    w.throw('left');
    const evs = runCollecting(w, 40);
    expect(w.state.score).toBe(SCORE_PRANK);
    expect(evs).toContain('prank');
  });

  it('smashing a friendly window cancels the neighbour (and ends the route if it was the last)', () => {
    const w = World.scenario('delivery');
    const bin = w.state.entities.find((e) => e.kind === 'bin')!;
    if (bin.kind === 'bin') bin.filled = true; // force the bag past the bin to the window
    w.throw('left');
    const evs = runCollecting(w, 40);
    expect(evs).toContain('annoy');
    expect(w.state.neighborsActive).toBe(0);
    expect(w.state.failReason).toBe('neighbors');
  });

  it('consecutive hits build a combo multiplier', () => {
    const w = World.scenario('grumpy');
    w.throw('left');
    run(w, 26);
    expect(w.state.score).toBe(SCORE_PRANK); // combo 1 → ×1.0
    expect(w.state.combo).toBe(1);
    const second: HouseEntity = {
      kind: 'house',
      id: 9999,
      side: 'left',
      worldY: w.state.dist + 18,
      x: 78,
      w: 120,
      h: 142,
      variant: 'grumpy',
      hue: 0,
      windowHit: false,
    };
    w.state.entities.push(second);
    w.throw('left');
    run(w, 26);
    expect(w.state.combo).toBe(2);
    // second prank scores ×1.2
    expect(w.state.score).toBe(SCORE_PRANK + Math.round(SCORE_PRANK * 1.2));
  });

  it('a bag bundle replenishes ammo', () => {
    const w = World.scenario('pickup');
    w.state.ammo = 10;
    const evs = runCollecting(w, 6);
    expect(w.state.ammo).toBe(10 + BUNDLE_AMMO);
    expect(evs).toContain('bundle');
  });

  it('a bag that hits a critter shoos it for points', () => {
    const w = World.scenario('cat');
    const cat = w.state.entities.find((e) => e.kind === 'obstacle') as ObstacleEntity;
    // Park the cat just to the right of the boy, level with him.
    cat.worldY = 12;
    cat.baseX = PATH_CENTER;
    cat.x = PATH_CENTER;
    w.state.player.x = 212; // step aside so we don't crash into it
    w.throw('right');
    const evs = runCollecting(w, 30);
    expect(evs).toContain('shoo');
    expect(w.state.score).toBe(SCORE_SHOO);
    expect(cat.alive).toBe(false);
  });

  it('bag precedence: overlapping both a live bin and the friendly window resolves as a delivery', () => {
    const w = World.scenario('delivery');
    const house = w.state.entities.find((e) => e.kind === 'house') as HouseEntity;
    const bin = w.state.entities.find((e) => e.kind === 'bin') as BinEntity;
    // Co-locate the bin's catch box with the friendly window (house x 78 → window x 126)
    // so a single bag overlaps BOTH in the same step; bin must win.
    bin.x = 126;
    w.state.bags.push({
      id: 1,
      x: 126,
      worldY: 30,
      vx: -BAG_SPEED,
      ageMs: 0,
      dir: 'left',
      dead: false,
    });
    const evs = runCollecting(w, 2);
    expect(w.state.deliveries).toBe(1);
    expect(bin.filled).toBe(true);
    expect(house.windowHit).toBe(false);
    expect(w.state.neighborsActive).toBe(1);
    expect(evs).toContain('delivery');
    expect(evs).not.toContain('annoy');
  });

  function withPickup(ptype: PickupType, startLives = START_LIVES): World {
    const w = World.scenario('empty');
    w.state.lives = startLives;
    const p: PickupEntity = {
      kind: 'pickup',
      id: 1,
      ptype,
      worldY: w.state.dist + 2,
      x: PATH_CENTER,
      w: 26,
      h: 26,
      taken: false,
    };
    w.state.entities.push(p);
    run(w, 5);
    return w;
  }

  it('treats and bones score; hearts grant a capped extra walk', () => {
    expect(withPickup('treat').state.score).toBe(SCORE_TREAT);
    expect(withPickup('bone').state.score).toBe(SCORE_BONE);
    expect(withPickup('heart', 3).state.lives).toBe(4);
    // never exceeds the cap
    expect(withPickup('heart', MAX_LIVES).state.lives).toBe(MAX_LIVES);
  });
});

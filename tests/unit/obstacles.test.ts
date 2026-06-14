import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/world';
import { emptyInput, type ObstacleEntity } from '../../src/engine/types';
import { WORLD_W } from '../../src/engine/constants';

const NO = emptyInput();

function car(worldY: number): ObstacleEntity {
  return {
    kind: 'obstacle',
    id: 1,
    otype: 'car',
    worldY,
    x: -96,
    w: 96,
    h: 46,
    vx: 120, // crossing left → right
    vy: 0,
    wanderAmp: 0,
    wanderHz: 0,
    baseX: -96,
    spawnStep: 0,
    activated: false,
    alive: true,
    solid: true,
  };
}

describe('obstacle activation (PRD §6 — hazards must materialise on-screen)', () => {
  it('a car is still crossing the road when the boy reaches its row', () => {
    // Regression guard: before activation-gating, a far-ahead car drove from
    // step 0 and was culled off-screen long before the boy ever got near it.
    const w = World.scenario('empty');
    const c = car(2000);
    w.state.entities.push(c);

    let aliveAtCrossing = false;
    let xAtCrossing = -999;
    let recorded = false;
    for (let i = 0; i < 4000 && !recorded; i++) {
      w.state.lives = 99; // immortal so the run reaches the car's row
      w.step(NO, []);
      if (w.state.dist >= c.worldY) {
        recorded = true;
        aliveAtCrossing = c.alive;
        xAtCrossing = c.x;
      }
    }
    expect(recorded).toBe(true);
    expect(aliveAtCrossing).toBe(true); // not pre-culled off-screen
    expect(xAtCrossing).toBeGreaterThan(-96);
    expect(xAtCrossing).toBeLessThan(WORLD_W); // still on the road, not gone
  });

  it('does not start a far-ahead car moving before it is near the screen', () => {
    const w = World.scenario('empty');
    const c = car(5000);
    w.state.entities.push(c);
    for (let i = 0; i < 30; i++) w.step(NO, []); // boy is still ~5000 units away
    expect(c.activated).toBe(false);
    expect(c.x).toBe(-96); // parked exactly where it spawned
  });
});

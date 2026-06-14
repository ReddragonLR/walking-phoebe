import { describe, expect, it } from 'vitest';
import { boxOverlap, aabb } from '../../src/util/math';
import { screenY } from '../../src/engine/collision';
import { World } from '../../src/engine/world';
import { emptyInput, type ObstacleEntity } from '../../src/engine/types';
import { PLAYER_Y, START_LIVES, INVULN_MS, PATH_CENTER } from '../../src/engine/constants';

function coneOn(worldY: number): ObstacleEntity {
  return {
    kind: 'obstacle',
    id: 1,
    otype: 'cone',
    worldY,
    x: PATH_CENTER,
    w: 24,
    h: 28,
    vx: 0,
    vy: 0,
    wanderAmp: 0,
    wanderHz: 0,
    baseX: PATH_CENTER,
    spawnStep: 0,
    activated: false,
    alive: true,
    solid: true,
  };
}

const NO = emptyInput();

describe('collision math', () => {
  it('boxOverlap detects touching and separated boxes', () => {
    expect(boxOverlap({ x: 0, y: 0, hw: 10, hh: 10 }, { x: 15, y: 0, hw: 10, hh: 10 })).toBe(true);
    expect(boxOverlap({ x: 0, y: 0, hw: 10, hh: 10 }, { x: 21, y: 0, hw: 10, hh: 10 })).toBe(false);
    expect(boxOverlap({ x: 0, y: 0, hw: 10, hh: 10 }, { x: 0, y: 25, hw: 10, hh: 10 })).toBe(false);
  });

  it('aabb convenience agrees with boxOverlap', () => {
    expect(aabb(0, 0, 20, 20, 18, 0, 20, 20)).toBe(true);
    expect(aabb(0, 0, 20, 20, 42, 0, 20, 20)).toBe(false);
  });

  it('screenY puts a level entity at the player line', () => {
    expect(screenY(100, 100)).toBe(PLAYER_Y);
    expect(screenY(100, 130)).toBe(PLAYER_Y + 30); // 30 units behind the boy
  });
});

describe('player collisions', () => {
  it('hitting an obstacle costs a life and grants brief invulnerability', () => {
    const w = World.scenario('crash');
    expect(w.state.lives).toBe(START_LIVES);
    let crashed = false;
    for (let i = 0; i < 6; i++) {
      w.step(NO, []);
      if (w.state.events.some((e) => e.name === 'crash')) crashed = true;
    }
    expect(crashed).toBe(true);
    expect(w.state.lives).toBe(START_LIVES - 1);
    expect(w.state.player.invulnMs).toBeGreaterThan(0);
    expect(w.state.player.invulnMs).toBeLessThanOrEqual(INVULN_MS);
  });

  it('losing every walk sets failReason "lives" and emits fail (real crash loop)', () => {
    const w = World.scenario('empty');
    const events: string[] = [];
    let guard = 0;
    while (w.state.lives > 0 && guard++ < 60) {
      if (!w.state.entities.some((e) => e.kind === 'obstacle' && e.alive)) {
        w.state.entities.push(coneOn(w.state.dist));
      }
      // clear the invulnerability/stun window so the next contact lands
      w.state.player.invulnMs = 0;
      w.state.player.stunMs = 0;
      w.step(emptyInput(), []);
      events.push(...w.state.events.map((e) => e.name));
    }
    expect(w.state.lives).toBe(0);
    expect(w.state.failReason).toBe('lives');
    expect(events).toContain('fail');
  });
});

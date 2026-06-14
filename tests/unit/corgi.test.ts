import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/world';
import { emptyInput } from '../../src/engine/types';

const NO = emptyInput();

function barkSteps(steps: number): number[] {
  const w = World.scenario('empty');
  const at: number[] = [];
  for (let i = 0; i < steps; i++) {
    w.step(NO, []);
    if (w.state.events.some((e) => e.name === 'bark')) at.push(i);
  }
  return at;
}

describe('Phoebe', () => {
  it('barks on a deterministic, repeatable schedule', () => {
    const a = barkSteps(600);
    const b = barkSteps(600);
    expect(a.length).toBeGreaterThan(0); // she does bark within 10s
    expect(a).toEqual(b); // …and identically every run (seeded)
  });

  it('lunges at a nearby cat, tugging the leash', () => {
    const w = World.scenario('cat'); // a cat sits 120 units ahead (within range)
    let lunged = false;
    w.step(NO, []);
    if (w.state.events.some((e) => e.name === 'lunge')) lunged = true;
    expect(lunged).toBe(true);
    expect(w.state.corgi.lungeMs).toBeGreaterThan(0);
    expect(Math.abs(w.state.corgi.lungeDir)).toBe(1);
  });
});

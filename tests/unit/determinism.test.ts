import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/world';
import { emptyInput, type Command, type InputState } from '../../src/engine/types';

/**
 * Same seed + same scripted input ⇒ byte-identical world (PRD §6/§13). We drive
 * a non-trivial 600-step script (moving, hurrying, throwing both ways) through
 * two freshly-built worlds and assert their hashes match at every checkpoint.
 */
function scriptedInput(i: number): InputState {
  const inp = emptyInput();
  if (i % 120 < 50) inp.right = true;
  else if (i % 120 < 100) inp.left = true;
  if (i % 90 < 30) inp.up = true;
  return inp;
}
function scriptedCommands(i: number): Command[] {
  if (i % 31 === 0) return [{ type: 'throw', dir: 'left' }];
  if (i % 53 === 0) return [{ type: 'throw', dir: 'right' }];
  return [];
}

function run(day: number, steps: number): string[] {
  const w = World.forDay(day);
  const hashes: string[] = [];
  for (let i = 0; i < steps; i++) {
    w.step(scriptedInput(i), scriptedCommands(i));
    if (i % 100 === 99) hashes.push(w.hash());
  }
  return hashes;
}

describe('determinism', () => {
  it('two identical runs produce identical hashes (day 2, 600 steps)', () => {
    const a = run(2, 600);
    const b = run(2, 600);
    expect(a).toEqual(b);
    expect(a.length).toBe(6);
  });

  it('different days diverge', () => {
    const a = run(0, 300);
    const b = run(5, 300);
    expect(a[a.length - 1]).not.toBe(b[b.length - 1]);
  });

  it('scenarios are deterministic too', () => {
    const h1 = (() => {
      const w = World.scenario('cat');
      for (let i = 0; i < 200; i++) w.step(emptyInput(), []);
      return w.hash();
    })();
    const h2 = (() => {
      const w = World.scenario('cat');
      for (let i = 0; i < 200; i++) w.step(emptyInput(), []);
      return w.hash();
    })();
    expect(h1).toBe(h2);
  });
});

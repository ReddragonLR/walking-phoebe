import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The simulation must be deterministic (PRD §6): no unseeded RNG in the engine
// or shared math/util. Cosmetic layers (render/ui) may use Math.random freely.
const SIM_DIRS = ['src/engine', 'src/util'];

function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => join(e.parentPath, e.name));
}

describe('determinism guard (PRD §6)', () => {
  it('no Math.random anywhere in simulation-affecting code', () => {
    const offenders: string[] = [];
    for (const dir of SIM_DIRS) {
      let files: string[];
      try {
        files = listFiles(dir);
      } catch {
        continue;
      }
      for (const file of files) {
        // Match an actual call — a doc comment that merely names Math.random is fine.
        if (/Math\.random\s*\(/.test(readFileSync(file, 'utf8'))) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});

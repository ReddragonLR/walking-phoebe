/**
 * Deterministic seeded PRNG (mulberry32). The simulation must never use the
 * built-in unseeded RNG (PRD §6); any code needing jitter — the street layout,
 * the corgi's "random" barking — takes one of these, seeded from the day, so
 * replays and tests are byte-identical.
 */
export interface Prng {
  (): number;
  /** Current internal cursor — folded into the world hash so any draw-count
   *  mismatch flips the fingerprint on the exact step it happens. */
  state(): number;
}

export function mulberry32(seed: number): Prng {
  let a = seed >>> 0;
  const fn = (() => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Prng;
  fn.state = () => a >>> 0;
  return fn;
}

/** Integer in [lo, hi] inclusive. */
export function randInt(rng: Prng, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Float in [lo, hi). */
export function randRange(rng: Prng, lo: number, hi: number): number {
  return lo + rng() * (hi - lo);
}

/** Pick one element deterministically. */
export function pick<T>(rng: Prng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

/** True with probability p. */
export function chance(rng: Prng, p: number): boolean {
  return rng() < p;
}

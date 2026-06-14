export interface Vec2 {
  x: number;
  y: number;
}

/** Axis-aligned box described by its centre and half-extents — the shape every
 *  entity in the world uses for collision (PRD §6). */
export interface Box {
  x: number; // centre x
  y: number; // centre y
  hw: number; // half width
  hh: number; // half height
}

export const TAU = Math.PI * 2;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function sign(v: number): number {
  return v < 0 ? -1 : v > 0 ? 1 : 0;
}

/** Move `v` toward `target` by at most `maxDelta`. */
export function approach(v: number, target: number, maxDelta: number): number {
  if (v < target) return Math.min(v + maxDelta, target);
  if (v > target) return Math.max(v - maxDelta, target);
  return v;
}

/** Centre-and-half-extent AABB overlap test. */
export function boxOverlap(a: Box, b: Box): boolean {
  return Math.abs(a.x - b.x) <= a.hw + b.hw && Math.abs(a.y - b.y) <= a.hh + b.hh;
}

/** Overlap two boxes given centres + full sizes (convenience). */
export function aabb(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return Math.abs(ax - bx) * 2 <= aw + bw && Math.abs(ay - by) * 2 <= ah + bh;
}

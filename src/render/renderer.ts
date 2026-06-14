/**
 * Canvas renderer (PRD §5/§6), fully decoupled from the simulation. It reads a
 * read-only snapshot of the world and paints it; it never mutates game state.
 * Forward motion is interpolated between the previous and current fixed step by
 * `alpha` so scrolling stays buttery even though physics runs at a locked 60 Hz.
 */
import type { World } from '../engine/world';
import { CORGI_SCREEN_Y } from '../engine/world';
import { WORLD_W, WORLD_H, PLAYER_Y } from '../engine/constants';
import { lerp, type Vec2 } from '../util/math';
import type { Entity } from '../engine/types';
import {
  drawStreet,
  drawHouse,
  drawBin,
  drawObstacle,
  drawPickup,
  drawBag,
  drawBoy,
  drawCorgi,
  drawBark,
  drawLeash,
} from './sprites';

export interface RenderPrev {
  dist: number;
  playerX: number;
  corgiX: number;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  /** Fit the canvas to its CSS box, accounting for devicePixelRatio. */
  fit(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.scale = (rect.width / WORLD_W) * dpr;
  }

  screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const cssScale = rect.width / WORLD_W;
    return { x: (clientX - rect.left) / cssScale, y: (clientY - rect.top) / cssScale };
  }

  render(
    world: World | null,
    prev: RenderPrev | null,
    alpha: number,
    overlay?: (g: CanvasRenderingContext2D) => void,
  ): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    if (!world) {
      drawStreet(g, 0, WORLD_W, WORLD_H);
      overlay?.(g);
      return;
    }

    const s = world.state;
    const dist = prev ? lerp(prev.dist, s.dist, alpha) : s.dist;
    const playerX = prev ? lerp(prev.playerX, s.player.x, alpha) : s.player.x;
    const corgiX = prev ? lerp(prev.corgiX, s.corgi.x, alpha) : s.corgi.x;

    drawStreet(g, dist, WORLD_W, WORLD_H);

    // Painter's order: everything in the world by screen-y, far (top) first.
    const screenY = (worldY: number): number => PLAYER_Y + (dist - worldY);
    const items = world.visibleEntities
      .map((e) => ({ e, sy: screenY(e.worldY) }))
      .sort((a, b) => a.sy - b.sy);
    for (const { e, sy } of items) {
      // One malformed entity must not take down the whole frame.
      try {
        this.drawEntity(g, e, sy, s.stepIndex);
      } catch {
        g.restore();
      }
    }

    // Bags layer in the world too.
    for (const b of s.bags) drawBag(g, b.x, screenY(b.worldY), b.ageMs);

    // Phoebe + the boy ride on top of the street furniture.
    drawLeash(g, playerX, PLAYER_Y - 6, corgiX, CORGI_SCREEN_Y + 12);
    drawCorgi(g, corgiX, CORGI_SCREEN_Y, {
      walkPhase: s.corgi.walkPhase,
      barking: s.corgi.barking,
      lungeDir: s.corgi.lungeDir,
      tailWag: s.corgi.tailWag,
    });
    const blink = s.player.invulnMs > 0 && Math.floor(s.stepIndex / 6) % 2 === 0;
    drawBoy(g, playerX, PLAYER_Y, {
      facing: s.player.facing,
      walkPhase: s.player.walkPhase,
      throwing: s.player.throwAnimMs > 0,
      blink,
    });
    if (s.corgi.barking && s.corgi.barkText) {
      drawBark(g, corgiX, CORGI_SCREEN_Y, s.corgi.barkText);
    }

    overlay?.(g);
  }

  private drawEntity(g: CanvasRenderingContext2D, e: Entity, sy: number, step: number): void {
    if (e.kind === 'house') drawHouse(g, e, e.x, sy);
    else if (e.kind === 'bin') drawBin(g, e, e.x, sy);
    else if (e.kind === 'obstacle') drawObstacle(g, e, e.x, sy);
    else if (e.kind === 'pickup') drawPickup(g, e, e.x, sy, step * 0.12 + e.id);
  }
}

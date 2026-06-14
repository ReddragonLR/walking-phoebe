/**
 * Build-safe test hooks for Playwright (PRD §13.2). Installed only when the page
 * is loaded with ?test=1, so production users never see it. In test mode the
 * fixed loop does NOT auto-step — the harness drives the simulation one exact
 * step at a time via `step(n)`, which keeps every E2E run perfectly
 * deterministic (no real-time races).
 */
import type { GameController, GameState } from './modes/controller';
import type { Entity, Side } from './engine/types';
import { screenY } from './engine/collision';
import { clearProgress, getHighScore } from './store/progress';

export interface GameTestApi {
  getState(): {
    gameState: GameState;
    day: number;
    score: number;
    best: number;
    lives: number;
    ammo: number;
    deliveries: number;
    friendlyTotal: number;
    neighborsActive: number;
    combo: number;
    dist: number;
    dayLength: number;
    finished: boolean;
    failReason: string;
    stepIndex: number;
  };
  start(): void;
  startDay(day: number): void;
  loadScenario(name: string): void;
  nextDay(): void;
  pause(): void;
  resume(): void;
  toMenu(): void;
  throw(dir: Side): void;
  throwFacing(): void;
  setInput(key: 'left' | 'right' | 'up' | 'down', on: boolean): void;
  /** Advance exactly n deterministic fixed steps. */
  step(n?: number): void;
  /** Force the current day to finish (Day-Clear / Win flow). */
  forceFinish(): void;
  /** Force the run to fail (Game-Over flow). */
  forceFail(): void;
  getPlayer(): {
    x: number;
    facing: Side;
    lives: number;
    ammo: number;
    stunMs: number;
    invulnMs: number;
  };
  getCorgi(): { x: number; barking: boolean; barkText: string; lungeDir: number; lungeMs: number };
  getBags(): { x: number; worldY: number; dir: Side; ageMs: number }[];
  getEntities(): {
    id: number;
    kind: string;
    sub: string;
    side?: Side;
    x: number;
    worldY: number;
    sy: number;
    state: Record<string, boolean>;
  }[];
  worldHash(): string;
  getHighScore(): number;
  clearProgress(): void;
}

declare global {
  interface Window {
    __GAME__?: GameTestApi;
  }
}

export function testModeEnabled(): boolean {
  return new URLSearchParams(window.location.search).has('test');
}

function subType(e: Entity): string {
  switch (e.kind) {
    case 'house':
      return e.variant;
    case 'obstacle':
      return e.otype;
    case 'pickup':
      return e.ptype;
    case 'bin':
      return 'bin';
  }
}

function entityState(e: Entity): Record<string, boolean> {
  switch (e.kind) {
    case 'bin':
      return { filled: e.filled, active: e.active };
    case 'house':
      return { windowHit: e.windowHit };
    case 'obstacle':
      return { alive: e.alive };
    case 'pickup':
      return { taken: e.taken };
  }
}

export function installTestApi(
  controller: GameController,
  onManualStep: () => void,
): GameTestApi | null {
  if (!testModeEnabled()) return null;
  const api: GameTestApi = {
    getState: () => {
      const s = controller.world.state;
      return {
        gameState: controller.gameState,
        day: controller.day,
        score: controller.score,
        best: controller.highScore,
        lives: s.lives,
        ammo: s.ammo,
        deliveries: s.deliveries,
        friendlyTotal: s.friendlyTotal,
        neighborsActive: s.neighborsActive,
        combo: s.combo,
        dist: s.dist,
        dayLength: s.dayLength,
        finished: s.finished,
        failReason: s.failReason,
        stepIndex: s.stepIndex,
      };
    },
    start: () => controller.startGame(),
    startDay: (day) => {
      controller.startGame();
      // Fast-forward to the requested day by replaying day boundaries.
      for (let d = 0; d < day; d++) {
        controller.world.state.finished = true;
        controller.stepOnce();
        controller.nextDay();
      }
    },
    loadScenario: (name) => controller.loadScenario(name),
    nextDay: () => controller.nextDay(),
    pause: () => controller.pause(),
    resume: () => controller.resume(),
    toMenu: () => controller.toMenu(),
    throw: (dir) => controller.throw(dir),
    throwFacing: () => controller.throwFacing(),
    setInput: (key, on) => {
      controller.input[key] = on;
    },
    step: (n = 1) => {
      const count = Math.max(0, Math.min(200000, n | 0));
      for (let i = 0; i < count; i++) {
        if (controller.gameState !== 'playing') break;
        controller.stepOnce();
      }
      onManualStep();
    },
    forceFinish: () => {
      if (controller.gameState !== 'playing') return;
      controller.world.state.finished = true;
      controller.stepOnce();
      onManualStep();
    },
    forceFail: () => {
      if (controller.gameState !== 'playing') return;
      controller.world.state.lives = 0;
      controller.world.state.failReason = 'lives';
      controller.stepOnce();
      onManualStep();
    },
    getPlayer: () => {
      const p = controller.world.state.player;
      return {
        x: p.x,
        facing: p.facing,
        lives: controller.world.state.lives,
        ammo: controller.world.state.ammo,
        stunMs: p.stunMs,
        invulnMs: p.invulnMs,
      };
    },
    getCorgi: () => {
      const c = controller.world.state.corgi;
      return {
        x: c.x,
        barking: c.barking,
        barkText: c.barkText,
        lungeDir: c.lungeDir,
        lungeMs: c.lungeMs,
      };
    },
    getBags: () =>
      controller.world.state.bags.map((b) => ({
        x: b.x,
        worldY: b.worldY,
        dir: b.dir,
        ageMs: b.ageMs,
      })),
    getEntities: () => {
      const dist = controller.world.state.dist;
      return controller.world.state.entities.map((e) => ({
        id: e.id,
        kind: e.kind,
        sub: subType(e),
        side: 'side' in e ? e.side : undefined,
        x: e.x,
        worldY: e.worldY,
        sy: screenY(e.worldY, dist),
        state: entityState(e),
      }));
    },
    worldHash: () => controller.world.hash(),
    getHighScore: () => getHighScore(),
    clearProgress: () => clearProgress(),
  };
  window.__GAME__ = api;
  return api;
}

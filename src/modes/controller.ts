/**
 * Game controller / state machine (PRD §5). It owns the live `World`, drives
 * the day-by-day flow, rolls up end-of-day bonuses, and forwards simulation
 * events to the UI and audio. The simulation is the single source of truth for
 * in-day state; the controller layers the week-long meta-game on top.
 *
 *   Menu → Playing → (DayClear → Playing | Won | GameOver) → Menu
 */
import { Emitter } from '../store/emitter';
import { World } from '../engine/world';
import type { Command, DayResult, InputState, SimEvent, Side } from '../engine/types';
import { emptyInput } from '../engine/types';
import {
  TOTAL_DAYS,
  DELIVERY_BONUS_EACH,
  LIFE_BONUS_EACH,
  PERFECT_STREET_BONUS,
} from '../engine/constants';
import { submitScore, recordDayCleared, getHighScore } from '../store/progress';
import type { RenderPrev } from '../render/renderer';

export type GameState = 'menu' | 'playing' | 'paused' | 'dayClear' | 'gameOver' | 'won';

export interface ControllerEvents extends Record<string, unknown> {
  change: void;
  state: GameState;
  sim: SimEvent;
  dayStart: number;
  dayClear: DayResult;
  gameOver: { score: number; best: number; newBest: boolean; day: number };
  won: { score: number; best: number; newBest: boolean; result: DayResult };
}

export class GameController extends Emitter<ControllerEvents> {
  gameState: GameState = 'menu';
  world: World;
  day = 0;
  /** Sum of fully-folded prior days (incl. their bonuses). */
  priorScore = 0;
  input: InputState = emptyInput();
  prev: RenderPrev;
  lastResult: DayResult | null = null;

  private commandQueue: Command[] = [];

  constructor() {
    super();
    this.world = World.forDay(0);
    this.prev = this.snapshot();
  }

  /** Displayed running total. While a day is in progress (playing or paused),
   *  it includes the live day; terminal states already folded it into priorScore. */
  get score(): number {
    return this.gameState === 'playing' || this.gameState === 'paused'
      ? this.priorScore + this.world.state.score
      : this.priorScore;
  }

  private snapshot(): RenderPrev {
    const s = this.world.state;
    return { dist: s.dist, playerX: s.player.x, corgiX: s.corgi.x };
  }

  private setState(st: GameState): void {
    if (this.gameState === st) return;
    this.gameState = st;
    this.emit('state', st);
  }

  // ── lifecycle ─────────────────────────────────────────────────────────
  startGame(): void {
    this.day = 0;
    this.priorScore = 0;
    this.lastResult = null;
    this.loadDay(0);
    this.setState('playing');
    this.emit('change', undefined);
  }

  private loadDay(day: number): void {
    this.day = day;
    this.world = World.forDay(day);
    this.input = emptyInput(); // never inherit a held key/pad across a day boundary
    this.prev = this.snapshot();
    this.emit('dayStart', day);
  }

  /** Load a tiny deterministic scenario and start it (E2E/test harness only). */
  loadScenario(name: string): void {
    this.day = 0;
    this.priorScore = 0;
    this.lastResult = null;
    this.world = World.scenario(name);
    this.input = emptyInput();
    this.prev = this.snapshot();
    this.setState('playing');
    this.emit('dayStart', 0);
    this.emit('change', undefined);
  }

  /** Advance from the Day-Clear screen to the next day. */
  nextDay(): void {
    if (this.gameState !== 'dayClear') return;
    this.loadDay(this.day + 1);
    this.setState('playing');
    this.emit('change', undefined);
  }

  pause(): void {
    if (this.gameState === 'playing') {
      this.setState('paused');
      this.emit('change', undefined);
    }
  }

  resume(): void {
    if (this.gameState === 'paused') {
      this.setState('playing');
      this.emit('change', undefined);
    }
  }

  togglePause(): void {
    if (this.gameState === 'playing') this.pause();
    else if (this.gameState === 'paused') this.resume();
  }

  /** Back to the title screen (keeps a frozen street as backdrop). */
  toMenu(): void {
    this.day = 0;
    this.priorScore = 0;
    this.world = World.forDay(0);
    this.input = emptyInput();
    this.prev = this.snapshot();
    this.setState('menu');
    this.emit('change', undefined);
  }

  // ── input / actions ───────────────────────────────────────────────────
  throw(dir: Side): void {
    if (this.gameState !== 'playing') return;
    this.commandQueue.push({ type: 'throw', dir });
  }

  /** Throw toward whichever way the boy currently faces. */
  throwFacing(): void {
    this.throw(this.world.state.player.facing);
  }

  // ── the per-frame step (called by the fixed loop) ─────────────────────
  tickRun(): void {
    if (this.gameState !== 'playing') return;
    this.stepOnce();
  }

  /** One deterministic simulation step + meta-game transitions. Also used by tests. */
  stepOnce(): void {
    this.prev = this.snapshot();
    const cmds = this.commandQueue;
    this.commandQueue = [];
    this.world.step(this.input, cmds);
    for (const e of this.world.state.events) this.emit('sim', e);

    if (this.world.state.failReason) {
      this.endGame();
    } else if (this.world.state.finished) {
      this.endDay();
    }
    this.emit('change', undefined);
  }

  private endDay(): void {
    const result = this.computeResult();
    this.priorScore +=
      this.world.state.score + result.deliveryBonus + result.lifeBonus + result.perfectBonus;
    this.lastResult = result;
    recordDayCleared(this.day);
    if (this.day >= TOTAL_DAYS - 1) {
      const { best, newBest } = submitScore(this.priorScore);
      this.setState('won');
      this.emit('won', { score: this.priorScore, best, newBest, result });
    } else {
      this.setState('dayClear');
      this.emit('dayClear', result);
    }
    this.emit('change', undefined);
  }

  private endGame(): void {
    // Fold the partial day's earned points (no end-of-day bonuses on a fail).
    this.priorScore += this.world.state.score;
    const { best, newBest } = submitScore(this.priorScore);
    this.setState('gameOver');
    this.emit('gameOver', { score: this.priorScore, best, newBest, day: this.day });
    this.emit('change', undefined);
  }

  private computeResult(): DayResult {
    const s = this.world.state;
    const perfect = s.friendlyTotal > 0 && s.deliveries >= s.friendlyTotal;
    const deliveryBonus = s.deliveries * DELIVERY_BONUS_EACH;
    const lifeBonus = s.lives * LIFE_BONUS_EACH;
    const perfectBonus = perfect ? PERFECT_STREET_BONUS : 0;
    return {
      day: this.day,
      deliveries: s.deliveries,
      friendlyTotal: s.friendlyTotal,
      perfectStreet: perfect,
      livesLeft: s.lives,
      bestCombo: s.bestCombo,
      deliveryBonus,
      lifeBonus,
      perfectBonus,
      scoreBefore: s.score,
      total: s.score + deliveryBonus + lifeBonus + perfectBonus,
    };
  }

  get highScore(): number {
    return getHighScore();
  }
}

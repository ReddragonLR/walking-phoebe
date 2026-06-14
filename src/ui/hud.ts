/**
 * Heads-up display (PRD §9): the top bar (day, score, best, lives, bags,
 * neighbours, progress) and the bottom bar (touch controls + mute/pause). It is
 * pure DOM, subscribes to the controller, and exposes stable data-testids so
 * Playwright can read game state without pixel-picking.
 */
import type { GameController } from '../modes/controller';
import { DAY_NAMES, TOTAL_DAYS } from '../engine/constants';

export interface HudHooks {
  onThrowLeft(): void;
  onThrowRight(): void;
  setMove(dir: 'left' | 'right', on: boolean): void;
  setHurry(on: boolean): void;
  onPause(): void;
  onMute(): void;
  isMuted(): boolean;
}

export class Hud {
  constructor(
    private top: HTMLElement,
    private bottom: HTMLElement,
    private controller: GameController,
    private hooks: HudHooks,
  ) {
    this.buildTop();
    this.buildBottom();
    controller.on('change', () => this.refresh());
    controller.on('state', () => this.refresh());
    this.refresh();
  }

  private buildTop(): void {
    this.top.innerHTML = `
      <div class="brand">🐾 Walking&nbsp;Phoebe</div>
      <div class="day-pill" data-testid="hud-day">Mon · Day 1/${TOTAL_DAYS}</div>
      <div class="scores">
        <span class="score-main">Score <b data-testid="hud-score">0</b></span>
        <span class="score-best">Best <b data-testid="hud-best">0</b></span>
      </div>
      <div class="stat-strip">
        <span class="stat lives" title="Walks left">🐾<b data-testid="hud-lives">3</b></span>
        <span class="stat bags" title="Poop bags">🟢<b data-testid="hud-bags">12</b></span>
        <span class="stat nbrs" title="Friendly neighbours left">🏠<b data-testid="hud-neighbors">0</b></span>
      </div>
      <div class="actions">
        <button class="ghosted" data-testid="btn-pause" title="Pause (P)" aria-label="Pause">⏸</button>
        <button class="ghosted" data-testid="btn-mute" title="Toggle sound (M)" aria-label="Toggle sound">🔊</button>
      </div>
      <div class="progress-wrap"><div class="progress" data-testid="hud-progress"></div></div>
    `;
    this.top
      .querySelector('[data-testid=btn-pause]')!
      .addEventListener('click', () => this.hooks.onPause());
    this.top.querySelector('[data-testid=btn-mute]')!.addEventListener('click', () => {
      this.hooks.onMute();
      this.refresh();
    });
  }

  private buildBottom(): void {
    this.bottom.innerHTML = `
      <div class="pad-left">
        <button class="pad" data-testid="btn-left" aria-label="Move left">◀</button>
        <button class="pad" data-testid="btn-right" aria-label="Move right">▶</button>
        <button class="pad" data-testid="btn-hurry" aria-label="Hurry">⏩</button>
      </div>
      <div class="run-status" data-testid="run-status" role="status">
        <span class="dot"></span><span class="label">Ready</span>
      </div>
      <div class="pad-right">
        <button class="throw" data-testid="btn-throw-left" aria-label="Throw bag left">💩◀</button>
        <button class="throw" data-testid="btn-throw-right" aria-label="Throw bag right">▶💩</button>
      </div>
    `;
    this.hold('btn-left', (on) => this.hooks.setMove('left', on));
    this.hold('btn-right', (on) => this.hooks.setMove('right', on));
    this.hold('btn-hurry', (on) => this.hooks.setHurry(on));
    this.tap('btn-throw-left', () => this.hooks.onThrowLeft());
    this.tap('btn-throw-right', () => this.hooks.onThrowRight());
  }

  /** A button that drives a held input while pressed (touch + mouse). */
  private hold(testid: string, set: (on: boolean) => void): void {
    const btn = this.bottom.querySelector<HTMLButtonElement>(`[data-testid=${testid}]`)!;
    const down = (e: Event): void => {
      e.preventDefault();
      btn.classList.add('pressed');
      set(true);
    };
    const up = (): void => {
      btn.classList.remove('pressed');
      set(false);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }

  private tap(testid: string, fn: () => void): void {
    const btn = this.bottom.querySelector<HTMLButtonElement>(`[data-testid=${testid}]`)!;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fn();
    });
  }

  private q(sel: string): HTMLElement {
    return this.top.querySelector(sel) as HTMLElement;
  }

  refresh(): void {
    const c = this.controller;
    const s = c.world.state;
    this.q('[data-testid=hud-day]').textContent =
      `${DAY_NAMES[c.day]} · Day ${c.day + 1}/${TOTAL_DAYS}`;
    this.q('[data-testid=hud-score]').textContent = c.score.toLocaleString();
    this.q('[data-testid=hud-best]').textContent = Math.max(c.highScore, c.score).toLocaleString();
    this.q('[data-testid=hud-lives]').textContent = String(Math.max(0, s.lives));
    this.q('[data-testid=hud-bags]').textContent = String(s.ammo);
    this.q('[data-testid=hud-neighbors]').textContent = `${s.neighborsActive}/${s.friendlyTotal}`;
    const pct = Math.max(0, Math.min(100, (s.dist / s.dayLength) * 100));
    (this.q('[data-testid=hud-progress]') as HTMLElement).style.width = `${pct}%`;

    const bags = this.q('[data-testid=hud-bags]');
    bags.parentElement?.classList.toggle('low', s.ammo <= 2);

    const muteBtn = this.top.querySelector<HTMLElement>('[data-testid=btn-mute]')!;
    muteBtn.textContent = this.hooks.isMuted() ? '🔇' : '🔊';

    const status = this.bottom.querySelector<HTMLElement>('[data-testid=run-status]')!;
    const labels: Record<string, string> = {
      menu: 'Ready',
      playing: 'Walking…',
      paused: 'Paused',
      dayClear: 'Day done!',
      gameOver: 'Game over',
      won: 'You win!',
    };
    status.dataset.state = c.gameState;
    status.querySelector('.label')!.textContent = labels[c.gameState] ?? '';

    // Clear any stuck "pressed" pad styling when play is interrupted (a modal can
    // open over a held pad so its pointerup never lands).
    if (c.gameState !== 'playing') {
      this.bottom.querySelectorAll('.pad').forEach((b) => b.classList.remove('pressed'));
    }
  }
}

/**
 * Modal dialogs (PRD §9): title screen, pause, day-clear bonus breakdown,
 * game-over, and the end-of-week victory. Reuses one accessible modal shell
 * with a focus trap + Escape handling.
 */
import type { GameController } from '../modes/controller';
import type { DayResult } from '../engine/types';
import { DAY_FULL, TOTAL_DAYS } from '../engine/constants';
import { burstConfetti } from './confetti';

export interface ModalAction {
  label: string;
  testid: string;
  primary?: boolean;
  onClick(): void;
}

export interface GameModalHooks {
  onStart(): void;
  onNextDay(): void;
  onResume(): void;
  onRestart(): void;
  onMenu(): void;
}

let openModal: HTMLElement | null = null;
let modalKeydown: ((e: KeyboardEvent) => void) | null = null;
let restoreFocus: HTMLElement | null = null;

function focusable(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => !el.hasAttribute('disabled'));
}

export function closeModal(): void {
  if (modalKeydown) {
    document.removeEventListener('keydown', modalKeydown, true);
    modalKeydown = null;
  }
  document.getElementById('app')?.removeAttribute('inert');
  openModal?.remove();
  openModal = null;
  restoreFocus?.focus();
  restoreFocus = null;
}

export function isModalOpen(): boolean {
  return openModal !== null;
}

export function showModal(opts: {
  testid: string;
  title: string;
  body?: string | HTMLElement;
  actions: ModalAction[];
  dismissable?: boolean;
}): HTMLElement {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.dataset.testid = opts.testid;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', opts.title);
  const h = document.createElement('h2');
  h.textContent = opts.title;
  modal.appendChild(h);
  if (typeof opts.body === 'string') {
    const p = document.createElement('p');
    p.textContent = opts.body;
    modal.appendChild(p);
  } else if (opts.body) {
    modal.appendChild(opts.body);
  }
  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  for (const a of opts.actions) {
    const btn = document.createElement('button');
    btn.textContent = a.label;
    btn.dataset.testid = a.testid;
    if (a.primary) btn.classList.add('primary');
    btn.addEventListener('click', () => {
      closeModal();
      a.onClick();
    });
    actions.appendChild(btn);
  }
  modal.appendChild(actions);
  backdrop.appendChild(modal);
  restoreFocus = document.activeElement as HTMLElement | null;
  document.body.appendChild(backdrop);
  openModal = backdrop;
  // `inert` removes the backdropped app from focus order, pointer events AND the
  // a11y tree (unlike aria-hidden, which would leave the canvas/HUD tabbable).
  document.getElementById('app')?.setAttribute('inert', '');

  modalKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && opts.dismissable) {
      e.preventDefault();
      closeModal();
    } else if (e.key === 'Tab') {
      const items = focusable(modal);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement;
      if (e.shiftKey && (active === first || !modal.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', modalKeydown, true);

  const primary = actions.querySelector('button.primary') as HTMLButtonElement | null;
  (primary ?? focusable(modal)[0])?.focus();
  return backdrop;
}

// ── game-specific modals ────────────────────────────────────────────────
function panel(html: string): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

export function showStart(controller: GameController, hooks: GameModalHooks): void {
  showModal({
    testid: 'modal-start',
    title: '🐾 Walking Phoebe',
    body: panel(`
      <p class="modal-lede">Walk Phoebe — your brown-and-white corgi — down the block and
      lob <b>green poop bags</b> into the neighbours' bins. Mind the cars, cats and
      skateboards… and yes, Phoebe <i>will</i> bark.</p>
      <ul class="howto">
        <li><b>← →</b> / <b>A D</b> — move across the path</li>
        <li><b>↑ ↓</b> / <b>W S</b> — hurry up / dawdle</li>
        <li><b>Z</b> throw left · <b>X</b> throw right · <b>Space</b> throw ahead</li>
        <li><b>P</b> pause · <b>M</b> mute</li>
      </ul>
      <p class="modal-hi">Best score: <b>${controller.highScore.toLocaleString()}</b></p>
    `),
    actions: [
      { label: '▶ Start Walk', testid: 'btn-start', primary: true, onClick: hooks.onStart },
    ],
  });
}

export function showPause(hooks: GameModalHooks): void {
  showModal({
    testid: 'modal-pause',
    title: 'Paused',
    body: 'Phoebe is sniffing a lamppost. Take your time.',
    dismissable: true,
    actions: [
      { label: '▶ Resume', testid: 'btn-resume', primary: true, onClick: hooks.onResume },
      { label: '↺ Restart', testid: 'btn-restart', onClick: hooks.onRestart },
      { label: 'Title', testid: 'btn-menu', onClick: hooks.onMenu },
    ],
  });
}

function resultBody(r: DayResult, runningTotal: number): HTMLElement {
  return panel(`
    <div class="scorecard">
      <div class="row"><span>Deliveries</span><span>${r.deliveries} / ${r.friendlyTotal}</span></div>
      <div class="row"><span>Delivery bonus</span><span>+${r.deliveryBonus.toLocaleString()}</span></div>
      <div class="row"><span>Walks left</span><span>+${r.lifeBonus.toLocaleString()}</span></div>
      ${
        r.perfectStreet
          ? `<div class="row perfect"><span>★ Perfect street!</span><span>+${r.perfectBonus.toLocaleString()}</span></div>`
          : ''
      }
      <div class="row best"><span>Best combo</span><span>×${r.bestCombo}</span></div>
      <div class="row total"><span>Day total</span><span>${r.total.toLocaleString()}</span></div>
      <div class="row grand"><span>Running score</span><span>${runningTotal.toLocaleString()}</span></div>
    </div>
  `);
}

export function showDayClear(
  controller: GameController,
  r: DayResult,
  hooks: GameModalHooks,
): void {
  showModal({
    testid: 'modal-dayclear',
    title: `${DAY_FULL[r.day]} done! 🦴`,
    body: resultBody(r, controller.priorScore),
    actions: [
      {
        label: `Day ${r.day + 2} of ${TOTAL_DAYS} →`,
        testid: 'btn-next-day',
        primary: true,
        onClick: hooks.onNextDay,
      },
    ],
  });
}

export function showGameOver(
  controller: GameController,
  payload: { score: number; best: number; newBest: boolean; day: number },
  hooks: GameModalHooks,
): void {
  const reason =
    controller.world.state.failReason === 'neighbors'
      ? 'Every friendly neighbour cancelled on you! Phoebe’s reputation is ruined.'
      : 'You ran out of walks.';
  showModal({
    testid: 'modal-gameover',
    title: 'Game Over',
    body: panel(`
      <p>${reason}</p>
      <div class="scorecard">
        <div class="row"><span>Reached</span><span>${DAY_FULL[payload.day]}</span></div>
        <div class="row total"><span>Final score</span><span>${payload.score.toLocaleString()}</span></div>
        <div class="row grand"><span>${payload.newBest ? '🏆 NEW BEST!' : 'Best'}</span><span>${payload.best.toLocaleString()}</span></div>
      </div>
    `),
    actions: [
      { label: '↺ Play Again', testid: 'btn-again', primary: true, onClick: hooks.onRestart },
      { label: 'Title', testid: 'btn-menu', onClick: hooks.onMenu },
    ],
  });
}

export function showWon(
  payload: { score: number; best: number; newBest: boolean; result: DayResult },
  hooks: GameModalHooks,
): void {
  burstConfetti();
  showModal({
    testid: 'modal-won',
    title: 'A Perfect Week! 🎉🐕',
    body: panel(`
      <p>You walked Phoebe all the way from Monday to Sunday. The whole street loves you
      (and the bins have never been tidier).</p>
      <div class="scorecard">
        <div class="row total"><span>Final score</span><span>${payload.score.toLocaleString()}</span></div>
        <div class="row grand"><span>${payload.newBest ? '🏆 NEW BEST!' : 'Best'}</span><span>${payload.best.toLocaleString()}</span></div>
      </div>
    `),
    actions: [
      { label: '↺ Walk Again', testid: 'btn-again', primary: true, onClick: hooks.onRestart },
      { label: 'Title', testid: 'btn-menu', onClick: hooks.onMenu },
    ],
  });
}

/** Wire modal pop-ups to controller state transitions. */
export function bindGameModals(controller: GameController, hooks: GameModalHooks): void {
  controller.on('dayClear', (r) => showDayClear(controller, r, hooks));
  controller.on('gameOver', (p) => showGameOver(controller, p, hooks));
  controller.on('won', (p) => showWon(p, hooks));
  // Starting a (new) day always clears any leftover result/title modal.
  controller.on('dayStart', () => closeModal());
  controller.on('state', (st) => {
    if (st === 'paused') showPause(hooks);
    // Resuming from a pause closes the pause dialog.
    else if (st === 'playing' && document.querySelector('[data-testid=modal-pause]')) closeModal();
  });
}

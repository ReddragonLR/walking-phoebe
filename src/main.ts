import './style.css';
import '@fontsource/bungee/index.css';
import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/caveat/700.css';

import { GameController } from './modes/controller';
import { FixedLoop } from './engine/loop';
import { Renderer } from './render/renderer';
import { Hud, type HudHooks } from './ui/hud';
import { AudioEngine } from './ui/audio';
import { bindInput } from './ui/input';
import { showToast } from './ui/toast';
import { bindGameModals, showStart, closeModal, type GameModalHooks } from './ui/modals';
import { installTestApi } from './testapi';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar"></header>
  <main class="stage">
    <div class="canvas-wrap">
      <canvas id="game-canvas" width="640" height="920"
        aria-label="Walking Phoebe play area. Arrow keys move; Z and X throw poop bags left and right."
        tabindex="0"></canvas>
    </div>
  </main>
  <footer class="bottombar"></footer>
`;

const controller = new GameController();
const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const wrap = document.querySelector<HTMLElement>('.canvas-wrap')!;
const renderer = new Renderer(canvas);

let muted = localStorage.getItem('wp-muted') === '1';
const audio = new AudioEngine(muted);

function setMuted(next: boolean): void {
  muted = next;
  audio.muted = muted;
  try {
    localStorage.setItem('wp-muted', muted ? '1' : '0');
  } catch {
    /* ignore */
  }
  hud.refresh();
}

// ── HUD ───────────────────────────────────────────────────────────────
const hudHooks: HudHooks = {
  onThrowLeft: () => controller.throw('left'),
  onThrowRight: () => controller.throw('right'),
  setMove: (dir, on) => {
    controller.input[dir] = on;
  },
  setHurry: (on) => {
    controller.input.up = on;
  },
  onPause: () => controller.togglePause(),
  onMute: () => setMuted(!muted),
  isMuted: () => muted,
};
const hud = new Hud(
  document.querySelector('.topbar')!,
  document.querySelector('.bottombar')!,
  controller,
  hudHooks,
);

// ── Modals ────────────────────────────────────────────────────────────
const modalHooks: GameModalHooks = {
  onStart: () => controller.startGame(),
  onNextDay: () => controller.nextDay(),
  onResume: () => controller.resume(),
  onRestart: () => controller.startGame(),
  onMenu: () => {
    controller.toMenu();
    showStart(controller, modalHooks);
  },
};
bindGameModals(controller, modalHooks);

// ── Input ─────────────────────────────────────────────────────────────
bindInput(controller, {
  togglePause: () => controller.togglePause(),
  toggleMute: () => setMuted(!muted),
});

// ── Audio feedback from simulation events ─────────────────────────────
controller.on('sim', (e) => {
  switch (e.name) {
    case 'bark':
      audio.play('bark');
      break;
    case 'throw':
      audio.play('throw');
      break;
    case 'delivery':
      audio.play('delivery');
      break;
    case 'prank':
      audio.play('prank');
      break;
    case 'annoy':
      audio.play('annoy');
      showToast('Neighbour cancelled on you! 😖');
      break;
    case 'shoo':
      audio.play('shoo');
      break;
    case 'miss':
      audio.play('miss');
      break;
    case 'crash':
      audio.play('crash');
      break;
    case 'bundle':
      audio.play('bundle');
      break;
    case 'pickup':
      audio.play('treat');
      break;
    case 'extraLife':
      audio.play('extraLife');
      showToast('Extra walk! ❤️');
      break;
    case 'noAmmo':
      audio.play('noAmmo');
      break;
  }
});
controller.on('dayClear', () => audio.play('dayclear'));
controller.on('won', () => audio.play('win'));
controller.on('gameOver', () => audio.play('gameover'));
controller.on('state', (st) => {
  if (st === 'paused') audio.play('pause');
});

// ── Render loop ───────────────────────────────────────────────────────
const TEST = new URLSearchParams(window.location.search).has('test');
const loop = new FixedLoop(
  () => controller.tickRun(),
  (alpha) => renderer.render(controller.world, controller.prev, alpha),
);
controller.on('state', (st) => {
  // In test mode the harness drives steps deterministically via __GAME__.step().
  if (!TEST) loop.setRunning(st === 'playing');
});

new ResizeObserver(() => renderer.fit()).observe(wrap);
renderer.fit();
loop.start();

// ── Test API (only with ?test=1) ──────────────────────────────────────
installTestApi(controller, () => {
  /* a render happens every rAF; nothing extra needed after a manual step */
});

// ── Title screen ──────────────────────────────────────────────────────
closeModal();
showStart(controller, modalHooks);

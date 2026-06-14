/**
 * Keyboard input (PRD §9). Movement keys drive the held `InputState`; throw keys
 * fire one-shot commands. Page-scrolling defaults (arrows/space) are suppressed
 * only while actually walking, so modal buttons still respond to Space/Enter.
 */
import type { GameController } from '../modes/controller';

export interface InputHooks {
  togglePause(): void;
  toggleMute(): void;
}

const MOVE_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'a',
  'd',
  'w',
  's',
  ' ',
]);

export function bindInput(controller: GameController, hooks: InputHooks): () => void {
  const onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key;
    const playing = controller.gameState === 'playing';
    if (playing && MOVE_KEYS.has(k)) e.preventDefault();

    switch (k) {
      case 'ArrowLeft':
      case 'a':
        controller.input.left = true;
        break;
      case 'ArrowRight':
      case 'd':
        controller.input.right = true;
        break;
      case 'ArrowUp':
      case 'w':
        controller.input.up = true;
        break;
      case 'ArrowDown':
      case 's':
        controller.input.down = true;
        break;
      case 'z':
      case 'Z':
      case ',':
        if (!e.repeat) controller.throw('left');
        break;
      case 'x':
      case 'X':
      case '.':
        if (!e.repeat) controller.throw('right');
        break;
      case ' ':
        if (!e.repeat && playing) controller.throwFacing();
        break;
      case 'p':
      case 'P':
        if (!e.repeat) hooks.togglePause();
        break;
      case 'm':
      case 'M':
        if (!e.repeat) hooks.toggleMute();
        break;
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    switch (e.key) {
      case 'ArrowLeft':
      case 'a':
        controller.input.left = false;
        break;
      case 'ArrowRight':
      case 'd':
        controller.input.right = false;
        break;
      case 'ArrowUp':
      case 'w':
        controller.input.up = false;
        break;
      case 'ArrowDown':
      case 's':
        controller.input.down = false;
        break;
    }
  };

  // Dropping keys on blur prevents "stuck" movement when focus leaves the page.
  const onBlur = (): void => {
    controller.input.left = false;
    controller.input.right = false;
    controller.input.up = false;
    controller.input.down = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}

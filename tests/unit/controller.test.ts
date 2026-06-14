import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/modes/controller';
import { TOTAL_DAYS } from '../../src/engine/constants';

describe('game controller / meta-game flow', () => {
  it('starts on day 0 in the playing state', () => {
    const c = new GameController();
    c.startGame();
    expect(c.gameState).toBe('playing');
    expect(c.day).toBe(0);
  });

  it('finishing a non-final day shows Day-Clear then advances', () => {
    const c = new GameController();
    c.startGame();
    c.world.state.finished = true;
    c.stepOnce();
    expect(c.gameState).toBe('dayClear');
    expect(c.lastResult).not.toBeNull();
    c.nextDay();
    expect(c.gameState).toBe('playing');
    expect(c.day).toBe(1);
  });

  it('end-of-day bonuses fold into the running score', () => {
    const c = new GameController();
    c.startGame();
    c.world.state.score = 1000;
    c.world.state.lives = 3;
    c.world.state.deliveries = 2;
    c.world.state.finished = true;
    c.stepOnce();
    // 1000 + deliveryBonus(2*50) + lifeBonus(3*150) = 1000 + 100 + 450 = 1550
    expect(c.priorScore).toBe(1550);
  });

  it('running out of walks is Game Over', () => {
    const c = new GameController();
    c.startGame();
    c.world.state.lives = 0;
    c.world.state.failReason = 'lives';
    c.stepOnce();
    expect(c.gameState).toBe('gameOver');
  });

  it('surviving all seven days is a Win', () => {
    const c = new GameController();
    c.startGame();
    for (let d = 0; d < TOTAL_DAYS - 1; d++) {
      c.world.state.finished = true;
      c.stepOnce();
      c.nextDay();
    }
    expect(c.day).toBe(TOTAL_DAYS - 1);
    c.world.state.finished = true;
    c.stepOnce();
    expect(c.gameState).toBe('won');
  });
});

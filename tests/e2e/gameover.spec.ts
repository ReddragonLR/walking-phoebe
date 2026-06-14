import { test, expect } from '@playwright/test';

test('losing all walks ends the game and the high score persists across reload', async ({
  page,
}) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.__GAME__);

  const over = await page.evaluate(() => {
    const g = window.__GAME__!;
    g.clearProgress();
    g.loadScenario('delivery');
    g.throw('left');
    g.step(40); // bank a 250-point delivery
    g.forceFail();
    return g.getState();
  });
  expect(over.gameState).toBe('gameOver');
  expect(over.score).toBeGreaterThanOrEqual(250);
  await expect(page.locator('[data-testid=modal-gameover]')).toBeVisible();

  // Reload: the persisted high score survives.
  await page.reload();
  await page.waitForFunction(() => !!window.__GAME__);
  const best = await page.evaluate(() => window.__GAME__!.getHighScore());
  expect(best).toBeGreaterThanOrEqual(250);
});

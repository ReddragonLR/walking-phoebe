import { test, expect } from '@playwright/test';

test('lobbing a bag into a friendly bin scores a delivery', async ({ page }) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.__GAME__);

  const state = await page.evaluate(() => {
    const g = window.__GAME__!;
    g.loadScenario('delivery');
    g.throw('left');
    g.step(40);
    return g.getState();
  });

  expect(state.deliveries).toBe(1);
  expect(state.score).toBeGreaterThanOrEqual(250);

  // HUD reflects the score.
  await expect(page.locator('[data-testid=hud-score]')).not.toHaveText('0');
});

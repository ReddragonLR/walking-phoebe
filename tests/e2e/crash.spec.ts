import { test, expect } from '@playwright/test';

test('walking into an obstacle costs a walk', async ({ page }) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.__GAME__);

  const state = await page.evaluate(() => {
    const g = window.__GAME__!;
    g.loadScenario('crash');
    g.step(6);
    return g.getState();
  });

  expect(state.lives).toBe(2);
  await expect(page.locator('[data-testid=hud-lives]')).toHaveText('2');
});

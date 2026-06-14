import { test, expect } from '@playwright/test';

test('starting a walk begins day 1 with full lives and bags', async ({ page }) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.__GAME__);

  await expect(page.locator('[data-testid=modal-start]')).toBeVisible();
  await page.click('[data-testid=btn-start]');

  await expect(page.locator('[data-testid=hud-day]')).toContainText('Mon');
  await expect(page.locator('[data-testid=hud-lives]')).toHaveText('3');
  await expect(page.locator('[data-testid=hud-bags]')).toHaveText('12');

  const state = await page.evaluate(() => window.__GAME__!.getState());
  expect(state).toMatchObject({ gameState: 'playing', day: 0, lives: 3, ammo: 12 });
});

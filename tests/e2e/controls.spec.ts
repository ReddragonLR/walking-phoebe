import { test, expect } from '@playwright/test';

test('keyboard moves the boy, mute toggles, and P pauses', async ({ page }) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.__GAME__);

  // Dismiss the title screen and run on a clean, empty street.
  await page.click('[data-testid=btn-start]');
  await page.evaluate(() => window.__GAME__!.loadScenario('empty'));

  const x0 = await page.evaluate(() => window.__GAME__!.getPlayer().x);
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => window.__GAME__!.step(30));
  await page.keyboard.up('ArrowLeft');
  const x1 = await page.evaluate(() => window.__GAME__!.getPlayer().x);
  expect(x1).toBeLessThan(x0);

  // Mute toggle.
  const mute = page.locator('[data-testid=btn-mute]');
  await expect(mute).toHaveText('🔊');
  await mute.click();
  await expect(mute).toHaveText('🔇');

  // Pause.
  await page.keyboard.press('p');
  await expect(page.locator('[data-testid=modal-pause]')).toBeVisible();
  const paused = await page.evaluate(() => window.__GAME__!.getState());
  expect(paused.gameState).toBe('paused');
});

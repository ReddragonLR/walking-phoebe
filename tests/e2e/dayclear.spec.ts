import { test, expect } from '@playwright/test';

test('finishing a street shows the Day-Clear screen and advances to the next day', async ({
  page,
}) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.__GAME__);

  await page.evaluate(() => {
    const g = window.__GAME__!;
    g.start();
    g.forceFinish();
  });

  await expect(page.locator('[data-testid=modal-dayclear]')).toBeVisible();
  const cleared = await page.evaluate(() => window.__GAME__!.getState());
  expect(cleared.gameState).toBe('dayClear');

  // The modal's "Next Day" button resumes play on the following day.
  await page.click('[data-testid=btn-next-day]');
  const next = await page.evaluate(() => window.__GAME__!.getState());
  expect(next.gameState).toBe('playing');
  expect(next.day).toBe(1);
  await expect(page.locator('[data-testid=hud-day]')).toContainText('Tue');
});

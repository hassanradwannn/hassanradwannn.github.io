import { test, expect } from '@playwright/test';

test('the workstation rotates two stacks left with pixel clipping and no pause button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('/');
  const ticker = page.locator('.expertise-ticker');
  const active = ticker.locator('[data-current]');
  await expect(active.locator('li')).toHaveCount(2);
  const first = await active.innerText();
  await page.clock.runFor(3950);
  const outgoing = ticker.locator('[data-exiting]');
  await expect(outgoing).toHaveCount(1);
  await expect.poll(() => outgoing.evaluate(el => parseFloat(getComputedStyle(el).translate)), { intervals: [20, 30, 50], timeout: 400 }).toBeLessThan(0);
  await expect(ticker.locator('.ticker-viewport')).toHaveCSS('clip-path', /polygon/);
  const gap = await ticker.evaluate(el => {
    const outgoing = el.querySelector('[data-exiting]')!.getBoundingClientRect();
    const incoming = el.querySelector('[data-current]')!.getBoundingClientRect();
    return incoming.left - outgoing.right;
  });
  expect(Math.abs(gap)).toBeLessThan(1);
  await page.clock.runFor(550);
  await expect(active).not.toHaveText(first);
  await expect(ticker.locator('li:visible')).toHaveCount(2);
  await expect(page.getByRole('button', {name: /pause expertise ticker/i})).toHaveCount(0);
  await page.getByRole('button', {name: 'Next expertise pair'}).click();
  await expect(active).toContainText('FastAPI');
  await expect(page.locator('#portfolio-desktop')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('reduced motion keeps the pair still but every stack remains manually browsable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  const ticker = page.locator('.expertise-ticker');
  const current = ticker.locator('[data-current]');
  const initial = await current.innerText();
  await page.clock.runFor(8500);
  expect(await current.innerText()).toBe(initial);
  const next = page.getByRole('button', {name: 'Next expertise pair'});
  const count = await ticker.locator('ul').count();
  const seen = new Set([initial]);
  for (let i = 0; i < count; i++) {
    await next.click();
    await expect(current.locator('li')).toHaveCount(2);
    seen.add(await current.innerText());
  }
  expect(count).toBeGreaterThanOrEqual(4);
  expect(seen.size).toBe(count);
  expect(await current.innerText()).toBe(initial);
});

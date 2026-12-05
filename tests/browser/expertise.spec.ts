import { test, expect } from '@playwright/test';

test('expertise slides left with drawn pixels and no buttons', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('/');
  const ticker = page.locator('.expertise-ticker');
  await expect(ticker.getByRole('button')).toHaveCount(0);
  const active = ticker.locator('[data-current]');
  const first = await active.innerText();
  await page.clock.runFor(3970);
  const canvas = ticker.locator('canvas');
  await expect(canvas).toBeVisible();
  const sample = () => canvas.evaluate(el => {
    const c = el as HTMLCanvasElement;
    const pixels = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    return pixels.some((v, i) => i % 4 === 3 && v > 0);
  });
  await expect.poll(sample).toBe(true);
  const outgoing = ticker.locator('[data-exiting]');
  await expect.poll(() => outgoing.evaluate(el => parseFloat(getComputedStyle(el).translate))).toBeLessThan(0);
  await expect(active).not.toHaveText(first);
  await expect(canvas).toBeHidden();
  await expect(ticker.locator('li:visible')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('reduced motion keeps the expertise still without controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  const ticker = page.locator('.expertise-ticker');
  const current = ticker.locator('[data-current]');
  const initial = await current.innerText();
  await page.clock.runFor(8500);
  expect(await current.innerText()).toBe(initial);
  await expect(ticker.locator('canvas')).toBeHidden();
  await expect(ticker.getByRole('button')).toHaveCount(0);
});

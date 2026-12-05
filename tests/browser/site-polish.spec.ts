import { test, expect } from '@playwright/test';

test.describe('touch page scrollbar', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('square indicator follows page scrolling and hides behind the workstation', async ({ page }) => {
    await page.goto('/');
    const track = page.locator('.page-scroll-indicator');
    const thumb = track.locator('span');
    await expect(track).toBeVisible();
    await expect(thumb).toHaveCSS('border-radius', '0px');
    const initial = (await thumb.boundingBox())!.y;
    await page.evaluate(() => window.scrollTo({ top: 750, behavior: 'instant' }));
    await expect.poll(async () => (await thumb.boundingBox())!.y).toBeGreaterThan(initial);
    await page.getByRole('link', { name: 'Open portfolio desktop' }).tap();
    await expect(track).toBeHidden();
    await page.locator('[data-exit]').tap();
    await expect(track).toBeVisible();
  });
});

test('the same font families load using a smaller WOFF2 payload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => ({
    loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replaceAll('"', '')),
    assets: performance.getEntriesByType('resource').filter(e => e.name.endsWith('.woff2')).map(e => (e as PerformanceResourceTiming).encodedBodySize),
  }));
  expect(fonts.loaded).toContain('Silkscreen');
  expect(fonts.loaded).toContain('IBM Plex Mono');
  expect(fonts.assets.length).toBe(3);
  expect(fonts.assets.reduce((a,b) => a+b, 0)).toBeLessThan(31000);
});

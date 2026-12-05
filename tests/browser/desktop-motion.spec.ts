import { test, expect } from '@playwright/test';

test('desktop pixels start moving at the same point in both directions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(start);
  await page.goto('/');
  const desktop = page.locator('#portfolio-desktop');
  const startAndMeasure = async (trigger: () => Promise<unknown>, state: string) => {
    await trigger();
    await expect(desktop).toHaveAttribute('data-state',state);
    const canvas = desktop.locator('canvas');
    for (let ms = 16; ms <= 128; ms += 16) {
      await page.clock.runFor(16);
      if (await canvas.evaluate(el => {
        const c = el as HTMLCanvasElement;
        return c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((a, i) => i % 4 === 3 && a > 0);
      })) return ms;
    }
    return 144;
  };
  const opening = await startAndMeasure(() => page.getByRole('link', { name: 'Open portfolio desktop' }).evaluate(el => (el as HTMLElement).click()), 'opening');
  await page.clock.runFor(480);
  await expect(desktop).toHaveAttribute('data-state','open');
  const closing = await startAndMeasure(() => desktop.getByRole('button', { name: /close desktop/i }).evaluate(el => (el as HTMLElement).click()), 'closing');
  expect(opening).toBeLessThanOrEqual(48);
  expect(closing).toBeLessThanOrEqual(48);
  expect(Math.abs(opening - closing), `opening=${opening}ms, closing=${closing}ms`).toBeLessThanOrEqual(16);
  await page.clock.runFor(200);
  await expect(desktop).toHaveAttribute('data-state','closing');
  await page.clock.runFor(240);
  await expect(desktop).not.toHaveAttribute('open');
});

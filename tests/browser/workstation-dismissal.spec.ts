import { test, expect, type Page } from '@playwright/test';

async function expectPageWheel(page: Page) {
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(24, 120);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`desktop dismissal releases page wheel and preserves project Escape (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto('/');
    const launcher = page.getByRole('link', { name: 'Open portfolio desktop' });
    const desktop = page.locator('#portfolio-desktop');
    // A modal must not overwrite another owner's inline overflow value.
    await page.evaluate(() => { document.body.style.overflow = 'auto'; });
    for (const dismissal of ['escape', 'button', 'native'] as const) {
      await launcher.click();
      await expect(desktop).toHaveAttribute('data-state', 'open');
      const before = await page.evaluate(() => scrollY);
      await page.mouse.move(24, 120);
      await page.mouse.wheel(0, 600);
      expect(await page.evaluate(() => scrollY)).toBe(before);
      await desktop.getByRole('button', { name: 'Open ORION', exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(desktop.locator('[data-window="orion"]')).toBeHidden();
      await expect(desktop).toHaveJSProperty('open', true);
      await expect(desktop.getByRole('region', { name: 'Terminal', exact: true })).toBeFocused();
      if (dismissal === 'escape') {
        await page.keyboard.press('Escape');
        // Repeat while the panel is inert/dispersing, not only after it settles.
        await page.keyboard.press('Escape');
      } else if (dismissal === 'button') {
        await desktop.getByRole('button', { name: 'Close desktop' }).click();
      } else {
        await desktop.evaluate(el => (el as HTMLDialogElement).close());
      }
      await expect(desktop).toBeHidden();
      await expectPageWheel(page);
      await expect(desktop).toHaveAttribute('data-state', 'closed');
      await expect(desktop.locator('canvas')).toHaveCount(0);
      await expect(launcher).toHaveAttribute('aria-expanded', 'false');
      await expect(launcher).toBeFocused();
      expect(await page.evaluate(() => document.body.style.overflow)).toBe('auto');
      await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
    }
  });
}

test('native close during pixel transitions cleans up and permits immediate reopen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(1024));
  await page.goto('/');
  const desktop = page.locator('#portfolio-desktop');
  const launcher = page.getByRole('link', { name: 'Open portfolio desktop' });
  for (const state of ['opening', 'closing'] as const) {
    await launcher.click();
    await page.clock.runFor(state === 'opening' ? 160 : 430);
    if (state === 'closing') {
      await desktop.getByRole('button', { name: 'Open ORION', exact: true }).click();
      await desktop.getByRole('button', { name: 'Close desktop' }).click();
      await page.clock.runFor(160);
      await page.keyboard.press('Escape');
      await expect(desktop.locator('[data-window="orion"]')).toHaveJSProperty('hidden', false);
    }
    await expect(desktop).toHaveAttribute('data-state', state);
    await expect(desktop.locator('canvas')).toHaveCount(1);
    await desktop.evaluate(el => (el as HTMLDialogElement).close());
    await page.clock.runFor(32); // Native close is a queued browser event.
    await expect(desktop).toHaveAttribute('data-state', 'closed');
    await expect(desktop.locator('canvas')).toHaveCount(0);
    await expect(desktop.locator('.workstation-screen')).toHaveJSProperty('inert', true);
    expect(await desktop.locator('.workstation-screen').evaluate(el => el.style.clipPath)).toBe('');
    await expect(launcher).toBeFocused();
    await launcher.click();
    await page.clock.runFor(500);
    await expect(desktop).toHaveJSProperty('open', true);
    await expect(desktop).toHaveAttribute('data-state', 'open');
    await desktop.getByRole('button', { name: 'Close desktop' }).click();
    await page.clock.runFor(500);
    await expect(desktop).toBeHidden();
  }
});

test('repeated Escape keeps the native dialog focused throughout pixel dispersal', async ({ page }) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(1024));
  await page.goto('/');
  const desktop = page.locator('#portfolio-desktop');
  const launcher = page.getByRole('link', { name: 'Open portfolio desktop' });
  await launcher.click();
  await page.clock.runFor(500);
  await page.keyboard.press('Escape');
  await page.clock.runFor(160);
  await expect(desktop).toBeFocused();
  await expect(desktop).toHaveAttribute('data-state', 'closing');
  await page.keyboard.press('Escape');
  await expect(desktop).toHaveJSProperty('open', true);
  await expect(desktop.locator('canvas')).toHaveCount(1);
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  await page.clock.runFor(500);
  await expect(desktop).toBeHidden();
  await expect(launcher).toBeFocused();
});

test('root scrollbar is square 1-bit chrome without changing pane inversions', async ({ page }) => {
  await page.goto('/');
  const chrome = (selector: string, pseudo: string, property: string) => page.locator(selector).evaluate(
    (el, { pseudo, property }) => getComputedStyle(el, pseudo).getPropertyValue(property), { pseudo, property });
  expect(await chrome('html', '::-webkit-scrollbar', 'width')).toBe('13px');
  expect(await chrome('html', '::-webkit-scrollbar-thumb', 'background-color')).toBe('rgb(0, 0, 0)');
  expect(await chrome('html', '::-webkit-scrollbar-thumb', 'border-radius')).toBe('0px');
  expect(await chrome('html', '::-webkit-scrollbar-track', 'background-image')).toContain('repeating-linear-gradient');
  expect(await chrome('html', '::-webkit-scrollbar-button', 'display')).toBe('none');
  await page.getByRole('link', { name: 'Open portfolio desktop' }).click();
  const desktop = page.locator('#portfolio-desktop');
  await expect(desktop).toHaveAttribute('data-state', 'open');
  await desktop.getByRole('button', { name: 'Open ORION', exact: true }).click();
  expect(await chrome('.project-window .desk-window-body', '::-webkit-scrollbar-thumb', 'background-color')).toBe('rgb(0, 0, 0)');
  expect(await chrome('.project-window .desk-window-body', '::-webkit-scrollbar-track', 'background-image')).toContain('repeating-linear-gradient');
  expect(await chrome('.terminal-copy', '::-webkit-scrollbar-thumb', 'background-color')).toBe('rgb(255, 255, 255)');
  expect(await chrome('.terminal-copy', '::-webkit-scrollbar-track', 'background-color')).toBe('rgb(0, 0, 0)');
  expect(await chrome('.workstation-tasks', '::-webkit-scrollbar-thumb', 'background-color')).toBe('rgb(255, 255, 255)');
});

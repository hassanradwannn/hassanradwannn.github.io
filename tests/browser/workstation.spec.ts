import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const evidence = process.env.EVIDENCE_DIR || 'test-results/evidence';

for (const width of [360, 390, 768]) {
  test(`touch workstation at ${width}px keeps all windows, tasks and close controls reachable`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:4321/');
    await page.getByRole('link', { name: 'Open portfolio desktop' }).tap();
    const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
    await expect(desktop).toHaveAttribute('data-state', 'open');
    for (const name of ['ORION', 'OneCode', 'ASURT CARLA', 'Hotel']) {
      await desktop.getByRole('button', { name: `Open ${name}`, exact: true }).tap();
      await expect(desktop.getByRole('region', { name, exact: true })).toBeVisible();
    }
    const tasks = desktop.getByRole('navigation', { name: 'Open windows' });
    await expect(tasks.getByRole('button')).toHaveCount(5);
    const hotel = desktop.getByRole('region', { name: 'Hotel', exact: true });
    await expect(hotel).toContainText('Application structure');
    const handle = hotel.getByRole('button', { name: 'Move Hotel window' });
    const before = (await hotel.boundingBox())!;
    const grip = (await handle.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: grip.x + 40, y: grip.y + 20 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grip.x + 60, y: grip.y + 50 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect((await hotel.boundingBox())!.y).toBeGreaterThan(before.y + 10);
    await handle.focus();
    const keyboardBefore = (await hotel.boundingBox())!.y;
    await page.keyboard.press('ArrowUp');
    expect((await hotel.boundingBox())!.y).toBeLessThan(keyboardBefore);
    const body = hotel.locator('.desk-window-body');
    const bodyBox = (await body.boundingBox())!;
    const swipeX = bodyBox.x + bodyBox.width / 2;
    const swipeStart = bodyBox.y + bodyBox.height - 30;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: swipeX, y: swipeStart }] });
    for (let step = 1; step <= 5; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: swipeX, y: swipeStart - step * 35 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
    await body.focus();
    await page.keyboard.press('PageDown');
    await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
    expect(await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
      return ids.length === new Set(ids).size;
    })).toBe(true);
    for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await expect.poll(() => hotel.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
      })).toBe(true);
      const controls = desktop.locator('[data-exit], [data-open], [data-window][data-active="true"] [data-close]');
      for (const control of await controls.all()) {
        if (!await control.isVisible()) continue;
        const box = (await control.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.setViewportSize({ width, height: 844 });
    await tasks.getByRole('button', { name: 'Hotel', exact: true }).tap();
    if (width <= 390) expect(await tasks.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await tasks.getByRole('button', { name: 'ORION', exact: true }).tap();
    await expect(desktop.getByRole('region', { name: 'ORION', exact: true })).toBeFocused();
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations).toEqual([]);
    mkdirSync(evidence, { recursive: true });
    await page.screenshot({ path: join(evidence, `workstation-touch-${width}.png`) });
    await desktop.getByRole('button', { name: 'Close desktop' }).tap();
    await expect(desktop).toBeHidden();
    await expect(page.getByRole('link', { name: 'Open portfolio desktop' })).toBeFocused();
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('desktop pixel assembly reverses live square cells and cleans up on completion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(1024));
  await page.goto('/');
  await page.getByRole('link', { name: 'Open portfolio desktop' }).click();
  const desktop = page.locator('#portfolio-desktop');
  const panel = desktop.locator('.workstation-screen');
  const pixels = desktop.locator('canvas');
  await page.clock.runFor(160);
  await expect(pixels).toHaveCount(1);
  const opening = await panel.evaluate(el => getComputedStyle(el).clipPath);
  expect((opening.match(/M/g) || []).length).toBeGreaterThan(20);
  expect(await pixels.evaluate(canvas => {
    const c = canvas as HTMLCanvasElement;
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let painted = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      if (![0, 255].includes(data[i]) || data[i] !== data[i + 1] || data[i] !== data[i + 2]) return false;
      painted++;
    }
    return painted > 0 && getComputedStyle(c).pointerEvents === 'none' && c.getAttribute('aria-hidden') === 'true';
  })).toBe(true);
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, 'workstation-assembly-160ms.png') });
  await page.clock.runFor(80);
  const later = await panel.evaluate(el => getComputedStyle(el).clipPath);
  await pixels.evaluate(canvas => { (window as any).__desktopCanvas = canvas; });
  await desktop.getByRole('button', { name: 'Close desktop' }).click();
  await expect(desktop).toHaveAttribute('data-state', 'closing');
  expect(await panel.evaluate(el => getComputedStyle(el).clipPath)).toBe(later);
  expect(await pixels.evaluate(canvas => canvas === (window as any).__desktopCanvas)).toBe(true);
  await page.clock.runFor(80);
  const closing = await panel.evaluate(el => getComputedStyle(el).clipPath);
  expect((closing.match(/M/g) || []).length).toBeLessThan((later.match(/M/g) || []).length);
  await page.screenshot({ path: join(evidence, 'workstation-dispersal-160ms.png') });
  await page.clock.runFor(500);
  await expect(desktop).toBeHidden();
  await expect(pixels).toHaveCount(0);
  expect(await panel.evaluate(el => el.style.clipPath)).toBe('');
  await expect(page.getByRole('link', { name: 'Open portfolio desktop' })).toBeFocused();
  // Also exercise a full-open exit, not only mid-flight reversal.
  await page.getByRole('link', { name: 'Open portfolio desktop' }).click();
  await page.clock.runFor(430);
  await expect(desktop).toHaveAttribute('data-state', 'open');
  await expect(pixels).toHaveCount(0);
  await desktop.getByRole('button', { name: 'Close desktop' }).click();
  await page.clock.runFor(160);
  await expect(pixels).toHaveCount(1);
  await expect(panel).toHaveJSProperty('inert', true);
  expect(await panel.evaluate(el => getComputedStyle(el).clipPath)).toMatch(/^path\(/);
  await page.clock.runFor(270);
  await expect(desktop).toBeHidden();
  await expect(pixels).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('reduced motion skips the cursor loop and desktop transition; repeated runs and focus stay usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.locator('.workstation-cursor').evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  const launcher = page.getByRole('link', { name: 'Open portfolio desktop' });
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  for (let i = 0; i < 3; i++) {
    await launcher.focus();
    await page.keyboard.press('Space');
    await expect(desktop).toHaveAttribute('data-state', 'open');
    await expect(desktop.locator('canvas')).toHaveCount(0);
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.querySelector('#portfolio-desktop')!.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(desktop).toBeHidden();
    await expect(launcher).toBeFocused();
  }
});

test('without JavaScript the workstation links to the ordinary project archive', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/');
  await page.getByRole('link', { name: 'Open portfolio desktop' }).click();
  await expect(page).toHaveURL(/\/work\/$/);
  await expect(page.locator('h1')).toBeVisible();
  await context.close();
});

test('project windows coexist, reuse genuine case studies, scroll, move and switch independently', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Open portfolio desktop' }).click({ position: { x: 8, y: 8 } });
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  await expect(desktop).toHaveAttribute('data-state', 'open');
  const tasks = desktop.getByRole('navigation', { name: 'Open windows' });
  await desktop.getByRole('button', { name: 'Open ORION', exact: true }).click();
  const orion = desktop.getByRole('region', { name: 'ORION', exact: true });
  await expect(orion).toContainText('Work that survives a reconnect');
  const resizeGrip = orion.getByRole('button', { name: 'Resize ORION window' });
  const original = (await orion.boundingBox())!;
  const corner = (await resizeGrip.boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + corner.width / 2 - 48, corner.y + corner.height / 2 - 30, { steps: 4 });
  await page.mouse.up();
  const smaller = (await orion.boundingBox())!;
  expect(smaller.width).toBeLessThan(original.width - 30);
  expect(smaller.height).toBeLessThan(original.height - 20);
  await resizeGrip.press('Shift+ArrowRight');
  expect((await orion.boundingBox())!.width).toBeGreaterThan(smaller.width + 30);
  await expect(orion.locator('.screenshot img').first()).toHaveAttribute('loading', 'eager');
  await expect(orion.locator('.screenshot img').nth(1)).toHaveAttribute('loading', 'lazy');
  await expect(orion.locator('.desk-window-body')).toHaveCSS('overflow-y', 'auto');
  const caret = desktop.locator('.terminal-caret');
  await expect(caret).toHaveCSS('animation-name', /terminal-blink/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(caret).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(orion.getByRole('link', { name: 'Full case study' })).toHaveAttribute('href', '/work/orion/');
  await desktop.getByRole('button', { name: 'Open OneCode', exact: true }).click();
  const onecode = desktop.getByRole('region', { name: 'OneCode', exact: true });
  await expect(onecode).toContainText('Forked from Chat on Steroids.');
  await expect(orion).toBeVisible();
  await expect(onecode).toBeVisible();
  await expect(tasks.getByRole('button')).toHaveCount(3);
  await expect(tasks.getByRole('button', { name: 'OneCode', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await desktop.getByRole('button', { name: 'Open ORION', exact: true }).click();
  await expect(desktop.locator('[data-window="orion"]')).toHaveCount(1);
  await expect(tasks.getByRole('button', { name: 'ORION', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await orion.evaluate(el => +getComputedStyle(el).zIndex)).toBeGreaterThan(await onecode.evaluate(el => +getComputedStyle(el).zIndex));
  const handle = orion.getByRole('button', { name: 'Move ORION window' });
  const before = (await orion.boundingBox())!;
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + 30, grip.y + 20);
  await page.mouse.down();
  await page.mouse.move(grip.x + 130, grip.y + 90, { steps: 6 });
  await page.mouse.up();
  const moved = (await orion.boundingBox())!;
  expect(moved.x).toBeGreaterThan(before.x + 60);
  expect(moved.y).toBeGreaterThan(before.y + 40);
  const body = orion.locator('.desk-window-body');
  const title = await handle.boundingBox();
  await body.hover();
  await page.mouse.wheel(0, 1300);
  await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(200);
  expect(await handle.boundingBox()).toEqual(title);
  const image = orion.locator('.screenshot img').first();
  await image.scrollIntoViewIfNeeded();
  await image.evaluate(async image => (image as HTMLImageElement).decode());
  expect(await image.evaluate(el => (el as HTMLImageElement).currentSrc)).toMatch(/\.webp$/);
  expect(await image.evaluate(el => getComputedStyle(el).filter)).toBe('none');
  await tasks.getByRole('button', { name: 'OneCode', exact: true }).click();
  await expect(onecode).toBeFocused();
  await expect(tasks.getByRole('button', { name: 'OneCode', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await onecode.getByRole('button', { name: 'Close OneCode window' }).click();
  await expect(onecode).toBeHidden();
  await expect(tasks.getByRole('button', { name: 'OneCode', exact: true })).toHaveCount(0);
  await expect(orion).toBeFocused();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, 'workstation-desktop.png') });
  await page.keyboard.press('Escape');
  await expect(orion).toBeHidden();
  await expect(desktop).toBeVisible();
  await desktop.getByRole('region', { name: 'Terminal', exact: true }).getByRole('button', { name: 'Close Terminal window' }).click();
  await expect(tasks.getByRole('button')).toHaveCount(0);
  await desktop.getByRole('button', { name: 'Open terminal', exact: true }).click();
  await expect(tasks.getByRole('button', { name: 'Terminal', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await desktop.getByRole('button', { name: 'Close desktop' }).click();
  await expect(desktop).toBeHidden();
});

test('workstation enters only on real activation and returns focus and page scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/');
  const launcher = page.getByRole('link', { name: 'Open portfolio desktop' });
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  await expect(launcher).toHaveAttribute('href', '/work/');
  await page.waitForTimeout(3600); // A whole decorative cursor loop cannot activate it.
  await expect(desktop).toBeHidden();
  await launcher.focus();
  await page.keyboard.press('Enter');
  await expect(desktop).toHaveAttribute('data-state', 'open');
  await expect(desktop.getByRole('region', { name: 'Terminal', exact: true })).toBeVisible();
  const email = desktop.getByRole('link', { name: 'contact@hassanradwan.me', exact: true });
  await expect(email).toHaveAttribute('href', 'mailto:contact@hassanradwan.me');
  await expect(desktop.locator('.workstation-footer')).toContainText('contact@hassanradwan.me');
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
  await page.keyboard.press('Escape');
  await expect(desktop).toBeHidden();
  await expect(launcher).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
});

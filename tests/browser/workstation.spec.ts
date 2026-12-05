import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const evidence = process.env.EVIDENCE_DIR || 'test-results/evidence';

async function swipeUp(page: Page, body: Locator) {
  const box = (await body.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  const y = box.y + box.height - 20;
  const distance = Math.min(175, box.height - 40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 5; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - distance * step / 5 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  // Let touch inertia finish: a tap during a fling intentionally stops it instead of clicking.
  let previous = -1;
  let stable = 0;
  await expect.poll(async () => {
    const current = await body.evaluate(el => el.scrollTop);
    stable = current === previous ? stable + 1 : 0;
    previous = current;
    return stable;
  }, { intervals: [100] }).toBeGreaterThanOrEqual(2);
}

async function expectBounded(desktop: Locator) {
  await expect.poll(() => desktop.evaluate(el => {
    const area = el.querySelector('.workstation-windows')!.getBoundingClientRect();
    const elements = [...el.querySelectorAll<HTMLElement>('[data-window]:not([hidden])')];
    const panes = elements.map(pane => pane.getBoundingClientRect());
    return panes.every(pane => pane.width > 0 && pane.height > 0 && Math.abs(pane.left - area.left) < 1 && Math.abs(pane.right - area.right) < 1
      && pane.top >= area.top - 1 && pane.bottom <= area.bottom + 1)
      && panes.every((pane, index) => panes.slice(index + 1).every(other => pane.bottom <= other.top || other.bottom <= pane.top))
      && elements.every(pane => {
        const body = pane.querySelector('.desk-window-body')!.getBoundingClientRect();
        const title = pane.querySelector('.desk-titlebar')!.getBoundingClientRect();
        return body.height >= 44 && body.top >= title.bottom && body.bottom <= pane.getBoundingClientRect().bottom;
      })
      && area.left >= 0 && area.right <= innerWidth && area.top >= 0 && area.bottom <= innerHeight;
  })).toBe(true);
}

for (const width of [360, 390, 768]) {
  test(`touch workstation at ${width}px uses one bounded pane and keeps every open app reachable`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:4321/');
    await page.getByRole('link', { name: 'Open portfolio desktop' }).tap();
    const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
    await expect(desktop).toHaveAttribute('data-state', 'open');
    await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
    await expectBounded(desktop);
    for (const name of ['ORION', 'OneCode', 'ASURT CARLA', 'Hotel']) {
      await desktop.getByRole('button', { name: `Open ${name}`, exact: true }).tap();
      await expect(desktop.getByRole('region', { name, exact: true })).toBeVisible();
      await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
      await expectBounded(desktop);
    }
    const tasks = desktop.getByRole('navigation', { name: 'Open windows' });
    await expect(tasks.getByRole('button')).toHaveCount(5);
    const hotel = desktop.getByRole('region', { name: 'Hotel', exact: true });
    await expect(hotel).toContainText('Application structure');
    const handle = hotel.locator('.desk-handle');
    const before = (await hotel.boundingBox())!;
    const grip = (await handle.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: grip.x + 40, y: grip.y + 20 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grip.x + 60, y: grip.y + 50 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await hotel.boundingBox()).toEqual(before);
    await handle.focus();
    const keyboardBefore = (await hotel.boundingBox())!.y;
    await page.keyboard.press('ArrowUp');
    expect((await hotel.boundingBox())!.y).toBe(keyboardBefore);
    await expect(hotel.getByRole('button', { name: 'Resize Hotel window' })).toHaveCount(0);
    const body = hotel.locator('.desk-window-body');
    await swipeUp(page, body);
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
      await expectBounded(desktop);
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
    await expect(hotel).toBeHidden();
    await tasks.getByRole('button', { name: 'Hotel', exact: true }).tap();
    expect(await body.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
    await hotel.getByRole('button', { name: 'Close Hotel window' }).tap();
    await expect(desktop.getByRole('region', { name: 'ORION', exact: true })).toBeFocused();
    await expect(tasks.getByRole('button')).toHaveCount(4);
    await desktop.getByRole('button', { name: 'Open Hotel', exact: true }).tap();
    await expect(desktop.locator('[data-window="hotel-reservation"]')).toHaveCount(1);
    await expect(tasks.getByRole('button')).toHaveCount(5);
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

test('mobile Split explicitly stacks two independent scrollers and taskbar replaces only the focused pane', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/');
  await page.getByRole('link', { name: 'Open portfolio desktop' }).tap();
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  await expect(desktop).toHaveAttribute('data-state', 'open');
  const split = desktop.getByRole('button', { name: 'Split', exact: true });
  const tasks = desktop.getByRole('navigation', { name: 'Open windows' });
  await expect(split).toBeDisabled();
  await expect(split).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)');
  for (const name of ['ORION', 'OneCode']) await desktop.getByRole('button', { name: `Open ${name}`, exact: true }).tap();
  await expect(split).toBeEnabled();
  await expect(split).toHaveAttribute('aria-pressed', 'false');
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
  await split.tap();
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
  await expectBounded(desktop);
  const orion = desktop.getByRole('region', { name: 'ORION', exact: true });
  const onecode = desktop.getByRole('region', { name: 'OneCode', exact: true });
  const orionBody = orion.locator('.desk-window-body');
  const onecodeBody = onecode.locator('.desk-window-body');
  const orionBox = await orion.boundingBox();
  const onecodeBox = await onecode.boundingBox();
  await swipeUp(page, orionBody);
  await expect.poll(() => orionBody.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
  expect(await onecodeBody.evaluate(el => el.scrollTop)).toBe(0);
  await swipeUp(page, onecodeBody);
  await expect.poll(() => onecodeBody.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
  const scroll = await onecodeBody.evaluate(el => el.scrollTop);
  expect(await orion.boundingBox()).toEqual(orionBox);
  expect(await onecode.boundingBox()).toEqual(onecodeBox);
  await tasks.getByRole('button', { name: 'ORION', exact: true }).tap();
  await expect(orion).toBeFocused();
  await desktop.getByRole('button', { name: 'Open Hotel', exact: true }).tap();
  await expect(orion).toBeHidden();
  await expect(onecode).toBeVisible();
  await expect(desktop.getByRole('region', { name: 'Hotel', exact: true })).toBeFocused();
  await expect(tasks.getByRole('button')).toHaveCount(4);
  await tasks.getByRole('button', { name: 'ORION', exact: true }).tap();
  await expect(orion).toBeFocused();
  await expect(onecode).toBeVisible();
  await expect(desktop.getByRole('region', { name: 'Hotel', exact: true })).toHaveCount(0);
  expect(await onecodeBody.evaluate(el => el.scrollTop)).toBe(scroll);
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
  await expectBounded(desktop);
  for (const size of [{ width: 844, height: 390 }, { width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
    await expectBounded(desktop);
    for (const button of await desktop.locator('[data-split], [data-window]:visible [data-close]').all()) {
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    }
  }
  await split.tap();
  await expect(orion).toBeVisible();
  await expect(onecode).toBeHidden();
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
  await tasks.getByRole('button', { name: 'OneCode', exact: true }).tap();
  await split.tap();
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
  // Closing either pane collapses Split and focuses its survivor, not a background app.
  await orion.getByRole('button', { name: 'Close ORION window' }).tap();
  await expect(onecode).toBeFocused();
  await expect(split).toHaveAttribute('aria-pressed', 'false');
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
  await expectBounded(desktop);
  await desktop.getByRole('button', { name: 'Open ORION', exact: true }).tap();
  await expect(desktop.locator('[data-window="orion"]')).toHaveCount(1);
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);
  await split.tap();
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, 'workstation-mobile-split.png') });
  await context.close();
});

test('responsive workstation retains desktop geometry, split choice and keyboard navigation across reopen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/');
  const launcher = page.getByRole('link', { name: 'Open portfolio desktop' });
  await launcher.click();
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  for (const name of ['OneCode', 'ORION']) await desktop.getByRole('button', { name: `Open ${name}`, exact: true }).click();
  const orion = desktop.getByRole('region', { name: 'ORION', exact: true });
  const tasks = desktop.getByRole('navigation', { name: 'Open windows' });
  await orion.getByRole('button', { name: 'Resize ORION window' }).press('Shift+ArrowLeft');
  await orion.getByRole('button', { name: 'Move ORION window' }).press('Shift+ArrowRight');
  const rectangle = await orion.boundingBox();
  await orion.getByRole('button', { name: 'Resize ORION window' }).focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
  await expect(orion).toBeFocused();
  await expectBounded(desktop);
  const split = desktop.getByRole('button', { name: 'Split', exact: true });
  await split.press('Enter');
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
  const onecode = desktop.getByRole('region', { name: 'OneCode', exact: true });
  await onecode.locator('.desk-window-body').focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => onecode.locator('.desk-window-body').evaluate(el => el.scrollTop)).toBeGreaterThan(50);
  await expect(tasks.getByRole('button', { name: 'OneCode', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await tasks.getByRole('button', { name: 'ORION', exact: true }).press('Enter');
  await expect(orion).toBeFocused();
  await desktop.getByRole('button', { name: 'Close desktop' }).click();
  await launcher.click();
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
  await page.setViewportSize({ width: 1440, height: 960 });
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(3);
  await expect(split).toBeHidden();
  await expect(orion.getByRole('button', { name: 'Resize ORION window' })).toBeVisible();
  await expect.poll(() => orion.boundingBox()).toEqual(rectangle);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(2);
  await expectBounded(desktop);
  await page.keyboard.press('Escape');
  await expect(orion).toBeHidden();
  await expect(onecode).toBeFocused();
  await expect(split).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await desktop.getByRole('button', { name: 'Close Terminal window' }).click();
  await expect(tasks.getByRole('button')).toHaveCount(0);
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(0);
  await expect(split).toBeDisabled();
  await expect(desktop.getByRole('button', { name: 'Open terminal', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(desktop.getByRole('region', { name: 'Terminal', exact: true })).toBeFocused();
  await expect(desktop.locator('[data-window]:visible')).toHaveCount(1);
  await expectBounded(desktop);
});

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
  await expect(resizeGrip).toHaveCSS('position', 'absolute');
  const original = (await orion.boundingBox())!;
  const corner = (await resizeGrip.boundingBox())!;
  expect(corner.width).toBeLessThanOrEqual(24);
  expect(corner.height).toBeLessThanOrEqual(24);
  expect(corner.x + corner.width).toBe(original.x + original.width - 2);
  expect(corner.y + corner.height).toBe(original.y + original.height - 2);
  const contentBox = (await orion.locator('.desk-window-body').boundingBox())!;
  expect(contentBox.y + contentBox.height).toBe(original.y + original.height - 2);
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

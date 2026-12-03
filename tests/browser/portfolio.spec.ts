import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const evidence = process.env.EVIDENCE_DIR || 'test-results/evidence';
const routes = ['/', '/work/', '/work/asurt/', '/work/hotel-reservation/', '/work/onecode/'];
const sizes = [360, 390, 768, 1440];

for (const width of sizes) {
  for (const route of routes) {
    test(`${route} at ${width}px: static route, no errors, no overflow, accessible`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('requestfailed', request => errors.push(request.url()));
      await page.setViewportSize({ width, height: 960 });
      expect((await page.goto(route))?.status()).toBe(200);
      await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(async image => { image.loading = 'eager'; await image.decode(); })); });
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('main')).toBeVisible();
      const overflow = await page.locator('body *').evaluateAll(elements => elements.filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.right > innerWidth + 1 && rect.width > 0;
      }).map(el => ({ tag: el.tagName, class: el.className, text: el.textContent?.slice(0, 60), right: el.getBoundingClientRect().right })));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(overflow)).toBe(true);
      expect(await page.locator('.flow-node').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth)), 'Architecture labels must fit inside their boxes').toBe(true);
      expect(await page.locator('img').evaluateAll(images => images.every(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))).toBe(true);
      expect(await page.evaluate(() => document.fonts.check('16px Silkscreen') && document.fonts.check('16px "IBM Plex Mono"'))).toBe(true);
      expect(errors).toEqual([]);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(results.violations).toEqual([]);
      mkdirSync(evidence, { recursive: true });
      await page.screenshot({ path: join(evidence, `${route.replaceAll('/', '_') || 'home'}-${width}.png`), fullPage: true });
      expect((await page.reload())?.status()).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
    });
  }
}

test('every internal link, fragment and referenced asset resolves on the static server', async ({ page, request }) => {
  const visited = new Set<string>();
  for (const route of [...routes, '/404.html']) {
    await page.goto(route);
    const links = await page.locator('a[href]').evaluateAll(anchors => anchors.map(a => (a as HTMLAnchorElement).href));
    for (const link of links) {
      const url = new URL(link);
      if (url.origin !== 'http://127.0.0.1:4321') continue;
      if (url.hash) {
        const target = await page.request.get(url.pathname);
        const targetHtml = await target.text();
        expect(targetHtml).toContain(`id="${decodeURIComponent(url.hash.slice(1))}"`);
      }
      if (visited.has(url.pathname)) continue;
      visited.add(url.pathname);
      expect((await request.get(url.pathname)).status(), url.pathname).toBe(200);
    }
    const assets = await page.locator('img[src], link[href]').evaluateAll(nodes => nodes.map(node => node.getAttribute('src') || node.getAttribute('href')).filter(Boolean));
    for (const asset of assets) {
      if (!asset!.startsWith('/')) continue;
      expect((await request.get(asset!)).status(), asset!).toBe(200);
    }
  }
});

test('mobile menu works with keyboard and its disclosure has a readable state', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.locator('.mobile-menu');
  const summary = menu.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('open', '');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('navigation', { name: 'Mobile', exact: true }).getByRole('link', { name: 'Work', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/work\/$/);
  await page.goto('/');
  await summary.focus();
  await page.keyboard.press('Space');
  await expect(menu).toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(menu).not.toHaveAttribute('open');
});

test('skip link and project navigation are keyboard usable with visible focus', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  expect(await page.locator(':focus').evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const project = page.getByRole('link', { name: /Read the case study\s*:\s*ASURT/ });
  await project.focus();
  expect(await project.evaluate(el => getComputedStyle(el).outlineWidth)).toBe('3px');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/work\/asurt\/$/);
});

test('core content and mobile navigation work without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/');
  await expect(page.locator('h1')).toBeVisible();
  await page.locator('.mobile-menu summary').click();
  await page.getByRole('navigation', { name: 'Mobile', exact: true }).getByRole('link', { name: 'Work', exact: true }).click();
  await page.getByRole('link', { name: /Read the case study\s*:\s*Hotel/ }).click();
  await expect(page.locator('h1')).toContainText('Hotel');
  await expect(page.locator('.case-body')).toContainText('Application structure');
  await context.close();
});

test('reduced motion and 200%-equivalent reflow keep content usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // A 1440px desktop at 200% browser zoom has a 720 CSS-pixel layout viewport.
  await page.setViewportSize({ width: 720, height: 450 });
  for (const route of routes) {
    await page.goto(route);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.locator('body *').evaluateAll(elements => elements.every(el => {
      const style = getComputedStyle(el);
      return style.animationName === 'none' && style.transitionDuration === '0s';
    }))).toBe(true);
  }
});

test('mobile hit targets in primary navigation/actions meet 44px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.locator('.mobile-menu summary').click();
  const targets = page.locator('.wordmark, .mobile-menu summary, .mobile-menu nav a, .actions a, .project-link, .archive-link, .site-footer a');
  for (const target of await targets.all()) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
  }
});

test('mobile case-study source links have 44px touch targets', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of routes.filter(path => path.startsWith('/work/') && path !== '/work/')) {
    await page.goto(route);
    for (const link of await page.locator('.case-body a').all()) {
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
  }
});

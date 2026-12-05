import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const evidence = process.env.EVIDENCE_DIR || 'test-results/evidence';
const routes = ['/', '/work/', '/work/asurt/', '/work/hotel-reservation/', '/work/onecode/', '/work/orion/'];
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

test('portfolio actions have square button borders and photos use colour originals', async ({ page }) => {
  await page.goto('/');
  for (const link of await page.locator('.project-link, .hero .actions a').all()) {
    const style = await link.evaluate(el => { const s = getComputedStyle(el); return { border: s.borderTopWidth, radius: s.borderRadius, shadow: s.boxShadow }; });
    expect(style.border).toBe('1px');
    expect(style.radius).toBe('0px');
    expect(style.shadow).not.toBe('none');
  }
  for (const route of ['/', '/work/onecode/', '/work/asurt/']) {
    await page.goto(route);
    expect(await page.locator('.screenshot img').evaluateAll(images => images.every(image => !image.getAttribute('src')?.includes('-1bit') && getComputedStyle(image).filter === 'none'))).toBe(true);
    await expect(page.locator('a[href$=".png"], a[download]')).toHaveCount(0);
  }
  await page.goto('/work/');
  await expect(page.locator('main')).not.toContainText('No independent runtime result');
  await expect(page.locator('.repo-index')).toContainText('Bézier');
  await expect(page.locator('.repo-index')).toContainText('group food-ordering');
});

test('Explore my work scrolls through intermediate positions and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.evaluate(() => {
    (window as any).__scrollSamples = [];
    window.addEventListener('scroll', () => (window as any).__scrollSamples.push(window.scrollY));
  });
  await page.getByRole('link', { name: 'Explore my work' }).click();
  await expect.poll(() => page.evaluate(() => Math.abs(document.querySelector('#work')!.getBoundingClientRect().top - 64))).toBeLessThan(3);
  const samples = await page.evaluate(() => (window as any).__scrollSamples as number[]);
  expect(new Set(samples).size).toBeGreaterThan(3);
  expect(samples.some(y => y > 0 && y < samples[samples.length - 1] - 5)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
});

test('mobile menu leaves header fixed and closes on selection, Escape and outside click', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const header = page.locator('.site-header');
  const logo = page.locator('.wordmark');
  const beforeHeader = await header.boundingBox();
  const beforeLogo = await logo.boundingBox();
  await page.locator('.mobile-menu summary').click();
  expect((await header.boundingBox())!.height).toBe(beforeHeader!.height);
  expect((await logo.boundingBox())!.y).toBe(beforeLogo!.y);
  await page.screenshot({ path: join(evidence, 'mobile-menu-open.png') });
  const dropdown = await page.locator('.mobile-menu nav').boundingBox();
  expect(dropdown!.y).toBeGreaterThanOrEqual(beforeHeader!.y + beforeHeader!.height - 3);
  await page.keyboard.press('Escape');
  await expect(page.locator('.mobile-menu')).not.toHaveAttribute('open');
  await page.locator('.mobile-menu summary').click();
  await page.getByRole('navigation', { name: 'Mobile', exact: true }).getByRole('link', { name: 'Contact me' }).click();
  await expect(page.locator('.mobile-menu')).not.toHaveAttribute('open');
  const boxes = await page.locator('.contact .actions a').evaluateAll(links => links.map(link => ({ x: link.getBoundingClientRect().x, width: link.getBoundingClientRect().width, height: link.getBoundingClientRect().height })));
  expect(boxes).toHaveLength(4);
  await expect(page.locator('.contact a[href="mailto:contact@hassanradwan.me"]')).toBeVisible();
  expect(new Set(boxes.map(box => box.width)).size).toBe(1);
  expect(new Set(boxes.map(box => box.x)).size).toBe(1);
  expect(boxes.every(box => box.height >= 48)).toBe(true);
  await page.locator('.contact').screenshot({ path: join(evidence, 'mobile-contact.png') });
  await page.goto('/');
  await page.locator('.mobile-menu summary').click();
  await page.mouse.click(5, 400);
  await expect(page.locator('.mobile-menu')).not.toHaveAttribute('open');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon-hr.svg');
});

test('mobile menu taps retract, reopen and reverse a stepped pixel animation', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/');
  const menu = page.locator('.mobile-menu');
  const summary = menu.locator('summary');
  const nav = menu.locator('nav');
  await summary.tap();
  await expect(summary).toHaveAttribute('aria-expanded', 'true');
  await expect(nav).toBeVisible();
  await expect(menu).toHaveAttribute('data-state', 'open');
  const frames = await nav.evaluate(async el => {
    const summary = el.parentElement!.querySelector('summary')!;
    (summary as HTMLElement).click();
    const animation = el.getAnimations()[0];
    await animation.ready;
    animation.pause();
    return { rate: animation.playbackRate, frames: (animation.effect as KeyframeEffect).getKeyframes() };
  });
  expect(frames.rate).toBe(-1);
  expect(frames.frames.some(frame => String(frame.clipPath).startsWith('polygon('))).toBe(true);
  expect(frames.frames.some(frame => String(frame.transform).includes('6px'))).toBe(true);
  expect(frames.frames.every(frame => frame.easing.includes('steps('))).toBe(true);
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await summary.tap(); // Reverse the still-visible closing panel, not details.open.
  await expect(summary).toHaveAttribute('aria-expanded', 'true');
  await expect(menu).toHaveAttribute('data-state', 'open');
  await summary.tap();
  await expect(menu).not.toHaveAttribute('open');
  await expect(nav).toBeHidden();
  await summary.tap();
  await expect(menu).toHaveAttribute('data-state', 'open');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await summary.tap();
  await expect(menu).not.toHaveAttribute('open');
  await summary.tap();
  expect(await nav.evaluate(el => el.getAnimations().length)).toBe(0);
  await expect(nav).toBeVisible();
  await context.close();
});

test('responsive images use smaller static WebP files and one caption per image', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/work/onecode/');
  const first = page.locator('.screenshot img').first();
  await expect(first).toHaveAttribute('loading', 'eager');
  await expect(first).toHaveAttribute('fetchpriority', 'high');
  await first.evaluate(async image => { await (image as HTMLImageElement).decode(); });
  expect(await first.evaluate(image => (image as HTMLImageElement).currentSrc)).toMatch(/-480-[a-f0-9]+\.webp$/);
  const pictures = await page.locator('.screenshot').evaluateAll(figures => figures.map(figure => ({caption: figure.querySelector('figcaption')!.textContent!, labels: figure.querySelectorAll('.capture-label').length})));
  expect(pictures).toHaveLength(4);
  expect(pictures.every(picture => picture.labels === 0 && picture.caption.includes('— demo data.') && !picture.caption.includes('OneCode interface with demo data'))).toBe(true);
});




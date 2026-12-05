import { test, expect } from '@playwright/test';

test('actual glyph pixels stay at fixed edges while both pairs slide smoothly left', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start);
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const ticker = page.locator('.expertise-ticker');
  const viewport = ticker.locator('.ticker-viewport');
  await expect(ticker.getByRole('button')).toHaveCount(0);
  const active = ticker.locator('[data-current]');
  const first = await active.innerText();
  await page.clock.runFor(3790);
  expect(await active.innerText()).toBe(first);
  await page.clock.runFor(40);
  // The mask clips the actual DOM glyphs, not free-floating canvas confetti.
  await expect(ticker.locator('canvas')).toHaveCount(0);
  const glyphs = ticker.locator('.ticker-glyphs');
  await expect(glyphs).toHaveCount(1);
  const outgoing = ticker.locator('[data-exiting]');
  await viewport.scrollIntoViewIfNeeded();
  const box = (await viewport.boundingBox())!;
  const positions: number[][] = [];
  for (const progress of [0.08, 0.26, 0.5, 0.74, 0.92]) {
    await ticker.evaluate((el, progress) => {
      for (const list of el.querySelectorAll('ul')) {
        for (const animation of list.getAnimations()) {
          animation.pause();
          animation.currentTime = Number(animation.effect!.getTiming().duration) * progress;
        }
      }
    }, progress);
    await page.clock.runFor(20);
    const state = await glyphs.evaluate(el => {
      const style = getComputedStyle(el);
      return { mask: style.maskImage, size: style.maskSize, repeat: style.maskRepeat, position: style.maskPosition };
    });
    expect(state.mask).toContain('image/svg+xml');
    expect(state.size).toContain('28px 16px');
    expect(state.repeat).toContain('repeat-y');
    expect(state.position).toContain('100%');
    const currentBox = (await viewport.boundingBox())!;
    expect(currentBox).toEqual(box);
    const offsets = await ticker.evaluate(el => {
      const left = el.querySelector('.ticker-viewport')!.getBoundingClientRect().left;
      return [...el.querySelectorAll('ul[data-current], ul[data-exiting]')].map(list => list.getBoundingClientRect().left - left);
    });
    expect(offsets[0]).toBeCloseTo(-box.width * progress, 2);
    expect(offsets[1]).toBeCloseTo(box.width * (1 - progress), 2);
    positions.push(offsets);

    const masked = await viewport.screenshot({ path: testInfo.outputPath(`390-edge-${progress}.png`) });
    await glyphs.evaluate(el => { (el as HTMLElement).style.maskImage = 'none'; });
    const normal = await viewport.screenshot();
    await glyphs.evaluate(el => { (el as HTMLElement).style.removeProperty('mask-image'); });
    const ink = await page.evaluate(async ({ masked, normal, width }) => {
      const load = async (base64: string) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return { data: ctx.getImageData(0, 0, image.width, image.height).data, width: image.width };
      };
      const a = await load(masked);
      const b = await load(normal);
      let left = 0, right = 0, center = 0, added = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const x = (i / 4 % a.width) * width / a.width;
        if (a.data[i] < b.data[i] - 3) added++;
        if (a.data[i] > b.data[i] + 3) {
          if (x < 29) left++;
          else if (x >= width - 29) right++;
          else center++;
        }
      }
      return { left, right, center, added };
    }, { masked: masked.toString('base64'), normal: normal.toString('base64'), width: box.width });
    expect(ink.left + ink.right, `visible glyph erosion at ${progress}`).toBeGreaterThan(2);
    expect(ink.center, 'center text must remain untouched').toBe(0);
    expect(ink.added, 'mask cannot add unrelated pixels outside actual glyphs').toBe(0);
    if (progress === 0.26 || progress === 0.74) {
      expect(ink.left, 'old letters break up at the left edge').toBeGreaterThan(0);
      expect(ink.right, 'new letters assemble at the right edge').toBeGreaterThan(0);
    }
  }
  for (let i = 1; i < positions.length; i++) {
    const exitDelta = positions[i][0] - positions[i - 1][0];
    const enterDelta = positions[i][1] - positions[i - 1][1];
    expect(exitDelta).toBeLessThan(0);
    expect(enterDelta).toBeCloseTo(exitDelta, 2);
    expect(positions[i][1] - positions[i][0], 'no travelling gap between pairs').toBeCloseTo(box.width, 1);
  }
  await expect(active).not.toHaveText(first);
  await ticker.evaluate(el => { for (const list of el.querySelectorAll('ul')) for (const animation of list.getAnimations()) animation.finish(); });
  await expect(outgoing).toHaveCount(0);
  await expect(ticker.locator('li:visible')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('autoplay completes the full copy cycle with real continuous leftward frames', async ({ page }, testInfo) => {
  test.setTimeout(35000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const ticker = page.locator('.expertise-ticker');
  await ticker.scrollIntoViewIfNeeded();
  const current = ticker.locator('[data-current]');
  for (const [index, label] of ['Driverless simulation', 'Local AI services', 'Voice interfaces', 'Desktop software'].entries()) {
    await expect(current).toContainText(label, { timeout: 8000 });
    await expect(ticker.locator('[data-exiting]')).toHaveCount(1);
    const samples: { left: number; time: number; width: number; duration: number }[] = [];
    for (let frame = 0; frame < 4; frame++) {
      await page.waitForTimeout(80);
      samples.push(await current.evaluate(el => {
        const animation = el.getAnimations()[0];
        return { left: el.getBoundingClientRect().left, time: Number(animation.currentTime), width: el.getBoundingClientRect().width, duration: Number(animation.effect!.getTiming().duration) };
      }));
      if (frame === 1) await ticker.screenshot({ path: testInfo.outputPath(`390-autoplay-${index}.png`) });
    }
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      expect(b.time).toBeGreaterThan(a.time);
      expect(b.left).toBeLessThan(a.left);
      expect(Math.abs((a.left - b.left) - b.width * (b.time - a.time) / b.duration)).toBeLessThan(1);
    }
    await expect(ticker.locator('[data-exiting]')).toHaveCount(0);
    await expect(ticker.locator('li:visible')).toHaveCount(2);
    await page.waitForTimeout(300);
    await expect(current).toContainText(label);
    await expect(ticker.locator('[data-transitioning]')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('edge strips and contiguous left motion survive resizing mid-transition', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start);
  await page.goto('/');
  await page.clock.runFor(3820);
  const ticker = page.locator('.expertise-ticker');
  await ticker.evaluate(el => {
    for (const list of el.querySelectorAll('ul')) for (const animation of list.getAnimations()) {
      animation.pause();
      animation.currentTime = Number(animation.effect!.getTiming().duration) / 2;
    }
  });
  await page.setViewportSize({ width: 360, height: 844 });
  await page.clock.runFor(20);
  const offsets = await ticker.evaluate(el => {
    const viewport = el.querySelector('.ticker-viewport')!.getBoundingClientRect();
    const outgoing = el.querySelector('[data-exiting]')!.getBoundingClientRect();
    const incoming = el.querySelector('[data-current]')!.getBoundingClientRect();
    return { width: viewport.width, exit: outgoing.left - viewport.left, enter: incoming.left - viewport.left };
  });
  expect(offsets.exit).toBeCloseTo(-offsets.width / 2, 2);
  expect(offsets.enter).toBeCloseTo(offsets.width / 2, 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ticker.locator('[data-exiting]')).toHaveCount(0);
  await expect(ticker.locator('[data-transitioning]')).toHaveCount(0);
  await expect(ticker.locator('li:visible')).toHaveCount(2);
  await page.clock.runFor(10000);
  await expect(ticker.locator('[data-current]')).toContainText('Driverless simulation');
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
  await expect(ticker.locator('[data-exiting]')).toHaveCount(0);
  expect(await ticker.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(ticker.getByRole('button')).toHaveCount(0);
});

import { test, expect, type Page } from '@playwright/test';

type Probe = {
  samples: { x: number; time: number; period: number }[];
  source?: HTMLCanvasElement;
  readbacks: number;
  measures: number;
  layouts: number;
  inFrame: boolean;
  strokes: number[];
};
declare global { interface Window { tickerProbe: Probe } }

async function openTicker(page: Page, width = 390) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(() => {
    const probe: Probe = window.tickerProbe = { samples: [], readbacks: 0, measures: 0, layouts: 0, inFrame: false, strokes: [] };
    // Trace snapshots also measure nodes. Only count reads during an animation
    // callback; this works for both inline and separately bundled site scripts.
    const bounds = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (probe.inFrame && this.closest('.expertise-ticker')) probe.layouts++;
      return bounds.call(this);
    };
    const styles = window.getComputedStyle;
    window.getComputedStyle = function (...args) {
      if (probe.inFrame && args[0].closest('.expertise-ticker')) probe.layouts++;
      return styles.apply(window, args);
    };
    const prototype = CanvasRenderingContext2D.prototype;
    const draw = prototype.drawImage;
    prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (this.canvas.classList.contains('ticker-ink') && args.length === 9 && args[4] === this.canvas.height) {
        probe.source = args[0] as HTMLCanvasElement;
        probe.samples.push({ x: Number(args[1]) - Number(args[5]), time: performance.now(), period: probe.source.width * 4 / 5 });
      }
      return Reflect.apply(draw, this, args);
    } as typeof draw;
    const read = prototype.getImageData;
    prototype.getImageData = function (...args: Parameters<typeof read>) {
      probe.readbacks++;
      return read.apply(this, args);
    };
    const measure = prototype.measureText;
    prototype.measureText = function (text) {
      probe.measures++;
      return measure.call(this, text);
    };
    const stroke = prototype.strokeText;
    prototype.strokeText = function (...args: Parameters<typeof stroke>) {
      probe.strokes.push(this.lineWidth);
      return stroke.apply(this, args);
    };
  });
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.ticker-viewport')).toHaveAttribute('data-animated', '');
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => raf.call(window, time => {
      window.tickerProbe.inFrame = true;
      try { callback(time); } finally { window.tickerProbe.inFrame = false; }
    });
    // A canary proves layout reads inside a real RAF are actually intercepted.
    requestAnimationFrame(() => document.querySelector('.ticker-viewport')!.getBoundingClientRect());
  });
  await page.clock.runFor(48);
  expect(await page.evaluate(() => window.tickerProbe.layouts), 'one canary layout read, none from the renderer').toBe(1);
  await page.evaluate(() => { window.tickerProbe.layouts = 0; });
  return page.locator('.expertise-ticker');
}

test('canvas and native fallback share a light stroke without resizing the ticker', async ({ page }) => {
  const ticker = await openTicker(page);
  expect(await page.evaluate(() => [...new Set(window.tickerProbe.strokes)])).toEqual([.5]);
  await expect(ticker.locator('li').first()).toHaveCSS('-webkit-text-stroke-width', '0.25px');
  await expect(ticker.locator('li').first()).toHaveCSS('font-size', '11.5px');
  expect((await ticker.locator('.ticker-viewport').boundingBox())!.height).toBe(90);
  const ink = () => page.evaluate(() => {
    const raster = window.tickerProbe.source!;
    const data = raster.getContext('2d')!.getImageData(0, 0, raster.width, raster.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
    return count;
  });
  const outlined = await ink();
  await ticker.evaluate(el => { el.style.webkitTextStrokeWidth = '0px'; });
  for (const width of [400, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.runFor(64);
    const view = await ticker.locator('.ticker-viewport').boundingBox();
    await expect(ticker.locator('canvas')).toHaveJSProperty('width', Math.round(view!.width * 2));
    await expect.poll(ink).toBeGreaterThan(0);
  }
  expect(outlined, 'the cached raster has visibly more ink, not only a CSS declaration').toBeGreaterThan(await ink());
  await ticker.evaluate(el => { el.style.removeProperty('-webkit-text-stroke-width'); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ticker.locator('canvas')).toBeHidden();
  await expect(ticker.locator('li').first()).toHaveCSS('-webkit-text-stroke-width', '0.25px');
  const fallback = await ticker.locator('.ticker-viewport').boundingBox();
  await ticker.evaluate(el => { el.style.webkitTextStrokeWidth = '0px'; });
  expect(await ticker.locator('.ticker-viewport').boundingBox()).toEqual(fallback);
});

test('ticker initializes without waiting for unrelated web fonts', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document.fonts, 'ready', { get: () => new Promise(() => {}) }));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.ticker-viewport')).toHaveAttribute('data-animated', '', { timeout: 1500 });
});

test('pixel stream holds a complete pair still for two seconds before sliding', async ({ page }) => {
  const ticker = await openTicker(page);
  const canvas = ticker.locator('canvas');
  const image = () => canvas.evaluate(el => (el as HTMLCanvasElement).toDataURL());
  const first = await image();
  await page.clock.runFor(1850);
  expect(await image()).toBe(first);
  await page.clock.runFor(250);
  expect(await image()).not.toBe(first);
  await page.clock.runFor(1800);
  const second = await image();
  expect(second).not.toBe(first);
  await page.clock.runFor(800);
  expect(await image()).toBe(second);
});

test('pixel stream advances at 188 CSS px/s between reading holds, including hover and wrap', async ({ page }) => {
  const ticker = await openTicker(page);
  const viewport = ticker.locator('.ticker-viewport');
  const box = await viewport.boundingBox();
  await expect(ticker.locator('canvas[aria-hidden="true"]')).toHaveCount(1);
  await expect(ticker.getByRole('button')).toHaveCount(0);
  await expect(ticker.getByRole('listitem')).toHaveCount(8);
  await ticker.locator('canvas').evaluate(el => { el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: true })); });
  const before = await page.evaluate(() => ({ reads: window.tickerProbe.readbacks, measures: window.tickerProbe.measures, layouts: window.tickerProbe.layouts }));
  await page.clock.runFor(19000);
  const state = await page.evaluate(() => ({ samples: window.tickerProbe.samples, reads: window.tickerProbe.readbacks, measures: window.tickerProbe.measures, layouts: window.tickerProbe.layouts }));
  expect(state.samples.length).toBeGreaterThan(300);
  let wraps = 0;
  for (let i = 1; i < state.samples.length; i++) {
    const a = state.samples[i - 1], b = state.samples[i];
    if (a.period !== b.period || b.time === a.time) continue;
    let dx = b.x - a.x;
    if (dx < 0) { dx += b.period; wraps++; }
    if (b.time - a.time < 32) expect(dx / 2).toBeLessThanOrEqual(188 * (b.time - a.time) / 1000 + .51);
    // The first and last frames of a slide can share an offset with the
    // adjacent still frame while the edge effect switches on or off.
    if (dx === 0) expect(b.x % (b.period / 4)).toBe(0);
  }
  expect(wraps).toBeGreaterThan(0);
  expect(state.reads, 'raster readback is setup-only').toBe(before.reads);
  expect(state.measures, 'no per-frame text layout').toBe(before.measures);
  expect(state.layouts, 'no per-frame DOM layout or computed styles').toBe(before.layouts);
  expect(await viewport.boundingBox()).toEqual(box);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('incoming glyphs assemble on the right and stay intact after leaving the entry zone', async ({ page }, testInfo) => {
  const ticker = await openTicker(page, 1280);
  const viewport = ticker.locator('.ticker-viewport');
  await viewport.evaluate(el => { (el as HTMLElement).style.width = '466px'; });
  await page.clock.runFor(32);
  // ResizeObserver is native, not driven by the mocked RAF clock. Wait for its
  // strip rebuild before sampling the slide's deterministic reading holds.
  await expect(ticker.locator('canvas')).toHaveJSProperty('width', 932);
  let left = 0, up = 0, incomingInEffectZone = 0, assemblyPixels = 0, finalApproachFrames = 0;
  for (const advance of [2110, 100, 300, 700, 1160, 16, 16, 16, 16, 16, 32, 48, 2480, 400]) {
    await page.clock.runFor(advance);
    const pixels = await ticker.evaluate(el => {
      const probe = window.tickerProbe;
      const source = probe.source!;
      const canvas = el.querySelector('canvas')!;
      const { width, height } = canvas;
      const offset = probe.samples.at(-1)!.x;
      const normal = document.createElement('canvas');
      normal.width = width;
      normal.height = height;
      const context = normal.getContext('2d')!;
      context.drawImage(source, offset, 0, width, height, 0, 0, width, height);
      const a = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
      const b = context.getImageData(0, 0, width, height).data;
      const edge = 65 * 2;
      const seam = width - offset % width;
      const entry = Math.max(width - edge, seam);
      let intactChanges = 0, left = 0, up = 0, incomingInk = 0, assembled = 0;
      const rowInk = [0, 0];
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4 + 3;
        if (a[i]) rowInk[y < 90 ? 0 : 1]++;
        if (x >= seam && x < edge && b[i]) incomingInk++;
        if (x >= entry) {
          if (a[i] !== b[i]) assembled++;
        } else if (x >= Math.min(edge, seam)) {
          if (a[i] !== b[i]) intactChanges++;
        } else if (a[i] > b[i]) { left++; if (y % 90 < 43) up++; }
      }
      const rule = (name: string) => {
        const style = getComputedStyle(el.querySelector('.ticker-viewport')!, name);
        return { top: style.top, border: style.borderTopWidth, transform: style.transform };
      };
      return { seam, intactChanges, left, up, incomingInk, assembled, rowInk, rules: [rule('::before'), rule('::after')] };
    });
    expect(pixels.intactChanges, `settled ink must be unchanged at seam ${pixels.seam}`).toBe(0);
    if (pixels.seam < 42) {
      finalApproachFrames++;
      expect(pixels.assembled, 'incoming pair must finish forming before the final approach').toBe(0);
    }
    expect(pixels.rowInk.every(count => count > 0), 'two real raster text rows').toBe(true);
    expect(pixels.rules).toEqual([
      { top: '0px', border: '1px', transform: 'none' },
      { top: '45px', border: '1px', transform: 'none' },
    ]);
    left += pixels.left; up += pixels.up; incomingInEffectZone += pixels.incomingInk; assemblyPixels += pixels.assembled;
    if (advance === 400) await viewport.screenshot({ path: testInfo.outputPath('pixel-stream-466.png') });
  }
  expect(finalApproachFrames, 'sampled consecutive frames before the hold').toBeGreaterThanOrEqual(3);
  expect(assemblyPixels, 'arriving letter tiles are visibly displaced before settling').toBeGreaterThan(20);
  expect(left, 'left fragments leave the original glyph silhouette').toBeGreaterThan(20);
  expect(incomingInEffectZone, 'sampled incoming glyphs inside the left effect zone').toBeGreaterThan(0);
  expect(up, 'left stream visibly drifts upward').toBeGreaterThan(10);
});

test('resize rebuilds cached strips and reduced motion switches to still native text and back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const ticker = await openTicker(page);
  for (const width of [320, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.runFor(64);
    const sizes = await ticker.evaluate(el => {
      const canvas = el.querySelector('canvas')!;
      return { raster: canvas.width, css: canvas.getBoundingClientRect().width, height: canvas.height, viewport: el.querySelector('.ticker-viewport')!.getBoundingClientRect().height };
    });
    expect(Math.abs(sizes.raster - sizes.css * 2)).toBeLessThanOrEqual(.5);
    expect(sizes.height).toBe(180);
    expect(sizes.viewport).toBe(90);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ticker.locator('.ticker-viewport')).not.toHaveAttribute('data-animated');
  await expect(ticker.locator('canvas')).toBeHidden();
  await expect(ticker.getByRole('listitem')).toHaveCount(8);
  const count = await page.evaluate(() => window.tickerProbe.samples.length);
  const copy = await ticker.innerText();
  await page.clock.runFor(8000);
  expect(await page.evaluate(() => window.tickerProbe.samples.length)).toBe(count);
  expect(await ticker.innerText()).toBe(copy);
  expect(await ticker.locator('.ticker-glyphs').evaluate(el => getComputedStyle(el).clipPath)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(ticker.locator('.ticker-viewport')).toHaveAttribute('data-animated', '');
  await page.clock.runFor(80);
  expect(await page.evaluate(() => window.tickerProbe.samples.length)).toBeGreaterThan(count);
  expect(errors).toEqual([]);
});

test('reduced-motion startup keeps native text still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const ticker = page.locator('.expertise-ticker');
  await expect(ticker.locator('.ticker-viewport')).not.toHaveAttribute('data-animated');
  await expect(ticker.locator('canvas')).toBeHidden();
  const first = ticker.locator('ul').first();
  const box = await first.boundingBox();
  await page.clock.runFor(8000);
  expect(await first.boundingBox()).toEqual(box);
  await expect(first).toContainText('01 / Desktop software');
  await expect(first.locator('li')).toHaveCount(2);
  await expect(ticker.getByRole('button')).toHaveCount(0);
});

test('canvas failure retains native static text', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext; });
  await page.goto('/');
  const ticker = page.locator('.expertise-ticker');
  await expect(ticker.locator('.ticker-viewport')).not.toHaveAttribute('data-animated');
  await expect(ticker.locator('canvas')).toBeHidden();
  await expect(ticker.locator('ul').first()).toContainText('Java · JavaFX · FXML');
  await expect(ticker.locator('li').first()).toHaveCSS('-webkit-text-stroke-width', '0.25px');
  await expect(ticker.getByRole('listitem')).toHaveCount(8);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('two static rows and all expertise copy remain native and accessible', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto('/');
    const ticker = page.locator('.expertise-ticker');
    await expect(ticker.locator('canvas')).toBeHidden();
    await expect(ticker.locator('ul').first().locator('li')).toHaveCount(2);
    await expect(ticker.locator('ul').first()).toContainText('02 / Data & builds');
    await expect(ticker.locator('li').first()).toHaveCSS('-webkit-text-stroke-width', '0.25px');
    await expect(ticker.getByRole('listitem')).toHaveCount(8);
  });
});
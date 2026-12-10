import { test, expect, type Locator } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function launch(page: import('@playwright/test').Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Open portfolio desktop', exact: true }).click();
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  await expect(desktop).toHaveAttribute('data-state', 'open');
  return desktop;
}

async function expectPromptVisible(desktop: Locator) {
  await expect.poll(() => desktop.locator('[data-terminal-form]').evaluate(form => {
    const prompt = form.getBoundingClientRect();
    const pane = form.parentElement!.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0;
    const bottom = top + (viewport?.height || innerHeight);
    return prompt.height >= 44 && prompt.top >= Math.max(pane.top, top)
      && prompt.bottom <= Math.min(pane.bottom, bottom) + 1;
  })).toBe(true);
}

test('terminal uses an inline prompt with Enter submission and a caret instead of a focus box', async ({ page }) => {
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const prompt = desktop.locator('[data-terminal-form]');
  await expect(prompt.getByRole('button')).toHaveCount(0);
  await expect(prompt).toHaveCSS('border-top-width', '0px');
  await expect(prompt.locator('.terminal-caret')).toHaveCount(0);
  await expect(input).toHaveAttribute('enterkeyhint', 'send');
  await input.focus();
  await expect(input).toHaveCSS('border-width', '0px');
  await expect(input).toHaveCSS('outline-style', 'none');
  await expect(input).toHaveCSS('box-shadow', 'none');
  await expect(input).toHaveCSS('caret-color', 'rgb(255, 255, 255)');
  const prefix = prompt.locator('[aria-hidden="true"]');
  await expect(prefix).toHaveCSS('opacity', '1');
  await input.press('Tab');
  await expect(prefix).toHaveCSS('opacity', '0.65');
  await input.fill('whoami');
  await input.press('Enter');
  await expect(desktop.getByRole('log', { name: 'Terminal output' }).locator('p').last())
    .toHaveText('Hassan Radwan — Computer Engineering student.');
  await expect(input).toBeFocused();
  const inputBox = (await input.boundingBox())!;
  const prefixBox = (await prefix.boundingBox())!;
  expect(inputBox.x).toBeGreaterThanOrEqual(prefixBox.x + prefixBox.width);
  expect(Math.abs(inputBox.y + inputBox.height / 2 - prefixBox.y - prefixBox.height / 2)).toBeLessThan(2);
});

test('terminal starts with the original profile transcript and keeps public copy free of shell disclaimers', async ({ page }) => {
  const desktop = await launch(page);
  const output = desktop.getByRole('log', { name: 'Terminal output' });
  expect(await output.locator('p').evaluateAll(lines => lines.map(line => (line as HTMLElement).innerText.replace(/\s+/g, ' ').trim())))
    .toEqual([
      '$ whoami Hassan Radwan — Computer Engineering student.',
      '$ cat interests.txt Software · real-world systems · racing simulation',
      '$ ls projects/ orion/ onecode/ asurt-carla/ hotel-reservation/',
    ]);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  await input.fill('help');
  await input.press('Enter');
  await expect(output).toContainText('Use Up/Down for command history.');
  await expect(desktop.locator('.terminal-copy')).not.toContainText(/browser-only|no system shell|host access|not a system shell/i);
});

test('terminal lists the actual desktop project controls and opens existing workspace windows', async ({ page }) => {
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const output = desktop.getByRole('log', { name: 'Terminal output' });
  await expect(input).toBeVisible();
  await expect(desktop.locator('.terminal-copy')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  const projects = await desktop.locator('.workstation-folders [data-open]').evaluateAll(buttons => buttons.map(button => (button as HTMLElement).dataset.open!));
  await input.fill('ls projects/');
  await input.press('Enter');
  for (const id of projects) await expect(output).toContainText(id);
  await expect(output.locator('p').last()).not.toContainText('asurt-carla');
  await input.fill('open orion');
  await input.press('Enter');
  const orion = desktop.getByRole('region', { name: 'ORION', exact: true });
  await expect(orion).toBeFocused();
  await expect(orion).toContainText('Work that survives a reconnect');
  await desktop.getByRole('navigation', { name: 'Open windows' }).getByRole('button', { name: 'Terminal', exact: true }).click();
  await input.fill('open projects/onecode');
  await input.press('Enter');
  await expect(desktop.getByRole('region', { name: 'OneCode', exact: true })).toBeFocused();
  await desktop.getByRole('button', { name: 'Open OneCode', exact: true }).click();
  await expect(desktop.locator('[data-window="onecode"]')).toHaveCount(1);
  await expect(page).toHaveURL(/\/$/);
});

test('terminal supports help, virtual navigation, profile files and clear without a host filesystem', async ({ page }) => {
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const output = desktop.getByRole('log', { name: 'Terminal output' });
  const ids = await desktop.locator('.workstation-folders [data-open]').evaluateAll(buttons => buttons.map(button => (button as HTMLElement).dataset.open!));
  const run = async (command: string, response: string | RegExp) => {
    await input.fill(command);
    await input.press('Enter');
    await expect(output.locator('p').last()).toHaveText(response);
    await expect(input).toBeFocused();
  };
  await run('help', /help[\s\S]*ls[\s\S]*pwd[\s\S]*cd[\s\S]*cat[\s\S]*whoami[\s\S]*open[\s\S]*clear/);
  await run('pwd', '/home/hassan');
  await run('ls', `interests.txt  projects/  game\nprojects/: ${ids.join('  ')}`);
  await run('whoami', 'Hassan Radwan — Computer Engineering student.');
  await run('cat interests.txt', 'Software · real-world systems · racing simulation');
  await input.fill('cd projects/');
  await input.press('Enter');
  await run('pwd', '/home/hassan/projects');
  await run('ls', ids.join('  '));
  await run('cat ../interests.txt', 'Software · real-world systems · racing simulation');
  await run('cd missing', 'cd: no such directory: missing');
  await run('pwd', '/home/hassan/projects');
  await input.fill('cd ..');
  await input.press('Enter');
  await run('pwd', '/home/hassan');
  await input.fill('cd ~/projects/../projects');
  await input.press('Enter');
  await run('pwd', '/home/hassan/projects');
  await input.fill('cd');
  await input.press('Enter');
  await run('pwd', '/home/hassan');
  await run('cat /etc/passwd', 'cat: no such file: /etc/passwd');
  await run('open missing', 'open: unknown project: missing');
  await run('ls projects/ extra', 'usage: ls [directory]');
  await run('pwd extra', 'usage: pwd');
  await input.fill('clear');
  await input.press('Enter');
  await expect(output).toBeEmpty();
  await expect(input).toBeFocused();
});

test('terminal history restores unfinished input and survives clearing and reopening', async ({ page }) => {
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  await input.fill('whoami');
  await input.press('Enter');
  await input.fill('pwd');
  await input.press('Enter');
  await input.fill('draft command');
  await input.press('ArrowUp');
  await expect(input).toHaveValue('pwd');
  await input.press('ArrowUp');
  await input.press('ArrowUp');
  await expect(input).toHaveValue('whoami');
  await input.press('ArrowDown');
  await expect(input).toHaveValue('pwd');
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await expect(input).toHaveValue('draft command');
  await input.fill('clear');
  await input.press('Enter');
  await input.press('ArrowUp');
  await expect(input).toHaveValue('clear');
  await desktop.getByRole('button', { name: 'Close Terminal window' }).click();
  await desktop.getByRole('button', { name: 'Open terminal', exact: true }).click();
  await input.press('ArrowUp');
  await expect(input).toHaveValue('pwd');
  await input.press('Enter');
  await expect(desktop.getByRole('log', { name: 'Terminal output' }).locator('p').last()).toHaveText('/home/hassan');
  await desktop.getByRole('button', { name: 'Close desktop' }).click();
  await page.getByRole('link', { name: 'Open portfolio desktop', exact: true }).click();
  await input.press('ArrowUp');
  await expect(input).toHaveValue('pwd');
});

test('terminal treats HTML, shell syntax and non-allowlisted input as inert plain text', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const output = desktop.getByRole('log', { name: 'Terminal output' });
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  for (const source of ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', "fetch('https://example.invalid')", 'constructor', '__proto__', 'open __proto__', 'open constructor', 'open orion;whoami', 'ls && open orion', 'cat ../../../../etc/passwd', 'open https://example.invalid']) {
    await input.fill(source);
    await input.press('Enter');
    await expect(output).toContainText(source);
    await expect(input).toBeFocused();
  }
  await expect(output.locator('img, script, a, iframe')).toHaveCount(0);
  await expect(desktop.locator('[data-window]')).toHaveCount(1);
  await expect(page).toHaveURL(/\/$/);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`terminal is touch usable and accessible at ${viewport.width}x${viewport.height}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport, baseURL, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const desktop = await launch(page);
    const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
    const output = desktop.getByRole('log', { name: 'Terminal output' });
    await expect(desktop.locator('[data-terminal-form]').getByRole('button')).toHaveCount(0);
    await expect(input).toHaveAttribute('enterkeyhint', 'send');
    await expect(input).not.toBeFocused();
    await expectPromptVisible(desktop);
    await input.tap();
    await input.fill('help');
    await input.press('Enter');
    await expect(output).toContainText('open <project>');
    await expect(input).toBeFocused();
    for (const control of [input]) {
      const box = (await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
    await input.fill('open projects/onecode');
    await input.press('Enter');
    await expect(desktop.getByRole('region', { name: 'OneCode', exact: true })).toBeVisible();
    await desktop.getByRole('navigation', { name: 'Open windows' }).getByRole('button', { name: 'Terminal', exact: true }).tap();
    await expect(input).toBeVisible();
    await expectPromptVisible(desktop);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await context.close();
  });
}

test('mobile terminal uses a square 1-bit scrollbar that tracks native overflow and scrolling', async ({ browser, browserName, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const pane = desktop.locator('.terminal-copy');
  const rail = desktop.locator('[data-terminal-scrollbar]');
  const thumb = rail.locator('[data-terminal-thumb]');
  const pageY = await page.evaluate(() => scrollY);
  const run = async (command: string) => {
    await input.fill(command);
    await input.press('Enter');
  };
  const expectTracked = async () => {
    await expect.poll(() => pane.evaluate(el => {
      const rail = el.parentElement!.querySelector<HTMLElement>('[data-terminal-scrollbar]')!;
      const thumb = rail.querySelector<HTMLElement>('[data-terminal-thumb]')!;
      const range = el.scrollHeight - el.clientHeight;
      const height = Math.min(rail.clientHeight, Math.max(24, Math.round(rail.clientHeight * el.clientHeight / el.scrollHeight)));
      const offset = Math.round((rail.clientHeight - height) * Math.max(0, Math.min(range, el.scrollTop)) / range);
      const bounds = el.getBoundingClientRect();
      const track = rail.getBoundingClientRect();
      return range > 0 && rail.clientHeight > 0 && Math.abs(track.top - bounds.top - 4) <= 1
        && Math.abs(track.bottom - bounds.bottom + 4) <= 1
        && Math.abs(thumb.offsetHeight - height) <= 1
        && Math.abs(thumb.getBoundingClientRect().top - rail.getBoundingClientRect().top - rail.clientTop - offset) <= 1;
    })).toBe(true);
  };
  await run('clear');
  await expect(rail).toHaveCount(1);
  await expect(rail).toBeHidden();
  for (let i = 0; i < 3; i++) await run('help');
  await expect(rail).toBeVisible();
  await expect(rail).toHaveAttribute('aria-hidden', 'true');
  await expect(rail).toHaveCSS('pointer-events', 'none');
  await expect(rail).toHaveCSS('border-radius', '0px');
  await expect(rail).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(rail).toHaveCSS('border-top-color', 'rgb(255, 255, 255)');
  await expect(thumb).toHaveCSS('border-radius', '0px');
  await expect(thumb).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(pane).toHaveCSS('scrollbar-width', 'none');
  await expect(pane).toHaveCSS('overflow-y', 'auto');
  await expect(pane).toHaveCSS('touch-action', 'auto');
  await expectPromptVisible(desktop);
  await expectTracked();
  const initialHeight = (await thumb.boundingBox())!.height;
  await run('help');
  await expect.poll(async () => (await thumb.boundingBox())!.height).toBeLessThan(initialHeight);
  for (const fraction of [0, 0.5, 1]) {
    await pane.evaluate((el, fraction) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * fraction; }, fraction);
    await expectTracked();
  }
  if (browserName === 'chromium') {
    // Send a real browser touch gesture, not a synthetic DOM scroll event.
    const cdp = await context.newCDPSession(page);
    const box = (await pane.boundingBox())!;
    const before = await pane.evaluate(el => el.scrollTop);
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 10 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBeLessThan(before);
    await expectTracked();
    await cdp.detach();
  }
  await page.setViewportSize({ width: 390, height: 400 });
  await expectPromptVisible(desktop);
  await expectTracked();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(rail).toBeHidden();
  await expect(pane).not.toHaveCSS('scrollbar-width', 'none');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(rail).toBeVisible();
  await expectTracked();
  await run('clear');
  await expect(rail).toBeHidden();
  expect(await page.evaluate(() => scrollY)).toBe(pageY);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test('mobile terminal reveals its prompt on switching, reopening and focus without scrolling the page', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, baseURL, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const pane = desktop.locator('.terminal-copy');
  const tasks = desktop.getByRole('navigation', { name: 'Open windows' });
  const pageY = await page.evaluate(() => scrollY);
  await expectPromptVisible(desktop);
  await expect(input).not.toBeFocused();
  await input.fill('help');
  await input.press('Enter');
  await expectPromptVisible(desktop);
  await pane.evaluate(el => { el.scrollTop = 0; });
  await desktop.getByRole('button', { name: 'Open ORION', exact: true }).tap();
  await tasks.getByRole('button', { name: 'Terminal', exact: true }).tap();
  await expectPromptVisible(desktop);
  await expect(input).not.toBeFocused();
  await pane.evaluate(el => { el.scrollTop = 0; });
  await input.evaluate(el => el.focus({ preventScroll: true }));
  await expectPromptVisible(desktop);
  await desktop.getByRole('button', { name: 'Close Terminal window' }).tap();
  await desktop.getByRole('button', { name: 'Open terminal', exact: true }).tap();
  await expectPromptVisible(desktop);
  await desktop.getByRole('button', { name: 'Close desktop' }).tap();
  await page.getByRole('link', { name: 'Open portfolio desktop', exact: true }).tap();
  await expectPromptVisible(desktop);
  await expect(input).not.toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(pageY);
  await context.close();
});

test('mobile terminal follows keyboard-like visual viewport contraction and iOS offset changes', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const desktop = await launch(page);
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  const pane = desktop.locator('.terminal-copy');
  const pageY = await page.evaluate(() => scrollY);
  await input.fill('help');
  await input.press('Enter');
  await expectPromptVisible(desktop);
  for (const viewport of [
    { height: 360, top: 0, event: 'resize' },
    { height: 360, top: 84, event: 'scroll' },
    { height: 300, top: 120, event: 'resize' },
    { height: 844, top: 0, event: 'resize' },
  ]) {
    await pane.evaluate(el => { el.scrollTop = 0; });
    await page.evaluate(({ height, top, event }) => {
      // Desktop automation has no OS keyboard. Keep the real viewport event target
      // and model Safari changing its visible height/offset, not the layout viewport.
      Object.defineProperties(visualViewport!, {
        height: { configurable: true, value: height },
        offsetTop: { configurable: true, value: top },
      });
      visualViewport!.dispatchEvent(new Event(event));
    }, viewport);
    await expect.poll(async () => {
      const box = (await desktop.boundingBox())!;
      return Math.abs(box.y - viewport.top) < 1 && Math.abs(box.height - viewport.height) < 1;
    }).toBe(true);
    await expectPromptVisible(desktop);
    await expect(input).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(pageY);
  }
  await context.close();
});

// Keep this suite portable so each worker can use its own static preview port.
test('launcher integrates CLICK ME with the artwork and retains its accessible fallback', async ({ page, browser, baseURL }) => {
  await page.goto('/');
  const launcher = page.getByRole('link', { name: 'Open portfolio desktop', exact: true });
  await expect(launcher).toHaveAttribute('href', '/work/');
  await expect(launcher).toHaveText('');
  const artwork = page.locator('.computer');
  await expect(artwork).toBeVisible();
  await expect(page.locator('.workstation-cursor')).toBeVisible();
  const cue = page.getByText('CLICK ME', { exact: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(cue).toHaveCSS('opacity', '0');
  const computerBox = (await artwork.boundingBox())!;
  const cueBox = (await cue.boundingBox())!;
  expect(Math.abs(cueBox.x + cueBox.width / 2 - (computerBox.x + computerBox.width / 2))).toBeLessThan(2);
  expect(cueBox.y).toBeGreaterThanOrEqual(computerBox.y + computerBox.height);
  expect(cueBox.y - computerBox.y - computerBox.height).toBeLessThan(24);
  const area = (await launcher.boundingBox())!;
  expect(area.width).toBeGreaterThan(250);
  expect(area.height).toBeGreaterThan(250);
  await launcher.click({ position: { x: 8, y: 8 } });
  await expect(page.getByRole('dialog', { name: 'Portfolio desktop' })).toHaveAttribute('data-state', 'open');

  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const fallback = await context.newPage();
  await fallback.goto('/');
  await fallback.getByRole('link', { name: 'Open portfolio desktop', exact: true }).click();
  await expect(fallback).toHaveURL(/\/work\/$/);
  await expect(fallback.locator('h1')).toBeVisible();
  await context.close();
});

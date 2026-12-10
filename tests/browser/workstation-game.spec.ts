import { test, expect, type Locator, type Page } from '@playwright/test';

async function launch(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Open portfolio desktop', exact: true }).click();
  const desktop = page.getByRole('dialog', { name: 'Portfolio desktop' });
  await expect(desktop).toHaveAttribute('data-state', 'open');
  return desktop;
}

async function run(desktop: Locator, command: string) {
  const input = desktop.getByRole('textbox', { name: 'Terminal command', exact: true });
  await input.fill(command);
  await input.press('Enter');
}

const lastLine = (desktop: Locator) => desktop.getByRole('log', { name: 'Terminal output' }).locator('p').last();

test('game is discovered in Desktop ls, not the startup transcript or project directory', async ({ page }) => {
  const desktop = await launch(page);
  const output = desktop.getByRole('log', { name: 'Terminal output' });
  await expect(output).not.toContainText('game');
  await expect(desktop.locator('.workstation-folders [data-open="game"]')).toHaveCount(0);
  await expect(desktop.locator('[data-task="game"]')).toBeHidden();
  await run(desktop, 'pwd');
  await expect(lastLine(desktop)).toHaveText('/home/hassan');
  await run(desktop, 'ls');
  await expect(lastLine(desktop)).toContainText(/\bgame\b/);
  await run(desktop, 'clear');
  await expect(output).toBeEmpty();
  await run(desktop, 'ls');
  await expect(lastLine(desktop)).toContainText(/\bgame\b/);
  await run(desktop, 'ls projects');
  await expect(lastLine(desktop)).not.toContainText('game');
  await run(desktop, 'cd projects');
  await run(desktop, 'clear');
  await run(desktop, 'pwd');
  await expect(lastLine(desktop)).toHaveText('/home/hassan/projects');
  await run(desktop, 'ls');
  await expect(lastLine(desktop)).not.toContainText('game');
  await run(desktop, 'cd ..');
  await run(desktop, 'ls');
  await expect(lastLine(desktop)).toContainText(/\bgame\b/);
  await run(desktop, 'cd projects');
  await run(desktop, 'cd');
  await run(desktop, 'pwd');
  await expect(lastLine(desktop)).toHaveText('/home/hassan');
  await run(desktop, 'ls');
  await expect(lastLine(desktop)).toContainText(/\bgame\b/);
});

test('Desktop executable opens a playable 1-bit game with keyboard flight, score, collision and restart', async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(1024));
  const desktop = await launch(page);
  await run(desktop, 'game');
  const game = desktop.locator('[data-window="game"]');
  const canvas = game.locator('canvas');
  const status = game.getByRole('status');
  await expect(game).toBeVisible();
  await expect(game).toBeFocused();
  await expect(status).toContainText('Ready');
  await expect(game.locator('[data-game-score]')).toHaveText('0');
  const initial = await canvas.evaluate(el => (el as HTMLCanvasElement).toDataURL());
  await page.keyboard.press('Space');
  await page.clock.runFor(160);
  await expect(status).toHaveText('Flying');
  expect(await canvas.evaluate(el => (el as HTMLCanvasElement).toDataURL())).not.toBe(initial);
  await page.keyboard.press('ArrowUp');
  await page.clock.runFor(100);
  await expect(status).toHaveText('Flying');
  await game.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(status).toContainText('Ready');
  await page.keyboard.press('Space');
  // A normal human cadence clears the first pipe without modifying game state.
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(700);
    if (i < 4) await page.keyboard.press('ArrowUp');
  }
  await expect(game.locator('[data-game-score]')).toHaveText('1');
  await expect(status).toHaveText('Flying');
  expect(await canvas.evaluate(el => {
    const canvas = el as HTMLCanvasElement;
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let black = 0;
    let white = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] !== 255 || pixels[i] !== pixels[i + 1] || pixels[i] !== pixels[i + 2]
        || (pixels[i] !== 0 && pixels[i] !== 255)) return false;
      if (pixels[i] === 0) black++;
      else white++;
    }
    return black > 100 && white > black;
  })).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('game-desktop.png') });
  await page.clock.runFor(2000);
  await expect(status).toContainText('Game over');
  await page.keyboard.press('Space');
  await expect(status).toHaveText('Flying');
  await expect(game.locator('[data-game-score]')).toHaveText('0');
});

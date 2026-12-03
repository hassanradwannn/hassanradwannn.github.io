import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

const windowsChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROME_PATH || (existsSync(windowsChrome) ? windowsChrome : undefined);

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: join(process.env.EVIDENCE_DIR || 'test-results', 'browser-results.json') }]],
  use: {
    baseURL: 'http://127.0.0.1:4321',
    launchOptions: { executablePath },
    trace: 'retain-on-failure',
  },
  // Never reuse an unrelated process occupying the preview port.
  webServer: {
    command: 'npm run preview -- --port 4321',
    url: 'http://127.0.0.1:4321',
    reuseExistingServer: false,
  },
});

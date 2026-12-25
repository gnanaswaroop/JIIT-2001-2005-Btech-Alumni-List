// End-to-end tests for the site. The site is built with Hugo and served locally,
// so the tests run against exactly what the deploy would publish.
const { defineConfig, devices } = require('@playwright/test');

const PORT = 8080;
const BASE = `http://127.0.0.1:${PORT}`;

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    // The JSON summary is what e2e-report.yml posts on the pull request.
    ? [['github'], ['list'], ['html', { open: 'never' }], ['json', { outputFile: 'e2e-results/results.json' }]]
    : [['list']],
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `python3 scripts/make_thumbs.py && hugo --quiet --minify -b ${BASE}/ -d .e2e-site && node tests/e2e/serve.js .e2e-site ${PORT}`,
    url: BASE,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

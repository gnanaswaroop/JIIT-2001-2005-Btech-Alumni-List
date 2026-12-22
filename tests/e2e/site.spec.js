const { test, expect } = require('@playwright/test');

// Records what went wrong on the page: uncaught script errors and any resource
// that failed to load. A missing favicon is ignored, since browsers ask for one
// on every page.
function trackProblems(page) {
  const problems = [];
  page.on('pageerror', (err) => problems.push(`script error: ${err.message}`));
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
      problems.push(`${res.status()} ${res.url()}`);
    }
  });
  return problems;
}

test('the home page loads and links to the 2005 batch', async ({ page }) => {
  const problems = trackProblems(page);
  const response = await page.goto('/');
  expect(response.status()).toBe(200);
  await expect(page).toHaveTitle(/JIIT/);
  await expect(page.locator('a[href$="/noida/2005/"]').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('the 2005 batch lists its people', async ({ page }) => {
  const problems = trackProblems(page);
  await page.goto('/noida/2005/');
  const rows = page.locator('.row');
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(150);
  expect(problems).toEqual([]);
});

test('a person page shows the name and career', async ({ page }) => {
  const problems = trackProblems(page);
  await page.goto('/noida/2005/');
  const href = await page.locator('.row-more').first().getAttribute('href');
  await page.goto(href);
  await expect(page.locator('h1')).not.toBeEmpty();
  await expect(page.locator('.career, .career-empty').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('the map shows pins for alumni', async ({ page }) => {
  const problems = trackProblems(page);
  await page.goto('/noida/2005/');
  await expect(page.locator('.map-block')).toBeVisible();
  expect(await page.locator('.pins circle').count()).toBeGreaterThan(50);
  expect(problems).toEqual([]);
});

test('dark mode follows the device setting', async ({ page }) => {
  await page.goto('/noida/2005/');
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(dark).not.toBe(light);
});

test('the batch and a person page fit a phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/noida/2005/');
  const sideways = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await sideways()).toBeLessThanOrEqual(1);
  const href = await page.locator('.row-more').first().getAttribute('href');
  await page.goto(href);
  expect(await sideways()).toBeLessThanOrEqual(1);
});

test('a profile opened from the full screen map can be used and closed', async ({ page }) => {
  const problems = trackProblems(page);
  await page.goto('/noida/2005/');
  await page.locator('[data-map-full]').click();
  await page.locator('.map-pin').first().waitFor();
  const link = page.locator('.map-card a[href*="persons/"]').first();
  const pins = page.locator('.map-pin');
  for (let i = 0; i < (await pins.count()) && !(await link.isVisible()); i++) {
    await pins.nth(i).click({ force: true });
  }
  await link.click();
  const card = page.locator('#person-card');
  await expect(card.locator('.person')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(link).toBeVisible();
  await link.click();
  await card.locator('[data-card-close]').click({ timeout: 3000 });
  await expect(card).toBeHidden();
  expect(problems).toEqual([]);
});

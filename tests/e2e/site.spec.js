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
  await expect(link).toBeFocused();
  await link.click();
  await card.locator('[data-card-close]').click({ timeout: 3000 });
  await expect(card).toBeHidden();
  expect(problems).toEqual([]);
});

test('control transitions respect reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/noida/2005/');
  const menu = page.locator('.menu-toggle');
  await expect(menu).toHaveCSS('transition-duration', '0.12s, 0.12s, 0.12s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(menu).toHaveCSS('transition-duration', '0s');
});

test('the narrow profile card has a 44px close button', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 810 });
  await page.goto('/noida/2005/');
  await page.locator('#list .person-link').first().click();
  const close = page.locator('#person-card [data-card-close]');
  await expect(close).toHaveCSS('width', '44px');
  await expect(close).toHaveCSS('height', '44px');
  await close.click();
  await expect(page.locator('#person-card')).toBeHidden();
});

test('the profile header keeps the identity together and changes photo size at 640px', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto('/noida/2005/persons/aakanksha-gagrani/');
  const head = page.locator('.person-head');
  const photo = head.locator('.identity-row .person-photo');
  await expect(head.locator(':scope > .kicker')).toBeVisible();
  await expect(head.locator('.identity-row h1')).toBeVisible();
  await expect(head.locator(':scope > .meta-block .branch')).toBeVisible();
  await expect(photo).toHaveCSS('width', '56px');
  await page.setViewportSize({ width: 641, height: 800 });
  await expect(photo).toHaveCSS('width', '76px');
});

// A dot separator that lands at the start or the end of a line reads as a bullet
// or a full stop. This walks every character of every paragraph carrying one and
// reports the lines where it is stranded.
async function strandedDots(page) {
  return page.evaluate(() => {
    const found = [];
    document.querySelectorAll('p').forEach((el) => {
      if (!el.textContent.includes('\u00b7')) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const chars = [];
      let node;
      while ((node = walker.nextNode())) {
        for (let i = 0; i < node.nodeValue.length; i++) {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getClientRects()[0];
          if (rect) chars.push({ ch: node.nodeValue[i], top: Math.round(rect.top) });
        }
      }
      const lines = [];
      chars.forEach((c) => {
        const line = lines.find((l) => Math.abs(l.top - c.top) <= 2);
        if (line) line.chars.push(c);
        else lines.push({ top: c.top, chars: [c] });
      });
      lines.forEach((line) => {
        const visible = line.chars.filter((c) => c.ch.trim());
        if (!visible.length) return;
        if (visible[0].ch === '\u00b7' || visible[visible.length - 1].ch === '\u00b7') {
          found.push(el.textContent.trim().slice(0, 60));
        }
      });
    });
    return found;
  });
}

test('the role and the company never share a line through a dot on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/noida/2005/');
  expect(await strandedDots(page), 'the batch page').toEqual([]);
  await page.goto('/noida/');
  expect(await strandedDots(page), 'the campus page').toEqual([]);
  const href = await page.goto('/noida/2005/').then(() => page.locator('.row-more').first().getAttribute('href'));
  await page.goto(href);
  const header = await page.locator('.person-head .detail').evaluateAll((els) =>
    els.slice(0, 2).map((el) => el.textContent.trim()));
  expect(header.join(' ')).not.toContain('\u00b7');
  expect(await strandedDots(page), 'the profile header').toEqual([]);
});

test('the map card gives the role and the company a line each', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/noida/2005/');
  const pin = page.locator('circle.pin').first();
  await pin.scrollIntoViewIfNeeded();
  await pin.click({ force: true });
  await page.locator('.map-card:not([hidden])').waitFor();
  const lines = await page.locator('.map-card:not([hidden]) .map-card-row').first().evaluate((row) =>
    Array.from(row.querySelectorAll('.map-card-line'), (line) => line.textContent.trim()));
  expect(lines.join(' ')).not.toContain('\u00b7');
  expect(await strandedDots(page), 'the map card').toEqual([]);
});

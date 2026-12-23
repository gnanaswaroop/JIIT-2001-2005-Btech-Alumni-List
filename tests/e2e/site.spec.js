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

// A browser behind India, so a date taken from the visitor's clock would fail.
test.describe('events', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('the Events menu link opens the calendar and a month can be browsed', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-31T20:00:00Z'));
    await page.goto('/');
    await page.locator('.menu-toggle').click();
    await page.getByRole('link', { name: 'Events', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Alumni events' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Past events' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'January 2027' })).toBeVisible();
    await expect(page.locator('.events-day[aria-current="date"]')).toHaveText('1');
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible();
    await page.getByRole('button', { name: 'Next month' }).click();
    await expect(page.getByRole('heading', { name: 'January 2027' })).toBeVisible();
  });

  // Nobody touches the tab here: only the midnight timer can move the event.
  test('a page left open in the foreground catches up when midnight passes', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-19T18:28:00Z') }); // 23:58 in India, on the event's day
    await page.goto('/events');
    const upcoming = page.locator('[data-events-list="upcoming"]');
    const past = page.locator('[data-events-list="past"]');
    await expect(upcoming.locator('li')).toHaveCount(1);
    await expect(past).toBeHidden();
    await expect(page.locator('.events-day[aria-current="date"]')).toHaveText('19');

    await page.clock.fastForward('03:00'); // 00:01 on 20 December in India

    await expect(past.locator('li')).toHaveCount(1);
    await expect(upcoming).toBeHidden();
    await expect(page.locator('[data-events-list="all"]')).toBeHidden();
    await expect(page.locator('.events-day[aria-current="date"]')).toHaveText('20');
  });

  test('a tab that comes back after midnight catches up too', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-19T18:28:00Z') });
    await page.goto('/events');
    const upcoming = page.locator('[data-events-list="upcoming"]');
    const past = page.locator('[data-events-list="past"]');
    await expect(upcoming.locator('li')).toHaveCount(1);

    // A background tab has its timers slowed, so the clock moves without them firing.
    await page.clock.setSystemTime(new Date('2026-12-20T04:00:00Z'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

    await expect(past.locator('li')).toHaveCount(1);
    await expect(upcoming).toBeHidden();
    await expect(page.locator('.events-day[aria-current="date"]')).toHaveText('20');
  });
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

test('an inline pin click filters the directory and opens no card', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/noida/2005/');
  const pin = page.locator('circle.pin').first();
  await pin.scrollIntoViewIfNeeded();
  await pin.click({ force: true });
  // Inline the click narrows the list and leaves the map card alone; the card
  // belongs to the full screen map, where there is no list behind it.
  await expect(page.locator('.map-card')).toBeHidden();
  const chip = (await page.locator('#place-chip-label').textContent()).trim();
  const people = chip.match(/(\d+) (?:person|people)$/);
  expect(people, chip).not.toBeNull();
  const shown = (await page.locator('#shown').textContent()).trim();
  expect(shown).not.toBe('227');
  expect(Number(shown.split(' of ')[0]), shown).toBe(Number(people[1]));
});

test('the map card gives the role and the company a line each', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/noida/2005/');
  await page.locator('[data-map-full]').click();
  const pin = page.locator('.map-pin').first();
  await pin.waitFor();
  await pin.click({ force: true });
  await page.locator('.map-card:not([hidden])').waitFor();
  const lines = await page.locator('.map-card:not([hidden]) .map-card-row').first().evaluate((row) =>
    Array.from(row.querySelectorAll('.map-card-line'), (line) => line.textContent.trim()));
  expect(lines.join(' ')).not.toContain('\u00b7');
  expect(await strandedDots(page), 'the map card').toEqual([]);
});

// The directory's edit panel and the correction mail. Both were reported from a
// window around 800px wide on a machine with no mail app, so the panel has to
// hold its own space in the list and the message has to be reachable without one.
const EDIT_ROW = '#list .row:has(.edit-open)';

for (const width of [1440, 800, 360]) {
  test(`the edit panel takes its own space and never covers the row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/noida/2005/');
    const row = page.locator(EDIT_ROW).first();
    await row.scrollIntoViewIfNeeded();
    const nextBefore = await row.evaluate((el) => {
      const next = el.nextElementSibling;
      return next && next.classList.contains('row') ? next.getBoundingClientRect().top + window.scrollY : null;
    });
    await row.locator('.edit-open').click();
    const form = row.locator('.edit-form');
    await expect(form).toBeVisible();
    const measured = await row.evaluate((el) => {
      const box = (node) => node.getBoundingClientRect();
      const formBox = box(el.querySelector('.edit-form'));
      const rowBox = box(el);
      const head = document.querySelector('.list-head');
      const others = [...el.querySelectorAll('.name, .branch, .row-career .detail, .row-place .detail, .row-links a, .row-avatar')]
        .filter((node) => node.offsetParent !== null)
        .map(box);
      const hits = others.filter((b) => b.width > 0 && !(formBox.bottom <= b.top + 1 || formBox.top >= b.bottom - 1 ||
        formBox.right <= b.left + 1 || formBox.left >= b.right - 1));
      return {
        rowWidth: rowBox.width,
        formWidth: formBox.width,
        formTop: formBox.top,
        rowTop: rowBox.top,
        rowBottom: rowBox.bottom,
        formBottom: formBox.bottom,
        hits: hits.length,
        overHead: head ? formBox.top < box(head).bottom - 1 : false,
      };
    });
    expect(measured.formWidth, 'the panel spans the row').toBeGreaterThan(measured.rowWidth * 0.85);
    expect(measured.hits, 'the fields drawn over the row').toBe(0);
    expect(measured.overHead, 'the panel drawn over the column headings').toBe(false);
    expect(measured.formTop, 'the panel starts below the row line').toBeGreaterThan(measured.rowTop);
    expect(measured.rowBottom, 'the row grows to hold the panel').toBeGreaterThanOrEqual(measured.formBottom - 1);
    if (nextBefore !== null) {
      const nextAfter = await row.evaluate((el) => el.nextElementSibling.getBoundingClientRect().top + window.scrollY);
      expect(nextAfter, 'the list moves down for the panel').toBeGreaterThan(nextBefore);
    }
    // The fields are usable, not just painted.
    const role = form.locator('[data-key="Role"]');
    await role.fill('Panel check');
    await expect(role).toHaveValue('Panel check');
  });
}

test('Fix this offers the message to copy when no mail app answers', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/noida/2005/');
  const row = page.locator('#list .row:visible').first();
  await row.scrollIntoViewIfNeeded();
  const spot = row.locator('.row-career .detail, .row-place .detail').first();
  if (await spot.isVisible().catch(() => false)) await spot.click();
  else await row.locator('.branch, .branch-short').first().click();
  const card = page.locator('#person-card:not([hidden])');
  await expect(card).toBeVisible();
  const fix = card.locator('[data-fix-info]').first();
  await expect(fix).toBeVisible();
  const href = await fix.getAttribute('href');
  const address = href.match(/^mailto:([^?]+)/)[1];
  const name = (await fix.getAttribute('data-fix-name')).trim();
  // Nothing takes a mailto: in this browser, so the page has to show the message.
  await fix.click();
  const fallback = card.locator('.fix-fallback');
  await expect(fallback).toBeVisible({ timeout: 8000 });
  await expect(fallback).toContainText(address);
  const composed = await fallback.locator('.fix-fallback-text').inputValue();
  expect(composed).toContain('Row: ' + name);
  expect(composed).toContain('Should say:');
  expect(composed).toContain(address);
  await expect(fallback.locator('.fix-copy')).toBeVisible();
});

test('the copy fallback can be asked for without waiting on the detection', async ({ page }) => {
  await page.goto('/noida/2005/');
  const href = await page.locator('.row-more').first().getAttribute('href');
  await page.goto(href);
  const fix = page.locator('[data-fix-info]').first();
  const address = (await fix.getAttribute('href')).match(/^mailto:([^?]+)/)[1];
  // The control is only there once the correction link has been used.
  await fix.click();
  await expect(page.locator('.fix-help').first()).toBeVisible();
  await page.locator('.fix-help').first().click();
  const fallback = page.locator('.fix-fallback').first();
  await expect(fallback).toBeVisible();
  await expect(fallback.locator('.fix-fallback-address')).toHaveText(address);
  expect(await fallback.locator('.fix-fallback-text').inputValue()).toContain('Should say:');
});

test('nothing about a failed mail app shows before anyone asks to correct', async ({ page }) => {
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const href = await page.goto('/noida/2005/').then(() => page.locator('.row-more').first().getAttribute('href'));
    await page.goto(href);
    // On a profile nobody has clicked: no line, no control, no block.
    await expect(page.locator('.fix-help')).toBeHidden();
    await expect(page.locator('.fix-fallback')).toHaveCount(0);
    await expect(page.getByText("Didn't open your mail app?")).toBeHidden();
    // The review page builds its form on demand, so it must be quiet too.
    await page.goto('/noida/2005/review/');
    await expect(page.locator('.fix-help')).toBeHidden();
    await expect(page.getByText("Didn't open your mail app?")).toBeHidden();
  }
});

test('Open email in the row form falls back to a copy field', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/noida/2005/');
  const row = page.locator(EDIT_ROW).first();
  await row.scrollIntoViewIfNeeded();
  await row.locator('.edit-open').click();
  const form = row.locator('.edit-form');
  await expect(form).toBeVisible();
  await form.locator('[data-key="Role"]').fill('Fallback check');
  await form.getByRole('button', { name: 'Open email' }).click();
  const fallback = form.locator('.fix-fallback');
  await expect(fallback).toBeVisible({ timeout: 8000 });
  const text = await fallback.locator('.fix-fallback-text').inputValue();
  expect(text).toContain('Role: Fallback check');
  const to = text.split('\n')[0];
  expect(to).toMatch(/^To: \S+@\S+\.\S+$/);
  await expect(fallback).toContainText(to.slice(4));
});

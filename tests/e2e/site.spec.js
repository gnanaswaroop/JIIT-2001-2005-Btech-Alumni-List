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

// The directory's Edit control is a link now: the correction is made on the
// person's own page, with the fields already open.
test('Edit on a row opens that person page with the fields ready', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/noida/2005/');
  const row = page.locator('#list .row:has(.edit-open)').first();
  await row.scrollIntoViewIfNeeded();
  const name = (await row.locator('.name').innerText()).split('\n')[0].trim();
  // Nothing is edited inside the list any more.
  await expect(page.locator('#list .edit-form')).toHaveCount(0);
  await row.locator('.edit-open').click();
  await expect(page).toHaveURL(/\?edit=1$/);
  await expect(page.locator('#person-edit .edit-form')).toBeVisible();
  await expect(page.locator('h1')).toContainText(name.split(' ')[0]);
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-key'));
  expect(focused, 'the profile field comes first and has the focus').toBe('Profile');
});

for (const width of [1440, 360]) {
  test(`the person page edit fields overlap nothing at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/noida/2005/');
    const href = await page.locator('#list .row:has(.edit-open)').first().locator('.edit-open').getAttribute('href');
    await page.goto(href);
    const form = page.locator('#person-edit .edit-form');
    await expect(form).toBeVisible();
    const m = await form.evaluate((el) => {
      const box = (n) => n.getBoundingClientRect();
      const f = box(el);
      const others = [...document.querySelectorAll('.person-head, .person-actions, .career, h1, .crumbs')]
        .filter((n) => n.offsetParent !== null).map(box);
      const hits = others.filter((b) => b.width > 0 && !(f.bottom <= b.top + 1 || f.top >= b.bottom - 1 ||
        f.right <= b.left + 1 || f.left >= b.right - 1));
      return { hits: hits.length, left: Math.round(f.left), width: Math.round(f.width),
               pageLeft: Math.round(box(document.querySelector('article.person')).left) };
    });
    expect(m.hits, 'the fields overlap the page').toBe(0);
    expect(m.left, 'the fields sit inside the page gutters').toBeGreaterThanOrEqual(m.pageLeft);
    const role = form.locator('[data-key="Role"]');
    await role.fill('Edit check');
    await expect(role).toHaveValue('Edit check');
  });
}

test('Open email on a person page falls back to a copy field', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/noida/2005/');
  const href = await page.locator('#list .row:has(.edit-open)').first().locator('.edit-open').getAttribute('href');
  await page.goto(href);
  const form = page.locator('#person-edit .edit-form');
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

test('a long correction is shown to copy, and a bad profile never is', async ({ page }) => {
  await page.goto('/noida/2005/');
  await page.goto((await page.locator('#list .row-edit a.edit-open').first().getAttribute('href')));
  const form = page.locator('#person-edit form');
  await form.locator('[data-key="Note"]').fill('é'.repeat(500));
  await form.getByRole('button', { name: 'Open email' }).click();
  await expect(form.locator('.fix-fallback')).toBeVisible();
  await expect(form.locator('.edit-status')).toContainText('too long');
  await form.locator('[data-key="Profile"]').fill('my profile');
  await form.locator('.fix-help').click();
  await expect(form.locator('.fix-fallback')).toHaveCount(0);
  await expect(form.locator('.edit-status')).toContainText('linkedin.com/in');
});

test('a malformed LinkedIn address is refused on the person page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/noida/2005/');
  const href = await page.locator('#list .row:has(.edit-open)').first().locator('.edit-open').getAttribute('href');
  await page.goto(href);
  const form = page.locator('#person-edit .edit-form');
  await expect(form).toBeVisible();
  // A percent sign that is not an escape is not an address.
  await form.locator('[data-key="Profile"]').fill('linkedin.com/in/50%off');
  await form.getByRole('button', { name: 'Open email' }).click();
  await expect(form.locator('.edit-status')).toContainText('linkedin.com/in address');
  await expect(form.locator('.fix-fallback')).toHaveCount(0);
});

test('leaving a half-typed correction on a person page asks first', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/noida/2005/');
  const href = await page.locator('#list .row:has(.edit-open)').first().locator('.edit-open').getAttribute('href');
  await page.goto(href);
  const form = page.locator('#person-edit .edit-form');
  await expect(form).toBeVisible();
  await form.locator('[data-key="Role"]').fill('Unsaved check');
  let asked = false;
  page.on('dialog', async (dialog) => { asked = true; await dialog.dismiss(); });
  await page.goto('/noida/2005/').catch(() => {});
  expect(asked, 'the browser was asked before leaving').toBe(true);
});

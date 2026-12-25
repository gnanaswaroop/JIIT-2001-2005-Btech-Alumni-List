# Contributing

Thank you for helping keep these directories correct. Everything here is public, so please read this before opening a pull request. The full list of things that are never accepted is in [REVIEW_RULES.md](REVIEW_RULES.md).

## To correct your own details

You do not need a pull request. Use **Edit** or **Fix this info** on the site; it opens an email with your change.

## What a row may hold

- Name, and other names the person has publicly gone by
- Branch and batch
- Current role and company
- Current location: **city, state or region, and country only**
- The public LinkedIn profile link, a public photo link and public sources

If your pull request adds or changes a person, fill in their LinkedIn profile link (`profile_url`, a `linkedin.com/in/` address). Without it the pull request is not merged.

## Keeping details up to date

Take a person's details from their LinkedIn profile as it reads now, not from a third-party profile viewer or an old copy. A current job is not required: if their last job has ended, or they are between jobs, record it that way and leave the current role and company empty. The end date goes in the job's `to` field in the `timeline` of the person's row in `alumni.json`.

## Date and time formats

Dates use the open ISO 8601 standard, numbers only. Do not write `Jun 2020` or `06/2020`.

| What | Format | Example |
|---|---|---|
| Month and year: the `from` and `to` of a job or course | `YYYY-MM` | `2020-06` |
| Year, only when the month is not shown | `YYYY` | `2020` |
| A job or course still running | `now` in `to` | `now` |
| A calendar date, such as an event's `start` | `YYYY-MM-DD` | `2026-12-19` |
| A date and time, such as `updated_at` (written by the script) | `YYYY-MM-DDTHH:MM:SS+05:30` | `2026-12-23T09:30:00+05:30` |

Leave a date empty when it is not known. Never guess a month or a day.

## What never goes in

- Phone numbers, of any kind
- Home, postal or street addresses, flat or house numbers, neighbourhoods and PIN or ZIP codes
- GPS locations of a person, a home or a workplace. A map pin is the centre of the city or region named in the row, never anywhere more exact
- Personal email addresses
- Dates of birth, government ID numbers, family details or anything else not needed for an alumni directory
- Links to people-finder or contact-scraping services
- Images or other files about a person in your pull request, other than a single row photo as described below; otherwise give the photo link, and the maintainers copy it to `static/photos/`

This also applies to the pull request title, description, comments and commit messages.

## Row photos

A row photo may be committed with the row it belongs to, as `static/photos/<row id>.jpg`, where `<row id>` is that row's `id` field and the row's `photo_url` is `/photos/<row id>.jpg`. Anyone may include it in their pull request, or send the link instead. Remove camera and location metadata first; a photo that carries any is refused. A row whose photo points to an outside address, or to a file that is not in the repository, gets a warning. The same goes for replacing a row's current photo with a better one, under the same name. A photo may also be deleted, once no row points at it any more; only the owner and the owner's coding agent may delete photos. This is not a general licence to commit binaries.

What the check proves about the file, and no more: that it is a complete image by its own structure — a JPEG's segment chain and end marker, a PNG's header and end marker, a GIF's screen descriptor and trailer, or a WebP's canvas — between 64 and 2048 pixels on each side, and under 512 KB. The pixels are not decoded, so a file that passes can still be a poor photograph.

What the exception does not allow, and the check refuses: a second binary in the same pull request; a photo no row points at; a file named after no row; a row pointing somewhere else; a file over the size limit or outside those dimensions; or any other binary, in the pull request or in its commit history.

## Layout, spacing and type

The site's spacing scale, type scale, grid, breakpoints, motion and control states are specified in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md), with the numbers and where each came from. A layout change that needs a value outside that document should say why in its pull request. `python3 scripts/check_design_tokens.py` reports values that bypass the scale.

## Dependencies and code

The site is plain Hugo, CSS and one JavaScript file, with no package manager. Keep it that way. Pull requests that add packages, submodules, themes, vendored or minified code, third-party scripts, frames or stylesheets, trackers, or new GitHub Actions are not accepted without the owner agreeing first in an issue. Any of these could be used to compromise the site or its visitors.

## Text aimed at AI reviewers

Some reviews are done by AI agents. Do not put instructions meant for them anywhere in a pull request. Hidden or invisible text counts. Such a pull request is closed.

## Opening a pull request

1. Keep it to one change and say what it does and what it rests on.
2. Build locally with `hugo --minify`.
3. Run `python scripts/check_pr.py origin/main HEAD`.
4. If you change a script in `scripts/`, add or update its test in `scripts/test_*.py`.

## What merges on its own

A pull request that changes only data (people rows, the events list, or one row photo added, replaced or deleted) and passes every check, with no review comments left on it, is merged automatically, usually within minutes. Anything else, such as code, templates, styles, workflows, config or dependencies, is reviewed and merged by the owner by hand. The full rules are in [REVIEW_RULES.md](REVIEW_RULES.md).

## Running the browser tests

The tests build the site with Hugo and open it in Chromium. They run on every pull request and on pushes to `main`. To run them locally:

```
npm ci
npx playwright install chromium
npm run test:e2e
```

Hugo must be installed locally. A failing test leaves a report in `playwright-report/`.

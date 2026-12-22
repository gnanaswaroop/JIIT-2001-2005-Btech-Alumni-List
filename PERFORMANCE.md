# Load time and caching

What this repository controls, what it does not, and the numbers behind both.
Written after the December 2026 pass over the site's load time.

## What the page loads now

| File | Address | Cached for |
| --- | --- | --- |
| `main.min.<hash>.css` | content-hashed by Hugo | whatever the host says (see below) |
| `app.min.<hash>.js` | content-hashed by Hugo | whatever the host says |
| `fonts/*.woff2?v=<hash>` | hashed from the file's own bytes | whatever the host says |
| `map/land-<scheme>.<hash>.svg` | content-hashed by Hugo | whatever the host says |
| every page | the page's own address | whatever the host says |

Content-hashed means the address changes whenever the file does, so a copy of it
can be kept for a year without any risk of going stale. The fonts are the one
exception to how that is done: they live in `static/`, which Hugo publishes as it
finds it and does not fingerprint, so `layouts/partials/asset-urls.html` puts a
hash of the file's own bytes in the address instead. A font keeps its name and
still gets a new address when it changes. That is the whole reason
these files can have a long cache and the pages cannot.

## What the repository cannot do

The site is built by Hugo and published by GitHub Pages. Pages sends its own
`Cache-Control` on every response and gives no way to set or override one from
the repository. There is no file here that changes a response header on GitHub
Pages, and adding one would be a promise this setup cannot keep.

`static/_headers` is in the repository for the day the site is served by
Cloudflare Pages, which does read it. On GitHub Pages it is inert: it is
published as a text file and nothing reads it. The file says so at the top.

## Browser cache: 1 year on the hashed files

Measured before this change, every one of these came back with
`cache-control: max-age=14400` (four hours), which is Cloudflare's Browser Cache
TTL setting, not anything Pages chose. Four hours on a file whose address never
changes for a year is what produced the `EXPIRED` and `REVALIDATED` hits in the
measurements.

To give them a year, one of these, in this order of preference:

1. **Cloudflare Pages.** Serve the site from Cloudflare Pages and `_headers`
   applies as written.
2. **Cloudflare in front of GitHub Pages.** In the dashboard, a Cache Rule whose
   expression matches the hashed paths, with Edge TTL and Browser TTL both set
   to a year, and the origin cache-control ignored:

   ```
   (starts_with(http.request.uri.path, "/css/")) or
   (starts_with(http.request.uri.path, "/js/")) or
   (starts_with(http.request.uri.path, "/fonts/")) or
   (starts_with(http.request.uri.path, "/map/"))
   ```

   with Browser TTL "Override origin", one year, and Edge TTL one month.

Nothing in the repository can do this step. It is a setting on the account that
serves the site.

## Edge caching for the HTML, and the purge that has to come with it

The measurements show `cf-cache-status: DYNAMIC` on every page: Cloudflare asks
GitHub Pages for the page on every request, which is where the 300 to 780 ms
TTFB comes from.

Caching HTML at the edge is safe only with a purge on deploy, because the page
address does not change when its content does. Without the purge, readers see a
page up to one TTL old.

The purge needs a Cloudflare API token and the zone id, kept as repository
secrets. That is account access, not a code change, so it is described here
rather than added: the workflows under `.github/workflows/` are changed by the
repository owner alone, which `REVIEW_RULES.md` says and `scripts/check_pr.py`
enforces.

Once the token is in place as `CLOUDFLARE_API_TOKEN` and the zone as
`CLOUDFLARE_ZONE_ID`, a step at the end of the deploy job does it:

```yaml
      - name: Purge the Cloudflare cache
        env:
          CF_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CF_ZONE: ${{ secrets.CLOUDFLARE_ZONE_ID }}
        run: |
          curl -fsS -X POST "https://api.cloudflare.com/client/v4/zones/${CF_ZONE}/purge_cache" \
            -H "Authorization: Bearer ${CF_TOKEN}" \
            -H "Content-Type: application/json" \
            --data '{"purge_everything":true}'
```

The matching Cache Rule for the pages is a "Cache Everything" rule on the HTML
with an Edge TTL of an hour, so a purge is the only thing that makes a deploy
wait, and a visitor never waits on GitHub Pages.

A cheaper first step, needing no token: an Edge TTL of a few minutes on the HTML
with `stale-while-revalidate`. Pages then stay up to a few minutes old after a
deploy, and the TTFB drops to the edge's. An old page also points at the old
hashed CSS, JS and map files, which a new deploy no longer publishes, so it can
render unstyled until it expires. Prefer this only together with a purge.

## The map

The land outlines were 118 KB of every page's HTML, one copy of the same 288
paths per page. They are now one file per colour scheme under `/map/`, content
hashed, drawn behind the pins by the stylesheet. The pins stay in the page, so
the clustering, the zoom and the pin card work exactly as before, with and
without JavaScript.

## What is deliberately not done

`content-visibility: auto` on the list rows was measured and rejected. It saved
about 35 ms of layout, and it broke the rows: `contain: layout` on a row takes it
out of the container query that sets its columns, and the rows grew from 80 px to
555 px, taking the page from 3,200 px to 62,000 px tall. The A-Z jump also landed
16,000 px past its target. The measurements are in the pull request that added
this file.

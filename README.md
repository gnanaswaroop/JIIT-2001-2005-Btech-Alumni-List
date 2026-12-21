# JIIT alumni directories

A Hugo site that lists public LinkedIn profiles of people who record a B.Tech at Jaypee Institute of Information Technology, Noida. The people are grouped by batch. Each batch lives in its own folder under `data/batches/`, and everything on the page is generated from those files. The first batch is 2001-2005.

## The one line to edit

In `hugo.toml`:

```toml
baseURL = "https://jiitalumni.com/"
```

This is the address the site is served at. Change it only if the domain changes. A wrong `baseURL` is the usual reason a Pages site loads with no styling: the stylesheet and the map resolve against it.

The GitHub Actions workflow overrides it with the address Pages reports, so a deploy is correct either way; the value above is what local builds use.

## Run it locally

```bash
hugo server            # preview at http://localhost:1313/
hugo --minify          # build the site into public/
```

Hugo 0.140 or newer, extended edition. Nothing else is needed: no Node, no package manager.

## Push this folder to the repository

From inside this folder:

```bash
git init -b main && git add . && git commit -m "JIIT alumni directories"
git remote add origin https://github.com/gnanaswaroop/JIIT-2001-2005-Btech-Alumni-List.git
git push -u origin main
```

Then, once, in the repository: Settings, Pages, Source, **GitHub Actions**. After that every push to `main` builds and deploys through `.github/workflows/hugo.yml`.

`public/` is generated and git-ignored; never commit it.

## Layout

```
hugo.toml                          site config, including baseURL
data/batches/<batch>/alumni.json   the people in a batch - the file to edit to change that batch's list
data/batches/<batch>/careers.json  career timelines for the people in the batch
data/batches/<batch>/meta.json     the batch's title, intro, "how this was collected" text
data/shared/world.json             world land outlines for the map (Natural Earth 1:110m, public domain)
data/shared/metro.json             maps place names to a metro area for the map
exports/<batch>/alumni.csv         the same people as a spreadsheet export (outside data/, which Hugo reads as data)
content/_content.gotmpl            builds a page for each batch and each person in it
layouts/index.html                 the home page: the list of batches
layouts/_default/batch.html        one batch: header, map, controls, list
layouts/_default/person.html       one person's page
layouts/partials/map.html          the map
layouts/partials/controls.html     search, branch chips, A-Z strip
layouts/partials/row.html          one person in the list
static/preview/<batch>/            one preview image per person, per batch
assets/css/main.css                styles
assets/js/app.js                   search, branch filter, A-Z jump
.github/workflows/hugo.yml         build and deploy to GitHub Pages
DATA-NOTES.md                      what every field means, and how to add a person or a batch
```

## Adding a batch

1. Create `data/batches/<batch>/` with `alumni.json`, `careers.json` and `meta.json`, copying the shape of `data/batches/2001-2005/`. Use the batch years as the folder name, for example `2006-2010`.
2. Add the batch's preview images under `static/preview/<batch>/`, one per person, named by the person's slug.
3. Optionally export the batch to `exports/<batch>/alumni.csv`.

The home page, the batch page and every person page are built from the folders, so there is nothing else to register. Batches are listed in folder-name order.

## What the page does

- Search matches name, role, company, location and branch together.
- The branch chips are built from the branches actually present in the batch, plus one chip for people with no branch recorded, so filtering never hides them silently.
- The A-Z strip jumps to the first matching name that is currently visible.
- A filtered view is shareable: `?branch=Information%20Technology` and `?q=noida` set the filter on load.
- The map is drawn from bundled outlines, so it needs no network.

## About the data

The list comes from public profiles, not a class roster, so it is incomplete by construction: people whose profile hides its education, or whose profile search engines do not index, are not here. Names, roles, companies and locations are as each source shows them. Photo URLs point at LinkedIn's own image hosts and may expire or stop loading off-site; no images are stored in this repository, apart from the preview images under `static/preview/`.

No licence has been chosen for this repository. That is the owner's decision, and nothing here grants one.

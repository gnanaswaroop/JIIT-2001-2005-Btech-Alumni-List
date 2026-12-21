# JIIT alumni directories

A Hugo site that lists public LinkedIn profiles of alumni of Jaypee Institute of Information Technology, Noida. People are grouped by **batch**, which is the graduation year (the first batch is 2005). Inside a batch, people are grouped by **course** (the first course is B.Tech; M.Tech, MBA, BBA and others can be added the same way). Everything on the page is generated from the files under `data/campuses/`.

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
git remote add origin https://github.com/gnanaswaroop/JIIT-Alumni.git
git push -u origin main
```

Then, once, in the repository: Settings, Pages, Source, **GitHub Actions**. After that every push to `main` builds and deploys through `.github/workflows/hugo.yml`.

`public/` is generated and git-ignored; never commit it.

## Layout

```
hugo.toml                          site config, including baseURL
data/campuses/<campus>/<year>/meta.json              the batch's title, intro, "how this was collected" text
data/campuses/<campus>/<year>/<course>/course.json   the course's label, e.g. "B.Tech"
data/campuses/<campus>/<year>/<course>/alumni.json   the people in that course - the file to edit to change their list
data/campuses/<campus>/<year>/<course>/careers.json  career timelines for those people
data/shared/world.json                     world land outlines for the map (Natural Earth 1:110m, public domain)
data/shared/metro.json                     maps place names to a metro area for the map
content/_content.gotmpl                    builds a page for each batch and each person in every course of it
layouts/index.html                 the home page: the list of batches
layouts/_default/batch.html        one batch: header, map, controls, list
layouts/_default/person.html       one person's page
layouts/partials/map.html          the map
layouts/partials/controls.html     search, branch chips, A-Z strip
layouts/partials/row.html          one person in the list
static/preview/<campus>/<year>/             one preview image per person, per batch
assets/css/main.css                styles
assets/js/app.js                   search, branch filter, A-Z jump
.github/workflows/hugo.yml         build and deploy to GitHub Pages
DATA-NOTES.md                      what every field means, and how to add a person or a batch
```

## Adding a batch

1. A new graduation year: create `data/campuses/<campus>/<year>/meta.json`, copying `data/campuses/noida/2005/meta.json`.
2. A new course in a year: create `data/campuses/<campus>/<year>/<course>/` with `course.json` (the label), `alumni.json` and `careers.json`. Use a short folder name such as `btech`, `mtech`, `mba` or `bba`.
3. Preview images under `static/preview/<campus>/<year>/`, one per person and named by the person's slug, are added by the owner. Contributors do not add them.

The home page, the batch page and every person page are built from the folders, so there is nothing else to register. Years are listed in folder-name order.

## What the page does

- Search matches name, role, company, location and branch together.
- The branch chips are built from the branches actually present in the batch, plus one chip for people with no branch recorded, so filtering never hides them silently.
- The A-Z strip jumps to the first matching name that is currently visible.
- A filtered view is shareable: `?branch=Information%20Technology` and `?q=noida` set the filter on load.
- The map is drawn from bundled outlines, so it needs no network.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request: no phone numbers, addresses, GPS locations or new dependencies. Reviewers follow [REVIEW_RULES.md](REVIEW_RULES.md).

## About the data

The list comes from public profiles, not a class roster, so it is incomplete by construction: people whose profile hides its education, or whose profile search engines do not index, are not here. Names, roles, companies and locations are as each source shows them. Photo URLs point at LinkedIn's own image hosts and may expire or stop loading off-site; no images are stored in this repository, apart from the preview images under `static/preview/`.

No licence has been chosen for this repository. That is the owner's decision, and nothing here grants one.

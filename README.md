# JIIT 2001-2005 alumni profiles

A Hugo site that lists public LinkedIn profiles of people who record a B.Tech at Jaypee Institute of Information Technology, Noida, from 2001 to 2005. The people live in one file, `data/alumni.json`. Everything on the page is generated from it.

## The one line to edit

In `hugo.toml`:

```toml
baseURL = "https://gnanaswaroop.github.io/JIIT-2001-2005-Btech-Alumni-List/"
```

It is already set for this repository. Change it only if the site moves. A wrong `baseURL` is the usual reason a Pages site loads with no styling: the stylesheet and the map resolve against it.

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
git init -b main && git add . && git commit -m "JIIT 2001-2005 alumni list"
git remote add origin https://github.com/gnanaswaroop/JIIT-2001-2005-Btech-Alumni-List.git
git push -u origin main
```

Then, once, in the repository: Settings, Pages, Source, **GitHub Actions**. After that every push to `main` builds and deploys through `.github/workflows/hugo.yml`.

`public/` is generated and git-ignored; never commit it.

## Layout

```
hugo.toml                     site config, including baseURL
data/alumni.json              the people - the only file to edit to change the list
alumni.csv                    the same data as a spreadsheet export (kept out of data/, which Hugo reads as data)
data/meta.json                titles, the intro, the "how this was collected" text
data/world.json               world land outlines for the map (Natural Earth 1:110m, public domain)
layouts/index.html            the page: header, map, controls, list
layouts/partials/map.html     the map
layouts/partials/controls.html search, branch chips, A-Z strip
layouts/partials/row.html     one person
assets/css/main.css           styles
assets/js/app.js              search, branch filter, A-Z jump
.github/workflows/hugo.yml    build and deploy to GitHub Pages
DATA-NOTES.md                 what every field means
```

## What the page does

- Search matches name, role, company, location and branch together.
- The branch chips are built from the branches actually present in the data, plus one chip for people with no branch recorded, so filtering never hides them silently.
- The A-Z strip jumps to the first matching name that is currently visible.
- A filtered view is shareable: `?branch=Information%20Technology` and `?q=noida` set the filter on load.
- The map is drawn from bundled outlines, so it needs no network.

## About the data

The list comes from public profiles, not a class roster, so it is incomplete by construction: people whose profile hides its education, or whose profile search engines do not index, are not here. Names, roles, companies and locations are as each source shows them. Photo URLs point at LinkedIn's own image hosts and may expire or stop loading off-site; no images are stored in this repository.

No licence has been chosen for this repository. That is the owner's decision, and nothing here grants one.

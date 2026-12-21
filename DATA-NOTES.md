# Data notes

Each course in a batch has its own `data/batches/<year>/<course>/alumni.json`, an array of objects, one per person. A batch is the graduation year; the course (for example `btech`, with its label in `course.json`) sits under it. `exports/<year>/<course>/alumni.csv` is the same data as a spreadsheet export; it sits outside `data/` because Hugo reads every file in that folder as site data. A batch's page is generated from its own `alumni.json`, and editing that file is the only way to change the list for that batch.

## Fields

| Field | Meaning |
| --- | --- |
| `name` | The name as the source shows it. |
| `name_inferred` | `true` when the profile shows only a first name and a surname initial, and the surname was completed from another public record. The row is badged "surname inferred". |
| `name_note` | Why the person is on the list when it needs saying: the campus tag, the UPTU affiliation, the duplicate profile. Shown under the row. |
| `role` | Current role, as the profile states it. Empty or "Not shown on profile" when the profile does not say. |
| `company` | Current company. "Not stated on the profile" when the profile does not say. |
| `location` | The location line the profile states. |
| `branch` | The branch as read from the profile, in the profile's own wording. Empty when the profile does not show it. |
| `branch_group` | The canonical branch the filter uses: Computer Science, Electronics and Communication, Electrical and Electronics, Information Technology. Empty when no branch is recorded. |
| `branch_manual` | A branch you added by hand, for people whose profile hides it. Leave empty otherwise. When set, it is used in place of `branch_group`. |
| `branch_source` | `profile` when the branch came from the profile, `manual` when it came from `branch_manual`. A hand-added tag is badged "tagged by hand" on the row so it is never mistaken for something a source said. |
| `profile_url` | The public LinkedIn profile. Empty for the two people known only from JIIT's own pages. |
| `photo_url` | A link to the person's public photo, or their profile URL when no image link was recoverable. No image files live in this repository. |
| `photo_source` | `licdn` when `photo_url` is an image on LinkedIn's hosts, `profile-link` when it falls back to the profile URL. |
| photo rule | A photo ships only when the image belongs to the profile the row links to: compare the image asset id in `photo_url` with the image LinkedIn returns for that exact `profile_url`. A namesake with a similar profile URL is the failure mode that put a stranger's face on a row once; when the asset cannot be checked, leave `photo_source` at `profile-link` and show initials. |
| `lat`, `lng` | The pin position: the city the profile states, or the centre of a country, state or metro area. |
| `region_pin` | `true` when the pin marks an area rather than a city; the pin is drawn hollow. |
| `no_profile` | `true` for people with no LinkedIn profile on record. |
| `caveat` | The row's own confidence note: an unconfirmed source, a year taken from a mirror listing, a duplicate profile. Shown under the row and never removed just because time passed. |
| `sources` | Links backing a row that does not rest on a profile alone. |

## Adding a person

Append an object to `data/batches/<year>/<course>/alumni.json` with the fields above. Minimum: `name`, `location`, `lat`, `lng`, and either `profile_url` or a `caveat` explaining the source. Set `branch_source` to `profile` only if the profile itself shows the branch.

## Confidence markers, at a glance

- **surname inferred**: the profile shows a first name and initial; the surname comes from another record, cited in `name_note`.
- **tagged by hand**: the branch was added in this file, not read from a profile.
- **branch not recorded**: the profile does not display a branch. The row says so quietly and the filter keeps these people reachable under "Not recorded".
- **caveat text**: everything the row cannot prove, stated in the row's own words.

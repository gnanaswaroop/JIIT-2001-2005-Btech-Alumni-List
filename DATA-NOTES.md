# Data notes

Each course in a batch has its own `data/campuses/<campus>/<year>/<course>/alumni.json`, an array of objects, one per person. A batch is the graduation year; the course (for example `btech`, with its label in `course.json`) sits under it. A batch's page is generated from its own `alumni.json`, and editing that file is the only way to change the list for that batch.

## Fields

| Field | Meaning |
| --- | --- |
| `name` | The name as the source shows it. |
| `name_inferred` | `true` when the profile shows only a first name and a surname initial, and the surname was completed from another public record. The row is marked as inferred; `name_note` records where the surname came from. |
| `name_note` | Why the person is on the list when it needs saying: the campus tag, the UPTU affiliation, the duplicate profile. Shown on the profile only for an inferred surname. |
| `also_known_as` | Other names the person has gone by, shown in brackets after the current name. |
| `updated_at`, `status`, `status_label` | Written by `python scripts/stamp_updated.py` from the git history. Commit a data change first, then run it and commit the result. |
| `role` | Current role, as the profile states it. Empty or "Not shown on profile" when the profile does not say. |
| `company` | Current company. "Not stated on the profile" when the profile does not say. |
| `location` | The location line the profile states. |
| `branch` | The branch as read from the profile, in the profile's own wording. Empty when the profile does not show it. |
| `branch_group` | The canonical branch the filter uses: Computer Science, Electronics and Electrical, Information Technology. These are the keys in `data/shared/branches.json`, and a value that is not one of them is slugged from its own name. Empty when no branch is recorded. |
| `branch_manual` | A branch you added by hand, for people whose profile hides it. Leave empty otherwise. When set, it is used in place of `branch_group`. |
| `branch_source` | `profile` when the branch came from the profile or a public copy of one, `institution` when it came from JIIT's own placement record, `manual` when it came from `branch_manual`, `owner` when the owner checked the link. A hand-added tag is recorded as `manual` so it is never mistaken for something a source said. |
| `profile_url` | The public LinkedIn profile. Empty for the two people known only from JIIT's own pages. |
| `id` | A random ten-character id for the person, used to name their files. It is not derived from a name, a roll number or a profile, and it never changes. For a new row, make one with `python -c "import secrets,string; print(''.join(secrets.choice(string.ascii_lowercase+string.digits) for _ in range(10)))"` and check no other row has it. |
| `photo_url` | The person's photo, served from this site as `/photos/<id>.jpg`, with metadata removed. Empty, or their profile URL, when there is none. |
| `photo_source` | Where the photo came from. `licdn` when the image is the one on the person's LinkedIn profile, which is every photo the site shows. |
| removing a photo | On request, delete the file in `static/photos/` and empty `photo_url`. The file stays in the repository's history unless that is rewritten. |
| pronouns | Never assume gender. A row, a note, a caveat or a source label refers to the person by their name, or as they and their. No he, she, his, her or him unless that person has said which they use, and the same holds for anything written about them in a commit, a pull request or an email. |
| photo rule | A photo ships only when the image belongs to the profile the row links to: before copying it, compare the image asset id in LinkedIn's link with the image LinkedIn returns for that exact `profile_url`, and give the asset id in the pull request. A namesake with a similar profile URL is the failure mode that put a stranger's face on a row once; when the asset cannot be checked, leave `photo_source` at `profile-link` and show initials. |
| source rule | LinkedIn is the primary source wherever it is available. A copy fills only what the profile itself does not show. |
| `last_source` | Written by `scripts/stamp_updated.py`, not by hand: the label of the source that the commit making the row's most recent change added, and empty when that change added none. The footer names it, so a row never says "last updated from" a source that did not update it. When it is empty the footer falls back to the profile, then to the first source. |
| `timeline`, `current` | The person's jobs and study, and the job running now. Each row carries its own; there is no separate career file. |
| `career_status` | How the history was established: `confirmed` when read from the person's own profile, otherwise `record` or `unresolved`. The Stats page counts it, and it is not the same as the row's Verified status. |
| status rule | A row is Verified when it has a branch, a LinkedIn profile URL and up to date details from it: a current role, or a job history whose last job has ended. A current job is not required. A link on its own is not enough. Otherwise a row with a current role is Unverified and a row without one is Out of date. The site shows two states only: Verified, and Not verified, which covers the other two. |
| profile source | When a person has a LinkedIn profile, it is the source to use. Third-party profile viewer sites are not used. |
| `lat`, `lng` | The pin position: the city the profile states, or the centre of a country, state or metro area. |
| `region_pin` | `true` when the pin marks an area rather than a city; the pin is drawn hollow. |
| `no_profile` | `true` for people with no LinkedIn profile on record. |
| `caveat` | The row's own confidence note: an unconfirmed source, a year taken from a mirror listing, a duplicate profile. Kept in the data only: no template reads it, so it is not shown on the person page, the row or the review form, and the Data notes link goes to this file on GitHub rather than to a page on the site. |
| `out_of_date_note` | Shown on the row and under the headline when the company is the 2005 placement and not the job running now, so an old employer is never read as the current one; hidden when the headline already names the company of the current job. There is no separate out-of-date flag either; the filter and the map read `status` like everything else. |
| `sources` | Links backing a row that does not rest on a profile alone. |

## Adding a person

Append an object to `data/campuses/<campus>/<year>/<course>/alumni.json` with the fields above. Minimum: `name`, `location`, `lat`, `lng`, and either `profile_url` or a `caveat` explaining the source. Set `branch_source` to `profile` only if the profile itself shows the branch.

## Confidence markers, at a glance

- **branch not recorded**: the profile does not display a branch. The row says so quietly and the filter keeps these people reachable under "Not recorded".
- **caveat text**: everything the row cannot prove, stated in the row's own words.

## Alumni events

`data/events.json` is the public event list for the /events/ page. It is empty until an event can be checked against a public announcement or organiser's page. An event record has these fields:

- `id`: a unique, stable, lowercase slug with hyphens, used for links from the calendar to the event.
- `title`: the name in the source announcement.
- `start`: the first calendar date, in `YYYY-MM-DD` format. `end` is optional and inclusive, in the same format. Omit it for a one-day event. Keep an event in the upcoming list through its final day, using India time for the day boundary.
- `source_url`: the public organiser's event page or announcement. This is also the link readers use for details, times and registration.
- `location` and `summary`: optional plain text. Use a public city or venue name for a place, or "Online" where the source says so. Do not add private contact information.

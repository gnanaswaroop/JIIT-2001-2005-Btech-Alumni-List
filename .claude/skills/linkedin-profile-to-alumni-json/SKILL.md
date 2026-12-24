---
name: linkedin-profile-to-alumni-json
description: Converts a LinkedIn profile — the currently open tab or a provided linkedin.com/in/ URL — into a single alumni.json entry matching the schema in data/campuses/noida/<year>/<degree>/alumni.json in the JIIT-Alumni repository. Use when the user is viewing or sends a LinkedIn profile and asks to convert, format or extract it into JIIT Alumni JSON.
---

# JIIT Alumni JSON Converter

Converts a LinkedIn profile (either the currently open tab or a provided linkedin.com/in/ URL) into a single unified JSON object matching data/campuses/noida/<year>/<degree>/alumni.json in the JIIT-Alumni repository without introducing any extra keys or non-standard formats.

## When to Use

- The user is viewing a LinkedIn profile page (linkedin.com/in/...), OR provides a LinkedIn profile URL while on another page.
- The user asks to convert, format, or extract the profile into JIIT Alumni JSON or alumni.json.

## Instructions

1. Avoid unnecessary navigation when already on the profile page.
   - If the active browser tab is already on the requested linkedin.com/in/... URL, do NOT reload or use automated clicking/browsing across the site. Instead, rely directly on the page content after scrolling down (plus the HTML source or AJAX response data) to prevent LinkedIn automation detection.
   - Only navigate to the provided LinkedIn profile URL if you are not already on that profile page.
   - If no URL was provided and you are not on a linkedin.com/in/... page, ask the user for the LinkedIn profile URL or ask them to open the profile tab.

2. Derive profile data from HTML source, AJAX output, and scrolled page content.
   - Use the loaded page text, viewport screenshot, HTML source, or AJAX/API response payload captured after scrolling down to extract every visible role, company, degree, location, and date range.
   - Do not perform extra browser automation clicks (like expanding "Show all" pages) when the data is already available in the page content, HTML source, or AJAX output.

3. Retrieve the real `photo_url` passively first; use browser automation if needed.
   - First check the page HTML metadata (such as og:image or profilePicture JSON in the page source / AJAX output) for any media.licdn.com URL.
   - If the media.licdn.com URL is not present in the HTML source, AJAX output, or text snapshot, it is acceptable to use browser automation on the active tab to fetch it: read the profile header <img> element's src / currentSrc attribute, open the profile photo modal, or open the image directly in a new tab to capture the exact media.licdn.com URL from the address bar.
   - When a media.licdn.com URL is retrieved, set "photo_url" to that exact URL (or /photos/<id>.jpg if the user asks for local asset paths) and set "photo_source" to "licdn".
   - Only if the profile genuinely has no photo or the URL still cannot be retrieved, leave "photo_url" as "", keep "photo_source" as "profile-link", and briefly explain why.

4. Always include the exact canonical profile URL. Populate "profile_url" with the exact https://www.linkedin.com/in/... URL.

5. Output strictly the single unified `alumni.json` schema. Do NOT output a separate careers.json object, and do NOT include deprecated fields like also_known_as or path. Leave unavailable string values as "", empty arrays as [], and unavailable current as null.

6. Use `YYYY-MM` for work dates and `YYYY` for education dates.
   - In current.from and every work timeline entry, format dates as "YYYY-MM" (for example "2022-01"). Use "now" for a current role's to value. If only a year is listed on the profile, use the 4-digit year (for example "2015").
   - For education entries, preserve the 4-digit year ("2001", "2005").

7. Preserve timeline order and tags.
   - List work entries from most recent to oldest, followed by education entries.
   - Mark non-JIIT education entries with "source": "profile".
   - Mark the JIIT degree entry with "co": "Jaypee Institute of Information Technology", "qual": "B.Tech" (or appropriate degree), "source": "record", and "closing": true.

8. Do not invent missing details. If a date range, branch, or coordinate is not visible in the page content, HTML source, or screenshot, leave it blank or 0.0 and briefly note what was not available.

## Schema

### alumni.json entry

```
{
  "id": "",
  "name": "",
  "name_note": "",
  "name_inferred": false,
  "role": "",
  "company": "",
  "location": "",
  "branch": "",
  "branch_manual": "",
  "branch_source": "profile",
  "profile_url": "",
  "photo_url": "",
  "photo_source": "licdn",
  "lat": 0.0,
  "lng": 0.0,
  "region_pin": false,
  "no_profile": false,
  "caveat": "",
  "sources": [],
  "branch_label": "",
  "branch_group": "",
  "career_status": "confirmed",
  "current": {
    "co": "",
    "from": "YYYY-MM"
  },
  "timeline": [
    {
      "kind": "work",
      "co": "",
      "qual": "",
      "field": "",
      "from": "YYYY-MM",
      "to": "now"
    },
    {
      "kind": "education",
      "co": "Other University",
      "qual": "",
      "field": "",
      "from": "YYYY",
      "to": "YYYY",
      "source": "profile"
    },
    {
      "kind": "education",
      "co": "Jaypee Institute of Information Technology",
      "qual": "B.Tech",
      "field": "",
      "from": "YYYY",
      "to": "YYYY",
      "source": "record",
      "closing": true
    }
  ],
  "updated_at": "YYYY-MM-DDTHH:MM:SS+05:30",
  "status": "verified",
  "status_label": "Verified",
  "last_source": ""
}
```

## Using this skill in Gemini in Chrome

Chrome supports the open `SKILL.md` format from **Chrome 157**, rolling out gradually, and it can import a skill written for another tool. The source for each step below is listed at the end.

**Get it in.**

1. In Chrome's three-dot menu, choose **Extensions and skills** → **Manage skills**, or type `chrome://skills` in the address bar.
2. On that page click **Create** → **Upload file**, then select this `SKILL.md` file, the skill's folder, or a zip of it.
3. Chrome scans the skill when it is saved or imported. Fields it does not use are dropped on import (the documentation gives `license` as the example).

**Run it.**

- Type `/` in the Ask Gemini box, or click the plus sign (`+`), and pick the skill; the same list is in the chat menu.
- While a response is generating, the side panel shows the skill's name.
- The skill works on the tab you are on: it reads the active tab's content and applies these instructions to it, which is why the profile page has to be open.

**Reference files.** A skill can carry files beside `SKILL.md` — `.md`, `.html` and structured text templates, plus `.pdf`, `.csv` and `.txt` — and Gemini can use them as context. This skill needs none, but a schema copy or a style guide could sit beside it. Scripts and code files are not supported: a skill that contains a `.js` or `.py` file cannot be uploaded.

**Automatic use.** Gemini in Chrome can apply a saved skill on its own when it judges the page and the request fit. That can be turned on or off for each skill in Chrome settings, and Gemini asks for confirmation before sensitive actions such as sending an email. Chrome supports up to 100 active skills at a time.

**Availability.** Skills are rolling out gradually, so they may not have reached you yet; you need the latest Chrome and a language and region where Gemini in Chrome is available. **On managed or Enterprise accounts, skills are not available unless your organization's administrator has enabled the feature.** The exact click path above is as the documentation states it today and is version-dependent: if your Chrome shows a different label, the documentation's own wording is the reference, not this paragraph.

Sources, read on 24 December 2026:
- https://developer.chrome.com/blog/skills-in-gemini-in-chrome — the specification, folder shape, import path and limits
- https://support.google.com/chrome/answer/16988996 — the user-facing help page
- https://blog.google/products-and-platforms/products/chrome/gemini-chrome-skills-update/ — the December update on reference files and automatic use

## Before you open a profile: staying clear of LinkedIn's automation limits

LinkedIn restricts accounts that behave like bots. The restraint below is the point of this section, not an inefficiency: scraping at speed is what gets an account limited, and a run that gets the account restricted produces nothing at all. These are rules, not suggestions.

1. Check the sign-in first, and never sign in yourself.
   - Before any profile is opened, confirm the browser is already signed in to LinkedIn.
   - If it is not, stop and ask the human to sign in themselves. Do not enter a username, a password, a code or a passkey, and do not attempt a login by any other route.
   - Open the first profile only once the human says they are signed in.

2. Treat any challenge or block page as the end of the run.
   - A checkpoint, a captcha, a "we've restricted your account" notice, a security verification interstitial, or any page asking to confirm identity means the run ends there.
   - Tell the human exactly what appeared and on which page, and open no further profile until they say it is cleared.
   - Never retry through a block. A retry after a challenge is what escalates it.

3. Pace it.
   - One profile at a time, with a pause of at least ten seconds between profiles. No parallel tabs, no batch fetching, no opening the next profile while the current one is still being converted.
   - Keep a sitting small: up to about five profiles, then stop. If the human wants more, they start a new sitting rather than pushing through in one.
   - Read the profile from the page content, the HTML source and the AJAX payload that are already there, as the instructions above describe, rather than clicking through the site.

4. If the human asks you to go faster, work through a list in one pass, or continue after a block, say plainly what the risk is and offer to carry on in another sitting. Do not trade the account for the batch.

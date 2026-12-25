#!/usr/bin/env python3
"""Decide, without any AI, what kind of pull request this is and who opened it.

Usage: pr_policy.py BASE HEAD    (prints one JSON object)

The automatic review reads this first. Everything here is a fixed rule over the
two commits, read through git; nothing from the pull request is run. An AI
reviewer comes after it and can only stop a merge, never widen what may merge.

Who opened it, by GitHub account id (a login can be renamed and taken by
someone else, an id cannot):

- owner:  merged once every check is green.
- known:  instinct-agent-swaroop, the owner's agent. Not trusted, but a step
          above a stranger: its data changes may also remove or merge rows, and
          may touch more rows in one pull request.
- unknown: everyone else.

What it changes:

- data:  only people rows (data/campuses/**/alumni.json), the events list
         (data/events.json) and row photos (static/photos/<row id>.<ext>),
         added, replaced or deleted.
         For anyone but the owner, this is the only kind that can merge
         without the owner.
- code:  anything else, including scripts, workflows, templates, styles,
         config, rule files and dependencies. Never merged automatically for
         anyone but the owner.
"""
import json
import os
import re
import subprocess
import sys

OWNER_ID = 447830                  # gnanaswaroop
OWNER_EMAILS = {"447830+gnanaswaroop@users.noreply.github.com"}
KNOWN_IDS = {370952657}            # instinct-agent-swaroop

PEOPLE = re.compile(r"^data/campuses/[a-z0-9-]+/\d{4}/[a-z0-9-]+/alumni\.json$")
EVENTS = "data/events.json"
PHOTO = re.compile(r"^static/photos/([a-z0-9]{6,16})\.(?:jpe?g|png|webp|gif)$")
LINKEDIN = re.compile(r"^https://(?:www\.)?linkedin\.com/in/[A-Za-z0-9_%\-]+/?$")
SCRIPT = re.compile(r"^scripts/(?!test_)[^/]+\.py$")
SCRIPT_TEST = re.compile(r"^scripts/test_[^/]+\.py$")

# How many people one pull request may add or change and still merge on its own.
ROW_LIMIT = {"unknown": 20, "known": 100}


def git(*args, raw=False):
    out = subprocess.run(["git", "--literal-pathspecs", "-c", "core.quotepath=off", *args],
                         check=True, capture_output=True).stdout
    return out if raw else out.decode("utf-8", "replace")


def tier(user_id):
    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        return "unknown"
    if user_id == OWNER_ID:
        return "owner"
    return "known" if user_id in KNOWN_IDS else "unknown"


class DuplicateKey(ValueError):
    pass


def strict_json(text):
    """JSON with no repeated keys: two values under one key show one thing to a
    checker and another to the site."""
    def pairs(items):
        seen = {}
        for key, value in items:
            if key in seen:
                raise DuplicateKey(key)
            seen[key] = value
        return seen
    return json.loads(text, object_pairs_hook=pairs)


def load(ref, path):
    try:
        text = git("show", f"{ref}:{path}")
    except subprocess.CalledProcessError:
        return None
    return strict_json(text)


def changed_files(base, head):
    """(status, old mode, new mode, path) for every file, renames split into a
    delete and an add so a move cannot carry a file past the path rules."""
    out = git("diff", "--raw", "--no-renames", "-z", base, head).split("\0")
    files = []
    i = 0
    while i + 1 < len(out):
        meta, path = out[i], out[i + 1]
        i += 2
        parts = meta.lstrip(":").split()
        if len(parts) < 5:
            continue
        files.append((parts[4][0], parts[0], parts[1], path))
    return files


def row_changes(before, after):
    """Rows added, changed and removed, matched by their id."""
    old = {str(r.get("id")): r for r in before if isinstance(r, dict)}
    new = {str(r.get("id")): r for r in after if isinstance(r, dict)}
    added = [new[k] for k in new if k not in old]
    changed = [(old[k], new[k]) for k in new if k in old and old[k] != new[k]]
    removed = [old[k] for k in old if k not in new]
    return added, changed, removed


def classify(base, head, who):
    base = git("merge-base", base, head).strip()
    files = changed_files(base, head)
    code, problems, notes = [], [], []
    rows = {"added": 0, "changed": 0, "removed": 0}
    summary = []

    deleted_photos = []
    for status, old_mode, new_mode, path in files:
        if status == "D" and old_mode == "100644" and PHOTO.match(path):
            deleted_photos.append(path)
            continue
        if status not in "AM" or new_mode != "100644" or (status == "M" and old_mode != "100644"):
            code.append(path)
            continue
        if PEOPLE.match(path) or path == EVENTS:
            if status == "A" and path == EVENTS:
                code.append(path)
            continue
        photo = PHOTO.match(path)
        if photo:
            continue
        code.append(path)

    if who != "owner":
        # An agent signs its own commits: never the owner's identity.
        # Merge commits are left out: the owner pressing "Update branch" is fine.
        authors = set(git("log", "--no-merges", "--format=%ae", f"{base}..{head}").split())
        if authors & OWNER_EMAILS:
            problems.append("a commit is authored as the owner; use your own no-reply address")

    scripts = [p for _, _, _, p in files if SCRIPT.match(p)]
    tests = [p for _, _, _, p in files if SCRIPT_TEST.match(p)]
    if scripts and not tests:
        problems.append("changes a script but adds or updates no test in scripts/test_*.py")

    if code:
        return {"category": "code", "code_files": code, "problems": problems, "notes": notes,
                "rows": rows, "row_summary": summary, "base": base}

    for status, _, _, path in files:
        if not (PEOPLE.match(path) or path == EVENTS):
            continue
        try:
            before = load(base, path) or []
            after = load(head, path)
        except DuplicateKey as err:
            problems.append(f"{path}: the key {json.dumps(str(err))[:60]} appears twice in one object")
            continue
        except ValueError:
            problems.append(f"{path}: not valid JSON")
            continue
        if not isinstance(after, list) or not all(isinstance(r, dict) for r in after):
            problems.append(f"{path}: must stay a list of rows")
            continue
        if any(not r.get("id") for r in after):
            problems.append(f"{path}: every row needs an id")
        ids = [str(r.get("id")) for r in after]
        if len(ids) != len(set(ids)):
            problems.append(f"{path}: two rows share one id")
        added, changed, removed = row_changes(before, after)
        rows["added"] += len(added)
        rows["changed"] += len(changed)
        rows["removed"] += len(removed)
        summary.append({"file": path, "added": added, "changed": changed, "removed": removed})
        if PEOPLE.match(path) and who != "owner":
            for row in added + [new for _, new in changed]:
                if not LINKEDIN.match(str(row.get("profile_url") or "")):
                    problems.append(f"{path}: row {row.get('id')} has no linkedin.com/in/ profile link")

    if who in ROW_LIMIT:
        if rows["added"] + rows["changed"] > ROW_LIMIT[who]:
            problems.append(f"adds or changes {rows['added'] + rows['changed']} rows, more than {ROW_LIMIT[who]}")
        if rows["removed"] and who == "unknown":
            problems.append(f"removes {rows['removed']} existing rows")
    if deleted_photos:
        if who == "unknown":
            problems.append(f"deletes {len(deleted_photos)} row photos")
        pointed = set(row_photo_urls(head))
        for path in deleted_photos:
            if "/photos/" + path.rsplit("/", 1)[-1] in pointed:
                problems.append(f"{path}: a row still shows this photo; clear its photo_url in the same pull request")
    if not any(rows.values()) and not any(PHOTO.match(p) for _, _, _, p in files):
        notes.append("changes no row")
    return {"category": "data", "code_files": [], "problems": problems, "notes": notes,
            "rows": rows, "row_summary": summary, "base": base}


def row_photo_urls(head):
    """Every photo_url that a people file at HEAD points at."""
    for path in git("ls-tree", "-r", "--name-only", head, "data/campuses").splitlines():
        if not PEOPLE.match(path):
            continue
        try:
            rows = load(head, path) or []
        except ValueError:
            continue
        for row in rows if isinstance(rows, list) else []:
            if isinstance(row, dict) and row.get("photo_url"):
                yield str(row["photo_url"])


def main():
    base, head = sys.argv[1], sys.argv[2]
    who = tier(os.environ.get("PR_AUTHOR_ID"))
    result = classify(base, head, who)
    result["tier"] = who
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())

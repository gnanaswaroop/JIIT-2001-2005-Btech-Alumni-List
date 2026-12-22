#!/usr/bin/env python3
"""Stamp each row with when it last changed, and how well it is sourced.

updated_at is read from git: for alumni.json and careers.json we walk the
commits that touched each file, compare every row's own object between a
commit and its parent, and keep the timestamp of the last commit that changed
that row. Nothing is typed by hand and the field stays right as the data moves.

status is derived from what the data already records:
  verified     the row has a branch and a LinkedIn profile URL, which is the
               owner's rule as set on 23 December 2026; failing that, a current
               role confirmed from the person's own profile also counts
  out_of_date  the row rests on the 2005 placement record and nothing newer
  unverified   the row rests on a public copy of a profile
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ALUMNI = "data/campuses/noida/2005/btech/alumni.json"
CAREERS = "data/campuses/noida/2005/btech/careers.json"


STAMPS = ("updated_at", "status", "status_label", "last_source")
# Fields since removed from the data; dropping one is not a change to what is known about a person.
RETIRED = ("out_of_date",)


def git(*args):
    return subprocess.check_output(["git", *args], encoding="utf-8", stderr=subprocess.DEVNULL)


def rows_by_name(payload, key=None):
    rows = payload[key] if key else payload
    return {r.get("name"): r for r in rows if isinstance(r, dict) and r.get("name")}


def rows_at(revision, path, key):
    """The rows at a revision, without the fields this script writes; {} if the file is not there."""
    try:
        rows = rows_by_name(json.loads(git("show", f"{revision}:{path}")), key)
    except subprocess.CalledProcessError:
        return {}
    return {n: {k: v for k, v in r.items() if k not in STAMPS + RETIRED} for n, r in rows.items()}


def history(path):
    """(sha, date, path before, path after) for each commit of a file, oldest first, across moves."""
    out = git("log", "--follow", "-M", "--name-status", "--format=@%H %cI", "--", path)
    commits = []
    for line in out.splitlines():
        if line.startswith("@"):
            sha, when = line[1:].split(" ", 1)
        elif line:
            parts = line.split("\t")
            commits.append((sha, when, parts[1], parts[-1]))
    return reversed(commits)


def last_change_per_row(path, key=None):
    """name -> (ISO timestamp, label of the source that commit added, if exactly one)."""
    changed = {}
    for sha, when, old, new in history(path):
        now, before = rows_at(sha, new, key), rows_at(f"{sha}^", old, key)
        for name, row in now.items():
            if before.get(name) != row:
                added = sources_added(before.get(name) or {}, row)
                changed[name] = (when, added)
    return changed


def source_label(source):
    return str(source.get("label") or source.get("url") or "").strip()


def sources_added(before, after):
    """The label of the one source the commit added, or "" when it added none or several."""
    seen = {source_label(s) for s in (before.get("sources") or []) if isinstance(s, dict)}
    new = [source_label(s) for s in (after.get("sources") or []) if isinstance(s, dict)]
    added = [label for label in new if label and label not in seen]
    return added[0] if len(added) == 1 else ""


def status_for(row, person):
    """Status follows the owner's rule, then what the row's current role rests on.

    The owner's rule, set on 23 December 2026: a row counts as verified when it
    has a branch and a LinkedIn profile URL. Everything else keeps the earlier
    reading, which follows the source of the current role:
      - a current role confirmed from the person's own profile is verified
      - a current role from anything else is unverified
      - out of date is only for a row with no current role at all, where the
        placement record is the whole of what we know
    """
    if (row.get("branch") or "").strip() and "linkedin.com/in/" in (row.get("profile_url") or "").lower():
        return "verified", "Verified"
    timeline = (person or {}).get("timeline") or []
    has_current = any(
        t.get("kind") == "work" and str(t.get("to", "")).lower() == "now" for t in timeline
    )
    career_status = (person or {}).get("status", "")
    if not has_current and career_status == "record":
        return "out_of_date", "Out of date"
    if career_status == "confirmed":
        return "verified", "Verified"
    return "unverified", "Unverified"


def row_spans(text):
    """Start and end offset of every object in the file's top-level array, in file order.

    Rows are located by position, not by name: two people can share a name, and
    looking a row up by name would write one person's fields into the other's.
    """
    spans = []
    depth = 0
    start = None
    in_str = esc = in_array = False
    for i, ch in enumerate(text):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "[" and not in_array:
            in_array = True
        elif ch == "{":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                spans.append((start, i + 1))
    return spans


def put_fields(text, lo, hi, row):
    obj = text[lo:hi]
    obj = re.sub(r',\n\s*"updated_at": "(?:[^"\\]|\\.)*"', "", obj)
    obj = re.sub(r',\n\s*"status": "(?:[^"\\]|\\.)*"', "", obj)
    obj = re.sub(r',\n\s*"status_label": "(?:[^"\\]|\\.)*"', "", obj)
    obj = re.sub(r',\n\s*"last_source": "(?:[^"\\]|\\.)*"', "", obj)
    fields = (',\n  "updated_at": %s,\n  "status": %s,\n  "status_label": %s,\n  "last_source": %s\n '
              % (json.dumps(row["updated_at"]), json.dumps(row["status"]), json.dumps(row["status_label"]),
                 json.dumps(row.get("last_source", ""))))
    obj = obj[: obj.rstrip().rfind("}")].rstrip() + fields + "}"
    return text[:lo] + obj + text[hi:]


def main():
    root = Path(git("rev-parse", "--show-toplevel").strip())
    alumni_path = root / ALUMNI
    careers_path = root / CAREERS
    alumni = json.loads(alumni_path.read_text(encoding="utf-8"))
    careers = json.loads(careers_path.read_text(encoding="utf-8"))

    alumni_when = last_change_per_row(ALUMNI)
    careers_when = last_change_per_row(CAREERS, key="people")
    people = rows_by_name(careers, key="people")

    counts = {}
    for row in alumni:
        name = row.get("name")
        here, there = alumni_when.get(name), careers_when.get(name)
        stamps = [t[0] for t in (here, there) if t]
        if stamps:
            row["updated_at"] = max(stamps)
        # the source behind that change, when the commit that made it added exactly one
        row["last_source"] = here[1] if here and here[0] == max(stamps) else ""
        slug, label = status_for(row, people.get(name))
        row["status"] = slug
        row["status_label"] = label
        counts[slug] = counts.get(slug, 0) + 1

    # write the fields back into the file text without reformatting it
    text = alumni_path.read_text(encoding="utf-8")
    spans = row_spans(text)
    if len(spans) != len(alumni):
        raise SystemExit("%s holds %d rows but %d objects" % (ALUMNI, len(alumni), len(spans)))
    for (lo, hi), row in reversed(list(zip(spans, alumni))):
        text = put_fields(text, lo, hi, row)
    alumni_path.write_text(text, encoding="utf-8", newline="\n")
    print("stamped", len(alumni), "rows:", counts)


if __name__ == "__main__":
    sys.exit(main())

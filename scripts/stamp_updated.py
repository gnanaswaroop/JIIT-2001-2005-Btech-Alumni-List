#!/usr/bin/env python3
"""Stamp each row with when it last changed, and how well it is sourced.

updated_at is read from git: for alumni.json and careers.json we walk the
commits that touched each file, compare every row's own object between a
commit and its parent, and keep the timestamp of the last commit that changed
that row. Nothing is typed by hand and the field stays right as the data moves.

status is derived from the row itself:
  verified     a branch, a LinkedIn profile URL, and a current role or a job
               history whose last job has ended
  unverified   a current role, but no LinkedIn profile or no branch
  out_of_date  no current role, and no ended job history with a profile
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


def profile_key(url):
    return (url or "").lower().replace("www.", "").rstrip("/")


def career_for(row, rows, people):
    """The row's career entry: by profile URL, else by a name only one row has."""
    url = profile_key(row.get("profile_url"))
    for person in people:
        if url and profile_key(person.get("url")) == url:
            return person
    name = row.get("name")
    if sum(1 for other in rows if other.get("name") == name) == 1:
        return next((person for person in people if person.get("name") == name), None)
    return None


def status_for(row, person):
    """The owner's rule, set on 23 December 2026.

    A row is verified when it has a branch, a LinkedIn profile URL and up to date
    career details: a current role, or a job history whose last job has ended.
    A link on its own is not enough. Of the rest, a row with a current role is
    unverified, and a row without one is out of date.
    """
    role = (row.get("role") or "").strip()
    if role.startswith(("Not stated", "Not shown", "Not named")):
        role = ""
    work = [t for t in (person or {}).get("timeline") or [] if t.get("kind") == "work"]
    # Only a history read from their own profile counts, and only when nothing
    # is still running and the latest job has a real end date.
    latest = max(work, key=lambda t: str(t.get("from") or ""), default=None)
    ended = (
        (person or {}).get("status") == "confirmed"
        and latest is not None
        and not any(str(t.get("to") or "").lower() == "now" for t in work)
        and re.fullmatch(r"\d{4}(-\d{2})?", str(latest.get("to") or "")) is not None
    )
    linked = "linkedin.com/in/" in (row.get("profile_url") or "").lower()
    if linked and (row.get("branch") or "").strip() and (role or ended):
        return "verified", "Verified"
    if role:
        return "unverified", "Unverified"
    return "out_of_date", "Out of date"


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
    alumni = json.loads(alumni_path.read_text(encoding="utf-8"))
    careers = json.loads((root / CAREERS).read_text(encoding="utf-8"))

    alumni_when = last_change_per_row(ALUMNI)
    careers_when = last_change_per_row(CAREERS, key="people")

    counts = {}
    for row in alumni:
        name = row.get("name")
        here, there = alumni_when.get(name), careers_when.get(name)
        stamps = [t[0] for t in (here, there) if t]
        if stamps:
            row["updated_at"] = max(stamps)
        # the source behind that change, when the commit that made it added exactly one
        row["last_source"] = here[1] if here and here[0] == max(stamps) else ""
        slug, label = status_for(row, career_for(row, alumni, careers.get("people") or []))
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

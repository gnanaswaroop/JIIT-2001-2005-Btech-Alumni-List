#!/usr/bin/env python3
"""Stamp each row with when it last changed, and how well it is sourced.

updated_at is read from git: we walk the commits that touched alumni.json, compare every row's own object between a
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
# Career histories were a separate file beside alumni.json until they moved into each row.
OLD_CAREERS = "careers.json"


STAMPS = ("updated_at", "status", "status_label", "last_source")
# Fields since removed from the data; dropping one is not a change to what is known about a person.
RETIRED = ("out_of_date",)


def git(*args):
    return subprocess.check_output(["git", *args], encoding="utf-8", stderr=subprocess.DEVNULL)


def row_key(name, url, shared):
    """What identifies a row from one revision to the next: its name, and for a
    name two people share, the profile URL too."""
    if name not in shared:
        return name
    return (name, (url or "").lower().replace("www.", "").rstrip("/"))


def shared_names(rows):
    names = [r.get("name") for r in rows]
    return {n for n in names if names.count(n) > 1}


def rows_by_key(rows, shared):
    return {row_key(r.get("name"), r.get("profile_url"), shared): r
            for r in rows if isinstance(r, dict) and r.get("name")}


def old_careers(revision, path, shared):
    """row key -> career fields from the separate file a past revision had; {} once it is gone."""
    beside = path.rsplit("/", 1)[0] + "/" + OLD_CAREERS
    try:
        people = json.loads(git("show", f"{revision}:{beside}"))["people"]
    except subprocess.CalledProcessError:
        return {}
    return {row_key(p.get("name"), p.get("url"), shared): {"career_status": p.get("status"), "current": p.get("current"),
                            "timeline": p.get("timeline")} for p in people}


def known(row):
    """What a row says about a person. An id, or where a photo is served from,
    is bookkeeping: only having a photo or not is a change to the person."""
    out = {k: v for k, v in row.items() if k not in STAMPS + RETIRED + ("id",)}
    if "photo_url" in out:
        out["photo_url"] = bool(out["photo_url"])
    return out


def rows_at(revision, path, shared):
    """The rows at a revision, without the fields this script writes; {} if the file is not there."""
    try:
        rows = rows_by_key(json.loads(git("show", f"{revision}:{path}")), shared)
    except subprocess.CalledProcessError:
        return {}
    careers = old_careers(revision, path, shared)
    return {n: known({**careers.get(n, {}), **r}) for n, r in rows.items()}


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


def all_history(path):
    """history() of alumni.json, plus the commits that changed only the old career file."""
    beside = lambda p, name: p.rsplit("/", 1)[0] + "/" + name
    name = path.rsplit("/", 1)[-1]
    commits = {c[0]: c for c in history(path)}
    for sha, when, old, new in history(beside(path, OLD_CAREERS)):
        commits.setdefault(sha, (sha, when, beside(old, name), beside(new, name)))
    # in Git's ancestor-first order: a commit's clock can be earlier than its parent's
    order = {sha: i for i, sha in enumerate(git("rev-list", "--date-order", "--reverse", "HEAD").split())}
    return sorted(commits.values(), key=lambda c: order[c[0]])


def last_change_per_row(path, shared):
    """row key -> (ISO timestamp, label of the source that commit added, if exactly one)."""
    changed = {}
    for sha, when, old, new in all_history(path):
        now, before = rows_at(sha, new, shared), rows_at(f"{sha}^", old, shared)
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


def status_for(row):
    """The owner's rule, set on 23 December 2026.

    A row is verified when it has a branch, a LinkedIn profile URL and up to date
    career details: a current role, or a job history whose last job has ended.
    A link on its own is not enough. Of the rest, a row with a current role is
    unverified, and a row without one is out of date.
    """
    role = (row.get("role") or "").strip()
    if role.startswith(("Not stated", "Not shown", "Not named")):
        role = ""
    work = [t for t in row.get("timeline") or [] if t.get("kind") == "work"]
    # Only a history read from their own profile counts, and only when nothing
    # is still running and the latest job has a real end date.
    latest = max(work, key=lambda t: str(t.get("from") or ""), default=None)
    ended = (
        row.get("career_status") == "confirmed"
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

    shared = shared_names(alumni)
    alumni_when = last_change_per_row(ALUMNI, shared)

    counts = {}
    for row in alumni:
        name = row.get("name")
        here = alumni_when.get(row_key(name, row.get("profile_url"), shared))
        if here:
            row["updated_at"] = here[0]
        # the source behind that change, when the commit that made it added exactly one
        row["last_source"] = here[1] if here else ""
        slug, label = status_for(row)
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

#!/usr/bin/env python3
"""Tests for the row-photo exception in check_pr.py.

Each case builds a throwaway git repository with a people file and one change,
then runs the checker against it and reads what it reports. Standard library
only, like the checker, and nothing from the repository under test is executed.

Usage: python3 scripts/test_check_pr.py
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CHECKER = os.path.join(HERE, "check_pr.py")
PEOPLE = "data/campuses/noida/2005/btech/alumni.json"

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 900
BIG_JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * (600 * 1024)
TEXT = b"this is not an image, whatever it is called" * 10


def row(row_id, photo_url="", **extra):
    base = {"id": row_id, "name": "Person " + row_id, "role": "Engineer", "company": "Acme",
            "branch": "Computer Science", "profile_url": "https://www.linkedin.com/in/%s/" % row_id,
            "photo_url": photo_url, "career_status": "confirmed"}
    base.update(extra)
    return base


def git(repo, *args, **env):
    settings = dict(os.environ, GIT_AUTHOR_NAME="test", GIT_AUTHOR_EMAIL="test@users.noreply.github.com",
                    GIT_COMMITTER_NAME="test", GIT_COMMITTER_EMAIL="test@users.noreply.github.com")
    settings.update(env)
    return subprocess.run(["git", "-C", repo, *args], check=True, capture_output=True, env=settings)


def build(rows, change):
    """A repository at base, then one commit that applies change, and the two shas."""
    repo = tempfile.mkdtemp(prefix="checkpr-")
    git(repo, "init", "-q")
    os.makedirs(os.path.join(repo, "static", "photos"))
    os.makedirs(os.path.dirname(os.path.join(repo, PEOPLE)))
    with open(os.path.join(repo, PEOPLE), "w", encoding="utf-8") as handle:
        json.dump(rows, handle, indent=2)
    with open(os.path.join(repo, "static", "photos", ".gitkeep"), "w", encoding="utf-8") as handle:
        handle.write("")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "base")
    base = git(repo, "rev-parse", "HEAD").stdout.decode().strip()

    changed = [dict(r) for r in rows]
    files = change(changed, repo)
    with open(os.path.join(repo, PEOPLE), "w", encoding="utf-8") as handle:
        json.dump(changed, handle, indent=2)
    for path, data in files.items():
        full = os.path.join(repo, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as handle:
            handle.write(data)
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "change")
    head = git(repo, "rev-parse", "HEAD").stdout.decode().strip()
    return repo, base, head


def check(repo, base, head):
    """Run the checker as an outside contributor and return its findings."""
    settings = dict(os.environ, PR_AUTHOR="someone-else", PR_TITLE="", PR_BODY="")
    done = subprocess.run([sys.executable, "-I", CHECKER, base, head], cwd=repo, capture_output=True,
                          text=True, env=settings)
    return done.returncode, done.stdout


def blocking(out):
    """Every finding that stops the pull request, whatever rule it names."""
    return [line for line in out.splitlines() if line.startswith("::error")]


def case(name, rows, change, want_blocking):
    repo, base, head = build(rows, change)
    try:
        code, out = check(repo, base, head)
    finally:
        shutil.rmtree(repo, ignore_errors=True)
    found = blocking(out)
    ok = bool(found) == want_blocking
    print("%-34s %s  %s" % (name, "PASS" if ok else "FAIL",
                            ("blocked: " + found[0][:90]) if found else "nothing blocking"))
    return ok


def main():
    results = []

    def one_photo(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": JPEG}

    results.append(case("one row photo, row points at it", [row("abc123")], one_photo, False))

    def wrong_name(changed, repo):
        changed[0]["photo_url"] = "/photos/notarowid.jpg"
        return {"static/photos/notarowid.jpg": JPEG}

    results.append(case("file name is not a row id", [row("abc123")], wrong_name, True))

    def mismatched(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.png"
        return {"static/photos/abc123.jpg": JPEG}

    results.append(case("photo_url names another file", [row("abc123")], mismatched, True))

    def oversized(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": BIG_JPEG}

    results.append(case("photo over 512 KB", [row("abc123")], oversized, True))

    def not_image(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": TEXT}

    results.append(case("not an image, named .jpg", [row("abc123")], not_image, True))

    def two_photos(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        changed[1]["photo_url"] = "/photos/def456.jpg"
        return {"static/photos/abc123.jpg": JPEG, "static/photos/def456.jpg": JPEG}

    results.append(case("two binaries in one pull request", [row("abc123"), row("def456")], two_photos, True))

    def other_binary(changed, repo):
        return {"static/other.bin": JPEG}

    results.append(case("a binary outside static/photos", [row("abc123")], other_binary, True))

    def photo_and_other(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": JPEG, "static/other.bin": JPEG}

    results.append(case("a row photo plus another binary", [row("abc123")], photo_and_other, True))

    print("\n%d of %d passed" % (sum(results), len(results)))
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())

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

def jpeg(width=200, height=200, padding=200):
    """A structurally complete JPEG: SOI, a JFIF APP0, a frame header, EOI."""
    app0 = b"\xff\xe0" + (16).to_bytes(2, "big") + b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    sof = b"\xff\xc0" + (11).to_bytes(2, "big") + b"\x08" + height.to_bytes(2, "big") + width.to_bytes(2, "big") + b"\x01\x01\x11\x00"
    return b"\xff\xd8" + app0 + sof + b"\x00" * padding + b"\xff\xd9"


def png(width=200, height=200):
    """A structurally complete PNG: signature, IHDR, IEND. The chunk CRCs are not checked."""
    body = width.to_bytes(4, "big") + height.to_bytes(4, "big") + b"\x08\x02\x00\x00\x00"
    return (b"\x89PNG\r\n\x1a\n" + (13).to_bytes(4, "big") + b"IHDR" + body + b"\x00\x00\x00\x00"
            + (0).to_bytes(4, "big") + b"IEND\xaeB`\x82")


JPEG = jpeg()
BIG_JPEG = jpeg(padding=600 * 1024)
TINY_JPEG = jpeg(width=32, height=32)
TRUNCATED = jpeg()[:-2]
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


def build(rows, change, base_files=None):
    """A repository at base, then one commit that applies change, and the two shas."""
    repo = tempfile.mkdtemp(prefix="checkpr-")
    git(repo, "init", "-q")
    os.makedirs(os.path.join(repo, "static", "photos"))
    os.makedirs(os.path.dirname(os.path.join(repo, PEOPLE)))
    with open(os.path.join(repo, PEOPLE), "w", encoding="utf-8") as handle:
        json.dump(rows, handle, indent=2)
    with open(os.path.join(repo, "static", "photos", ".gitkeep"), "w", encoding="utf-8") as handle:
        handle.write("")
    for path, data in (base_files or {}).items():
        full = os.path.join(repo, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as handle:
            handle.write(data)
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


def case(name, rows, change, want_blocking, base_files=None):
    repo, base, head = build(rows, change, base_files)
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

    def replaced(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": jpeg(width=200, height=200, padding=400)}

    results.append(case("replaces a photo already on the site", [row("abc123", "/photos/abc123.jpg")], replaced, False,
                        {"static/photos/abc123.jpg": jpeg(padding=300)}))

    def tiny(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": TINY_JPEG}

    results.append(case("photo 32 px across", [row("abc123")], tiny, True))

    def truncated(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": TRUNCATED}

    results.append(case("JPEG with no end marker", [row("abc123")], truncated, True))

    def png_photo(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.png"
        return {"static/photos/abc123.png": png()}

    results.append(case("a PNG row photo", [row("abc123")], png_photo, False))

    def other_binary(changed, repo):
        return {"static/other.bin": JPEG}

    results.append(case("a binary outside static/photos", [row("abc123")], other_binary, True))

    def photo_and_other(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": JPEG, "static/other.bin": JPEG}

    results.append(case("a row photo plus another binary", [row("abc123")], photo_and_other, True))

    def with_gps(changed, repo):
        changed[0]["photo_url"] = "/photos/abc123.jpg"
        return {"static/photos/abc123.jpg": JPEG[:2] + b"\xff\xe1\x00\x08Exif\x00\x00" + JPEG[2:]}

    results.append(case("photo carrying EXIF", [row("abc123")], with_gps, True))

    def warns(name, url, wanted):
        def change(changed, repo):
            changed[0]["photo_url"] = url
            return {}
        repo, base, head = build([row("abc123")], change)
        try:
            out = check(repo, base, head)[1]
        finally:
            shutil.rmtree(repo, ignore_errors=True)
        ok = any(line.startswith("::warning") and wanted in line for line in out.splitlines()) and not blocking(out)
        print("%-34s %s" % (name, "PASS" if ok else "FAIL"))
        return ok

    results.append(warns("warns on an outside photo", "https://media.licdn.com/dms/image/x.jpg", "outside address"))
    results.append(warns("warns on a missing photo", "/photos/abc123.jpg", "not in the repository"))

    print("\n%d of %d passed" % (sum(results), len(results)))
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())

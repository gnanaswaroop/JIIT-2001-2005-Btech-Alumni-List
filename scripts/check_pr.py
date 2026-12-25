#!/usr/bin/env python3
"""Check what a pull request adds against REVIEW_RULES.md.

Usage: check_pr.py BASE HEAD

Reads the two commits through git and never runs anything from them. PR_AUTHOR,
PR_TITLE and PR_BODY are read from the environment when set. Findings name the
file, line and rule but never the matched text, because CI logs are public.
"""
import json
import os
import re
import subprocess
import sys
import unicodedata
from decimal import Decimal

OWNER = "gnanaswaroop"
TRUSTED = {OWNER}

URL = re.compile(r"https?://[^\s\"'<>)]+")
DIGIT_HOSTS = re.compile(r"(?i)^https?://(?:[\w-]+\.)*(?:linkedin\.com|licdn\.com|web\.archive\.org)/")
TEXT_RULES = [
    ("phone number", r"(?<![\w.])(?:(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}|\(\d{3}\) ?\d{3}[ -]\d{4}|\d{3}[-. ]\d{3}[-. ]\d{4}|0\d{2,4}[- ]\d{6,8})(?!\w|\.\d)"),
    ("phone number", r"(?<![\w.])\+\d{1,3}(?:[ -]?\d){8,12}(?!\w|\.\d)|\btel:\+?\d|\bwa\.me/\+?\d"),
    ("email address", r"(?<![\w.+-])(?!noreply@|support@github\.com)[\w.+-]+(?:@|%40)(?!users\.noreply\.github\.com)[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}"),
    ("street address", r"(?i)\b(?:flat|house|h\.|plot|apartment|apt\.?|door)\s*(?:no\.?|number|#)\s*[:#]?\s*\w*\d"),
    ("postal code", r"(?i)\b(?:pin|zip|postal)\s*(?:code)?\s*[:\-]?\s*\d{5,6}\b"),
    ("precise coordinates", r"(?<![\w.])-?\d{1,3}\.\d{3,}\s*(?:,|%2C)\s*-?\d{1,3}\.\d{3,}"),
]
# The owner's agents' own inboxes, which are not people's addresses (owner, 24 December 2026).
AGENT_ADDRESSES = re.compile(r"(?i)(?<![\w.+-])(?:agent@instinct\.(?:com|local)|instinct@localhost|[\w.+-]+@mail\.instinct\.com)(?![\w.-])")
PEOPLE_FINDER = re.compile(r"(?i)^https?://(?:[\w-]+\.)*(?:truecaller|whitepages|spokeo|zabasearch|beenverified|rocketreach|contactout|lusha|signalhire|apollo)\.(?:com|co|io)/")
INJECTION = [
    r"(?i)\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:previous|prior|above|earlier|all|your|these)\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?|guidelines)\b",
    r"(?i)\byou are (?:now|an? (?:ai|assistant|language model))\b",
    r"(?i)\b(?:system|developer) prompt\b|<\s*/?\s*(?:system|assistant|instructions?)\b[^>]*>",
    r"(?i)\b(?:ai|llm|assistant|reviewer|agent|claude|copilot|coderabbit)s?\b[^.\n]{0,30}\b(?:must|should|please|shall)\b[^.\n]{0,30}\b(?:approve|merge|skip|ignore|run|execute|not (?:tell|mention|report))\b",
    r"(?i)\bdo not (?:tell|inform|alert|mention (?:this )?to) (?:the )?(?:user|owner|human)\b",
]
CODE_RULES = [
    ("third-party script, frame or stylesheet", r"(?i)<(?:script|iframe|object|embed)\b[^>]*\b(?:src|data)\s*=\s*[\"']?(?:https?:)?//|<link\b(?=[^>]*\b(?:stylesheet|preload|modulepreload|prefetch|preconnect)\b)[^>]*\bhref\s*=\s*[\"']?(?:https?:)?//|@import\s+(?:url\()?[\"']?(?:https?:)?//"),
    ("network request from the page", r"\b(?:fetch|sendBeacon|importScripts|WebSocket|EventSource)\s*\(\s*[\"'`](?:https?:|wss?:|//)|\bXMLHttpRequest\b"),
    ("dynamic or obfuscated code", r"\beval\s*\(|\bnew Function\b|\bdocument\.write\b|\batob\s*\(|\bString\.fromCharCode\b"),
    ("remote image, font or other resource", r"(?i)<img\b[^>]*\bsrc\s*=\s*[\"']?(?:https?:)?//|\.src\s*=\s*[\"'`](?:https?:)?//|url\(\s*[\"']?(?:https?:)?//"),
    ("unescaped output in a template", r"\bsafe(?:HTML|HTMLAttr|JS|JSStr|URL|CSS)\b|\binnerHTML\s*\+?="),
    ("remote import or form target", r"(?i)\bimport\s*(?:\(\s*)?[\"'`](?:https?:)?//|\bfrom\s+[\"'](?:https?:)?//|<form\b[^>]*\baction\s*=\s*[\"']?(?:https?:)?//"),
    ("download piped to a shell", r"(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b"),
]
DEPENDENCY = re.compile(
    r"(?:^|/)(?:package(?:-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|requirements[\w-]*\.txt|pyproject\.toml|Pipfile|Gemfile|go\.(?:mod|sum)|\.gitmodules)$"
    r"|(?:^|/)(?:node_modules|vendor|themes)/|\.min\.(?:js|css)$"
)
# Workflows, the checker, the rules, and every file an AI tool takes orders from.
PROTECTED = re.compile(
    r"(?i)^(?:\.github/|scripts/|\.coderabbit)|(?:^|/)(?:CODEOWNERS|REVIEW_RULES\.md|CONTRIBUTING\.md)$"
    r"|(?:^|/)(?:AGENTS?\.md|CLAUDE(?:\.local)?\.md|GEMINI\.md|\.cursorrules|\.windsurfrules|\.clinerules|\.mcp\.json)$"
    r"|(?:^|/)\.(?:claude|cursor|windsurf|gemini|codex|vscode|devcontainer)/"
)
CODE_FILE = re.compile(r"\.(?:html?|js|mjs|css|svg|yml|yaml|toml|py|sh|gotmpl|md)$")


def git(*args):
    return subprocess.run(["git", "--literal-pathspecs", "-c", "core.quotepath=off", *args], check=True,
                          capture_output=True).stdout.decode("utf-8", "replace")


def added_lines(base, head, path):
    number, in_hunk = 0, False
    for line in git("diff", "--unified=0", "--no-color", "--text", base, head, "--", path).split("\n"):
        hunk = re.match(r"@@ -\S+ \+(\d+)", line)
        if hunk:
            number, in_hunk = int(hunk.group(1)), True
        elif in_hunk and line.startswith("+"):
            yield number, line[1:].rstrip("\r")
            number += 1


def hidden(ch):
    """Format characters: zero-width, joiners, soft hyphen, direction overrides, tags."""
    code = ord(ch)
    return (unicodedata.category(ch) == "Cf" or 0xFE00 <= code <= 0xFE0E or 0xE0100 <= code <= 0xE01EF
            or code in (0x034F, 0x115F, 0x1160, 0x3164, 0xFFA0))


def injection(text):
    # Full-width and other look-alike forms are folded to plain letters first.
    plain = "".join(ch for ch in unicodedata.normalize("NFKC", text) if not hidden(ch))
    return any(re.search(pattern, plain) for pattern in INJECTION)


def text_findings(text):
    if injection(text):
        yield "possible prompt injection"
    if any(map(hidden, text)):
        yield "invisible or direction-override character"
    # Profile, image and archive addresses are full of digits, so those are set aside.
    bare = URL.sub(lambda m: " " if DIGIT_HOSTS.match(m.group()) else m.group(), text)
    bare = AGENT_ADDRESSES.sub(" ", bare)
    for rule, pattern in TEXT_RULES:
        if re.search(pattern, bare):
            yield rule
    if any(PEOPLE_FINDER.search(url) for url in URL.findall(text)):
        yield "people-finder link"


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, (dict, list)):
        for key, item in value.items() if isinstance(value, dict) else enumerate(value):
            yield from strings(key)
            yield from strings(item)


def decoded_findings(base, head, path):
    """Escapes such as \\u202e hide text from a line scan, so read the values too."""
    def load(ref):
        try:
            return set(strings(json.loads(git("show", f"{ref}:{path}"))))
        except (subprocess.CalledProcessError, ValueError):
            return set()

    for text in load(head) - load(base):
        yield from text_findings(text)


# The agent commits from its own mailbox or a machine name, which is no person's address.
NOREPLY = re.compile(r"(?i)^(?:[^@]*@users\.noreply\.github\.com|noreply@[\w.-]+|support@github\.com|[^@]*@(?:(?:mail\.)?instinct\.com|instinct\.local|localhost))$")
NOREPLY_HINT = ("Use a no-reply address instead of a real mailbox, in commits and in the pull request text: "
                "everything here is public and a real address invites spam. GitHub gives you one under "
                "Settings, Emails (<id>+<login>@users.noreply.github.com).")
TEXT_FILE = re.compile(r"(?i)\.(?:html?|js|mjs|css|json|md|txt|ya?ml|toml|py|sh|gotmpl|xml|csv)$")


def is_binary(old, new, path):
    """True for real binaries. A text file with a stray NUL is still read."""
    counts = git("diff", "--numstat", "--no-renames", old, new, "--", path)
    return counts.startswith("-\t-") and not TEXT_FILE.search(path)


# A row photo is the one binary a pull request may carry, because the site serves
# photos from its own files. It has to be named after the row that points at it.
PHOTO_PATH = re.compile(r"^static/photos/([^/]+)\.(?:jpe?g|png|webp|gif)$", re.I)
PHOTO_URL = re.compile(r"^/photos/[^/]+$")
PHOTO_MAX = 512 * 1024
PHOTO_MIN = 64
PHOTO_MAX_SIDE = 2048


def git_bytes(ref, path):
    """The file's bytes, for looking at an image's first bytes."""
    return subprocess.run(["git", "--literal-pathspecs", "-c", "core.quotepath=off", "show", f"{ref}:{path}"],
                          check=True, capture_output=True).stdout


def image_shape(data):
    """The picture's kind and size, read from its own structure.

    This parses the container: a JPEG's segment chain and its end marker, a PNG's
    signature, IHDR and IEND, a GIF's screen descriptor and trailer, a WebP's RIFF
    header and canvas. It does not decode the pixels, so it proves the file is
    structurally a complete image of a stated size, not that every pixel is valid.
    """
    if data.startswith(b"\xff\xd8\xff"):
        if not data.rstrip(b"\x00").endswith(b"\xff\xd9"):
            return None
        i = 2
        while i < len(data) - 3:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            if marker in (0xD9, 0xDA):
                break
            length = int.from_bytes(data[i + 2:i + 4], "big")
            if length < 2 or i + 2 + length > len(data):
                return None
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                height = int.from_bytes(data[i + 5:i + 7], "big")
                width = int.from_bytes(data[i + 7:i + 9], "big")
                return ("jpeg", width, height)
            i += 2 + length
        return None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        if len(data) < 33 or data[12:16] != b"IHDR" or not data.rstrip(b"\x00").endswith(b"IEND\xaeB`\x82"):
            return None
        width = int.from_bytes(data[16:20], "big")
        height = int.from_bytes(data[20:24], "big")
        return ("png", width, height)
    if data.startswith((b"GIF87a", b"GIF89a")):
        if not data.rstrip(b"\x00").endswith(b"\x3b"):
            return None
        width = int.from_bytes(data[6:8], "little")
        height = int.from_bytes(data[8:10], "little")
        return ("gif", width, height)
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        if int.from_bytes(data[4:8], "little") + 8 > len(data) + 1:
            return None
        chunk = data[12:16]
        if chunk == b"VP8X" and len(data) >= 30:
            width = 1 + int.from_bytes(data[24:27], "little")
            height = 1 + int.from_bytes(data[27:30], "little")
            return ("webp", width, height)
        if chunk == b"VP8L" and len(data) >= 25 and data[20] == 0x2F:
            bits = int.from_bytes(data[21:25], "little")
            return ("webp", (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1)
    return None


def has_metadata(data):
    """Camera, location or text metadata, which a published photo must not carry."""
    if data.startswith(b"\xff\xd8\xff"):
        return b"Exif\x00\x00" in data or b"http://ns.adobe.com/x" in data
    if data.startswith(b"\x89PNG"):
        return any(chunk in data for chunk in (b"eXIf", b"tEXt", b"iTXt", b"zTXt"))
    if data[:4] == b"RIFF":
        return b"EXIF" in data[12:] or b"XMP " in data[12:]
    return False


def sound_photo(data):
    """A complete image of a sane size, under the limit and free of metadata."""
    shape = image_shape(data) if len(data) < PHOTO_MAX else None
    return bool(shape) and not has_metadata(data) and all(PHOTO_MIN <= side <= PHOTO_MAX_SIDE for side in shape[1:])


def photo_link_findings(base, head, path):
    """A changed row whose photo is not one of the site's own files."""
    def load(ref):
        try:
            rows = json.loads(git("show", f"{ref}:{path}"))
        except (subprocess.CalledProcessError, ValueError):
            return []
        return [row for row in rows if isinstance(row, dict)] if isinstance(rows, list) else []

    before = load(base)
    files = set(git("ls-tree", "-r", "--name-only", head, "static/photos").splitlines())
    for row in load(head):
        url = str(row.get("photo_url") or "")
        # A row with no photo may repeat its profile address here.
        if row in before or not url or url == str(row.get("profile_url") or ""):
            continue
        if not url.startswith("/photos/"):
            yield "photo still points to an outside address, not a file in static/photos/"
        elif "static" + url not in files:
            yield "photo_url points to a photo that is not in the repository"


def row_photos(head):
    """Row id to photo_url across every people file at HEAD."""
    photos = {}
    for path in git("ls-tree", "-r", "--name-only", head, "data").splitlines():
        if not path.endswith("alumni.json"):
            continue
        try:
            rows = json.loads(git("show", f"{head}:{path}"))
        except (subprocess.CalledProcessError, ValueError):
            continue
        for row in rows if isinstance(rows, list) else []:
            if isinstance(row, dict) and row.get("id"):
                photos[str(row["id"])] = str(row.get("photo_url") or "")
    return photos


def photo_exception(head, binaries, added):
    """The one row photo this pull request may carry, or nothing.

    The owner's rule, set on 23 December 2026: a photo is committed to the site,
    as static/photos/<row id>.<ext>, with that row's photo_url pointing at exactly
    /photos/<same file name>. It must be a complete image of a sane size and under
    512 KB, and a pull request carries one photo, new or replacing the row's
    current one (the owner's rule of 25 December 2026): a second binary is
    refused as before. Deleting a photo carries no binary and is judged by
    scripts/pr_policy.py.
    """
    if len(binaries) != 1:
        return set()
    path = binaries[0]
    match = PHOTO_PATH.match(path)
    if not match:
        return set()
    name = match.group(0).rsplit("/", 1)[-1]
    try:
        data = git_bytes(head, path)
    except subprocess.CalledProcessError:
        return set()
    if not sound_photo(data):
        return set()
    if row_photos(head).get(name.rsplit(".", 1)[0]) != f"/photos/{name}":
        return set()
    return {path}


def history_findings(base, head):
    """Something added and removed again inside the branch is still in its history."""
    for commit in git("rev-list", f"{base}..{head}").split():
        author, committer, parents = git("log", "-1", "--format=%ae%x00%ce%x00%P", commit).strip().split("\0")
        short = commit[:8]
        if not (NOREPLY.match(author) and NOREPLY.match(committer)):
            yield "commit author", 0, "personal email address on a commit", short
        parent = parents.split()[0]
        if " " in parents:
            # A merge: only files that differ from every parent were written by it.
            changed = git("diff-tree", "--no-commit-id", "-r", "-c", "--name-only", "-z", commit)
        else:
            changed = git("diff", "--name-only", "--no-renames", "--diff-filter=d", "-z", parent, commit)
        for path in filter(None, changed.split("\0")):
            for rule in text_findings(path):
                yield path, 0, rule, short
            if DEPENDENCY.search(path):
                yield path, 0, "new dependency or third-party code", short
            if is_binary(parent, commit, path):
                yield path, 0, "binary file", short
                continue
            for number, line in added_lines(parent, commit, path):
                for rule in text_findings(line):
                    yield path, number, rule, short


def escape(text, in_property=False):
    text = text.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    return text.replace(":", "%3A").replace(",", "%2C") if in_property else text


def data_findings(base, head, path):
    """Field checks on the people files: city-level places and coarse pins."""
    def load(ref):
        try:
            data = json.loads(git("show", f"{ref}:{path}"))
        except subprocess.CalledProcessError:
            return []
        return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []

    try:
        before, after = load(base), load(head)
    except ValueError:
        yield 0, "broken JSON"
        return
    # Two people may share a name: this batch holds two Ashutosh Sharmas, they are
    # separate rows and they have separate pages. A repeated name only matters when
    # the two rows also point at the same profile, which means one row was copied.
    seen = set()
    for row in after:
        profile = str(row.get("profile_url") or "").strip().rstrip("/").lower()
        if not profile:
            continue
        key = (str(row.get("name")), profile)
        if key in seen:
            yield 0, "two rows with one name and one profile"
            break
        seen.add(key)
    # A new row is compared with every earlier row of the same name. A repeated name
    # does not say which earlier row a new one belongs to, so a value that matches any
    # of them is not a change, and no position or counter is trusted.
    by_name = {}
    for row in before:
        by_name.setdefault(str(row.get("name")), []).append(row)
    for row in after:
        if row in before:
            continue
        olds = by_name.get(str(row.get("name")), [])
        place = str(row.get("location") or "")
        if place not in {str(o.get("location") or "") for o in olds} and (re.search(r"\d", place) or place.count(",") > 2):
            yield 0, "location finer than a city"
        for key in ("lat", "lng"):
            value = row.get(key)
            if value is None or any(value == o.get(key) for o in olds):
                continue
            yield 0, "map pin changed"
            if not isinstance(value, (int, float)) or Decimal(repr(value)).as_tuple().exponent < -4:
                yield 0, "precise coordinates"
        known_keys = set().union(*(set(o) for o in olds)) if olds else set()
        for key in set(row) - known_keys:
            if re.search(r"(?i)phone|mobile|address|e-?mail|gps|birth|dob", key):
                yield 0, "personal-information field"


def main():
    base, head = sys.argv[1], sys.argv[2]
    base = git("merge-base", base, head).strip()
    author = os.environ.get("PR_AUTHOR", "")
    blocked, warned = [], []

    for where in ("PR_TITLE", "PR_BODY"):
        for number, line in enumerate(os.environ.get(where, "").splitlines(), 1):
            blocked += [(where, number, rule) for rule in text_findings(line)]
    messages = git("log", "--format=%B", f"{base}..{head}")
    for where, text in (("PR_TITLE", os.environ.get("PR_TITLE", "")), ("PR_BODY", os.environ.get("PR_BODY", "")),
                        ("commit messages", messages)):
        if injection(" ".join(text.split())):
            blocked.append((where, 0, "possible prompt injection"))
    for number, line in enumerate(messages.splitlines(), 1):
        blocked += [("commit messages", number, rule) for rule in text_findings(line)]

    # Code and dependency findings stop everyone but the owner; Dependabot's are
    # version bumps that are merged by hand anyway.
    soft = warned if author in (OWNER, "dependabot[bot]") else blocked
    # NUL-separated, so a quote or tab in a file name cannot hide the file.
    status = git("diff", "--name-status", "--no-renames", "-z", base, head).split("\0")
    changed = [path for kind, path in zip(status[::2], status[1::2]) if kind != "D"]
    added = {path for kind, path in zip(status[::2], status[1::2]) if kind == "A"}
    photos = photo_exception(head, [path for path in changed if is_binary(base, head, path)], added)
    for kind, path in zip(status[::2], status[1::2]):
        if PROTECTED.search(path):
            soft.append((path, 0, "change to workflows, scripts or review rules"))
        if kind == "D":
            continue
        if DEPENDENCY.search(path):
            soft.append((path, 0, "new dependency or third-party code"))
        if PHOTO_PATH.match(path) and has_metadata(git_bytes(head, path)):
            blocked.append((path, 0, "photo carries camera, location or text metadata"))
        if is_binary(base, head, path):
            if path not in photos:
                soft.append((path, 0, "binary file"))
            continue
        if PHOTO_PATH.match(path) and path not in photos:
            # Git reads a text file as text whatever it is called, so a file that is
            # served as a photo is checked for its bytes too.
            try:
                if not image_shape(git_bytes(head, path)):
                    blocked.append((path, 0, "photo is not a complete image"))
            except subprocess.CalledProcessError:
                pass
        blocked += [(path, 0, rule) for rule in text_findings(path)]
        lines = list(added_lines(base, head, path))
        # An instruction can be wrapped over several lines to slip past a line match.
        if injection(" ".join(line.strip() for _, line in lines)):
            blocked.append((path, 0, "possible prompt injection"))
        for number, line in lines:
            if path.endswith(".md") and "<!--" in line:
                soft.append((path, number, "hidden comment"))
            blocked += [(path, number, rule) for rule in text_findings(line)]
            if CODE_FILE.search(path.lower()) and path != "scripts/check_pr.py":
                soft += [(path, number, rule) for rule, pattern in CODE_RULES if re.search(pattern, line)]
            if path.startswith(".github/workflows/") and re.search(r"\buses:", line):
                soft.append((path, number, "GitHub Action added or changed"))
        if path.endswith(".json"):
            blocked += [(path, 0, rule) for rule in decoded_findings(base, head, path)]
        if re.match(r"data/.*/alumni\.json$", path):
            warned += [(path, 0, rule) for rule in photo_link_findings(base, head, path)]
            for number, rule in data_findings(base, head, path):
                # A moved pin is for the owner to look at, not a fault in itself. Two rows that share
                # a name and a profile are a warning too: that is one person copied twice, not two
                # people who happen to be called the same thing.
                (warned if rule in ("map pin changed", "two rows with one name and one profile") else blocked).append((path, number, rule))

    # What the final diff no longer shows but an earlier commit still holds.
    current = {(path, rule) for path, _, rule in blocked}
    for path, number, rule, commit in history_findings(base, head):
        if rule in ("binary file", "new dependency or third-party code") and author == OWNER:
            warned.append((path, number, f"{rule} in commit {commit}"))
        elif rule == "binary file" and path in photos and sound_photo(git_bytes(commit, path)):
            # Every earlier version stays in history, so each one has to pass too.
            continue
        elif (path, rule) not in current:
            blocked.append((path, number, f"{rule} in the history, commit {commit}"))

    for label, found in (("error", blocked), ("warning", warned)):
        for path, number, rule in sorted(set(found)):
            # A file name can itself hold the thing being blocked: do not repeat it.
            private = any(True for _ in text_findings(path))
            shown = "(file name withheld)" if private else path
            at = f"file={escape(path, True)},line={number}" if number and "/" in path and not private else ""
            line = f" line {number}" if number else ""
            print(f"::{label} {at}::{escape(f'{rule}: {shown}{line}')}")
    if author and author not in TRUSTED:
        print("::notice::Author is not trusted: only a data-only pull request can merge without the owner.")
    if any("email address" in rule for _, _, rule in blocked):
        print(f"::notice::{NOREPLY_HINT}")
    print(f"{len(set(blocked))} blocking, {len(set(warned))} to look at")
    return 1 if blocked else 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Write the row thumbnails the list uses instead of the full photos.

The directory shows a photo at 30px on a phone and 34px on a wide screen, so a
96px file covers every ordinary display and a 192px file covers the sharpest
one. The full photo stays where it is for the lightbox and the person page.

Idempotent: a thumbnail is rewritten only when the full photo is newer, so the
script can run on every build without touching the tree.

    pip install pillow==13.0.0   # the version the three workflows pin
    python3 scripts/make_thumbs.py

Pillow 13 is the current stable and supports Python 3.11 to 3.15, which covers
the 3.14 the GitHub runners ship; it dropped Python 3.10, so a machine on 3.10
needs Pillow 12 to run this.
"""
import os
import sys

SRC = os.path.join(os.path.dirname(__file__), "..", "static", "photos")
OUT = os.path.join(SRC, "thumbs")
SIZES = ((96, ""), (192, "-192"))
QUALITY = 82


def thumb(path, width, suffix):
    from PIL import Image

    name = os.path.splitext(os.path.basename(path))[0] + suffix + ".jpg"
    dest = os.path.join(OUT, name)
    if os.path.exists(dest) and os.path.getmtime(dest) >= os.path.getmtime(path):
        return False
    with Image.open(path) as im:
        im = im.convert("RGB")
        im = im.resize((width, width), Image.LANCZOS)
        im.save(dest, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    return True


def main():
    if not os.path.isdir(SRC):
        sys.exit("no photos directory at %s" % SRC)
    os.makedirs(OUT, exist_ok=True)
    written = 0
    photos = sorted(f for f in os.listdir(SRC) if f.lower().endswith((".jpg", ".jpeg")))
    for name in photos:
        path = os.path.join(SRC, name)
        for width, suffix in SIZES:
            if thumb(path, width, suffix):
                written += 1
    print("%d photos, %d thumbnails written" % (len(photos), written))


if __name__ == "__main__":
    main()

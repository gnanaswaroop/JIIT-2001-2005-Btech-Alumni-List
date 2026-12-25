#!/usr/bin/env python3
"""Tests for scripts/make_thumbs.py.

The image work needs Pillow, which the pull-request job does not install, so the
tests skip cleanly there and run wherever Pillow is present.
"""
import os
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

try:
    from PIL import Image
except ImportError:  # pragma: no cover - the pull-request job has no Pillow
    Image = None

try:
    import make_thumbs
except ImportError:  # pragma: no cover - Pillow is what make_thumbs needs
    make_thumbs = None


@unittest.skipIf(Image is None or make_thumbs is None, "Pillow is not installed")
class MakeThumbsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.src = os.path.join(self.tmp.name, "photos")
        os.makedirs(self.src)
        self.out = os.path.join(self.src, "thumbs")
        self.saved = (make_thumbs.SRC, make_thumbs.OUT)
        make_thumbs.SRC, make_thumbs.OUT = self.src, self.out
        self.photo = os.path.join(self.src, "abc123.jpg")
        Image.new("RGB", (400, 400), (120, 90, 60)).save(self.photo, "JPEG")

    def tearDown(self):
        make_thumbs.SRC, make_thumbs.OUT = self.saved
        self.tmp.cleanup()

    def test_writes_both_sizes(self):
        make_thumbs.main()
        for name, side in (("abc123.jpg", 96), ("abc123-192.jpg", 192)):
            path = os.path.join(self.out, name)
            self.assertTrue(os.path.exists(path), name)
            with Image.open(path) as im:
                self.assertEqual(im.size, (side, side))

    def test_second_run_writes_nothing(self):
        make_thumbs.main()
        self.assertEqual(make_thumbs.main(), None)
        path = os.path.join(self.out, "abc123.jpg")
        before = os.path.getmtime(path)
        make_thumbs.main()
        self.assertEqual(os.path.getmtime(path), before)

    def test_newer_source_rewrites(self):
        make_thumbs.main()
        path = os.path.join(self.out, "abc123.jpg")
        before = os.path.getmtime(path)
        time.sleep(0.01)
        Image.new("RGB", (400, 400), (10, 20, 30)).save(self.photo, "JPEG")
        os.utime(self.photo, (time.time() + 5, time.time() + 5))
        make_thumbs.main()
        self.assertGreater(os.path.getmtime(path), before)


if __name__ == "__main__":
    unittest.main()

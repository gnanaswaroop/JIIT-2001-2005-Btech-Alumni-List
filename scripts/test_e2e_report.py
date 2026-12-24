#!/usr/bin/env python3
"""Tests for e2e_report.py: reading Playwright's JSON summary and the comment.

Usage: python3 scripts/test_e2e_report.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e_report  # noqa: E402

REPORT = {
    "stats": {"expected": 24, "unexpected": 1, "flaky": 1, "skipped": 0, "duration": 61234.5},
    "suites": [{"title": "site.spec.js", "specs": [], "suites": [
        {"title": "batch list", "specs": [{"title": "filters by branch", "ok": True},
                                          {"title": "A-Z picks the letter tapped", "ok": False}], "suites": []}]}],
}


class Summary(unittest.TestCase):
    def test_counts_and_failed_titles(self):
        s = e2e_report.summarise(REPORT)
        self.assertEqual((s["passed"], s["failed"], s["flaky"], s["skipped"], s["seconds"]), (24, 1, 1, 0, 61))
        self.assertEqual(s["failed_tests"], ["batch list > A-Z picks the letter tapped"])

    def test_bad_values_are_zero(self):
        s = e2e_report.summarise({"stats": {"expected": "lots", "unexpected": -3}})
        self.assertEqual((s["passed"], s["failed"]), (0, 0))


class Comment(unittest.TestCase):
    def test_comment_escapes_titles_and_links_only_github(self):
        s = e2e_report.summarise(REPORT)
        s["failed_tests"].append("ping @gnanaswaroop <img src=x> https://evil.example")
        body = e2e_report.render(s, "failure", "a" * 40, "https://github.com/o/r/actions/runs/1")
        self.assertIn(e2e_report.MARKER, body)
        self.assertIn("| 24 | 1 | 1 | 0 | 61s |", body)
        self.assertNotIn("@gnanaswaroop", body)
        self.assertNotIn("<img", body)
        self.assertNotIn("https://evil", body)
        self.assertIn("[Run log](https://github.com/o/r/actions/runs/1)", body)
        self.assertNotIn("Run log", e2e_report.render(s, "failure", "a" * 40, "https://evil.example/x"))

    def test_missing_summary_still_reports_the_result(self):
        body = e2e_report.render(None, "success", "b" * 40, "")
        self.assertIn("passed", body)
        self.assertIn("no test summary", body)


if __name__ == "__main__":
    unittest.main(verbosity=1)

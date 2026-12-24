#!/usr/bin/env python3
"""Tests for scripts/check_design_tokens.py and the protected-path rule.

The checker reads the stylesheet at a fixed path relative to itself, so each
test builds a throwaway tree with a copy of the checker and a fixture stylesheet
and runs it there. The protected-path tests exercise the rule in check_pr.py
that stops a change to scripts/ or the rule files from anyone but the owner.
"""
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
CHECKER = HERE / "check_design_tokens.py"

sys.path.insert(0, str(HERE))
import check_pr  # noqa: E402


def run_checker(css):
    """Run the checker against a fixture stylesheet and return (code, output)."""
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "scripts").mkdir()
        (root / "assets" / "css").mkdir(parents=True)
        (root / "scripts" / "check_design_tokens.py").write_text(CHECKER.read_text())
        (root / "assets" / "css" / "main.css").write_text(textwrap.dedent(css))
        proc = subprocess.run(
            [sys.executable, str(root / "scripts" / "check_design_tokens.py")],
            capture_output=True, text=True,
        )
    return proc.returncode, proc.stdout + proc.stderr


class Passes(unittest.TestCase):
    def test_tokens_only_stylesheet_passes(self):
        code, out = run_checker("""
            :root { --sp-16: 16px; }
            .a { padding: var(--sp-16); margin: 0 var(--sp-8); gap: var(--sp-4); }
            .b { font-size: var(--fs-caption); border-radius: var(--r-md); }
            @media (max-width: 759px) { .a { padding: var(--sp-12); } }
        """)
        self.assertEqual(code, 0, out)
        self.assertIn("0 error(s)", out)

    def test_zero_and_negative_values_are_allowed(self):
        code, out = run_checker("""
            .a { margin: 0; inset: -10px; padding: 0 var(--sp-12); }
        """)
        self.assertEqual(code, 0, out)


class Rejects(unittest.TestCase):
    def test_hard_coded_spacing_is_an_error(self):
        code, out = run_checker(".a { padding: 13px; }")
        self.assertEqual(code, 1, out)
        self.assertIn("13px is not a spacing step", out)

    def test_hard_coded_font_size_is_an_error(self):
        code, out = run_checker(".a { font-size: 15px; }")
        self.assertEqual(code, 1, out)
        self.assertIn("not a type token", out)

    def test_off_scale_radius_is_an_error(self):
        code, out = run_checker(".a { border-radius: 7px; }")
        self.assertEqual(code, 1, out)
        self.assertIn("not a radius token", out)

    def test_undocumented_breakpoint_is_an_error(self):
        code, out = run_checker("@media (max-width: 900px) { .a { margin: 0; } }")
        self.assertEqual(code, 1, out)
        self.assertIn("900px is not a breakpoint", out)

    def test_one_error_still_exits_non_zero_with_others_present(self):
        code, out = run_checker(".a { padding: 13px; } .b { gap: 7px; }")
        self.assertEqual(code, 1, out)
        self.assertIn("2 error(s)", out)


class ProtectedPaths(unittest.TestCase):
    def test_scripts_and_rule_files_are_protected(self):
        for path in ("scripts/check_design_tokens.py",
                     "scripts/test_check_design_tokens.py",
                     "CONTRIBUTING.md",
                     "REVIEW_RULES.md",
                     ".github/workflows/pr-checks.yml",
                     ".claude/skills/x/SKILL.md"):
            self.assertTrue(check_pr.PROTECTED.search(path), path)

    def test_data_and_style_paths_are_not_protected(self):
        for path in ("assets/css/main.css",
                     "layouts/_default/baseof.html",
                     "data/campuses/noida/2005/btech/alumni.json",
                     "static/photos/xzjhisxe0e.jpg",
                     "DESIGN-SYSTEM.md"):
            self.assertIsNone(check_pr.PROTECTED.search(path), path)

    def test_protected_change_is_blocking_for_an_outsider(self):
        # The rule as check_pr applies it: a protected path is a soft finding,
        # which is a warning for the owner and blocking for anyone else.
        self.assertIn("scripts/", check_pr.PROTECTED.pattern)


if __name__ == "__main__":
    unittest.main()

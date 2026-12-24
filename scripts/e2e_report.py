#!/usr/bin/env python3
"""Post the end-to-end test report on the pull request it ran for.

Usage: e2e_report.py   (run by .github/workflows/e2e-report.yml)

The end-to-end tests run on the pull request's own code with a read-only token,
so they cannot comment. When they finish, e2e-report.yml runs from main with a
token that can, and this script reads the summary the test run saved
(e2e-results/results.json, Playwright's JSON report) and keeps one comment on
the pull request up to date with it.

The summary was written by a run of the pull request's code, so it is read as
untrusted data: only counts and test titles are taken from it, the titles are
escaped, and nothing in it is run or followed.

Environment: GH_TOKEN, GITHUB_REPOSITORY, RUN_ID, RUN_URL, HEAD_SHA, CONCLUSION.
"""
import io
import json
import os
import sys
import urllib.error
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pr_bot import api, clean  # noqa: E402

MARKER = "<!-- e2e-report -->"
ARTIFACT = "e2e-results"
MAX_ZIP = 5 * 1024 * 1024
MAX_JSON = 20 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def download_results(run_id):
    """results.json from the run's artifact, or None. The token is sent to
    GitHub only, never to the storage address the download redirects to."""
    _, listing = api("GET", f"actions/runs/{run_id}/artifacts?per_page=100")
    art = next((a for a in (listing or {}).get("artifacts", []) if a.get("name") == ARTIFACT), None)
    if not art or art.get("expired") or art.get("size_in_bytes", 0) > MAX_ZIP:
        return None
    url = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/artifacts/{art['id']}/zip"
    req = urllib.request.Request(url, headers={"authorization": f"Bearer {os.environ['GH_TOKEN']}",
                                               "accept": "application/vnd.github+json"})
    opener = urllib.request.build_opener(NoRedirect)
    try:
        resp = opener.open(req, timeout=60)
        data = resp.read(MAX_ZIP + 1)
    except urllib.error.HTTPError as err:
        if err.code not in (301, 302, 303, 307, 308):
            return None
        with urllib.request.urlopen(err.headers["Location"], timeout=60) as resp:
            data = resp.read(MAX_ZIP + 1)
    if len(data) > MAX_ZIP:
        return None
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            info = next((i for i in zf.infolist() if i.filename.rsplit("/", 1)[-1] == "results.json"), None)
            if not info or info.file_size > MAX_JSON:
                return None
            return json.loads(zf.read(info).decode("utf-8"))
    except (zipfile.BadZipFile, ValueError):
        return None


def summarise(report):
    """Counts and failed test titles from a Playwright JSON report."""
    stats = (report or {}).get("stats") or {}
    failed = []

    def walk(suite, trail):
        title = suite.get("title") or ""
        trail = trail + ([title] if title and not title.endswith(".js") else [])
        for spec in suite.get("specs") or []:
            if not spec.get("ok", True):
                failed.append(" > ".join(trail + [spec.get("title") or "?"]))
        for child in suite.get("suites") or []:
            walk(child, trail)

    for suite in (report or {}).get("suites") or []:
        walk(suite, [])

    def num(key):
        value = stats.get(key)
        return value if isinstance(value, (int, float)) and value >= 0 else 0

    return {"passed": int(num("expected")), "failed": int(num("unexpected")), "flaky": int(num("flaky")),
            "skipped": int(num("skipped")), "seconds": round(num("duration") / 1000), "failed_tests": failed}


def render(summary, conclusion, head_sha, run_url):
    ok = conclusion == "success"
    lines = [MARKER, f"### End-to-end tests: {'passed' if ok else clean(conclusion or 'did not finish')}", "",
             f"Commit `{head_sha[:12]}`. [Run log]({run_url})" if run_url.startswith("https://github.com/")
             else f"Commit `{head_sha[:12]}`."]
    if summary is None:
        lines += ["", "The run saved no test summary, so only its result is shown."]
    else:
        lines += ["", "| Passed | Failed | Flaky | Skipped | Time |", "|---|---|---|---|---|",
                  f"| {summary['passed']} | {summary['failed']} | {summary['flaky']} | {summary['skipped']} "
                  f"| {summary['seconds']}s |"]
        if summary["failed_tests"]:
            lines += ["", "**Failed**"] + [f"- {clean(t, 200)}" for t in summary["failed_tests"][:20]]
            if len(summary["failed_tests"]) > 20:
                lines.append(f"- and {len(summary['failed_tests']) - 20} more")
    lines += ["", "<sub>Posted by the e2e-report workflow from the test run's own summary.</sub>"]
    return "\n".join(lines)


def find_pr(head_sha):
    page = 1
    while page <= 5:
        _, prs = api("GET", f"pulls?state=open&per_page=100&page={page}")
        if not prs:
            return None
        for pr in prs:
            if pr["head"]["sha"] == head_sha:
                return pr["number"]
        page += 1
    return None


def main():
    env = os.environ
    number = find_pr(env["HEAD_SHA"])
    if not number:
        print("no open pull request has this commit at its head")
        return 0
    results = download_results(env["RUN_ID"])
    summary = summarise(results) if results is not None else None
    body = render(summary, env.get("CONCLUSION", ""), env["HEAD_SHA"], env.get("RUN_URL", ""))
    _, comments = api("GET", f"issues/{number}/comments?per_page=100")
    for c in comments or []:
        if (c.get("user") or {}).get("login") == "github-actions[bot]" and MARKER in (c.get("body") or ""):
            api("PATCH", f"issues/comments/{c['id']}", {"body": body})
            return 0
    api("POST", f"issues/{number}/comments", {"body": body})
    return 0


if __name__ == "__main__":
    sys.exit(main())

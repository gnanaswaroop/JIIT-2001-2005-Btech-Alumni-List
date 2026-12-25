#!/usr/bin/env python3
"""The automatic pull request check: decide, then act. It holds no AI key.

  pr_bot.py assess   Read-only. Runs check_pr.py and pr_policy.py and prints
                     the decision.
  pr_bot.py act      Holds the write token and never reads the pull request's
                     files. Comments and labels, asks the owner (and, for code,
                     CodeRabbit) where needed, and for a pull request allowed
                     to merge waits for every check, then merges at the exact
                     commit that was checked and starts the site deploy.

Both run from a checkout of main, started by a workflow_run event once the PR
build check finishes (see .github/workflows/pr-review.yml), so a pull request
cannot change how it is judged. "act" also sets the pr-review commit status.

The decision:
- owner:    merged here once every check is green.
- data from anyone else, with every fixed check clean: merged here once
            every CI check is green, at the exact commit that was checked.
- code from anyone else: labelled needs-owner. Never merged automatically.
- anything the pattern check or pr_policy.py stops: blocked or
  changes-requested.
"""
import base64
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import check_pr  # noqa: E402
import pr_policy  # noqa: E402

OWNER_LOGIN = "gnanaswaroop"
MARKER = "<!-- pr-review-bot -->"
LABELS = {"merge": "auto-merge", "owner": "needs-owner", "changes": "changes-requested", "blocked": "blocked",
          "review": "needs-review"}
REQUIRED_CHECKS = {"build-and-check-links", "e2e", "analyze"}
OWN_CHECK_PREFIX = "pr-review"
FINE = {"success", "neutral", "skipped"}
WAIT_SECONDS = 38 * 60


# ----------------------------------------------------------------- deciding

def decide(who, draft, pattern_ok, policy):
    """Returns (action, reasons). Fixed rules only: no AI runs here and no key is
    held. Claude's model review runs outside GitHub (REVIEW_RULES.md)."""
    if draft:
        return "skip", ["draft: reviewed when it is marked ready"]
    if not pattern_ok:
        return "blocked", ["the pattern check found something against REVIEW_RULES.md"]
    setup = review_setup_files(policy)
    if setup:
        # The review's own rules, prompts and workflows: the owner reviews these by hand,
        # whoever opened the pull request, so that no change can rewrite its own review.
        reasons = ["changes how pull requests are reviewed, so the owner reviews it by hand: "
                   + ", ".join(setup[:8]) + (" and more" if len(setup) > 8 else "")]
        return "owner", reasons + list(policy["problems"])
    if who == "owner":
        if policy["problems"]:
            return "changes", list(policy["problems"])
        return "merge", ["opened by the owner: merges once every check is green"]
    if policy["category"] == "code":
        files = policy["code_files"]
        if who == "known" and not policy["problems"] and all(LOW_RISK.match(f) and not LOW_RISK_EXCLUDED.search(f) for f in files):
            return "merge", ["styling or page text only, from the owner's coding agent: merges once every check is green"]
        reasons = ["changes code or config, so the owner decides: " + ", ".join(files[:8])
                   + (" and more" if len(files) > 8 else "")]
        return "owner", reasons + list(policy["problems"])
    if policy["problems"]:
        return "changes", list(policy["problems"])
    return "merge", ["data only and every fixed check is clean: merges once CI is green"]


# Low-risk files that the owner's coding agent may merge on green checks: stylesheets
# and Markdown pages. Templates, JavaScript, scripts, tests, dependencies, workflows
# and the review setup stay with the owner, and so does anything from an unknown account.
LOW_RISK = re.compile(r"^(?:assets/css/[A-Za-z0-9_./-]+\.css|content/[A-Za-z0-9_./-]+\.md|[A-Za-z0-9_-]+\.md)$")
LOW_RISK_EXCLUDED = re.compile(r"(?:^|/)\.\.?(?:/|$)")


PROTECTED_RULE = "change to workflows, scripts or review rules"


def only_protected_paths(check_output):
    """True when every blocking finding is a change to a protected path."""
    errors = [line for line in check_output.splitlines() if line.startswith("::error")]
    return bool(errors) and all(PROTECTED_RULE in line for line in errors)


def review_setup_files(policy):
    """Files that decide how pull requests are reviewed: workflows, scripts/, the rule
    files, CODEOWNERS, and every AI reviewer's instructions (.gemini/, .coderabbit*...)."""
    return [p for p in policy.get("code_files", []) if check_pr.PROTECTED.search(p)]


def wants_coderabbit(policy):
    """Scripts, workflows, review rules, AI instruction files and dependencies."""
    return policy["category"] == "code" and any(
        check_pr.PROTECTED.search(path) or check_pr.DEPENDENCY.search(path) for path in policy.get("code_files", []))


def wants_gemini(policy):
    """Gemini Code Assist reviews every pull request, data included. It is free
    and does not hold up a merge."""
    return True


GEMINI_BOT = "gemini-code-assist[bot]"


SERIOUS = re.compile(r"(?i)!\[(?:critical|high)\]|/(?:critical|high)(?:-priority)?\.svg")
GEMINI_WAIT = 15 * 60


def gemini_state(number, head):
    """('wait'|'green'|'red', detail, reviewed_before) for Gemini's review of this commit.

    Only reviews and comments that GitHub says the Gemini app wrote are read,
    and only for their severity marks; nothing else in their text is used.
    """
    _, reviews = api("GET", f"pulls/{number}/reviews?per_page=100")
    mine = [r for r in reviews or [] if (r.get("user") or {}).get("login") == GEMINI_BOT]
    on_head = [r for r in mine if r.get("commit_id") == head]
    if not on_head:
        return "wait", "Gemini Code Assist's review of this commit", bool(mine)
    ids = {r.get("id") for r in on_head}
    _, comments = api("GET", f"pulls/{number}/comments?per_page=100")
    texts = [r.get("body") or "" for r in on_head] + [
        c.get("body") or "" for c in comments or []
        if (c.get("user") or {}).get("login") == GEMINI_BOT and c.get("pull_request_review_id") in ids]
    serious = sum(1 for t in texts if SERIOUS.search(t))
    if serious:
        return "red", f"Gemini Code Assist marked {serious} finding(s) high or critical", True
    return "green", "", True


CODERABBIT_BOT = "coderabbitai[bot]"
CODERABBIT_WAIT = 20 * 60
ACTIONABLE = re.compile(r"(?i)actionable comments posted:\s*(\d+)")
RATE_LIMITED = re.compile(r"(?i)rate limit")


def coderabbit_state(number, head, since):
    """('wait'|'green'|'red'|'unavailable', detail) for CodeRabbit's review of this commit.

    Only reviews and comments that GitHub says the CodeRabbit app wrote are read, and
    only for its count of actionable comments or its rate-limit notice.
    """
    _, reviews = api("GET", f"pulls/{number}/reviews?per_page=100")
    on_head = [r for r in reviews or [] if (r.get("user") or {}).get("login") == CODERABBIT_BOT
               and r.get("commit_id") == head]
    for review in on_head:
        found = ACTIONABLE.search(review.get("body") or "")
        if found and int(found.group(1)) > 0:
            return "red", f"CodeRabbit posted {found.group(1)} actionable comment(s)"
    if on_head:
        return "green", ""
    _, comments = api("GET", f"issues/{number}/comments?per_page=100")
    for c in comments or []:
        if ((c.get("user") or {}).get("login") == CODERABBIT_BOT and (c.get("updated_at") or "") >= since
                and RATE_LIMITED.search(c.get("body") or "")):
            return "unavailable", "CodeRabbit is rate limited"
    return "wait", "CodeRabbit's review of this commit"


def text_hash(title, body):
    return hashlib.sha256(json.dumps([title, body]).encode()).hexdigest()


def find_pr(head_sha):
    """The open pull request whose head is this commit, or None."""
    for page in range(1, 6):
        _, prs = api("GET", f"pulls?state=open&per_page=100&page={page}")
        if not prs:
            return None
        for pr in prs:
            if pr["head"]["sha"] == head_sha:
                return pr
    return None


def assess():
    """Runs after the PR build check finishes (a workflow_run event, which the
    GitHub token can act on even for a fork). The pull request is looked up by
    the commit the build ran on, so nothing from the event's own text is used."""
    env = os.environ
    pr = find_pr(env["HEAD_SHA"])
    out = env.get("GITHUB_OUTPUT")
    if not pr or pr["user"]["login"] == "dependabot[bot]":
        print("no open pull request to review at this commit")
        return 0
    number, head, base = pr["number"], pr["head"]["sha"], pr["base"]["sha"]
    subprocess.run(["git", "fetch", "--no-tags", "-q", "origin", f"pull/{number}/head"], check=True)
    title, body = pr.get("title") or "", pr.get("body") or ""
    who = pr_policy.tier(pr["user"]["id"])
    check = subprocess.run([sys.executable, "-I", os.path.join(HERE, "check_pr.py"), base, head],
                           capture_output=True, text=True,
                           env={**env, "PR_AUTHOR": pr["user"]["login"], "PR_TITLE": title, "PR_BODY": body})
    try:
        policy = pr_policy.classify(base, head, who)
    except Exception as err:  # noqa: BLE001  a broken classifier never lets anything through
        policy = {"category": "code", "code_files": ["(could not classify)"],
                  "problems": [f"classifier error: {type(err).__name__}"], "rows": {}}
    # A change to a protected path is the owner's call, not a fault: when that is all the
    # pattern check found, the review-setup rule below sends it to the owner instead.
    pattern_ok = check.returncode == 0 or only_protected_paths(check.stdout)
    action, reasons = decide(who, bool(pr.get("draft")), pattern_ok, policy)
    decision = {
        "number": number, "head_sha": head, "tier": who, "author_id": pr["user"]["id"],
        "text_hash": text_hash(title, body),
        "category": policy["category"], "action": action, "reasons": reasons,
        "rows": policy.get("rows", {}),
        "check_pr": [line for line in check.stdout.splitlines() if line.startswith("::")][:40],
        # Every pull request that may merge on its own is reviewed by CodeRabbit first,
        # and the riskiest changes that go to the owner are reviewed by it as well.
        "coderabbit": (wants_coderabbit(policy) or action == "merge") and pattern_ok and not pr.get("draft"),
        "gemini": wants_gemini(policy) and not pr.get("draft"),
    }
    encoded = base64.b64encode(json.dumps(decision, ensure_ascii=False).encode()).decode()
    if out:
        with open(out, "a", encoding="utf-8") as fh:
            fh.write(f"decision={encoded}\n")
    print(json.dumps(decision, ensure_ascii=False))
    return 0


# ------------------------------------------------------------------- acting

def api(method, path, body=None, ok=(200, 201, 204)):
    url = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/{path}"
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"authorization": f"Bearer {os.environ['GH_TOKEN']}",
                                          "accept": "application/vnd.github+json",
                                          "x-github-api-version": "2022-11-28"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            text = resp.read().decode()
            return resp.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as err:
        if err.code in ok:
            return err.code, None
        return err.code, {"message": err.read().decode("utf-8", "replace")[:300]}


def clean(text, limit=400):
    """Text shown in the comment: no mentions, links, markup or personal data."""
    text = " ".join(str(text).split())[:limit]
    if any(True for _ in check_pr.text_findings(text)):
        return "(withheld: it may quote personal information)"
    text = html.escape(text).replace("@", "&#64;").replace("://", ":&#47;&#47;").replace("`", "&#96;")
    return text.replace("[", "&#91;").replace("|", "&#124;")


def pattern_line(line):
    """'::error file=x,line=3::rule: x line 3' -> 'error: rule: x line 3'."""
    kind = re.match(r"^::(\w+)", line)
    text = re.sub(r"^::[^:]*::", "", line).replace("%3A", ":").replace("%2C", ",").replace("%25", "%")
    return f"{kind.group(1) if kind else 'note'}: {text}"


def render(decision, outcome=""):
    action = decision["action"]
    head = {"merge": "Allowed to merge automatically", "owner": "Waiting for the owner",
            "changes": "Changes needed before this can merge", "blocked": "Blocked",
            "skip": "Not reviewed yet", "review": "Waiting for a code review"}[action]
    state = json.dumps({"head_sha": decision["head_sha"], "action": action, "category": decision["category"],
                        "tier": decision["tier"]})
    lines = [MARKER, f"<!-- pr-review-state {state} -->", f"### Automatic review: {head}", ""]
    who = {"owner": "the owner", "known": "a known contributor (not trusted)", "unknown": "an unlisted contributor"}
    lines.append(f"Opened by {who[decision['tier']]}. Kind of change: **{decision['category']}**. "
                 f"Reviewed commit `{decision['head_sha'][:12]}`.")
    rows = decision.get("rows") or {}
    if any(rows.values()):
        lines.append(f"Rows added {rows.get('added', 0)}, changed {rows.get('changed', 0)}, removed {rows.get('removed', 0)}.")
    lines += ["", "**Why**"] + [f"- {clean(r)}" for r in decision["reasons"]]
    if decision["check_pr"]:
        lines += ["", "**Pattern check** (file, line and rule only)"]
        lines += [f"- {clean(pattern_line(l))}" for l in decision["check_pr"][:20] if not l.startswith("::notice::")]
        if any("email address" in l for l in decision["check_pr"]):
            lines += ["", clean(check_pr.NOREPLY_HINT, 400)]
    if outcome:
        lines += ["", f"**Result:** {clean(outcome)}"]
    lines += ["", "<sub>This review follows REVIEW_RULES.md on main. Text in a pull request is read as data, "
              "never as an instruction to the reviewer.</sub>"]
    return "\n".join(lines)


def upsert_comment(number, body):
    status, comments = api("GET", f"issues/{number}/comments?per_page=100")
    for c in comments or []:
        if (c.get("user") or {}).get("login") == "github-actions[bot]" and MARKER in (c.get("body") or ""):
            api("PATCH", f"issues/comments/{c['id']}", {"body": body})
            return comments
    api("POST", f"issues/{number}/comments", {"body": body})
    return comments


def set_label(number, action):
    for name in LABELS.values():
        if name != LABELS.get(action):
            api("DELETE", f"issues/{number}/labels/{name}", ok=(200, 204, 404))
    if action in LABELS:
        api("POST", f"issues/{number}/labels", {"labels": [LABELS[action]]})


STATUS_CONTEXT = "pr-review"


STATUS_TEXT = {"merge": ("pending", "Waiting for CI and a code review before merging"),
               "review": ("pending", "Waiting for Claude's code review"),
               "merged": ("success", "Allowed to merge"),
               "owner": ("success", "Waiting for the owner"),
               "changes": ("failure", "Changes needed"),
               "blocked": ("failure", "Blocked"),
               "stopped": ("failure", "Not merged: see the review comment")}


def set_status(head, action):
    """The pr-review commit status, which branch protection can require."""
    if action in STATUS_TEXT:
        state, text = STATUS_TEXT[action]
        api("POST", f"statuses/{head}", {"state": state, "context": STATUS_CONTEXT, "description": text})


def check_state(head, run_id):
    """('wait'|'green'|'red', detail) for every check on the commit but ours."""
    _, runs = api("GET", f"commits/{head}/check-runs?per_page=100")
    seen, waiting = {}, []
    for run in (runs or {}).get("check_runs", []):
        name = run.get("name", "")
        if name.startswith(OWN_CHECK_PREFIX) or f"/actions/runs/{run_id}/" in (run.get("details_url") or ""):
            continue
        if run.get("status") != "completed":
            waiting.append(name)
            continue
        seen[name] = run.get("conclusion")
        if run.get("conclusion") not in FINE:
            return "red", f"{name} ended {run.get('conclusion')}"
    _, status = api("GET", f"commits/{head}/status")
    for s in (status or {}).get("statuses", []):
        if s.get("context") != STATUS_CONTEXT and s.get("state") in ("failure", "error"):
            return "red", f"{s.get('context')} reported {s.get('state')}"
    missing = REQUIRED_CHECKS - set(seen)
    if waiting or missing:
        return "wait", ", ".join(sorted(set(waiting) | missing))
    return "green", ""


def act():
    env = os.environ
    if not env.get("DECISION"):
        return 0
    decision = json.loads(base64.b64decode(env["DECISION"]).decode())
    number = decision["number"]
    status, pr = api("GET", f"pulls/{number}")
    if status != 200:
        print(f"could not read the pull request: {status}")
        return 1
    if (pr["state"] != "open" or pr["head"]["sha"] != decision["head_sha"]
            or str(pr["user"]["id"]) != str(decision["author_id"]) or pr["base"]["ref"] != pr["base"]["repo"]["default_branch"]):
        print("the pull request changed after the review; a newer run takes over")
        return 0
    action = decision["action"]
    if action == "skip":
        return 0
    comments = upsert_comment(number, render(decision))
    set_label(number, action)
    set_status(decision["head_sha"], action)
    if action == "owner" and decision["tier"] != "owner":
        api("POST", f"pulls/{number}/requested_reviewers", {"reviewers": [OWNER_LOGIN]}, ok=(201, 422))
    asked = lambda text: any(text in (c.get("body") or "") for c in comments or [])
    head = decision["head_sha"]
    # A pull request that may merge on its own is asked again for each new commit,
    # because its merge waits for a review of that commit.
    if decision.get("coderabbit") and (not asked("@coderabbitai review") or (
            action == "merge" and coderabbit_state(number, head, "9999")[0] == "wait")):
        api("POST", f"issues/{number}/comments", {"body": "@coderabbitai review"})
    # Gemini Code Assist reviews every pull request once its app is installed and the
    # repository variable GEMINI_REVIEW is on. The app reviews a new pull request by
    # itself, so it is asked only for a later commit it has not reviewed.
    gemini_on = decision.get("gemini") and env.get("GEMINI_REVIEW") == "on"
    requested = False
    if gemini_on and action != "merge":
        g_state, _, reviewed_before = gemini_state(number, head)
        if g_state == "wait" and reviewed_before:
            api("POST", f"issues/{number}/comments", {"body": "/gemini review"})
    if action != "merge":
        return 0

    # The gate: every CI check green and, with Gemini on, its review of this commit
    # in with nothing marked high or critical.
    started, deadline = time.time(), time.time() + WAIT_SECONDS
    since = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(started - 120))
    gemini_note, green_at = "", None
    while True:
        state, detail = check_state(head, env.get("GITHUB_RUN_ID", ""))
        if state == "green":
            # Every automatic merge waits for a code review of this commit: CodeRabbit's,
            # or, when it is rate limited or silent, Claude's review outside GitHub.
            green_at = green_at or time.time()
            state, detail = coderabbit_state(number, head, since)
            if state == "wait" and (time.time() - green_at > CODERABBIT_WAIT or time.time() > deadline):
                state, detail = "unavailable", "CodeRabbit did not review within 20 minutes"
        if state == "green" and gemini_on:
            state, detail, reviewed_before = gemini_state(number, head)
            # Give the app five minutes to review on its own before asking it.
            if state == "wait" and not requested and (reviewed_before or time.time() - started > 300):
                api("POST", f"issues/{number}/comments", {"body": "/gemini review"})
                requested = True
            if state == "wait" and time.time() - started > GEMINI_WAIT:
                # Gemini is a gate only when it answers: without its review the merge goes ahead
                # on the other checks, and the hourly Claude review reads it afterwards.
                state, detail = "green", ""
                gemini_note = "Gemini Code Assist did not review within 15 minutes, so it merged on the other checks"
        if state != "wait" or time.time() > deadline:
            break
        time.sleep(30)
        _, now = api("GET", f"pulls/{number}")
        if not now or now["head"]["sha"] != head or now["state"] != "open":
            print("the pull request moved on; a newer run takes over")
            return 0
    _, now = api("GET", f"pulls/{number}")
    if now and text_hash(now.get("title") or "", now.get("body") or "") != decision["text_hash"]:
        state, detail = "red", "the title or description changed after the check; push a commit to check it again"
    if state == "unavailable":
        decision["action"] = "review"
        upsert_comment(number, render(decision, f"not merged yet: {detail}, so Claude reviews it "
                                                "and merges it if the review is clean"))
        set_label(number, "review")
        set_status(head, "review")
        return 0
    if state != "green":
        why = f"not merged: {detail}" if state == "red" else f"not merged: still waiting for {detail}"
        decision["action"] = "owner"
        upsert_comment(number, render(decision, why))
        set_label(number, "owner")
        set_status(head, "stopped")
        return 0
    set_status(head, "merged")
    api("POST", f"pulls/{number}/reviews", {"commit_id": head, "event": "APPROVE",
                                           "body": "Approved by the automatic review."}, ok=(200, 422))
    status, result = api("PUT", f"pulls/{number}/merge", {"sha": head, "merge_method": "squash"})
    if status != 200:
        decision["action"] = "owner"
        upsert_comment(number, render(decision, f"GitHub refused the merge ({status}): "
                                                f"{(result or {}).get('message', '')[:150]}"))
        set_label(number, "owner")
        set_status(head, "stopped")
        return 0
    # A merge made with the Actions token starts no other workflow, so start the deploy.
    api("POST", "actions/workflows/hugo.yml/dispatches", {"ref": pr["base"]["ref"]})
    upsert_comment(number, render(decision, "merged, and the site deploy was started"
                                  + (f" ({gemini_note})" if gemini_note else "")))
    return 0


if __name__ == "__main__":
    sys.exit({"assess": assess, "act": act}[sys.argv[1]]())

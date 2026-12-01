#!/usr/bin/env python3
"""Wait until GitHub Pages has deployed a scan's commit, then let the site's
edge copy expire, before the scan pushes to the API (which sends the alerts).

Why (2026-12-01, the owner's Orem 4Runner alert): scan.yml pushed the commit
and pushed to the API in the same breath. The alerts went out at 14:36:40,
GitHub Pages deployed the same data at 14:37:18, and the site's edge kept the
old scan's manifest a while longer. A phone tapping the alert at once opened
the old list without the car. Waiting here means no app version, old or new,
gets an alert before its data is on the site.

Asks GitHub (the Actions runs list), never yardscout.io. Done when a
successful "pages build and deployment" run is for this commit or a later
one on main (a newer push cancels the older Pages build; the newer one
carries this scan's files too). Then waits --settle seconds (the site
Worker keeps the scan manifest 30 s at the edge).

Never fails the scan: on a timeout or any error it says so and exits 0, and
the API push goes ahead as before.

Run (scan.yml):  python3 tools/wait_pages_deployed.py --sha <commit>
Env: GH_TOKEN (the job's token, actions: read), GITHUB_REPOSITORY.
"""
import argparse
import json
import os
import subprocess
import sys
import time
import urllib.request

PAGES_RUN_NAME = "pages build and deployment"


def pages_run_covering(runs, sha, covers):
    """The successful Pages run whose commit is `sha` or comes after it on
    main (covers(sha, head) says so), else None. Pure apart from `covers`."""
    for r in runs or []:
        if (r or {}).get("name") != PAGES_RUN_NAME:
            continue
        if r.get("status") != "completed" or r.get("conclusion") != "success":
            continue
        head = r.get("head_sha") or ""
        if head == sha or (head and covers(sha, head)):
            return r
    return None


def git_covers(sha, head):
    """Is `sha` an ancestor of `head`? Fetches main once if `head` is not here."""
    def known(c):
        return subprocess.run(["git", "cat-file", "-e", c + "^{commit}"],
                              capture_output=True).returncode == 0
    if not known(head):
        subprocess.run(["git", "fetch", "-q", "origin", "main"], capture_output=True)
        if not known(head):
            return False
    return subprocess.run(["git", "merge-base", "--is-ancestor", sha, head],
                          capture_output=True).returncode == 0


def list_runs(repo, token, per_page=30):
    req = urllib.request.Request(
        f"https://api.github.com/repos/{repo}/actions/runs?per_page={per_page}",
        headers={"Accept": "application/vnd.github+json",
                 "Authorization": f"Bearer {token}",
                 "X-GitHub-Api-Version": "2022-11-28",
                 "User-Agent": "yardscout-scan"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r).get("workflow_runs") or []


def wait(sha, repo, token, timeout=360, interval=15, settle=35,
         lister=list_runs, covers=git_covers, sleep=time.sleep, clock=time.monotonic, log=print):
    """Returns 'deployed', 'timeout' or 'skipped'. Never raises."""
    if not sha:
        log("No new scan commit; nothing to wait for.")
        return "skipped"
    if not (repo and token):
        log("::warning::no GitHub token or repository; pushing to the API without waiting for Pages")
        return "skipped"
    start = clock()
    while True:
        try:
            r = pages_run_covering(lister(repo, token), sha, covers)
        except Exception as e:  # network, API: never fail the scan
            log(f"Pages check failed ({type(e).__name__}); trying again")
            r = None
        waited = int(clock() - start)
        if r:
            log(f"GitHub Pages deployed {r.get('head_sha', '')[:8]} (covers {sha[:8]}) after {waited}s; "
                f"waiting {settle}s for the site's edge copy")
            sleep(settle)
            return "deployed"
        if waited >= timeout:
            log(f"::warning::GitHub Pages had not deployed {sha[:8]} after {waited}s; "
                "pushing to the API anyway (alerts may reach phones before the data)")
            return "timeout"
        sleep(interval)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--sha", default="")
    ap.add_argument("--timeout", type=int, default=360)
    ap.add_argument("--interval", type=int, default=15)
    ap.add_argument("--settle", type=int, default=35)
    a = ap.parse_args(argv)
    try:
        wait(a.sha.strip(), os.environ.get("GITHUB_REPOSITORY", ""), os.environ.get("GH_TOKEN", ""),
             timeout=a.timeout, interval=a.interval, settle=a.settle)
    except Exception as e:  # belt and braces: the scan goes on
        print(f"::warning::Pages wait stopped ({type(e).__name__}); pushing to the API anyway")
    return 0


if __name__ == "__main__":
    sys.exit(main())

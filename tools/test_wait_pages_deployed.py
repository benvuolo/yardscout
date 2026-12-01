#!/usr/bin/env python3
"""Offline tests for tools/wait_pages_deployed.py (scan.yml waits for GitHub
Pages before the API push that sends the alerts).
Run:  python3 tools/test_wait_pages_deployed.py"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import wait_pages_deployed as w

fails = []
def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok: fails.append(name)

SHA, LATER, OTHER = "a" * 40, "b" * 40, "c" * 40
covers = lambda sha, head: (sha, head) == (SHA, LATER)
run = lambda head, status="completed", concl="success", name=w.PAGES_RUN_NAME: \
    {"name": name, "head_sha": head, "status": status, "conclusion": concl}

check("this commit's successful Pages run", w.pages_run_covering([run(SHA)], SHA, covers)["head_sha"] == SHA)
check("a later commit's run covers it (ours was cancelled)",
      w.pages_run_covering([run(LATER), run(SHA, concl="cancelled")], SHA, covers)["head_sha"] == LATER)
check("still running: not yet", w.pages_run_covering([run(SHA, status="in_progress", concl=None)], SHA, covers) is None)
check("an older commit's run: not yet", w.pages_run_covering([run(OTHER)], SHA, covers) is None)
check("the scan run itself is not a Pages run", w.pages_run_covering([run(SHA, name="YardScout Scan")], SHA, covers) is None)
check("a failed Pages run: not yet", w.pages_run_covering([run(SHA, concl="failure")], SHA, covers) is None)

class Clock:
    def __init__(self): self.t = 0.0; self.slept = []
    def now(self): return self.t
    def sleep(self, s): self.slept.append(s); self.t += s

def go(pages, **kw):
    c, calls, logs = Clock(), [], []
    def lister(repo, token):
        calls.append(c.t)
        return pages(len(calls))
    out = w.wait(kw.pop("sha", SHA), "o/r", kw.pop("token", "t"), lister=lister, covers=covers,
                 sleep=c.sleep, clock=c.now, log=logs.append, **kw)
    return out, calls, c.slept, logs

out, calls, slept, logs = go(lambda n: [run(SHA)] if n >= 3 else [run(SHA, status="queued", concl=None)])
check("deployed on the third look", out == "deployed" and len(calls) == 3, f"{out} {calls}")
check("15 s between looks, then 35 s for the edge copy", slept == [15, 15, 35], slept)
check("says what it waited for", any("deployed" in l and "after 30s" in l for l in logs), logs)

out, calls, slept, logs = go(lambda n: [], timeout=60)
check("never deployed: gives up at the timeout", out == "timeout" and len(calls) == 5, f"{out} {len(calls)}")
check("timeout is a warning, not a failure", any(l.startswith("::warning::") for l in logs), logs)
check("timeout: no edge wait", 35 not in slept, slept)

def boom(n):
    if n == 1: raise OSError("network")
    return [run(SHA)]
out, calls, slept, logs = go(boom)
check("an API error is retried, not fatal", out == "deployed" and len(calls) == 2, f"{out} {len(calls)}")

out, calls, slept, logs = go(lambda n: [run(SHA)], sha="")
check("no new commit: nothing to wait for", out == "skipped" and not calls and not slept)
out, calls, slept, logs = go(lambda n: [run(SHA)], token="")
check("no token: skip with a warning", out == "skipped" and not calls and logs and logs[0].startswith("::warning::"))

check("main never fails: bad environment", w.main(["--sha", SHA, "--timeout", "0"]) == 0)

print(f"{len(fails)} FAILED" if fails else "ALL PASS")
sys.exit(1 if fails else 0)

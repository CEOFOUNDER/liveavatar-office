#!/usr/bin/env python3
"""Check (and optionally publish) the AI Coach Entretien Cadre documentation in CEOFOUNDER/liveavatar-office.

The functional specification docs/AI-COACH-SPEC.md must stay in sync with the code that is live.
This script regenerates the PDF, runs consistency checks between the spec, fr/index.html, the backend
and the repository, and with --push commits + pushes docs/README.md/UPLOAD.md to main, then verifies
GitHub (raw file) and the Pages build. Exit code 0 = all checks pass.

Usage (from a clone of the repository):
  python3 tools/docs_sync.py --repo .                            # read-only checks
  python3 tools/docs_sync.py --repo . --source-md docs/AI-COACH-SPEC.md --push
  python3 tools/docs_sync.py --repo . --allow-stale-spec         # skip the "spec newer than code" guard

The PDF is regenerated when a Markdown to PDF command is available ($DOCS_PDF_CMD, default: the first
of `md-to-pdf`, `pandoc`, `manus-md-to-pdf` found on PATH); otherwise the committed PDF is kept and a
warning is printed. .github/workflows/docs-check.yml runs the read-only checks on GitHub.
"""
import argparse
import os
import json
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

SPEC = "docs/AI-COACH-SPEC.md"
PDF = "docs/AI-COACH-SPEC.pdf"
PAGE = "fr/index.html"
SITE = "https://ceofounder.github.io/liveavatar-office/fr/"
CODE_PATHS = ["fr", "backend", ".github"]
NO_AGENT_HOSTS = re.compile(r"manus\.(space|im|md)", re.I)  # third-party host names that must not appear

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" - " + detail) if detail else ""), flush=True)
    return ok


def warn(name, detail):
    print("WARN " + name + ((" - " + detail) if detail else ""), flush=True)


def run(cmd, cwd=None, timeout=120, check_rc=True):
    p = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), capture_output=True, text=True, timeout=timeout)
    if check_rc and p.returncode != 0:
        raise RuntimeError(f"{cmd} -> {p.returncode}\n{p.stdout}\n{p.stderr}")
    return p


def get(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": "docs-sync", "Cache-Control": "no-cache"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:300]
    except Exception as e:  # noqa: BLE001
        return None, str(e)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="git clone of CEOFOUNDER/liveavatar-office")
    ap.add_argument("--source-md", help="working copy of the spec to copy into docs/ and regenerate the PDF")
    ap.add_argument("--push", action="store_true", help="commit and push docs to main (normal push, never force)")
    ap.add_argument("--allow-stale-spec", action="store_true", help="do not fail when code is newer than the spec")
    ap.add_argument("--no-net", action="store_true", help="skip live URL checks")
    ap.add_argument("--pages-timeout", type=int, default=600)
    a = ap.parse_args()
    repo = Path(a.repo)
    spec = repo / SPEC

    # 1. Sync the source and regenerate the PDF
    if a.source_md:
        run(f"git pull -q --rebase origin main", cwd=repo, check_rc=False)
        shutil.copyfile(a.source_md, spec)
    old_md = run(["git", "show", f"HEAD:{SPEC}"], cwd=repo, check_rc=False).stdout
    md_changed = spec.exists() and spec.read_text(encoding="utf-8") != old_md
    if (repo / PDF).exists() and not md_changed:
        check("PDF up to date with the spec", True, "spec unchanged since the last commit")
    elif spec.exists():
        cmd = os.environ.get("DOCS_PDF_CMD") or next((c for c in ["md-to-pdf", "pandoc", "manus-md-to-pdf"] if shutil.which(c)), "")
        if cmd:
            before = (repo / PDF).read_bytes() if (repo / PDF).exists() else b""
            if "pandoc" in cmd:
                run(["pandoc", SPEC, "-o", PDF, "--pdf-engine=xelatex"], cwd=repo, timeout=300)
            else:
                run([cmd, SPEC, PDF], cwd=repo, timeout=300)
            changed = (repo / PDF).read_bytes() != before
            check("PDF regenerated", True, "changed" if changed else "identical")
        elif not (repo / PDF).exists():
            check("PDF exists", False, "missing; set DOCS_PDF_CMD to a Markdown to PDF command")
        else:
            warn("PDF", "not regenerated (no Markdown to PDF command); the committed PDF is kept")
    text = spec.read_text(encoding="utf-8") if spec.exists() else ""
    check("Spec present", spec.exists(), str(spec))

    # 2. Version line and PDF content
    m = re.search(r"_Version (\d+\.\d+) — (\d{1,2} \w+ \d{4})", text)
    check("Version line", bool(m), m.group(0)[1:] if m else "expected '_Version X.Y — D Month YYYY.'")
    if m and (repo / PDF).exists() and shutil.which("pdftotext"):
        pdf = run(["pdftotext", PDF, "-"], cwd=repo).stdout
        check("PDF shows the version", m.group(1) in pdf and "AI Coach Entretien Cadre" in pdf)

    # 3. Spec vs page: the backend URL used by the page must be documented
    page = (repo / PAGE).read_text(encoding="utf-8")
    wm = re.search(r'const WORKER\s*=\s*"([^"]+)"', page)
    worker = wm.group(1).rstrip("/") if wm else ""
    host = re.sub(r"^https?://", "", worker)
    check("Page has const WORKER", bool(worker), worker)
    check("Backend URL documented in spec", bool(worker) and host in text, host)

    # 4. Live backend health (both backends expose /api/health)
    if worker and not a.no_net:
        st, body = get(worker + "/api/health")
        try:
            ok = st == 200 and (json.loads(body).get("ok") is True or json.loads(body).get("status") == "ok")
        except Exception:  # noqa: BLE001
            ok = False
        check("Backend /api/health", ok, f"{worker}/api/health -> {st} {body[:80]}")
        if "workers.dev" in worker:
            check("Spec mentions the deployed Worker", True)
        else:
            warn("Backend", "page does not use a workers.dev Worker URL")

    # 5. Repository paths cited in the spec exist
    cited = set(re.findall(r"`((?:backend|fr|\.github|docs)/[\w./-]+\.(?:ts|sql|yml|yaml|html|md|sh|mp4|jpg))`", text))
    missing = sorted(c for c in cited if not (repo / c).exists())
    check("Spec file references exist", not missing, ", ".join(missing[:8]))

    # 6. Page inline script syntax and HTML div balance
    scripts = re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", page, re.S)
    js = "\n".join(scripts)
    Path("/tmp/_docs_sync_inline.mjs").write_text(js, encoding="utf-8")
    r = run(["node", "--check", "/tmp/_docs_sync_inline.mjs"], check_rc=False)
    check("Page inline JS parses", r.returncode == 0, r.stderr.strip().splitlines()[:1].__str__() if r.returncode else "")
    opens, closes = len(re.findall(r"<div\b", page)), page.count("</div>")
    check("Page <div> balance", opens == closes, f"{opens} open / {closes} close")

    # 6b. No third-party build host or tool host names in code, page or README
    leaks = []
    scanned = ["README.md", "UPLOAD.md"] + [str(p.relative_to(repo)) for p in (repo / "fr").rglob("*") if p.is_file()]
    scanned += [str(p.relative_to(repo)) for d in ["backend", ".github"] for p in (repo / d).rglob("*")
                if p.is_file() and "node_modules" not in p.parts
                and p.suffix in (".ts", ".js", ".sql", ".sh", ".yml", ".yaml", ".md", ".toml", ".json")]
    for f in scanned:
        try:
            if NO_AGENT_HOSTS.search((repo / f).read_text(encoding="utf-8", errors="replace")):
                leaks.append(f)
        except OSError:
            pass
    check("No third-party host names in code or README", not leaks, ", ".join(leaks[:8]))

    # 7. README / UPLOAD point to the backend
    for f in ["README.md", "UPLOAD.md", "backend/README.md"]:
        p = repo / f
        ok = p.exists() and ("backend/worker" in p.read_text(encoding="utf-8") or f.startswith("backend/"))
        check(f"{f} documents backend/worker", ok)

    # 8. Documentation freshness: code must not be newer than the spec
    tspec = int(run(["git", "log", "-1", "--format=%ct", "--", SPEC], cwd=repo).stdout.strip() or 0)
    tcode = int(run(["git", "log", "-1", "--format=%ct", "--"] + CODE_PATHS, cwd=repo).stdout.strip() or 0)
    dirty = run(["git", "status", "--porcelain", "--"] + CODE_PATHS, cwd=repo).stdout.strip()
    if dirty:
        old_ver = (re.search(r"_Version (\d+\.\d+)", old_md) or [None, ""])[1]
        bumped = md_changed and bool(m) and m.group(1) != old_ver
        check("Spec updated with code changes", a.allow_stale_spec or (a.push and bumped),
              "same push: spec bumped to " + (m.group(1) if m else "?") if bumped else "uncommitted code changes: update " + SPEC)
    else:
        check("Spec not older than code", tspec >= tcode or a.allow_stale_spec,
              f"code committed {abs(tcode - tspec) // 60} min {'after' if tcode > tspec else 'before'} the last spec commit: update {SPEC} (version line + lessons)")

    failed = [n for n, ok, _ in results if not ok]
    if failed or not a.push:
        print(f"\n{len(results) - len(failed)} passed, {len(failed)} failed")
        return 1 if failed else 0

    # 9. Publish from GitHub only
    run(["git", "add", "-A"], cwd=repo, check_rc=False)
    if run(["git", "diff", "--cached", "--quiet"], cwd=repo, check_rc=False).returncode != 0:
        ver = m.group(1) if m else "current"
        run(["git", "-c", "user.name=docs-sync", "-c", "user.email=docs-sync@users.noreply.github.com", "commit", "-q", "-m",
             f"docs: AI Coach Entretien Cadre spec v{ver} + PDF"], cwd=repo)
    run(["git", "push", "origin", "HEAD:main"], cwd=repo, timeout=120)
    sha = run(["git", "rev-parse", "HEAD"], cwd=repo).stdout.strip()
    remote = run(["git", "ls-remote", "origin", "refs/heads/main"]).stdout.split()[0]
    check("Pushed to main", remote == sha, sha[:7])

    raw_url = f"https://raw.githubusercontent.com/CEOFOUNDER/liveavatar-office/{sha}/{SPEC}"
    t0 = time.time()
    while time.time() - t0 < 120:
        st, body = get(raw_url + f"?t={int(time.time())}")
        if st == 200 and body == text:
            break
        time.sleep(10)
    check("raw.githubusercontent serves the new spec", st == 200 and body == text, f"{st} after {int(time.time() - t0)}s")

    t0 = time.time()
    commit = status = ""
    while time.time() - t0 < a.pages_timeout:
        # the Pages API needs authentication even on public repos: use gh, fall back to a token
        g = run(["gh", "api", "repos/CEOFOUNDER/liveavatar-office/pages/builds/latest", "--jq",
                 '.status + " " + .commit'], timeout=30, check_rc=False)
        if g.returncode == 0 and g.stdout.split():
            status, commit = g.stdout.split()[:2]
        else:
            token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
            if token:
                req = urllib.request.Request(
                    "https://api.github.com/repos/CEOFOUNDER/liveavatar-office/pages/builds/latest",
                    headers={"Authorization": f"Bearer {token}", "User-Agent": "docs-sync"})
                with urllib.request.urlopen(req, timeout=20) as r:
                    j = json.loads(r.read())
                    commit, status = j.get("commit", ""), j.get("status", "")
        if status == "built" and commit == sha:
            break
        time.sleep(15)
    check("Pages build for the new commit", status == "built" and commit == sha, f"{status} {commit[:7]}")
    failed = [n for n, ok, _ in results if not ok]
    print(f"\n{len(results) - len(failed)} passed, {len(failed)} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

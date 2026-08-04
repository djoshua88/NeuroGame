#!/usr/bin/env python3
"""Inline everything into a single self-contained neurogame.html.

The multi-file version already runs from file://, but one file is easier to
copy to a phone, email to a study partner, or drop on a USB stick - and
"how hard is it to start playing" is the lever that decides whether a study
tool gets opened twice.
"""

from __future__ import annotations

import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, "index.html")
OUT = os.path.join(ROOT, "neurogame.html")
OUT_ARTIFACT = os.path.join(ROOT, "build", "neurogame-artifact.html")

# The Artifact host supplies its own <!doctype>/<head>/<body>, so that build
# emits body content only. It also owns <html>/<body> sizing, hence the
# explicit viewport height on #app instead of the 100%-of-ancestor chain.
ARTIFACT_SHIM = """
<style>
/* Hosted build: the page skeleton belongs to the host, so pin our own box. */
:root { color-scheme: dark; }
#app {
  height: 100dvh;
  min-height: 100dvh;
  overflow: auto;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--sans);
  background-image:
    radial-gradient(1200px 700px at 12% -10%, rgba(76, 201, 240, 0.10), transparent 60%),
    radial-gradient(900px 600px at 100% 0%, rgba(179, 136, 255, 0.08), transparent 55%);
}
body[data-screen="play"] #app { overflow: hidden; }
</style>
"""

SCRIPT_SRC = re.compile(r'<script src="([^"]+)"></script>')
LINK_CSS = re.compile(r'<link rel="stylesheet" href="([^"]+)">')


def read(rel: str) -> str:
    path = os.path.join(ROOT, rel)
    with open(path, encoding="utf8") as fh:
        return fh.read()


def guard(js: str) -> str:
    """Stop any literal </script> inside the code from closing the tag early."""
    return re.sub(r"</(script)", r"<\\/\1", js, flags=re.IGNORECASE)


def main() -> int:
    html = read("index.html")

    missing: list[str] = []

    def css_repl(match: re.Match) -> str:
        rel = match.group(1)
        if not os.path.exists(os.path.join(ROOT, rel)):
            missing.append(rel)
            return match.group(0)
        return "<style>\n" + read(rel) + "\n</style>"

    def js_repl(match: re.Match) -> str:
        rel = match.group(1)
        if not os.path.exists(os.path.join(ROOT, rel)):
            missing.append(rel)
            return match.group(0)
        return "<script>\n" + guard(read(rel)) + "\n</script>"

    html = LINK_CSS.sub(css_repl, html)
    html = SCRIPT_SRC.sub(js_repl, html)

    if missing:
        print("ERROR missing assets: " + ", ".join(missing), file=sys.stderr)
        return 1

    leftovers = SCRIPT_SRC.findall(html) + LINK_CSS.findall(html)
    if leftovers:
        print("ERROR external refs remain: " + ", ".join(leftovers), file=sys.stderr)
        return 1

    standalone = html.replace(
        "<title>",
        "<!-- Single-file build. Regenerate with: python3 tools/bundle.py -->\n<title>",
        1,
    )
    with open(OUT, "w", encoding="utf8") as fh:
        fh.write(standalone)
    print(f"-> {OUT} ({os.path.getsize(OUT) / 1024 / 1024:.2f} MB, fully self-contained)")

    # ---- hosted variant: body content only -------------------------------
    title = re.search(r"<title>(.*?)</title>", html, re.S)
    head = re.search(r"<head>(.*?)</head>", html, re.S)
    body = re.search(r"<body>(.*?)</body>", html, re.S)
    if not (head and body):
        print("ERROR could not split index.html into head/body", file=sys.stderr)
        return 1

    styles = re.findall(r"<style>.*?</style>", head.group(1), re.S)
    parts = [f"<title>{title.group(1).strip() if title else 'NeuroGame'}</title>"]
    parts.extend(styles)
    parts.append(ARTIFACT_SHIM.strip())
    parts.append(body.group(1).strip())
    hosted = "\n".join(parts)

    if re.search(r"</?(?:html|head|body)\b", hosted, re.I) or "<!doctype" in hosted.lower():
        print("ERROR hosted build still carries page-skeleton tags", file=sys.stderr)
        return 1

    os.makedirs(os.path.dirname(OUT_ARTIFACT), exist_ok=True)
    with open(OUT_ARTIFACT, "w", encoding="utf8") as fh:
        fh.write(hosted)
    print(
        f"-> {OUT_ARTIFACT} "
        f"({os.path.getsize(OUT_ARTIFACT) / 1024 / 1024:.2f} MB, body-only for hosting)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

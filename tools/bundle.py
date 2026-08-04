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

    html = html.replace(
        "<title>",
        "<!-- Single-file build. Regenerate with: python3 tools/bundle.py -->\n<title>",
        1,
    )

    with open(OUT, "w", encoding="utf8") as fh:
        fh.write(html)

    leftovers = SCRIPT_SRC.findall(html) + LINK_CSS.findall(html)
    if leftovers:
        print("ERROR external refs remain: " + ", ".join(leftovers), file=sys.stderr)
        return 1

    print(f"-> {OUT} ({os.path.getsize(OUT) / 1024 / 1024:.2f} MB, fully self-contained)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

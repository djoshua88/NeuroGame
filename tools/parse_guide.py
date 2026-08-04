#!/usr/bin/env python3
"""Parse the ABPN 36-day study guide (.docx) into a structured curriculum JSON.

The guide has a very regular shape:

    DAY 01  |  August 3, 2026          <- day marker
    <chapter title>
    Dimension 1: ...                   <- ABPN blueprint tags
    Dimension 2: ...
    Diagnostics: ...
    Treatment: ...
    [Heading2] <section>               <- teaching sections, repeated
        paragraphs / bullets / tables
    [Heading3] Worked board case
        table: Vignette | Reasoning | Best answer
    [Heading3] Rapid recall
        table: Question | Answer

We walk `word/document.xml` in document order so that tables keep their
row/cell structure (the teaching tables are the richest source of paired
facts in the whole document, and a flat text dump destroys them).

Output: content/curriculum.json
"""

from __future__ import annotations

import html
import json
import os
import re
import sys
import zipfile
from typing import Any

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DOCX = os.path.join(
    ROOT, "source", "ABPN_Neurology_Neuroscience_36Day_Study_Guide.docx"
)
DEFAULT_OUT = os.path.join(ROOT, "content", "curriculum.json")

DAY_RE = re.compile(r"^DAY\s+(\d+)\s*\|\s*(.+)$")
TAG_RE = re.compile(r"^(Dimension 1|Dimension 2|Diagnostics|Treatment):\s*(.+)$")
# Trailing source citations like "[R2]" / "[R2, R7]" that belong to the prose,
# not to the fact being learned.
CITE_RE = re.compile(r"\s*\[R[\d,\s R]*\]\s*$")


# --------------------------------------------------------------------------
# XML -> ordered blocks
# --------------------------------------------------------------------------


def _text_of(el) -> str:
    """Concatenate every w:t descendant, honouring tabs and breaks."""
    parts: list[str] = []
    for node in el.iter():
        if node.tag == W + "t":
            parts.append(node.text or "")
        elif node.tag == W + "tab":
            parts.append(" ")
        elif node.tag in (W + "br", W + "cr"):
            parts.append("\n")
    return re.sub(r"[ \t]+", " ", html.unescape("".join(parts))).strip()


def _cell_text(tc) -> str:
    """Text of a table cell, keeping its internal paragraph breaks.

    Callout cells put a bold label in one paragraph and the body in the next
    ("Board rule" / "A finding is useful only if..."). Flattening the cell with
    a plain descendant walk glues them into "Board ruleA finding is...", so we
    join paragraph boundaries with a newline and split on it later.
    """
    paras = [_text_of(p) for p in tc.findall(W + "p")]
    return "\n".join(p for p in paras if p).strip()


def _style_of(par) -> str:
    ppr = par.find(W + "pPr")
    if ppr is None:
        return ""
    style = ppr.find(W + "pStyle")
    if style is None:
        return ""
    return style.get(W + "val", "")


def read_blocks(docx_path: str) -> list[dict[str, Any]]:
    """Return the document body as an ordered list of paragraph/table blocks."""
    import xml.etree.ElementTree as ET

    with zipfile.ZipFile(docx_path) as zf:
        xml = zf.read("word/document.xml")
    body = ET.fromstring(xml).find(W + "body")
    if body is None:
        raise SystemExit("document.xml has no body")

    blocks: list[dict[str, Any]] = []
    for child in body:
        if child.tag == W + "p":
            text = _text_of(child)
            if text:
                blocks.append({"kind": "p", "style": _style_of(child), "text": text})
        elif child.tag == W + "tbl":
            rows: list[list[str]] = []
            for tr in child.findall(W + "tr"):
                cells = [_cell_text(tc) for tc in tr.findall(W + "tc")]
                if any(c for c in cells):
                    rows.append(cells)
            if rows:
                blocks.append({"kind": "table", "rows": rows})
    return blocks


# --------------------------------------------------------------------------
# Blocks -> curriculum
# --------------------------------------------------------------------------


def clean(text: str) -> str:
    text = CITE_RE.sub("", text).strip()
    # The docx uses typographic quotes and arrows; normalise for rendering.
    return (
        text.replace("’", "'")
        .replace("‘", "'")
        .replace("“", '"')
        .replace("”", '"')
        .replace("→", "->")
        .replace("–", "-")
        .replace("—", "-")
        .strip()
    )


def normalise_table(rows: list[list[str]]) -> dict[str, Any]:
    """Split a table into its header row and body rows, padding ragged rows."""
    width = max(len(r) for r in rows)
    padded = [r + [""] * (width - len(r)) for r in rows]
    padded = [[clean(c) for c in r] for r in padded]
    header, body = padded[0], padded[1:]
    return {"header": header, "rows": [r for r in body if any(r)], "cols": width}


def as_callout(table: dict[str, Any]) -> dict[str, str] | None:
    """Single-column "Board rule" / "Red flag" boxes become labelled pearls."""
    if table["cols"] != 1 or table["rows"]:
        return None
    cell = table["header"][0]
    if "\n" not in cell:
        return None
    label, body = cell.split("\n", 1)
    label, body = label.strip(), " ".join(body.split("\n")).strip()
    # A real callout is a short bold label over a sentence of prose.
    if not label or not body or len(label) > 60:
        return None
    return {"label": label, "body": body}


def is_blueprint_table(table: dict[str, Any]) -> bool:
    return any(c.startswith("Dimension 1:") for c in table["header"])


def blueprint_tags(table: dict[str, Any]) -> dict[str, str]:
    tags: dict[str, str] = {}
    cells = list(table["header"]) + [c for row in table["rows"] for c in row]
    for cell in cells:
        for line in cell.split("\n"):
            match = TAG_RE.match(line.strip())
            if match:
                tags[match.group(1)] = clean(match.group(2))
    return tags


def parse_case(table: dict[str, Any] | None, loose: list[str]) -> dict[str, str] | None:
    """Pull vignette / reasoning / best-answer out of a worked-case block."""
    raw: list[str] = []
    if table:
        raw.extend(table["header"])
        for row in table["rows"]:
            raw.extend(row)
    raw.extend(loose)
    # Cells carry their internal paragraph breaks; each line is its own field.
    cells = [c for c in (clean(line) for cell in raw for line in cell.split("\n")) if c]

    case: dict[str, str] = {}
    vignette_bits: list[str] = []
    for cell in cells:
        low = cell.lower()
        if low.startswith("reasoning:"):
            case["reasoning"] = cell.split(":", 1)[1].strip()
        elif low.startswith("best answer:"):
            case["answer"] = cell.split(":", 1)[1].strip()
        elif low in ("vignette", "worked board case"):
            continue
        else:
            vignette_bits.append(cell)
    if vignette_bits:
        case["vignette"] = " ".join(vignette_bits).strip()
    if "vignette" in case and "answer" in case:
        return case
    return None


def parse_recall(table: dict[str, Any] | None) -> list[dict[str, str]]:
    """Rapid-recall tables are Question | Answer pairs under a header row."""
    if not table:
        return []
    pairs: list[dict[str, str]] = []
    rows = list(table["rows"])
    header = [h.lower() for h in table["header"]]
    # If the header isn't literally Question/Answer it is a real data row.
    if not (header and header[0].startswith("question")):
        rows = [table["header"]] + rows
    for row in rows:
        if len(row) >= 2 and row[0] and row[1]:
            pairs.append({"q": row[0], "a": row[1]})
    return pairs


def build_curriculum(blocks: list[dict[str, Any]]) -> dict[str, Any]:
    days: list[dict[str, Any]] = []
    day: dict[str, Any] | None = None
    section: dict[str, Any] | None = None
    mode = "teaching"  # teaching | case | recall
    pending_case_text: list[str] = []
    pending_case_table: dict[str, Any] | None = None
    pending_recall_table: dict[str, Any] | None = None
    front_matter: list[dict[str, Any]] = []

    def close_day() -> None:
        nonlocal day, section, pending_case_table, pending_case_text
        nonlocal pending_recall_table, mode
        if day is None:
            return
        if section and any(
            section[k] for k in ("paragraphs", "bullets", "tables", "callouts")
        ):
            day["sections"].append(section)
        case = parse_case(pending_case_table, pending_case_text)
        if case:
            day["case"] = case
        day["recall"] = parse_recall(pending_recall_table)
        days.append(day)
        day = None
        section = None
        pending_case_table = None
        pending_case_text = []
        pending_recall_table = None
        mode = "teaching"

    def new_section(title: str) -> dict[str, Any]:
        return {
            "title": clean(title),
            "paragraphs": [],
            "bullets": [],
            "tables": [],
            "callouts": [],
        }

    for block in blocks:
        if block["kind"] == "p":
            text = block["text"]
            style = block["style"]

            match = DAY_RE.match(text)
            if match:
                close_day()
                day = {
                    "day": int(match.group(1)),
                    "date": clean(match.group(2)),
                    "title": "",
                    "tags": {},
                    "sections": [],
                    "case": None,
                    "recall": [],
                }
                section = None
                mode = "teaching"
                continue

            if day is None:
                front_matter.append(block)
                continue

            if not day["title"]:
                day["title"] = clean(text)
                continue

            tag = TAG_RE.match(text)
            if tag and mode == "teaching" and not day["sections"]:
                day["tags"][tag.group(1)] = clean(tag.group(2))
                continue

            if style in ("Heading2", "Heading1"):
                if section:
                    day["sections"].append(section)
                section = new_section(text)
                mode = "teaching"
                continue

            if style == "Heading3":
                if section:
                    day["sections"].append(section)
                    section = None
                low = text.lower()
                if "worked board case" in low:
                    mode = "case"
                elif "rapid recall" in low:
                    mode = "recall"
                else:
                    section = new_section(text)
                    mode = "teaching"
                continue

            if mode == "case":
                pending_case_text.append(text)
            elif mode == "recall":
                pass  # recall content always arrives as a table
            else:
                if section is None:
                    section = new_section(day["title"])
                if style == "ListBullet":
                    section["bullets"].append(clean(text))
                else:
                    section["paragraphs"].append(clean(text))

        else:  # table
            table = normalise_table(block["rows"])
            if day is None:
                front_matter.append({"kind": "table", **table})
                continue
            if mode == "case":
                pending_case_table = table
            elif mode == "recall":
                pending_recall_table = table
            elif is_blueprint_table(table):
                day["tags"].update(blueprint_tags(table))
            else:
                if section is None:
                    section = new_section(day["title"])
                callout = as_callout(table)
                if callout:
                    section["callouts"].append(callout)
                else:
                    section["tables"].append(table)

    close_day()
    days.sort(key=lambda d: d["day"])
    return {"days": days, "frontMatterBlocks": len(front_matter)}


def main() -> int:
    docx = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_DOCX
    out = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OUT
    curriculum = build_curriculum(read_blocks(docx))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf8") as fh:
        json.dump(curriculum, fh, indent=1, ensure_ascii=False)

    days = curriculum["days"]
    tables = sum(len(s["tables"]) for d in days for s in d["sections"])
    rows = sum(len(t["rows"]) for d in days for s in d["sections"] for t in s["tables"])
    print(f"days      : {len(days)}")
    print(f"sections  : {sum(len(d['sections']) for d in days)}")
    print(f"tables    : {tables} ({rows} data rows)")
    print(f"bullets   : {sum(len(s['bullets']) for d in days for s in d['sections'])}")
    print(f"callouts  : {sum(len(s['callouts']) for d in days for s in d['sections'])}")
    print(f"cases     : {sum(1 for d in days if d['case'])}")
    print(f"recall Q  : {sum(len(d['recall']) for d in days)}")
    print(f"tagged    : {sum(1 for d in days if d['tags'])}/{len(days)} days")
    missing = [d["day"] for d in days if not d["case"] or not d["recall"] or not d["tags"]]
    if missing:
        print(f"WARNING incomplete days: {missing}")
    print(f"-> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

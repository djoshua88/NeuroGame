#!/usr/bin/env python3
"""Turn the parsed curriculum into playable game items.

Design rules, in priority order:

1. **Never invent medical content.** Every stem, answer, distractor and
   explanation is text lifted from the study guide. The generator only decides
   which true statement to ask about, which *other true statements* to offer as
   wrong answers, and how to phrase the question around them.

2. **Every question must stand on its own.** A table row means something only
   inside its table. "Praxis - test?" is a fragment; "Bedside tests: praxis -
   which test?" is a question. Each stem therefore carries the column it is
   asking about and each item carries its section as context.

3. **Every explanation must be complete.** Restating the key is not an
   explanation. Each item ships the full row it came from *and* a line for each
   distractor saying what that distractor actually belongs to, so a miss teaches
   the discrimination instead of just marking you wrong.

4. **Distractors are siblings.** The guide is full of discrimination tables;
   offering the other rows (or the other columns of the same row) reproduces
   exactly the discrimination the board exam tests.

5. **Match distractor length to the key**, so the longest option is not
   reliably correct, and **reject near-duplicates**, so the key is never
   paraphrased by a distractor.

Output: content/gamedata.js (a classic script assigning window.NG_DATA, so the
game runs from file:// with no server and no build step).
"""

from __future__ import annotations

import json
import os
import re
import unicodedata
from typing import Any, Iterable

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CURRICULUM = os.path.join(ROOT, "content", "curriculum.json")
OUT_JS = os.path.join(ROOT, "content", "gamedata.js")
OUT_JSON = os.path.join(ROOT, "content", "gamedata.json")

OPTIONS = 4
MIN_OPTIONS = 3
SIM_REJECT = 0.62  # token-Jaccard above this = too close to the key

SKIP_SECTIONS = {"source key and scope", "36-day calendar", "abpn blueprint map"}
SKIP_HEADERS = {("code", "source")}

# Matrices where the *columns* are the entities being compared and the first
# column labels the feature ("Feature | Myasthenia gravis | Lambert-Eaton").
# Every other multi-column table is the opposite - the rows are the entities and
# the columns are their attributes - and is handled as a plain lookup table.
# Getting this backwards produced items like "Cells - tB/fungal?" whose options
# mixed a cell description with a protein and a glucose value.
CONTRAST_SIGNATURES = {
    ("feature", "upper motor neuron lesion", "lower motor neuron lesion"),
    ("feature", "demyelinating", "axonal"),
    ("feature", "myasthenia gravis", "lambert-eaton"),
    ("feature", "cerebellar", "sensory", "vestibular"),
    ("pattern", "bulbar lmn", "pseudobulbar bilateral umn", "myasthenic bulbar"),
    ("pattern", "cortex", "subcortex/white matter"),
}

# Columns holding a caveat or refinement rather than a fact about the subject.
# Fine to ask forwards ("what is the trap?"), useless as a reverse clue.
NO_REVERSE = re.compile(
    r"refinement|board concept|caveat|limitation|trap|^why$|do not delay|"
    r"key refinement|board discriminator|think$",
    re.I,
)

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "for", "from", "in",
    "is", "it", "may", "of", "on", "or", "the", "to", "with", "without",
}


# --------------------------------------------------------------------------
# text helpers
# --------------------------------------------------------------------------


def norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").lower()
    return re.sub(r"[^a-z0-9 ]+", " ", text).strip()


def tokens(text: str) -> set[str]:
    return {t for t in norm(text).split() if t and t not in STOPWORDS}


def similarity(a: str, b: str) -> float:
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def too_similar(a: str, b: str) -> bool:
    """Reject look-alike options.

    Three ways two options fail to be distinguishable:
      * one is wholly contained in the other - "Contralateral homonymous
        hemianopia" offered alongside "Contralateral homonymous hemianopia,
        often congruous" is two correct answers, not a discrimination;
      * a short pair shares half its words ("Preserved" / "Relatively
        preserved");
      * a long pair shares most of them.
    """
    ta, tb = tokens(a), tokens(b)
    if ta and tb and (ta <= tb or tb <= ta):
        return True
    score = similarity(a, b)
    short = max(len(a), len(b)) <= 34
    return score > (0.44 if short else SIM_REJECT)


ACRONYM = re.compile(r"^[A-Z][A-Z0-9/&-]*[A-Z0-9]\b")


def lower_first(text: str) -> str:
    """Lower-case a header for mid-sentence use, protecting acronyms.

    "TB/fungal" must not become "tB/fungal": the old check tested the whole
    first word for isupper(), which a mixed token like that fails.
    """
    text = (text or "").strip()
    if not text:
        return text
    if ACRONYM.match(text):
        return text
    return text[0].lower() + text[1:]


def strip_period(text: str) -> str:
    return (text or "").strip().rstrip(".").strip()


def sentence(text: str) -> str:
    """One clean sentence, ending in exactly one full stop."""
    text = (text or "").strip()
    if not text:
        return ""
    if text[-1] in ".!?":
        return text
    return text + "."


def is_plural(header: str) -> bool:
    h = norm(header).split("/")[-1].strip()
    if not h.endswith("s"):
        return False
    return not h.endswith(("ss", "us", "is"))


def tier_of(stem: str, options: Iterable[str]) -> int:
    """1 = snap decision, 5 = long reasoning. Drives adaptive pacing."""
    opts = list(options)
    longest = max((len(o) for o in opts), default=0)
    load = len(stem) + longest * 2
    for cut, tier in ((110, 1), (190, 2), (300, 3), (440, 4)):
        if load < cut:
            return tier
    return 5


# --------------------------------------------------------------------------
# question phrasing
# --------------------------------------------------------------------------


# Headers the guide wrote as instructions rather than nouns; "what is the
# think?" is not a question.
HEADER_PHRASE = {
    "think": "what should you think of first?",
    "think first": "what should you think of first?",
    "why": "why is that the pattern?",
    "do not delay for": "what should you not delay for?",
    # Headers that are already questions: "what is the what it can localize?"
    # is not English.
    "what it can localize": "what can it localize?",
    "what it answers": "what does it answer?",
    "what it can localise": "what can it localise?",
    "why it matters": "why does it matter?",
}

# Bare properties whose value is a description. "Conduction - what is the
# repetition?" is not English; "what is repetition like?" is. Every other
# single-word header ("localization", "test", "mechanism") wants "the".
DESCRIPTIVE_ATTRS = {
    "comprehension", "fluency", "repetition", "speech", "tongue", "motor",
    "sensory", "cells", "protein", "glucose", "tone", "reflexes", "atrophy",
    "fasciculations", "distribution", "weakness",
}


def ask_forward(subject: str, header: str) -> str:
    """"Vermis - what is the primary role?" rather than "Vermis - primary role?"."""
    subject = strip_period(subject)
    head = lower_first(strip_period(header))
    key = norm(header)
    if key in HEADER_PHRASE:
        return f"{subject} - {HEADER_PHRASE[key]}"
    if key in DESCRIPTIVE_ATTRS:
        return f"{subject} - what are {head} like?" if is_plural(header) else (
            f"{subject} - what is {head} like?"
        )
    verb = "are" if is_plural(header) else "is"
    return f"{subject} - what {verb} the {head}?"


def ask_reverse(subject_header: str, value_header: str, value: str) -> str:
    """Label the clue with its column, or the value is uninterpretable alone.

    "Neoplastic, abscess, immune-mediated, compression" means nothing until you
    know it is the *think-first* column of a tempo table.
    """
    return (
        f"{strip_period(value_header)} - {strip_period(value)}. "
        f"Which {lower_first(strip_period(subject_header))} is this?"
    )


def ask_attribute(section: str, attribute: str, entity: str) -> str:
    """Contrast matrix, given the entity: which value does it show?

    The comparison itself goes in the stem. Without it the options are three
    bare names with nothing saying what they are being compared on.
    """
    return (
        f"{strip_period(section)} - {lower_first(strip_period(attribute))}: "
        f"which of these describes {lower_first(strip_period(entity))}?"
    )


def ask_which_entity(section: str, attribute: str, value: str) -> str:
    """Contrast matrix, given a value: which entity shows it?"""
    return (
        f"{strip_period(section)} - {lower_first(strip_period(attribute))}: "
        f"{strip_period(value)}. Which one is this?"
    )


# --------------------------------------------------------------------------
# neuraxis classification (for the localisation map mode)
# --------------------------------------------------------------------------

NEURAXIS = [
    ("nmj", r"neuromuscular junction|\bnmj\b|myasthen|lambert-eaton|presynaptic (?:calcium|terminal)"),
    ("muscle", r"\bmyopath|\bmuscle\b|muscular dystroph|myositis|rhabdomyol"),
    ("optic", r"optic nerve|optic tract|optic chiasm|\bchiasm|retina|optic radiation|\bmeyer|prechiasmal|geniculate"),
    ("occipital", r"occipital|calcarine|striate cortex|visual cortex"),
    ("cerebellum", r"cerebell|vermis|flocculonodular|middle cerebellar peduncle"),
    ("medulla", r"medulla|lateral medullary|wallenberg|pyramidal decussation|hypoglossal nucleus"),
    ("pons", r"\bpons\b|pontine|basis pontis|abducens nucleus|\bmlf\b|medial longitudinal|paramedian pontine"),
    ("midbrain", r"midbrain|cerebral peduncle|oculomotor|third nerve|red nucleus|substantia nigra|tectum|tegmentum|weber|dorsal midbrain|parinaud"),
    ("thalamus", r"thalam"),
    ("basal-ganglia", r"basal ganglia|striat|putamen|caudate|globus pallidus|subthalamic|nigrostriatal"),
    ("white-matter", r"internal capsule|corona radiata|white matter|subcortical|periventricular|centrum semiovale|corpus callosum|lacunar|disconnection"),
    ("spinal-cord", r"spinal cord|myelopath|cord\b|anterior horn|dorsal column|central cord|brown-sequard|cauda equina|conus|syringomyel|transverse myelitis"),
    ("nerve", r"peripheral nerve|polyneuropath|mononeuropath|neuropath|nerve\b|plexus|radicul|\broot\b|axonal|demyelinating"),
    ("temporal", r"temporal lobe|medial temporal|hippocamp|amygdala|uncus|fusiform|wernicke"),
    ("parietal", r"parietal|supramarginal|angular gyrus|neglect|body schema|gerstmann"),
    ("frontal", r"frontal|broca|premotor|motor cortex|prefrontal|orbitofrontal|anterior cingulate|dorsolateral"),
    ("cortex", r"\bcortex\b|cortical|hemispher|perisylvian|dominant hemisphere|nondominant"),
    ("brainstem", r"brainstem|crossed (?:cranial|findings)|cranial nerve"),
    ("diffuse", r"diffuse|encephalopath|delirium|toxic-metabolic|global|bilateral hemispher|meninges|meningitis"),
]

NEURAXIS_LABEL = {
    "frontal": "Frontal lobe",
    "parietal": "Parietal lobe",
    "temporal": "Temporal lobe",
    "occipital": "Occipital lobe",
    "cortex": "Cerebral cortex (unlocalised)",
    "white-matter": "White matter / internal capsule",
    "basal-ganglia": "Basal ganglia",
    "thalamus": "Thalamus",
    "midbrain": "Midbrain",
    "pons": "Pons",
    "medulla": "Medulla",
    "brainstem": "Brainstem (unlocalised)",
    "cerebellum": "Cerebellum",
    "spinal-cord": "Spinal cord",
    "nerve": "Root / plexus / peripheral nerve",
    "nmj": "Neuromuscular junction",
    "muscle": "Muscle",
    "optic": "Visual pathway",
    "diffuse": "Diffuse / multifocal",
}

UNMAPPABLE = {"cortex", "brainstem"}

LOCALIZATION_COLUMNS = {
    "localization", "common localization", "what it can localize",
    "localization mechanism", "localization clue", "site", "level", "region",
    "region circuit", "side region", "cerebellar region", "structures",
    "lesion", "territory",
}


def map_nodes_in(text: str) -> set[str]:
    low = norm(text)
    found = set()
    for node, pattern in NEURAXIS:
        if node in UNMAPPABLE:
            continue
        if re.search(pattern, low):
            found.add(node)
    return found


def map_node(answer: str, *, long_ok: bool = False) -> str | None:
    """Node for the localisation map, derived from the *answer* only, and only
    when the answer names exactly one region."""
    answer = (answer or "").strip()
    if not answer:
        return None
    if len(answer) > 110 and not long_ok:
        return None
    nodes = map_nodes_in(answer)
    return nodes.pop() if len(nodes) == 1 else None


def localization_column(header: str) -> bool:
    return norm(header) in LOCALIZATION_COLUMNS


# --------------------------------------------------------------------------
# item construction
# --------------------------------------------------------------------------


class Candidate:
    """A possible distractor plus a line explaining what it actually belongs to."""

    __slots__ = ("text", "note")

    def __init__(self, text: str, note: str | None = None):
        self.text = (text or "").strip()
        self.note = note


class ItemBuilder:
    def __init__(self) -> None:
        self.items: list[dict[str, Any]] = []
        self._seen: set[tuple[str, str]] = set()
        self.dropped_thin = 0
        self.dropped_quality = 0
        self.drop_reasons: dict[str, int] = {}

    def add(
        self,
        *,
        kind: str,
        day: dict[str, Any],
        section: str,
        stem: str,
        answer: str,
        pools: list[list[Candidate]],
        why_answer: str,
        why_detail: str = "",
        lead: str = "",
        node: str | None = None,
        max_options: int = OPTIONS,
    ) -> bool:
        stem, answer = stem.strip(), answer.strip()
        if not stem or not answer or len(answer) < 2:
            return False

        key = (norm(stem)[:160], norm(answer)[:120])
        if key in self._seen:
            return False

        chosen = self._pick_distractors(answer, pools, max_options - 1)
        if len(chosen) < MIN_OPTIONS - 1:
            self.dropped_thin += 1
            return False

        options = [answer] + [c.text for c in chosen]

        item = {
            "id": f"{kind[:2]}{len(self.items):04d}",
            "k": kind,
            "d": day["day"],
            "t": day["title"],
            "s": section,
            "g": day.get("tags", {}).get("Dimension 1", ""),
            "lead": lead,
            "q": stem,
            "o": options,
            "a": 0,
            # Structured explanation: the key in full, the rest of its row, and
            # a line per distractor saying where that distractor belongs.
            "why": {
                "a": sentence(why_answer),
                "d": sentence(why_detail) if why_detail else "",
                "c": [sentence(c.note) for c in chosen if c.note],
            },
            "tier": tier_of(stem, options),
        }
        if node:
            item["node"] = node

        problem = quality_problem(item)
        if problem:
            self.dropped_quality += 1
            self.drop_reasons[problem] = self.drop_reasons.get(problem, 0) + 1
            return False

        self._seen.add(key)
        self.items.append(item)
        return True

    def _pick_distractors(
        self, answer: str, pools: list[list[Candidate]], want: int
    ) -> list[Candidate]:
        chosen: list[Candidate] = []
        used = {norm(answer)}
        target = len(answer)
        for pool in pools:
            if len(chosen) >= want:
                break
            candidates = []
            for cand in pool:
                n = norm(cand.text)
                if not n or n in used or len(cand.text) < 2:
                    continue
                if too_similar(cand.text, answer):
                    continue
                candidates.append(cand)
            candidates.sort(key=lambda c: abs(len(c.text) - target))
            for cand in candidates:
                if len(chosen) >= want:
                    break
                if any(too_similar(cand.text, c.text) for c in chosen):
                    continue
                if norm(cand.text) in used:
                    continue
                chosen.append(cand)
                used.add(norm(cand.text))
        return chosen


# --------------------------------------------------------------------------
# quality gate
# --------------------------------------------------------------------------

BAD_STEM = re.compile(r"\s-\s*\?|\?\s*\?|^\W|\bnan\b", re.I)


def quality_problem(item: dict[str, Any]) -> str | None:
    """Reject anything that would read as broken to a player."""
    stem = item["q"]
    if not stem.endswith("?"):
        return "stem is not a question"
    if len(stem) < 18:
        return "stem too short"
    if BAD_STEM.search(stem):
        return "malformed stem"
    if re.search(r"\b[a-z][A-Z]", stem):  # "tB/fungal"
        return "broken capitalisation"
    if re.search(r"\bthe (what|why|how|when|which)\b", stem, re.I):
        return "question word used as a noun"
    if not item["why"]["a"]:
        return "no explanation"
    opts = item["o"]
    seen = set()
    for opt in opts:
        n = norm(opt)
        if not n:
            return "empty option"
        if n in seen:
            return "duplicate option"
        seen.add(n)
    return None


# --------------------------------------------------------------------------
# generators
# --------------------------------------------------------------------------


def usable_tables(curriculum: dict[str, Any]):
    out = []
    for day in curriculum["days"]:
        for section in day["sections"]:
            if section["title"].lower() in SKIP_SECTIONS:
                continue
            for table in section["tables"]:
                sig = tuple(h.lower() for h in table["header"])
                if sig in SKIP_HEADERS or len(table["rows"]) < 2:
                    continue
                out.append((day, section["title"], table))
    return out


def is_contrast(table: dict[str, Any]) -> bool:
    return tuple(h.lower() for h in table["header"]) in CONTRAST_SIGNATURES


def answer_line(header: list[str], row: list[str], col: int) -> str:
    """The fact the question asked about, stated in full."""
    return (
        f"{strip_period(row[0])} - {lower_first(strip_period(header[col]))}: "
        f"{strip_period(row[col])}"
    )


def detail_line(header: list[str], row: list[str], skip: int) -> str:
    """The rest of the row: what else the guide says about this subject."""
    parts = [
        f"{strip_period(header[i])}: {strip_period(row[i])}"
        for i in range(1, len(header))
        if i != skip and i < len(row) and row[i]
    ]
    return "; ".join(parts)


def build_lookup_items(builder: ItemBuilder, tables) -> None:
    """Row-per-entity tables: ask each attribute forwards and backwards."""
    for day, sec, table in tables:
        if is_contrast(table):
            continue
        header = table["header"]
        cols = table["cols"]
        rows = [r for r in table["rows"] if r[0] and any(r[1:cols])]
        if len(rows) < 2:
            continue

        for idx, row in enumerate(rows):
            subject = row[0]
            others = [r for j, r in enumerate(rows) if j != idx]

            for col in range(1, cols):
                if col >= len(row) or not row[col]:
                    continue
                value = row[col]

                # forward: subject -> this attribute
                builder.add(
                    kind="lookup",
                    day=day,
                    section=sec,
                    lead="",
                    stem=ask_forward(subject, header[col]),
                    answer=value,
                    why_answer=answer_line(header, row, col),
                    why_detail=detail_line(header, row, col),
                    pools=[
                        [
                            Candidate(
                                r[col],
                                f"{strip_period(r[col])} - that is {lower_first(strip_period(r[0]))}",
                            )
                            for r in others
                            if col < len(r) and r[col]
                        ]
                    ],
                    node=map_node(value) if localization_column(header[col]) else None,
                )

                # reverse: this attribute -> subject
                unique = sum(1 for r in rows if col < len(r) and norm(r[col]) == norm(value)) == 1
                if unique and not NO_REVERSE.search(header[col]):
                    builder.add(
                        kind="lookup",
                        day=day,
                        section=sec,
                        lead="",
                        stem=ask_reverse(header[0], header[col], value),
                        answer=subject,
                        why_answer=answer_line(header, row, col),
                        why_detail=detail_line(header, row, col),
                        pools=[
                            [
                                Candidate(
                                    r[0],
                                    f"{strip_period(r[0])} - {lower_first(strip_period(header[col]))}: "
                                    f"{strip_period(r[col])}"
                                    if col < len(r) and r[col]
                                    else None,
                                )
                                for r in others
                            ]
                        ],
                        node=map_node(subject) if localization_column(header[0]) else None,
                    )


def build_contrast_items(builder: ItemBuilder, tables) -> None:
    """Column-per-entity matrices: the sharpest discriminations in the guide."""
    for day, sec, table in tables:
        if not is_contrast(table):
            continue
        header = table["header"]
        entities = header[1:]
        for row in table["rows"]:
            if not row[0]:
                continue
            attribute = row[0]
            present = [
                (e, row[i + 1])
                for i, e in enumerate(entities)
                if i + 1 < len(row) and row[i + 1]
            ]
            if len(present) < 2:
                continue

            for entity, value in present:
                # given the entity, which value?
                builder.add(
                    kind="contrast",
                    day=day,
                    section=sec,
                    lead="",
                    stem=ask_attribute(sec, attribute, entity),
                    answer=value,
                    why_answer=f"{strip_period(entity)} - "
                    f"{lower_first(strip_period(attribute))}: {strip_period(value)}",
                    pools=[
                        [
                            Candidate(
                                v,
                                f"{strip_period(v)} - that is {lower_first(strip_period(e))}",
                            )
                            for e, v in present
                            if e != entity
                        ]
                    ],
                    max_options=min(OPTIONS, len(present)),
                )

                # given a value, which entity? Only when it belongs to one.
                if sum(1 for _e, v in present if norm(v) == norm(value)) == 1:
                    builder.add(
                        kind="contrast",
                        day=day,
                        section=sec,
                        lead="",
                        stem=ask_which_entity(sec, attribute, value),
                        answer=entity,
                        why_answer=f"{strip_period(entity)} - "
                        f"{lower_first(strip_period(attribute))}: {strip_period(value)}",
                        pools=[
                            [
                                Candidate(
                                    e,
                                    f"{strip_period(e)} - {lower_first(strip_period(attribute))}: "
                                    f"{strip_period(v)}",
                                )
                                for e, v in present
                                if e != entity
                            ]
                        ],
                        max_options=min(OPTIONS, len(present)),
                    )


def build_recall_items(builder: ItemBuilder, curriculum) -> None:
    """Rapid-recall pairs. Each distractor cites the question it answers."""
    everything = [
        (d["day"], p["q"], p["a"]) for d in curriculum["days"] for p in d["recall"]
    ]
    for day in curriculum["days"]:
        pairs = day["recall"]
        for idx, pair in enumerate(pairs):
            same_day = [
                Candidate(p["a"], f'"{strip_period(p["a"])}" answers: {p["q"]}')
                for j, p in enumerate(pairs)
                if j != idx
            ]
            near = [
                Candidate(a, f'"{strip_period(a)}" answers: {q}')
                for dn, q, a in everything
                if dn != day["day"] and abs(dn - day["day"]) <= 4
            ]
            far = [
                Candidate(a, f'"{strip_period(a)}" answers: {q}')
                for dn, q, a in everything
                if dn != day["day"]
            ]
            builder.add(
                kind="recall",
                day=day,
                section="Rapid recall",
                stem=pair["q"],
                answer=pair["a"],
                why_answer=f'{strip_period(pair["q"])} {sentence(pair["a"])}',
                pools=[same_day, near, far],
            )


def build_case_items(builder: ItemBuilder, curriculum) -> None:
    """Worked board cases - the strongest items, and the boss material."""
    cases = [(d["day"], d["case"]) for d in curriculum["days"] if d["case"]]
    for day in curriculum["days"]:
        case = day["case"]
        if not case:
            continue
        others = [
            Candidate(c["answer"], f'"{strip_period(c["answer"])}" is the answer to a Day {dn} case')
            for dn, c in cases
            if dn != day["day"]
        ]
        builder.add(
            kind="case",
            day=day,
            section="Worked board case",
            lead="Worked board case",
            stem=f'{sentence(case["vignette"])} What is the best answer?',
            answer=case["answer"],
            why_answer=case["answer"],
            why_detail=case.get("reasoning", ""),
            pools=[others],
            node=map_node(case["answer"], long_ok=True),
        )


# A bullet is only a usable item if its label names a clinical entity. Labels
# like "Management", "Why not panic" or "Board rule" are section furniture, and
# as options they read as nonsense.
BAD_TERM = re.compile(
    r"^(why|how|when|what|note|board|remember|management|treatment|symptoms|"
    r"signs|caution|red flag|key point|rule|tip|pearl|caveat|do not|beware)\b",
    re.I,
)


def build_definition_items(builder: ItemBuilder, curriculum) -> None:
    """Bullets shaped "Term: description" become recognition items."""
    defs: list[tuple[dict, str, str, str]] = []
    for day in curriculum["days"]:
        for section in day["sections"]:
            if section["title"].lower() in SKIP_SECTIONS:
                continue
            for bullet in section["bullets"]:
                if ":" not in bullet:
                    continue
                term, body = bullet.split(":", 1)
                term, body = term.strip(), body.strip()
                if not term or len(term) > 58 or len(term.split()) > 7:
                    continue
                if len(body) < 35 or BAD_TERM.match(term):
                    continue
                defs.append((day, section["title"], term, body))

    # Only offer an item when its own section has enough sibling terms to make a
    # homogeneous set of options; mixing sections gives absurd choices.
    by_section: dict[tuple[int, str], list[tuple[str, str]]] = {}
    for day, sec, term, body in defs:
        by_section.setdefault((day["day"], sec), []).append((term, body))

    for day, sec, term, body in defs:
        siblings = by_section[(day["day"], sec)]
        if len(siblings) < 4:
            continue
        pool = [
            Candidate(t, f"{strip_period(t)} - {strip_period(b)}")
            for t, b in siblings
            if t != term
        ]
        builder.add(
            kind="define",
            day=day,
            section=sec,
            lead="",
            stem=f"{sentence(body)} Which of these does that describe?",
            answer=term,
            why_answer=f"{strip_period(term)} - {strip_period(body)}",
            pools=[pool],
        )


# --------------------------------------------------------------------------
# pearls, bosses
# --------------------------------------------------------------------------


def build_pearls(curriculum) -> list[dict[str, Any]]:
    pearls = []
    for day in curriculum["days"]:
        for section in day["sections"]:
            for callout in section["callouts"]:
                pearls.append(
                    {
                        "d": day["day"],
                        "label": callout["label"],
                        "body": callout["body"],
                        "t": day["title"],
                    }
                )
            if section["title"].lower().startswith("one-line"):
                for bullet in section["bullets"]:
                    if ":" in bullet:
                        label, body = bullet.split(":", 1)
                        pearls.append(
                            {
                                "d": day["day"],
                                "label": label.strip(),
                                "body": body.strip(),
                                "t": day["title"],
                            }
                        )
    return pearls


BOSSES = [
    {
        "id": "code-stroke",
        "name": "CODE STROKE",
        "sub": "Door-to-needle clock is running",
        "days": [17, 18],
        "vitals": "Perfusion",
        "icon": "stroke",
        "brief": "A hyperacute deficit just rolled through the door. Localise the vessel, respect the clock, and do not delay reperfusion for the wrong test.",
    },
    {
        "id": "status-epilepticus",
        "name": "STATUS EPILEPTICUS",
        "sub": "Convulsions will not stop",
        "days": [19, 20],
        "vitals": "Neuronal reserve",
        "icon": "seizure",
        "brief": "Ongoing convulsive activity. Every minute of delay costs neurons. Classify, benzodiazepine first, then a definitive agent.",
    },
    {
        "id": "rising-icp",
        "name": "RISING PRESSURE",
        "sub": "The pupil is changing",
        "days": [24, 26],
        "vitals": "Compliance",
        "icon": "icp",
        "brief": "Intracranial pressure is climbing toward herniation. Read the herniation syndrome from the eyes and the level of arousal.",
    },
    {
        "id": "cns-infection",
        "name": "MENINGEAL EMERGENCY",
        "sub": "Fever, headache, altered mind",
        "days": [23, 32],
        "vitals": "Sterility",
        "icon": "infection",
        "brief": "Bacterial meningitis and autoimmune encephalitis both punish hesitation. Read the CSF, do not delay antibiotics for imaging.",
    },
    {
        "id": "cord-compression",
        "name": "CORD ALERT",
        "sub": "A level is rising",
        "days": [14, 25],
        "vitals": "Cord function",
        "icon": "cord",
        "brief": "A sensory level with bilateral long-tract signs is a surgical clock, not a diagnosis to observe.",
    },
    {
        "id": "toxic-syndromes",
        "name": "TOXIDROME",
        "sub": "The medication list is the lesion",
        "days": [27, 35],
        "vitals": "Autonomic stability",
        "icon": "tox",
        "brief": "Rigidity, fever and autonomic instability in a psychiatric patient. Serotonin syndrome, NMS, and catatonia diverge on the examination.",
    },
    {
        "id": "neuromuscular-failure",
        "name": "RESPIRATORY FAILURE",
        "sub": "The weakness is climbing",
        "days": [15, 16],
        "vitals": "Vital capacity",
        "icon": "nmj",
        "brief": "Ascending or fatigable weakness threatening the diaphragm. Saturation is the last thing to fall - do not wait for it.",
    },
    {
        "id": "final-rounds",
        "name": "FINAL ROUNDS",
        "sub": "Everything, all at once",
        "days": [36, 33, 34],
        "vitals": "Attending confidence",
        "icon": "final",
        "brief": "Integrated cases. Localise, name the mechanism, choose the next step. This is the exam.",
    },
]


def validate(items: list[dict[str, Any]]) -> list[str]:
    """Fail the build on anything a player would call confusing."""
    problems: list[str] = []
    for item in items:
        where = f'{item["id"]} D{item["d"]:02d} {item["q"][:60]!r}'
        problem = quality_problem(item)
        if problem:
            problems.append(f"{where}: {problem}")
        opts = item["o"]
        if not 0 <= item["a"] < len(opts):
            problems.append(f"{where}: answer index out of range")
        if len(opts) < MIN_OPTIONS:
            problems.append(f"{where}: only {len(opts)} options")
        key = opts[item["a"]]
        for j, opt in enumerate(opts):
            if j == item["a"]:
                continue
            if too_similar(opt, key):
                problems.append(f"{where}: distractor too close to key {opt[:50]!r}")
        # The stem must not contain its own answer.
        if len(key) > 12 and norm(key) in norm(item["q"]):
            problems.append(f"{where}: the key appears inside the stem")
        # An explanation that only restates the key teaches nothing; every item
        # must say where each wrong option actually belongs.
        if len(item["why"].get("c") or []) < len(opts) - 1:
            problems.append(f"{where}: missing explanations for some distractors")
    return problems


def main() -> int:
    with open(CURRICULUM, encoding="utf8") as fh:
        curriculum = json.load(fh)

    builder = ItemBuilder()
    tables = usable_tables(curriculum)
    build_contrast_items(builder, tables)
    build_lookup_items(builder, tables)
    build_recall_items(builder, curriculum)
    build_case_items(builder, curriculum)
    build_definition_items(builder, curriculum)

    items = builder.items
    pearls = build_pearls(curriculum)

    problems = validate(items)
    if problems:
        print(f"VALIDATION FAILED: {len(problems)} problems")
        for line in problems[:20]:
            print("  " + line)
        return 1

    days = [
        {
            "d": d["day"],
            "date": d["date"],
            "title": d["title"],
            "tags": d["tags"],
            "sections": [s["title"] for s in d["sections"]],
        }
        for d in curriculum["days"]
    ]

    first = days[0]["date"] if days else ""
    last = days[-1]["date"] if days else ""
    exam = ""
    if last:
        from datetime import datetime, timedelta

        try:
            exam = (datetime.strptime(last, "%B %d, %Y") + timedelta(days=1)).strftime(
                "%Y-%m-%d"
            )
        except ValueError:
            exam = ""

    data = {
        "version": 2,
        "meta": {
            "title": "ABPN Psychiatry Certification - Neurology and Neuroscience",
            "startDate": first,
            "endDate": last,
            "examDate": exam,
            "totalDays": len(days),
        },
        "days": days,
        "items": items,
        "pearls": pearls,
        "bosses": BOSSES,
        "neuraxis": NEURAXIS_LABEL,
    }

    os.makedirs(os.path.dirname(OUT_JS), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    with open(OUT_JS, "w", encoding="utf8") as fh:
        fh.write("/* Generated by tools/build_items.py - do not edit by hand. */\n")
        fh.write("window.NG_DATA=")
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")

    from collections import Counter

    kinds = Counter(i["k"] for i in items)
    tiers = Counter(i["tier"] for i in items)
    nodes = Counter(i.get("node") for i in items if i.get("node"))
    with_contrast = sum(1 for i in items if i["why"]["c"])
    print(f"items    : {len(items)}")
    print(f"  dropped: {builder.dropped_thin} thin distractors, "
          f"{builder.dropped_quality} failed the quality gate")
    for reason, n in sorted(builder.drop_reasons.items(), key=lambda kv: -kv[1]):
        print(f"           {n:5d}  {reason}")
    print(f"by kind  : {dict(sorted(kinds.items()))}")
    print(f"by tier  : {dict(sorted(tiers.items()))}")
    print(f"explained: {with_contrast}/{len(items)} carry per-distractor contrast lines")
    print(f"mappable : {sum(nodes.values())}")
    print(f"pearls   : {len(pearls)}")
    per_day = Counter(i["d"] for i in items)
    print(f"per day  : min {min(per_day.values())} max {max(per_day.values())}")
    print(f"-> {OUT_JS} ({os.path.getsize(OUT_JS)/1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

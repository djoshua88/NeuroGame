#!/usr/bin/env python3
"""Turn the parsed curriculum into playable game items.

Design rules, in priority order:

1. **Never invent medical content.** Every stem, answer, distractor and
   explanation is text lifted from the study guide. The generator only decides
   which true statement to ask about and which *other true statements* to offer
   as wrong answers.

2. **Distractors come from siblings.** The guide's tables are discrimination
   tables - "Site | Characteristic pattern | Why", "Feature | Myasthenia gravis
   | Lambert-Eaton". Offering the other rows (or the other columns) as
   distractors reproduces exactly the discrimination the board exam tests, and
   guarantees the distractors are plausible without being correct.

3. **Match distractor length to the answer.** In hand-written MCQs the longest
   option is correct far more often than chance; a player who notices that stops
   learning neurology and starts learning the generator. Candidates are ranked
   by closeness in length so the options look interchangeable.

4. **Reject near-duplicates.** A distractor that paraphrases the key makes the
   item unanswerable. Token-level Jaccard similarity above a threshold is
   dropped.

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

# Sections that are bibliography / scaffolding rather than learnable content.
SKIP_SECTIONS = {"source key and scope", "36-day calendar", "abpn blueprint map"}
SKIP_HEADERS = {("code", "source")}

# 3-column tables that compare two entities rather than mapping A->B.
# Keyed by header signature so the list survives reordering of the document.
CONTRAST_SIGNATURES = {
    ("pattern", "cortex", "subcortex/white matter"),
    ("mimic", "features favoring mimic", "features favoring epileptic seizure"),
    ("syndrome", "motor", "sensory/autonomic"),
}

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


def lower_first(text: str) -> str:
    """Lower-case a column header for use mid-sentence, keeping acronyms."""
    text = text.strip()
    if not text:
        return text
    words = text.split()
    if len(words[0]) > 1 and words[0].isupper():
        return text
    return text[0].lower() + text[1:]


def sentence(text: str) -> str:
    text = text.strip().rstrip(".")
    return text


def tier_of(stem: str, options: Iterable[str]) -> int:
    """1 = snap decision, 5 = long reasoning. Drives adaptive pacing."""
    opts = list(options)
    longest = max((len(o) for o in opts), default=0)
    load = len(stem) + longest * 2
    for cut, tier in ((90, 1), (170, 2), (280, 3), (420, 4)):
        if load < cut:
            return tier
    return 5


# --------------------------------------------------------------------------
# neuraxis classification (for the localisation map mode)
# --------------------------------------------------------------------------

# Ordered most-specific first: the first pattern that matches wins, so
# "internal capsule" is not swallowed by a looser "capsule"/"cortex" rule.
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


# "cortex" and "brainstem" are real classifications but useless as *map
# targets*: a player told "dominant hemisphere" cannot know whether the game
# wants the generic cortex blob or the frontal lobe sitting inside it. They
# stay out of the localisation mode and are still drilled everywhere else.
UNMAPPABLE = {"cortex", "brainstem"}


def classify_neuraxis(text: str) -> str | None:
    low = norm(text)
    for node, pattern in NEURAXIS:
        if re.search(pattern, low):
            return node
    return None


# Column headers whose cells name a *place on the neuraxis*. Only these feed
# the localisation map; a "Syndrome" or "Pattern" column can classify to a
# region without the question actually asking where the lesion is.
LOCALIZATION_COLUMNS = {
    "localization",
    "common localization",
    "what it can localize",
    "localization mechanism",
    "localization clue",
    "site",
    "level",
    "region",
    "region circuit",
    "side region",
    "cerebellar region",
    "structures",
    "lesion",
    "territory",
}

# A terse answer names a place; a long one describes a syndrome.
TERSE_LOCALIZATION = 62


def map_nodes_in(text: str) -> set[str]:
    """Every distinct mappable node named anywhere in the text."""
    low = norm(text)
    found = set()
    for node, pattern in NEURAXIS:
        if node in UNMAPPABLE:
            continue
        if re.search(pattern, low):
            found.add(node)
    return found


def map_node(answer: str, *, long_ok: bool = False, terse: bool = False) -> str | None:
    """Node for the localisation map, derived from the *answer* only.

    The map asks "where is the lesion", so the thing being clicked has to be
    what the key names. Two rules keep the mode honest:

    * derive from the answer, never from the stem or row subject - otherwise
      the correct target is not the stated answer;
    * reject answers naming more than one region ("Internal capsule or pons"),
      because on a clickable map those have two right answers.
    """
    answer = answer.strip()
    if not answer:
        return None
    if terse and len(answer) > TERSE_LOCALIZATION:
        return None
    if len(answer) > 110 and not long_ok:
        return None
    nodes = map_nodes_in(answer)
    if len(nodes) != 1:
        return None
    return nodes.pop()


def localization_column(header: str) -> bool:
    return norm(header) in LOCALIZATION_COLUMNS


# --------------------------------------------------------------------------
# item construction
# --------------------------------------------------------------------------


class ItemBuilder:
    def __init__(self) -> None:
        self.items: list[dict[str, Any]] = []
        self._seen: set[tuple[str, str]] = set()
        self._dropped = 0

    def add(
        self,
        *,
        kind: str,
        day: dict[str, Any],
        section: str,
        stem: str,
        answer: str,
        pools: list[list[str]],
        why: str = "",
        lead: str = "",
        node: str | None = None,
        max_options: int = OPTIONS,
    ) -> bool:
        """Assemble one item; returns False if it could not be made valid."""
        stem, answer = stem.strip(), answer.strip()
        if not stem or not answer or len(answer) < 2:
            return False

        key = (norm(stem)[:160], norm(answer)[:120])
        if key in self._seen:
            return False

        distractors = self._pick_distractors(answer, pools, max_options - 1)
        if len(distractors) < MIN_OPTIONS - 1:
            self._dropped += 1
            return False

        options = [answer] + distractors
        self._seen.add(key)
        self.items.append(
            {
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
                "why": why.strip(),
                "tier": tier_of(stem, options),
                **({"node": node} if node else {}),
            }
        )
        return True

    def _pick_distractors(
        self, answer: str, pools: list[list[str]], want: int
    ) -> list[str]:
        """Draw from pools in priority order, preferring similar-length text.

        Length matching matters: if the key is reliably the longest option the
        item stops testing neurology.
        """
        chosen: list[str] = []
        used = {norm(answer)}
        target = len(answer)
        for pool in pools:
            if len(chosen) >= want:
                break
            candidates = []
            for cand in pool:
                cand = cand.strip()
                n = norm(cand)
                if not n or n in used or len(cand) < 2:
                    continue
                if similarity(cand, answer) > SIM_REJECT:
                    continue
                if any(similarity(cand, c) > SIM_REJECT for c in chosen):
                    continue
                candidates.append(cand)
            candidates.sort(key=lambda c: abs(len(c) - target))
            for cand in candidates:
                if len(chosen) >= want:
                    break
                if any(similarity(cand, c) > SIM_REJECT for c in chosen):
                    continue
                chosen.append(cand)
                used.add(norm(cand))
        return chosen


# --------------------------------------------------------------------------
# generators
# --------------------------------------------------------------------------


def usable_tables(curriculum: dict[str, Any]) -> list[tuple[dict, str, dict]]:
    out = []
    for day in curriculum["days"]:
        for section in day["sections"]:
            if section["title"].lower() in SKIP_SECTIONS:
                continue
            for table in section["tables"]:
                sig = tuple(h.lower() for h in table["header"])
                if sig in SKIP_HEADERS:
                    continue
                if len(table["rows"]) < 2:
                    continue
                out.append((day, section["title"], table))
    return out


def is_matrix(table: dict[str, Any]) -> bool:
    sig = tuple(h.lower() for h in table["header"])
    if table["cols"] >= 4:
        return True
    if table["cols"] == 3 and sig[0] in ("feature",):
        return True
    return sig in CONTRAST_SIGNATURES


def build_mapping_items(builder: ItemBuilder, tables) -> None:
    """A->B lookup tables: ask forward and backward, distractors = sibling rows."""
    # Fallback pool for thin tables. Keyed by the *whole* header signature plus
    # the column index, not by the column name alone: two tables can both have
    # a "System" column while meaning ascending sensory systems in one and
    # neurotransmitter systems in the other, and borrowing across them yields
    # distractors nobody would ever pick.
    by_header: dict[tuple, list[str]] = {}
    for _day, _sec, table in tables:
        if is_matrix(table):
            continue
        sig = tuple(norm(h) for h in table["header"])
        for col in range(table["cols"]):
            by_header.setdefault((sig, col), []).extend(
                r[col] for r in table["rows"] if len(r) > col and r[col]
            )

    for day, sec, table in tables:
        if is_matrix(table):
            continue
        header = table["header"]
        sig = tuple(norm(h) for h in header)
        rows = [r for r in table["rows"] if all(r[: table["cols"]])]
        if len(rows) < 2:
            continue
        same_day_cols: dict[int, list[str]] = {
            c: [r[c] for r in rows] for c in range(table["cols"])
        }

        def unique_in_column(col: int, value: str) -> bool:
            """A reverse lookup is only fair if the clue maps to one row."""
            return sum(1 for r in rows if norm(r[col]) == norm(value)) == 1

        for idx, row in enumerate(rows):
            siblings = {c: [r[c] for j, r in enumerate(rows) if j != idx] for c in same_day_cols}
            subject = row[0]
            third = row[2] if table["cols"] > 2 else ""

            # forward: subject -> column 1
            builder.add(
                kind="map",
                day=day,
                section=sec,
                lead=subject,
                stem=f"{sentence(subject)} - {lower_first(header[1])}?",
                answer=row[1],
                why=f"{sentence(subject)}: {sentence(row[1])}"
                + (f". {sentence(third)}." if third else "."),
                pools=[siblings[1], by_header.get((sig, 1), [])],
                node=map_node(row[1]) if localization_column(header[1]) else None,
            )

            # reverse: column 1 -> subject, only when the clue is unambiguous
            if unique_in_column(1, row[1]):
                builder.add(
                    kind="map",
                    day=day,
                    section=sec,
                    stem=f"Which {lower_first(header[0])} shows this? — {sentence(row[1])}",
                    answer=subject,
                    why=f"{sentence(subject)}: {sentence(row[1])}"
                    + (f". {sentence(third)}." if third else "."),
                    pools=[siblings[0], by_header.get((sig, 0), [])],
                    node=map_node(subject) if localization_column(header[0]) else None,
                )

            # third column, when it carries its own fact
            if table["cols"] > 2 and third:
                builder.add(
                    kind="map",
                    day=day,
                    section=sec,
                    lead=subject,
                    stem=f"{sentence(subject)} - {lower_first(header[2])}?",
                    answer=third,
                    why=f"{sentence(subject)}: {sentence(row[1])}. {sentence(third)}.",
                    pools=[siblings[2], by_header.get((sig, 2), [])],
                    node=map_node(third) if localization_column(header[2]) else None,
                )


def build_matrix_items(builder: ItemBuilder, tables) -> None:
    """Discrimination matrices: the other columns of the same row are the
    single best distractor set in the whole corpus."""
    for day, sec, table in tables:
        if not is_matrix(table):
            continue
        header = table["header"]
        entities = header[1:]
        rows = [r for r in table["rows"] if r[0]]
        for row in rows:
            feature = row[0]
            values = row[1 : 1 + len(entities)]
            present = [(e, v) for e, v in zip(entities, values) if v]
            if len(present) < 2:
                continue

            for entity, value in present:
                others = [v for e, v in present if e != entity]
                same_row_note = "; ".join(f"{e}: {sentence(v)}" for e, v in present)

                # "What does X show for this feature?"
                builder.add(
                    kind="contrast",
                    day=day,
                    section=sec,
                    lead=entity,
                    stem=f"{sentence(entity)} — {lower_first(feature)}?",
                    answer=value,
                    why=same_row_note + ".",
                    pools=[others, [v for _e, v in present]],
                    max_options=min(OPTIONS, len(present)),
                )

                # "Which one shows this?" - the snap discrimination.
                # Only fair when this feature value belongs to exactly one
                # entity: transcortical motor aphasia has *both* preserved
                # comprehension and preserved repetition, so "Preserved -
                # which one?" would have two right answers.
                if sum(1 for _e, v in present if norm(v) == norm(value)) == 1:
                    builder.add(
                        kind="contrast",
                        day=day,
                        section=sec,
                        lead=feature,
                        stem=f"{sentence(feature)}: {sentence(value)}. Which one?",
                        answer=entity,
                        why=same_row_note + ".",
                        pools=[[e for e, _v in present], list(entities)],
                        max_options=min(OPTIONS, len(present)),
                    )


def build_recall_items(builder: ItemBuilder, curriculum) -> None:
    """182 Rapid-recall pairs. Distractors: other answers, nearest day first."""
    all_answers = [
        (d["day"], p["a"]) for d in curriculum["days"] for p in d["recall"]
    ]
    for day in curriculum["days"]:
        pairs = day["recall"]
        for idx, pair in enumerate(pairs):
            same_day = [p["a"] for j, p in enumerate(pairs) if j != idx]
            near = [
                a for dnum, a in all_answers if abs(dnum - day["day"]) <= 3 and dnum != day["day"]
            ]
            far = [a for dnum, a in all_answers if dnum != day["day"]]
            builder.add(
                kind="recall",
                day=day,
                section="Rapid recall",
                stem=pair["q"],
                answer=pair["a"],
                why=f"{pair['q']} {pair['a']}",
                pools=[same_day, near, far],
                node=None,  # recall answers state facts, not places
            )


def build_case_items(builder: ItemBuilder, curriculum) -> None:
    """Worked board cases: the highest-value items, used for boss encounters."""
    answers = [(d["day"], d["case"]["answer"]) for d in curriculum["days"] if d["case"]]
    for day in curriculum["days"]:
        case = day["case"]
        if not case:
            continue
        others = [a for dnum, a in answers if dnum != day["day"]]
        near = [a for dnum, a in answers if abs(dnum - day["day"]) <= 6 and dnum != day["day"]]
        builder.add(
            kind="case",
            day=day,
            section="Worked board case",
            stem=case["vignette"],
            answer=case["answer"],
            why=case.get("reasoning", ""),
            pools=[near, others],
            node=map_node(case["answer"], long_ok=True),
        )


def build_bullet_items(builder: ItemBuilder, curriculum) -> None:
    """Bullets shaped "Term: explanation" become term-recognition items."""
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
                # A definition bullet has a short label and a real sentence.
                if not term or len(term) > 58 or len(term.split()) > 7 or len(body) < 25:
                    continue
                defs.append((day, section["title"], term, body))

    all_terms = [t for _d, _s, t, _b in defs]
    for day, sec, term, body in defs:
        same_section = [
            t for d2, s2, t, _b in defs if d2["day"] == day["day"] and s2 == sec and t != term
        ]
        same_day = [t for d2, _s, t, _b in defs if d2["day"] == day["day"] and t != term]
        builder.add(
            kind="bullet",
            day=day,
            section=sec,
            stem=body,
            answer=term,
            why=f"{term}: {body}",
            pools=[same_section, same_day, all_terms],
            node=None,  # bullet answers are terms, not places
        )


# --------------------------------------------------------------------------
# pearls, bosses, blueprint domains
# --------------------------------------------------------------------------


def build_pearls(curriculum) -> list[dict[str, Any]]:
    """Callout boxes + Day 36 one-liners, shown as between-wave rewards."""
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
    """Structural checks that must hold for every shipped item."""
    problems: list[str] = []
    for item in items:
        opts = item["o"]
        where = f'{item["id"]} D{item["d"]:02d} {item["q"][:60]!r}'
        if not 0 <= item["a"] < len(opts):
            problems.append(f"{where}: answer index out of range")
        if len(opts) < MIN_OPTIONS:
            problems.append(f"{where}: only {len(opts)} options")
        seen: set[str] = set()
        for opt in opts:
            n = norm(opt)
            if n in seen:
                problems.append(f"{where}: duplicate option {opt[:50]!r}")
            seen.add(n)
        key = opts[item["a"]]
        for j, opt in enumerate(opts):
            if j == item["a"]:
                continue
            if similarity(opt, key) > SIM_REJECT:
                problems.append(f"{where}: distractor too close to key {opt[:50]!r}")
        if not item["q"] or not key:
            problems.append(f"{where}: empty stem or key")
    return problems


def main() -> int:
    with open(CURRICULUM, encoding="utf8") as fh:
        curriculum = json.load(fh)

    builder = ItemBuilder()
    tables = usable_tables(curriculum)
    build_matrix_items(builder, tables)
    build_mapping_items(builder, tables)
    build_recall_items(builder, curriculum)
    build_case_items(builder, curriculum)
    build_bullet_items(builder, curriculum)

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

    # The guide is a dated 36-day plan, so the game can show the learner where
    # they are in their own schedule rather than an abstract level number.
    first = days[0]["date"] if days else ""
    last = days[-1]["date"] if days else ""
    exam = ""
    if last:
        from datetime import datetime, timedelta

        try:
            exam_dt = datetime.strptime(last, "%B %d, %Y") + timedelta(days=1)
            exam = exam_dt.strftime("%Y-%m-%d")
        except ValueError:
            exam = ""

    data = {
        "version": 1,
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
    print(f"items    : {len(items)}  (dropped {builder._dropped} for thin distractors)")
    print(f"by kind  : {dict(sorted(kinds.items()))}")
    print(f"by tier  : {dict(sorted(tiers.items()))}")
    print(f"mappable : {sum(nodes.values())} items carry a neuraxis node")
    print(f"nodes    : {dict(sorted(nodes.items(), key=lambda kv: -kv[1]))}")
    print(f"pearls   : {len(pearls)}")
    per_day = Counter(i["d"] for i in items)
    thin = [d for d in range(1, 37) if per_day[d] < 10]
    print(f"per day  : min {min(per_day.values())} max {max(per_day.values())}")
    if thin:
        print(f"WARNING thin days: {thin}")
    print(f"-> {OUT_JS} ({os.path.getsize(OUT_JS)/1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

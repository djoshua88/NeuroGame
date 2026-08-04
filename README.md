# NeuroGame

An action game built from a 36-day ABPN Psychiatry Certification teaching guide on
neurology and neuroscience. Cases fall toward a crash line and you have to answer
them before they arrest; findings appear and you have to click where the lesion is;
patients deteriorate in real time while you work an emergency. Underneath the
arcade layer is a spaced-repetition scheduler, so playing for score and studying
for retention are the same action.

**1,387 questions across all 36 chapters. Zero install, zero network, zero accounts.**

![the ward screen](docs/media/ward.png)

## Play it

Open **`neurogame.html`** in any browser. That is the whole setup — it is one
self-contained file with the content, engine and styles inlined, and it works
offline and from a USB stick.

If you would rather run the unbundled source, open `index.html` from the same
folder. Both work over `file://`; no server needed.

Progress is saved in your browser's local storage. Nothing is uploaded anywhere.
`Profile → Export` gives you a code you can paste into another browser.

## The four modes

| Mode | What it trains | Shape |
| --- | --- | --- |
| **Triage Rush** | Fast retrieval under pressure | Cases queue up and the one at the front is on the clock; answer with keys `1`–`4`. Waves stack more cases at once, combos multiply, and a full adrenaline meter buys seven seconds of slow motion. Three lives. |
| **Lesion Lock** | Localisation, the guide's core method | A finding appears; click the site on a 17-region neuraxis before the timer drains. Locking in under two seconds pays a bonus. |
| **Code Neuro** | Emergency management sequences | Eight deteriorating patients drawn from the guide's emergency chapters. Vitals fall in real time, wrong answers cost more than time, and the crisis only recedes when the management is right. |
| **Daily Rounds** | Long-term retention | The spaced-repetition queue, interleaved across chapters. No timer, no lives. Anything you miss comes back before the session ends. |

![Lesion Lock: click the site on the neuraxis](docs/media/lesion-lock.png)

![Triage Rush: cases descend toward the crash line](docs/media/triage-rush.png)

### Two rules about time

**Every question gets its full window.** How long a question stays on the clock
comes from how much there is to read — stem length plus options, floored at five
seconds and stretching past twenty for a full case vignette. In Triage Rush,
queued cases drift only as far as a visible *waiting room* line and cannot crash;
the descent that can actually kill you starts when a case becomes the one you are
being shown. Waves get harder by stacking more cases at once, never by making a
case unreadable.

**The clock stops whenever an explanation is on screen** — descent, boss vitals,
everything. That includes running out of time, which is the moment you most need
the answer. Time pressure belongs on recall, not on reading why you were wrong; a
game that charges you for the explanation teaches you to skip it.

Set **Reading pace** on the ward — Relaxed, Standard or Brisk — to scale every
window at once. Measured end to end in a real browser, a Standard question stays
answerable for about 5–13 seconds depending on its length; Relaxed is half again
as long.

## What it knows about your studying

The guide is a dated 36-day plan (3 Aug – 7 Sep 2026, exam 8–9 Sep). The game
reads those dates, so the ward screen opens on the chapter you are actually
scheduled for and counts down to the exam. Nothing is locked — you can drill any
of the 36 chapters at any time, and the **36 Days** map shows how much of each one
you would currently recall.

![the 36-day chapter map](docs/media/chapter-map.png)

**Progress** breaks the same number down by ABPN Dimension-1 blueprint code, so
"I am weak on 22n spinal cord disease" is a thing you can see rather than guess.

## Where the questions come from

Everything is generated from the source `.docx` by a two-stage pipeline:

```
source/ABPN_..._Study_Guide.docx
   │  tools/parse_guide.py     preserves tables, callouts, worked cases
   ▼
content/curriculum.json        36 days · 109 sections · 73 tables (401 rows)
   │  tools/build_items.py     builds items and picks distractors
   ▼
content/gamedata.js            1,387 items · 40 board pearls · 8 bosses
```

**Nothing medical is invented.** Every stem, key, distractor and explanation is
text lifted from the guide. The generator only chooses which true statement to ask
about, and which *other true statements* to offer as wrong answers. Three rules
keep the items honest:

- **Distractors are siblings.** The guide is full of discrimination tables —
  `Site | Characteristic pattern | Why`, `Feature | Myasthenia gravis | Lambert-Eaton`.
  Offering the other rows (or the other columns of the same row) reproduces exactly
  the discrimination the exam tests, and guarantees a plausible wrong answer.
- **Distractor length matches the key.** In hand-written multiple choice the longest
  option is correct more often than chance. Candidates are ranked by closeness in
  length, so a player cannot learn the generator instead of the neurology.
- **Ambiguity is rejected.** Items whose clue maps to more than one row, or whose
  key is paraphrased by a distractor, are dropped at build time — 134 candidates
  did not survive. `tools/build_items.py` fails the build if any shipped item has a
  duplicate option or a distractor too close to the key.

Localisation items are stricter still: they are drawn only from columns the guide
itself labels as a localisation, and any answer naming two regions
("internal capsule **or** pons") is excluded, because on a clickable map that has
two right answers.

## Build and test

```bash
make             # parse the .docx, generate items, produce neurogame.html
make test        # headless play-through of all four modes (Playwright)
make shots       # same, writing screenshots to docs/shots/
make test-bundle # verify the single-file build too
```

`make bundle` also writes `build/neurogame-artifact.html` — the same game with
the page skeleton stripped, for dropping into a host that supplies its own
`<head>`/`<body>`.

`make test` drives a real browser: it plays each mode, checks the canvases are
actually painted, verifies the profile survives a reload, measures how long
questions actually stay answerable (failing below a five-second floor), and fails
on any console error or layout overflow.

## Design basis

The mechanics are not decoration. Every one of them is aimed at a construct that
Baptista & Oliveira's meta-analysis of 54 gamification studies found actually
predicts whether people keep using a gamified system — see
[`docs/DESIGN.md`](docs/DESIGN.md) for the mapping, the effect sizes, and the
retention-science side (retrieval practice, interleaving, spaced repetition,
desirable difficulty).

## Layout

```
index.html            unbundled entry point
neurogame.html        single-file build (generated)
content/              generated curriculum + game data
js/                   engine (util, store, srs, pace, audio, fx, deck, neuraxis, hud, quizpanel, ui)
js/modes/             triage, lesion, boss, rounds
css/neurogame.css     the whole stylesheet
tools/                parse_guide.py, build_items.py, bundle.py, smoke.mjs
docs/DESIGN.md        why the game is shaped this way
source/               the original teaching guide
```

The engine is plain ES5-style JavaScript in classic `<script>` tags under a single
`window.NG` namespace. No framework, no bundler, no dependencies — which is what
lets it open from `file://` with nothing installed.

## A note on scope

This is a study aid built from one teaching guide. It is not medical advice, not a
substitute for the primary sources the guide cites, and its coverage is exactly the
coverage of that document. Regenerate the content whenever the guide changes:
`make content`.

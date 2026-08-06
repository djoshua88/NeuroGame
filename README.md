# NeuroGame

An action game built from a 36-day ABPN Psychiatry Certification teaching guide on
neurology and neuroscience. Cases fall toward a crash line and you have to answer
them before they arrest; findings appear and you have to click where the lesion is;
patients deteriorate in real time while you work an emergency. Underneath the
arcade layer is a spaced-repetition scheduler, so playing for score and studying
for retention are the same action.

**1,541 questions across all 36 chapters. Zero install, zero network, zero accounts.**

![the ward: a CRT cabinet running a scanner map of the neuraxis, with the four modes as numbered callouts on it](docs/media/ward.png)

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
| **Lesion Lock** | Localisation, the guide's core method | A finding appears; click the site on a 3D neuraxis of 17 regions before the timer drains. Locking in under two seconds pays a bonus. |
| **Code Neuro** | Emergency management sequences | Eight deteriorating patients drawn from the guide's emergency chapters. Vitals fall in real time, wrong answers cost more than time, and the crisis only recedes when the management is right. |
| **Daily Rounds** | Long-term retention | The spaced-repetition queue, interleaved across chapters. No timer, no lives. Anything you miss comes back before the session ends. |

![Lesion Lock at the verdict: the 3D neuraxis at full size on the left with the wrong site in red and the real one lit amber, the complete explanation beside it](docs/media/lesion-lock.png)

**The neuraxis is a 3D model**, drawn as a wireframe on the same canvas as
everything else — no renderer library, so the game is still one file with no
dependencies. The wireframe is the point rather than the style: basal ganglia,
internal capsule and thalamus are *inside* the brain, and a shaded solid would
hide them. Through a wireframe they are simply deep, which is the truth.

Two rules keep the third dimension from making the game harder in ways that
have nothing to do with neurology. **It is dead still while you are aiming** —
a moving target is a dexterity test — and only turns during the verdict, when
there is nothing left to click. And **every finding is asked from the same
angle**: drag to look around all you like, and it cuts back home before the
next one appears, rather than easing, so that no part of the return happens
with the question timer already running.

All seventeen sites are named, in a column down each side joined to the model
by leader lines — the anatomical-plate answer to crowding. Letting each name
find a free gap near its own site was the first attempt and it quietly
mislabelled the drawing: measured, eight of the seventeen ended up closer to
some *other* site than to their own, so "Frontal" sat against the parietal
disc. In columns that cannot happen.

At the verdict the explanation takes one side and the model keeps its full
height on the other, naming just the site you picked and the site it actually
was. It gets there by measuring the panel, because a complete explanation is a
different height for every item.

![Triage Rush: cases descend toward the crash line](docs/media/triage-rush.png)

### Two rules about time

**Every question gets its full window.** How long a question stays on the clock
comes from how much there is to read — stem length plus options, floored at five
seconds and stretching past twenty for a full case vignette. In Triage Rush,
queued cases drift only as far as a visible *waiting room* line and cannot crash;
the descent that can actually kill you starts when a case becomes the one you are
being shown. Waves get harder by stacking more cases at once, never by making a
case unreadable.

**Nothing takes the explanation away from you.** The clock stops whenever one is
on screen — descent, boss vitals, everything — and it stays up until you press
**Continue**, however long that takes. That is true of every answer, right or
wrong: the discriminations for the other three options are worth reading whether
or not you picked the key. Time pressure belongs on recall, not on reading why
you were wrong; a game that charges you for the explanation teaches you to skip
it.

Set **Reading pace** on the ward — Relaxed, Standard or Brisk — to scale every
window at once. Measured end to end in a real browser, a Standard question stays
*answerable* for roughly 9–11 seconds on a typical item, floored at five and
stretching past thirty for a full case vignette; Relaxed is half again as long.

**The window is priced off the layout, not just the text.** Ending a line and
finding the start of the next one costs a return sweep and a re-fixation, and
that cost is per line rather than per character — so the same 130-character stem
is one line on a desktop and five on a phone, same characters, five times the
sweeps. Counting characters alone quietly charged a phone the desktop price.
The budget now measures the column the question actually renders into and pays
for the wrapping, which is worth about three extra seconds on a handset.

## Rewards

**XP is paid for retention, not for reflexes.** It used to be `score ÷ 12`, and
score came from speed and combo — a perfectly good arcade economy and a bad
study one, because it paid most for answering fast, and you answer fast on
material you already know. The scheduler was doing the actual work and none of
it was worth anything.

Each answer is now priced by what it did to the card, and the XP lands in the
moment with a label saying which:

| What happened | XP |
| --- | --- |
| Correct, card not due yet | 12 |
| **DUE CLEARED** — the scheduler had been waiting on it | 19 |
| **DUE CLEARED**, a fortnight overdue | 31 |
| **RECOVERED** — right, after having got it wrong before | 35 |
| **LEECH BROKEN** — right, after failing it five times or more | 45 |
| Wrong, explanation read | 3 |

Speed survives as a modest multiplier: the same due card answered fast is worth
19 against 16 answered slowly. So the hard work pays roughly four times what a
quick win on an easy card does, and the test asserts that ordering rather than
just checking nothing crashed.

A wrong answer paying anything is deliberate. You attempted retrieval and then
read a complete explanation, which is a real study event — and a system that
pays nothing for it teaches you to abandon a run you are losing, which are
exactly the runs with the most to learn from.

**Today's rounds** turns the day streak into a streak *of* something. A target
is taken once a day from what the scheduler says is actually owed and does not
move as the queue refills, so finishing is reachable rather than receding. It
rides in the top bar next to your rank, because whether you are done today is
standing context, not something to go looking for.

**Commendations** are earned against real study milestones rather than
attendance — break ten leeches, take a chapter to 80% recall, localise
correctly to all seventeen sites, clear an emergency without a wrong answer,
reach 70% across eight ABPN blueprint areas. Locked ones show their progress,
because a locked badge with a bar is a goal and a locked badge without one is a
mystery.

![Progress: queue cleared and leeches broken alongside recall, and the commendation shelf with locked badges showing how far along they are](docs/media/rewards.png)

## Choosing what you get drilled on

You rarely want all 36 chapters at once. **Chapters in play** on the ward scopes
every run, with one-tap presets:

| Preset | What it selects |
| --- | --- |
| **All 36** | The whole guide |
| **Today** | The chapter the 36-day calendar says you are on |
| **This week** | Today and the six days around it |
| **Weakest 6** | The six chapters with the lowest current recall |
| **Never seen** | Chapters you have not touched yet |

For anything else, the **36 Days** map is the picker — tick chapters directly on
the grid that already shows your recall per chapter, and a sticky bar keeps a
running count of chapters, questions and localisable questions with buttons to
play the selection straight away. The choice persists, so you set it once and
every later run respects it.

![the 36-day chapter map, doubling as the chapter picker](docs/media/chapter-map.png)

Two deliberate exceptions:

- **Code Neuro ignores the filter.** Each emergency is defined by its own
  chapters; intersecting a boss with a chapter selection would either empty it
  or quietly change what the encounter is.
- **Lesion Lock refuses narrow selections.** Only part of the guide states a
  localisation outright, so a one-chapter set can contain none. Rather than
  opening an empty run, the mode disables itself and says how many localisation
  questions the selection actually has.

The guide is a dated 36-day plan (3 Aug – 7 Sep 2026, exam 8–9 Sep). The game
reads those dates, so the ward opens on the chapter you are scheduled for and
counts down to the exam. Nothing is ever locked — the calendar only marks where
the schedule says you are.

**Progress** breaks recall down by ABPN Dimension-1 blueprint code, so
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
content/gamedata.js            1,541 items · 40 board pearls · 8 bosses
```

**Nothing medical is invented.** Every stem, key, distractor and explanation is
text lifted from the guide. The generator only chooses which true statement to ask
about, which *other true statements* to offer as wrong answers, and how to phrase
the question around them.

**Every question stands on its own.** A table row means something only inside its
table, so each stem names the column it is asking about. "Praxis - test?" is a
fragment; "Praxis - what is the test?" is a question, and a reverse lookup labels
its clue — "Think first - neoplastic, abscess, immune-mediated, compression. Which
tempo is this?" — because the clue is uninterpretable without knowing which column
it came from.

**Every explanation is complete.** Restating the key is not an explanation. Each
item ships three things: the fact in full, the rest of the row it came from, and
**a line for every wrong option saying what that option actually belongs to** —
so a miss teaches the discrimination instead of just marking you wrong.

![a complete explanation: the fact, the rest of the row, and every wrong option accounted for](docs/media/explanation.png)

Distractors come from sibling rows or the other columns of the same row, which
reproduces exactly the discrimination the exam tests. They are length-matched to
the key so the longest option is not reliably correct. And the build **fails**
rather than shipping a confusing item: an option whose words are wholly contained
in another option, a distractor that paraphrases the key, a clue that maps to more
than one row, a stem containing its own answer, or an item missing an explanation
for any of its wrong options.

Localisation items are stricter still: drawn only from columns the guide itself
labels as a localisation, and any answer naming two regions ("internal capsule
**or** pons") is excluded, because on a clickable map that has two right answers.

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
actually painted, verifies the profile and chapter selection survive a reload,
confirms a scoped run serves *only* the selected chapters, measures how long
questions actually stay answerable (failing below a five-second floor), samples
the pixels under each callout on the atlas so a mode lamp can never end up
pointing at empty background, confirms the cabinet frame and its vitals strip
are both actually drawing, and fails on any console error or layout overflow.

For rewards it prices seven known card states and asserts the *ordering* —
breaking a leech must beat a recovery, which must beat an overdue clearance,
which must beat an easy answer, and a fast answer on an easy card must never
beat a slow one on a due card. That is the property the old model got wrong, and
it is not something a play-through would reliably stumble into: a random run
will not serve you a leech.

## Design

**The game runs inside a CRT arcade cabinet.** A moulded bezel, curved glass
with scanlines and a vignette, phosphor colours that bloom rather than sit
flat, controls that physically depress, and a vitals strip sweeping along the
bottom of the screen on every page — because the machine is always monitoring
something.

Four phosphors, each meaning exactly one thing: **green** is the system,
**amber** is score and action, **cyan** is labels and keys, **red** is danger.
Everything is monospace, because a machine of this vintage had one typeface.

The home screen is an **anatomical plate** rendered as a scanner map: a lateral
neuraxis in green, its four lobes named, tracts carrying signal pulses along
real pathways, and each region blooming amber in proportion to how well you
currently recall the chapters it is about — so the drawing tells you where you
are weak before you open Progress. The four modes are numbered callouts *on*
the anatomy, sited where they belong: Triage Rush on the frontal lobe, Lesion
Lock on the parietal where the body's map is kept, Code Neuro on the brainstem
where a deteriorating patient is actually lost, Daily Rounds on the temporal
lobe where memory is. Their words live in a legend beside the plate, so nothing
ever covers the drawing.

All of it is canvas, CSS and inline SVG, so there are still no assets and no
webfont that can fail to load. [`docs/DESIGN.md`](docs/DESIGN.md) records the
palette, the type, the proportions a lateral brain has to hit, and the designs
that were thrown away on the way here.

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
js/                   engine (util, store, srs, pace, reward, commend, selection, audio, fx, ecg, deck, atlas, neuraxis, hud, quizpanel, ui)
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

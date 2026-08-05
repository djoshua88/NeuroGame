# Why NeuroGame is shaped this way

Two bodies of evidence drive the design. One says what makes people *keep using* a
gamified system; the other says what makes information *stick*. They pull in
different directions often enough that most study games end up as a quiz with
points bolted on. This document records which lever each mechanic is pulling.

---

## 1. What the gamification evidence says

Baptista, G. & Oliveira, T. (2019). *Gamification and serious games: A literature
meta-analysis and integrative model.* Computers in Human Behavior 92, 306–315.

The paper pools 54 studies and 59 datasets, screens 586 reported relationships down
to the 21 examined at least three times, and finds 19 of them statistically
significant. The useful output is not "gamification works" — it is a ranked list of
which constructs actually predict intention to keep using a gamified system.

The relationships that matter here, with the paper's average β and its
best/promising-predictor classification:

| Relationship | Average β | Classification |
| --- | --- | --- |
| Learning opportunities → usefulness | **0.543** | promising predictor (3/3) |
| Intention → brand attitude | 0.520 | promising predictor (3/3) |
| Ease of use → enjoyment | 0.497 | 75% (3/4) |
| Socialness → usefulness | 0.472 | promising predictor (3/3) |
| Attitude → intention | **0.466** | **best predictor** (4/5) |
| Hedonic value → intention | 0.431 | promising predictor (4/4) |
| Ease of use → usefulness | **0.408** | **best predictor** (6/6) |
| Enjoyment → intention | **0.355** | **best predictor** (9/11) |
| Usefulness → intention | **0.355** | **best predictor** (9/11) |
| Socialness → intention | 0.279 | 71% (5/7) |
| Ease of use → intention | 0.211 | 60% (6/10) |

Summary effect across all relationships (random effects): 0.308, 95% CI 0.244–0.369.

Three things follow, and they shaped the build more than any aesthetic decision:

**Fun and usefulness are separate, roughly equal predictors.** Enjoyment and
usefulness both hit intention at β = 0.355 and both are best predictors. The paper's
discussion is explicit that users expect a *balance* of the two. A study game that is
only fun gets abandoned once the exam gets close; one that is only useful never gets
opened. So NeuroGame ships an arcade layer *and* an exam-alignment layer, and neither
is a veneer on the other.

**Ease of use is the highest-leverage single lever**, because it is the only
construct that feeds both sides: 0.408 into usefulness and 0.497 into enjoyment.
This is why the game is one HTML file with no install, no build step, no server, no
account, and no network calls. Cutting the distance between "I should study" and
"I am studying" to a double-click is not a convenience decision — it is the
intervention with the widest reach in the whole table.

**Learning opportunities is the strongest single β in the study (0.543 → usefulness).**
Perceived opportunity to learn is what makes a gamified system feel *worth* using.
So the game is built to make learning visible rather than implicit: every answer
explains itself and cites its chapter, mastery is tracked per chapter and per ABPN
blueprint code, and the scheduler surfaces what you are worst at.

### Construct → mechanic

| Construct | β | How it is served |
| --- | --- | --- |
| **Ease of use** | 0.408 → usefulness, 0.497 → enjoyment | One self-contained file. Opens from `file://`. No install, account, network, or build step. Keys `1`–`4` for everything; mouse for the map. Nothing is locked behind progression. |
| **Learning opportunities** | 0.543 → usefulness | Every answer reveals the reasoning and names the day and chapter it came from. Per-chapter recall on the 36-day map, ABPN blueprint coverage on Progress, a weakest-chapters list on the ward, and board pearls between rounds blocks. |
| **Hedonic value** | 0.431 → intention | Real-time descent and crash line, combo multipliers, particles, screen shake, procedural monitor audio, the adrenaline meter and its slow-motion Code Neuro window, deteriorating boss vitals. |
| **Enjoyment** | 0.355 → intention | Difficulty tracks live performance: the item drawer eases its tier band toward your last eight answers, so a struggling player gets snap decisions and a hot player gets long reasoning cases. |
| **Usefulness** | 0.355 → intention | Content is the actual exam blueprint, tagged by ABPN Dimension-1 code. The ward opens on the chapter the 36-day schedule says is today and counts down to the exam date. Chapter selection scopes every run to what you are actually revising, with presets for today, this week, your weakest six, and everything untouched. |
| **Attitude** | 0.466 → intention | One coherent identity — see section 3 — rather than generic badges stapled to a quiz. |
| **Socialness** | 0.472 → usefulness | Exportable profile codes that can be carried between browsers or handed to someone studying the same guide. Deliberately offline: an account system would cost more ease of use than the socialness is worth. |

The one place the evidence was *not* followed: socialness has real support
(0.472 → usefulness, 0.279 → intention), and leaderboards would serve it better than
profile codes. That was traded away to keep the zero-install property, since ease of
use is the stronger and broader lever. It is the obvious thing to revisit.

---

## 2. What the retention evidence says

Engagement gets someone to open the game. It does not make anything stick. The
second layer is standard learning science, and it constrains the arcade design in
places where the two conflict.

**Retrieval practice.** Every interaction in every mode is a recall attempt, never
a re-read. There is no passive study screen anywhere in the game; the guide text is
only ever shown *after* an attempt.

**Spaced repetition.** `js/srs.js` is an SM-2 variant over all 1,541 items with two
game-specific changes. Grades blend accuracy with *speed* — recalling a fact in 1.5 s
and dredging it up in 9 s are not the same memory, and only the first earns a long
interval. And items that keep lapsing become leeches that get pulled forward instead
of drifting to the back of a long queue. Every mode reviews through the same
scheduler, so arcade play and formal review update one shared memory model.

**Interleaving.** Daily Rounds deliberately round-robins its queue across chapters
rather than serving one chapter in a block, and the Triage Rush drawer penalises
candidates from a day it has served recently. Blocked practice feels more fluent and
retains worse.

This is also why chapter selection is a *scope*, not a playlist. Narrowing to six
chapters still interleaves within those six rather than marching through them in
order — you get the focus you asked for without losing the mixing that makes the
discriminations stick.

**Desirable difficulty.** The tier band follows performance rather than staying
fixed, and Lesion Lock tightens its timer as your streak grows — staying hot has to
cost something.

**Elaborative feedback.** The first cut restated the key and called it an
explanation, which taught nothing — playtest feedback was that the questions and
explanations were confusing, and it was right. Every item now carries the fact in
full, the rest of the row it came from, and a line per wrong option naming what
that option actually belongs to. Getting "which bedside sample tests mental
status" wrong now tells you that the option you picked is the cranial nerve
screen, which is the discrimination the item existed to teach.

Three generator faults were fixed at the same time. Stems were built as
fragments ("Praxis - test?") from cells that only mean anything inside their
table, so each stem now names the column it asks about and reverse lookups label
their clue. Half the multi-column tables were read in the wrong orientation,
producing items like "Cells - TB/fungal?" whose options mixed a cell description
with a protein and a glucose value; the six genuine
compare-the-columns matrices are now listed explicitly and everything else is
treated as a plain lookup. And options that were really the same answer
("Contralateral homonymous hemianopia" offered against "Contralateral homonymous
hemianopia, often congruous") now fail the build rather than shipping.

**Time is derived from reading load, not from a difficulty number.** The first
cut of this game gave a flat budget per difficulty tier, and it was wrong twice
over. A six-word lookup and a four-line case vignette got comparable windows. And
in Triage Rush the clock started when a case *spawned* rather than when it became
the one on screen, so with several cases queued you routinely got the tail end of
a descent to read a whole vignette. Playtest feedback was blunt and correct:
there was not enough time to read the questions and think about the answers.

`js/pace.js` now owns the number, and every mode asks it. A window is a fixed
allowance to orient and decide, plus the stem and options at a scanning rate,
floored at five seconds and capped at twenty-six. Queued cases in Triage Rush
stop at a visible holding line and cannot crash, so the invariant holds
everywhere: **a question cannot cost you anything until you have had its full
window.** Waves escalate by stacking the queue, not by shrinking the window.
A Reading pace control on the ward scales all of it, and the headless test
measures the real on-screen window and fails below the floor, so this cannot
quietly regress.

**The one rule where retention overrides the arcade:** *the clock stops while an
explanation is on screen.* Deterioration, descent, and boss vitals all freeze during
the reveal; wrong answers get more than twice the reading window that correct ones
do; and a case that times out reveals its answer too, rather than being swept away
by the next one. If reading the explanation costs you score, the dominant strategy is to
skip it — which would leave a game that is excellent at producing engagement metrics
and useless at producing neurologists.

---

## 3. Why localisation is its own mode

The guide opens with, and repeatedly returns to, one method: define the syndrome,
**localise it**, determine the tempo, then pick the etiologic category and the test.
It even supplies a fill-in-the-blank localisation sentence.

A multiple-choice question cannot train that. Picking "thalamus" from four words is a
recognition task; pointing at the thalamus is closer to the retrieval the method
actually asks for. So Lesion Lock makes the neuraxis the input device — 17 clickable
regions from frontal lobe to muscle, plus a deliberately distinct "diffuse /
multifocal" target for the non-focal answers.

That mode's item pool is the smallest in the game (80 of 1,387) and that is on
purpose. Map items are drawn only from columns the guide labels as localisations, and
any answer naming two regions is excluded, because on a clickable map those have two
correct targets. A large pool of items where the right region is arguable would
teach worse than a small pool where it never is.

---

## 4. The visual identity: "The Neurologist's Bench"

The first version of this UI was, in the user's words, AI slop — and it was.
Near-black ground, mint-green and cyan and purple neon, twelve identical
rounded cards in a grid, tiny uppercase monospace kickers, system fonts,
one-pixel borders everywhere. It hit most of the tells at once, and it read as
a SaaS dashboard rather than something you play.

The replacement commits to one physical object: **a mid-century clinical
instrument**. Enamelled steel chassis, bone-coloured label plates screwed to
it, amber indicator lamps, an amber-phosphor readout, copper dials. Two
materials in opposition — cold enamel against warm paper — is what makes a
physical object read as real, and it gets nowhere near the near-black-plus-one-
acid-accent palette that dark web UI defaults to.

**Colour.** `#16211F` teal-black enamel (a green bias, so it is not the usual
blue-black), `#EDE3CE` aged label stock, `#191410` sepia ink, `#FFAB2E` lamp
amber, `#C0824A` copper, with `#D63B31` alarm and a deliberately muted
`#6FBF73` signal green. Amber is the *live signal* — the lamp, the phosphor,
the primary action — and everything else is quiet, so the accent still means
something. Two muted ramps exist, sepia for text on bone and warm grey for
text on enamel; using the bone ramp on the chassis was what made half the
secondary text unreadable in the first pass.

**Type.** A sturdy transitional serif (Charter, then Georgia) for content,
because printed instrument labelling and atlas plates are set in serif and it
is nothing like the sans every generated UI reaches for. Screen-printed
legends are heavy caps on wide tracking. Readouts are monospace with tabular
numerals. The wordmark and the pyramidal-cell mark are hand-drawn SVG paths,
so the identity owes nothing to whatever fonts a machine happens to have.

**Layout.** Repainting was not enough — told a second time that it still read
as slop, the honest diagnosis was that the palette had changed and the skeleton
had not. It was still top bar, hero card, stat ring, status strip, card grid,
settings panel: the shape of a generated web app, in nicer colours. What makes
something look designed is that somebody *drew* something, and there was no
artwork anywhere.

So the home screen is now **an anatomical plate**: a lateral neuraxis in ink,
its four lobes named and tinted, tracts carrying signal pulses along real
pathways, and each region blooming amber in proportion to how well you actually
recall the chapters it is about. Knowing your visual pathway lights the
occipital lobe. The 36-day map is a chart of index cards with a red tab on
today; questions are printed on a bone plate set into the machine.

**The plate and its legend.** The four modes are numbered callouts on the
anatomy — Triage Rush on the frontal lobe, Lesion Lock on the parietal where
the body's map is kept, Code Neuro on the brainstem where a deteriorating
patient is actually lost, Daily Rounds on the temporal lobe where memory is —
and their words live in a legend beside the drawing.

That split is structural, not stylistic. The first attempt floated the four
mode cards directly on the anatomy at hand-picked percentages. It looked like
an idea and photographed like a collision: the cards covered the drawing, their
text ran into the chapter title, and every viewport width broke it somewhere
new. Callouts on a plate with their text in a legend cannot collide by
construction, the drawing gets to be seen, and the modes get room to be read.
Hovering either half lights both, so the number is never a puzzle. The smoke
test samples the canvas under each lamp and fails if a callout is pointing at
empty background, because editing the drawing without moving the sites is
exactly how that breaks.

**Drawing the brain.** Four attempts, and the failures are worth recording
because each was a different kind of wrong.

1. *Procedural folding over an ellipse.* Long sweeping bezier strokes inside a
   rounded outline. It read as a leaf with grass on it.
2. *Offset contours from the outline's own normals.* Better as texture — gyri
   really do run with the surface — but it failed structurally: the contours
   faithfully traced the anterior sylvian notch inward, drawing a deep false
   boundary that split the hemisphere into two blobs.
3. *Authored sulci over faint generated folding.* The named sulci were right,
   but authoring ten of them as smooth arcs of similar length produced three
   near-parallel vertical bars over the central region that read as a barcode
   ruled across the drawing.
4. *What shipped.* No generated cortex at all. A brain is recognised by a
   handful of landmarks in the right places, not by carrying the right *amount*
   of folding, and a plate that is frankly schematic cannot be caught being
   subtly wrong the way a near-photographic one can.

The proportions turn out to be the whole game and they are unforgiving.
Length:height about 1.5. The temporal lobe nearly two fifths of the height —
thinner and it reads as a sausage stuck on underneath. The lateral fissure at
about three fifths of the height, near-straight rather than bowed, or the
temporal lobe hangs like a bag. The re-entrant from the temporal pole up and
*backward* into the sylvian notch is the single shape that says "brain", but
cut deep it opens a bay that detaches the temporal lobe again — in a real
hemisphere it is a slit. The cerebellum and the upper brainstem are drawn
clipped to *outside* the hemisphere, because in a lateral view most of the stem
genuinely is hidden, and until their outlines were cut they read as pasted on
top. Every fissure is struck twice, a dark line then a bone line offset above
it: a crease needs depth, and a single flat stroke in the same ink as the
silhouette reads as a second outline.

And one colour rule: **the anatomy is all one ink, and amber means live
signal.** An earlier pass gave the cerebrum bone, the cerebellum green and the
brainstem amber, and the plate looked like a toy. A plate you would find in a
textbook is monochrome; the only thing that glows is what you know.

Everything is CSS, canvas and inline SVG — the grain, the bevels, the lamps,
the plate itself — so the game is still one file with no assets and no webfont
that could silently fail to load.

---

## 5. Known limitations

- **Lesion Lock has 80 items.** Enough for a 20-case run with the scheduler
  re-serving, but it repeats sooner than the other modes. Growing it means tagging
  more of the guide's columns as localisations, not loosening the filter.
- **Item difficulty is estimated from text length**, not from how players actually
  perform. Real per-item difficulty would need play data the game does not collect.
- **Distractor quality degrades for small tables.** A two-row table can only borrow
  from another table with an identical header signature; 134 candidate items were
  dropped at build time for having no plausible siblings.
- **No leaderboards**, by the trade-off described above.
- **Coverage is exactly the guide's coverage.** The game is a lens on one document.
  If the guide is thin on a topic, so is the game — `make content` regenerates
  everything whenever the source changes.

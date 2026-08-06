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

### The reward economy

The mechanics above serve engagement. What they pay out has to serve the
studying, and for a long time it did not: XP was `score / 12`, and score came
from speed, combo and tier. That is a coherent arcade economy, and as a study
economy it is backwards. It pays most for answering fast, you answer fast on
material you already know, and so the reward gradient pointed away from
everything in section 2 — the overdue queue, the interleaved session, the cards
that keep lapsing.

So an answer is priced by what it did to the card rather than by how quickly it
was typed. Measured, on a ten-second window:

| What happened | XP |
| --- | --- |
| Correct, not due yet | 12 |
| Due — the scheduler had been waiting | 19 |
| Due by a fortnight | 31 |
| Recovered — right after having been wrong | 35 |
| Leech broken — right after five or more failures | 45 |
| Wrong, explanation read | 3 |

Two properties matter more than the numbers. **Speed is a garnish**: the same
due card is 19 answered fast and 16 answered slowly, a spread of about a fifth,
where the old model let speed dominate outright. And **the hard thing pays about
four times the easy thing**, so the gradient now points at the queue. The smoke
test asserts that ordering rather than the values, because the values will drift
and the ordering is the design.

**A wrong answer pays.** Not much, but not nothing. You attempted retrieval and
then read a complete explanation, which is exactly the study event section 2
says is most valuable, and a system that pays zero for it teaches you to
abandon a losing run — the runs with the most to learn from. It also removes any
reason to guess-and-quit rather than think.

**The reward arrives in the moment, labelled.** It used to be handed over once,
on the results screen, as a single number with no account of where it came
from - so the moment you did something worth rewarding and the moment you heard
about it were minutes apart. Pricing per answer is pointless if you only ever
see the total.

**Today's rounds** exists because a day streak on its own counts days you opened
the app, which is attendance, not study. The target is drawn once a day from
what the scheduler says is owed and is then fixed, so it is reachable rather
than receding as the queue refills — and it sits in the top bar next to the
rank, because "am I done today" is standing context.

**Commendations** are the one place a badge system earns its keep, provided each
one is hard for a reason connected to passing: break ten leeches, take a chapter
to 80%, localise to all seventeen sites rather than the four you find easy, hold
an emergency without a miss, reach 70% across eight blueprint areas. Locked ones
show progress, because a locked badge with a bar is a goal and a locked badge
without one is a mystery. They are computed from the profile rather than
accumulated as you play, so they cannot drift out of sync with it and an
imported profile arrives with whatever it already earned.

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

**The explanation is never on a clock.** Every mode used to dismiss it by
itself after 1.5–3.6 seconds, which is nowhere near enough to read one — the
fact, the rest of the row, and a line per wrong option — and there was nothing
to press. Every reveal in all three timed modes now waits behind a Continue
button, indefinitely.

An intermediate version let *correct* answers auto-advance on the theory that
you already knew it and the arcade flow was worth more there. Two things were
wrong with that. The explanation's most valuable part is the line per wrong
option — the discrimination the item exists to teach — and that is worth
reading whether or not you picked the key. And having one class of answer
behave differently from the other is its own friction: you cannot form a habit
around a control that is sometimes there. The smoke test asserts both cases:
answer, wait six and a half seconds, and the explanation must still be on
screen, unchanged, with a control that advances the run.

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

## 4. The visual identity: arcade cabinet

The first version of this UI was, in the user's words, AI slop — and it was.
Near-black ground, mint-green and cyan and purple neon, twelve identical
rounded cards in a grid, tiny uppercase monospace kickers, system fonts,
one-pixel borders everywhere. It hit most of the tells at once, and it read as
a SaaS dashboard rather than something you play.

The reply to that was a mid-century clinical instrument — enamelled chassis,
bone label plates, copper dials. Told a second time that it *still* looked like
slop, the honest diagnosis was that the palette had changed and the skeleton
had not: still top bar, hero card, stat ring, status strip, card grid. What
makes something look designed is that somebody drew something, and there was no
artwork anywhere. So the home screen became **an anatomical plate** — a lateral
neuraxis, lobes named, tracts pulsing, regions lighting with what you actually
recall — with the four modes as numbered callouts on the anatomy and their
words in a legend beside it.

Then the user handed over a reference design and asked for it. That is the
current skin: **a CRT arcade cabinet running clinical software.**

**The cabinet.** A moulded bezel around a curved glass screen, with scanlines
at a 4px pitch and a vignette over everything, both clickable through. The
bezel thins on a phone rather than being dropped, because the frame is the
whole conceit. A vitals strip sweeps along the bottom of the glass on *every*
screen, menus included: the fiction is that the machine is always monitoring
something, and a dead strip reads as broken hardware rather than as an idle
menu.

**Four phosphors, and each means exactly one thing.** Green `#3EF080` is the
system — chrome, borders, correct answers, "you are here". Amber `#FFB326` is
score and action — readouts, primary buttons, live signal. Cyan `#26F0F0` is
labels and keys: what a thing is *called*, never what it does. Red `#FF3838` is
danger — the boss, wrong answers, lives lost. Because each colour carries one
job, the screen can be read at a glance without labels doing the work.

**One typeface.** Everything is monospace, because a machine of this vintage
had one. The reference put Courier first; this puts the system UI mono ahead of
it, which reads identically as terminal but is markedly kinder over a 40-word
case vignette — and there are 1,541 of those to get through. That is the one
place the reference was deliberately not followed, and it was followed
everywhere else.

**Controls that depress.** Every button has a hard shadow under the cap, lifts
2px on hover and travels the full shadow depth on press. The travel distance
and the shadow depth are the same number, which is what makes it read as a
physical throw rather than as a hover state. Answer options are the exception:
hovering slides them sideways and only committing pushes them down, so the
machine can show you which one your hand is on without implying you have
chosen it.

**The plate, restated in phosphor.** The anatomical plate survived the restyle
and became a scanner map: the neuraxis in green, the mastery bloom still amber,
the tract pulses still amber. Nothing about the drawing changed except its
colour, which is the test of whether a drawing was any good.

**Code Neuro gets a health bar.** A crisis you have to beat down is the one
thing in this game that genuinely is a health bar, so it gets to look like one:
full width, under the HUD, named after the emergency, flashing under 25%. It is
what makes the mode feel different before you answer a single question.

**The neuraxis is three-dimensional.** It is a wireframe rendered by a few
hundred lines of projection on the same 2D canvas as everything else, because
adding a renderer library would cost the zero-install property that section 1
says is the highest-leverage lever in the whole table.

The wireframe is structural rather than stylistic. A third of the sites a
neurologist localises to — basal ganglia, internal capsule, thalamus — are
inside the brain. The flat version had to cheat and paint them on top; a shaded
solid would hide them entirely. Through a wireframe they are simply deep.

Three things stop the extra dimension from testing dexterity instead of
neurology:

- **It does not move while you are aiming.** The model turns only during a
  verdict, when there is nothing left to click.
- **Every finding is asked from the same angle.** Drag to look around freely;
  the view snaps home before the next one appears, so two runs of the same item
  are the same question. The snap is deliberately a cut rather than an ease:
  easing looked better and was quietly unfair, because it took the best part of
  a second with the question timer already running, and for that second the
  targets were sliding. The smoke test asserts that nothing moves while a
  finding is answerable, and it caught exactly that.
- **All seventeen sites stay named.** Dropping a colliding label is not an
  option — you cannot pick "internal capsule" if the game never says which
  sphere that is.

The naming took two goes. The first let each label search outward from its own
site and take the first free gap, with a leader back when it had to travel.
That is the obvious algorithm and it was measurably wrong: instrumenting the
placement showed **eight of the seventeen ended up closer to a different site
than to their own**, so the drawing confidently mislabelled itself — "Frontal"
against the parietal disc, "Pons" against the cerebellum. A leader line does
not undo that, because the eye reads proximity before it follows a line.

So the labels stopped competing for gaps in the model. They go in a column down
each side, clear of the anatomy, ordered by height, joined by leaders — the way
an anatomical plate has always done it. Ambiguity is then impossible by
construction, and it costs nothing, because the stage is a wide frame around a
narrow column of anatomy and those gutters were empty canvas. Below about
1060px there is no gutter to use, so the outward search stays as the fallback.

The same measurement pass found the discs themselves overlapping in seven
pairs — the deep trio was a single unreadable blob. They are spread and shrunk
until nothing overlaps. That is a schematic taking priority over anatomy, and
the ordering (ganglia anterior, capsule between, thalamus posterior) is what
carries the truth instead.

**The reveal has to show you the site it is naming**, which is harder than it
sounds because a complete explanation is tall — measured, about two thirds of
the stage. The first attempt raised the model by a fixed twelve percent and
left six of the seventeen sites, the whole peripheral chain among them, behind
the panel: the verdict announced a region you could not see lit. No amount of
translation fixes that, so the model is now told what room it has. Above
1060px the explanation takes one side and the model keeps its full height on
the other, naming only the site you picked and the site it was; narrower, the
model takes the strip above the panel. On a phone the explanation is the whole
screen and the map gives way to it entirely — the right trade, since the panel
names both sites in words and reading beats a thumbnail.

The smoke test asserts all of it: nothing moves while a finding is answerable,
every site is named, no label leaves the canvas, and no site hides behind the
explanation.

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
- **On a small phone the playfield is a strip.** A complete explanation with a
  line per wrong option needs most of a 360×640 screen, and the question wins
  that fight every time — reading beats a thumbnail. The falling cases get what
  is left (measured, 74–150px after the HUD was compacted), so the pods drop
  their preview text and become tags with a clock. The mode still works; it is
  less of a spectacle. Same trade in Lesion Lock, where the verdict panel takes
  the whole screen and the map gives way to it entirely.
- **The heaviest questions still scroll on the smallest phones.** The median
  item is 212 characters of stem plus options and fits easily; the tail runs to
  1,041, which is simply more text than a 360px column holds at a readable size.
  Tightening the type for dense items moved the threshold from about 430
  characters to about 510, which leaves roughly 1.5% of the set — 24 items —
  needing a scroll to reach the fourth option. Those are also the items given
  the longest windows, because the budget pays per wrapped line, so the clock is
  not the thing that beats you there.
- **The reward constants are reasoned, not tuned.** The ordering is asserted and
  defensible; the exact values have never been calibrated against how real
  players behave, because that would need play data the game does not collect.
- **Coverage is exactly the guide's coverage.** The game is a lens on one document.
  If the guide is thin on a topic, so is the game — `make content` regenerates
  everything whenever the source changes.

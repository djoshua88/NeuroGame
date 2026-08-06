/* Headless smoke test: opens the game from file://, plays every mode, and
   fails on any console error, page error, or broken flow.
   Run: node tools/smoke.mjs [--shots]  */
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

/* Playwright may only be installed globally (it is in CI images), and ESM
   import does not consult NODE_PATH - so resolve it by hand. */
const require = createRequire(import.meta.url);
function loadPlaywright() {
  const roots = [];
  if (process.env.NODE_PATH) roots.push(...process.env.NODE_PATH.split(':'));
  try {
    roots.push(execSync('npm root -g', { encoding: 'utf8' }).trim());
  } catch {
    /* npm not on PATH: fall through to the local resolution attempt */
  }
  for (const root of roots) {
    try {
      return require(join(root, 'playwright'));
    } catch {
      /* try the next root */
    }
  }
  return require('playwright');
}
const { chromium } = loadPlaywright();

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const target = process.env.NG_TARGET
  ? pathToFileURL(join(root, process.env.NG_TARGET)).href
  : pathToFileURL(join(root, 'index.html')).href;
const wantShots = process.argv.includes('--shots');
const shotDir = join(root, 'docs', 'shots');
if (wantShots && !existsSync(shotDir)) mkdirSync(shotDir, { recursive: true });

const problems = [];
const notes = [];
let shotN = 0;

function log(msg) {
  notes.push(msg);
  console.log('  ' + msg);
}

async function shot(page, name) {
  if (!wantShots) return;
  shotN++;
  await page.screenshot({
    path: join(shotDir, `${String(shotN).padStart(2, '0')}-${name}.png`)
  });
}

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push('console.error: ' + msg.text());
  if (msg.type() === 'warning' && /deprecat/i.test(msg.text())) {
    problems.push('console.warn: ' + msg.text());
  }
});
page.on('pageerror', (err) => problems.push('pageerror: ' + err.message));
page.on('requestfailed', (req) => {
  problems.push('requestfailed: ' + req.url() + ' ' + (req.failure()?.errorText || ''));
});

console.log('target: ' + target);
await page.goto(target, { waitUntil: 'load' });
await page.waitForTimeout(600);

// ---- boot -----------------------------------------------------------
const booted = await page.evaluate(() => ({
  hasData: !!window.NG_DATA,
  items: window.NG && window.NG.deck ? window.NG.deck.all().length : 0,
  days: window.NG_DATA ? window.NG_DATA.days.length : 0,
  bosses: window.NG_DATA ? window.NG_DATA.bosses.length : 0,
  mappable: window.NG && window.NG.deck ? window.NG.deck.mappable().length : 0,
  fail: !!document.querySelector('.bootfail')
}));
if (booted.fail) problems.push('boot failed: .bootfail rendered');
if (!booted.hasData) problems.push('NG_DATA missing');
if (booted.items < 1000) problems.push('too few items: ' + booted.items);
if (booted.days !== 36) problems.push('expected 36 days, got ' + booted.days);
log(
  `booted: ${booted.items} items, ${booted.days} days, ${booted.bosses} bosses, ${booted.mappable} mappable`
);
await shot(page, 'ward');

/* The cabinet is the frame every screen lives inside, and the vitals strip is
   supposed to run on all of them. Both are easy to lose in a restyle and
   neither would fail loudly, so check them once up front. */
const cabinet = await page.evaluate(() => {
  const screen = document.querySelector('#screen');
  const c = document.querySelector('#ecg-canvas');
  if (!screen || !c) return { ok: false, why: 'cabinet or vitals strip missing' };
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) lit++;
  return { ok: lit > 100, lit };
});
if (!cabinet.ok) problems.push('cabinet check failed: ' + JSON.stringify(cabinet));
log('cabinet ok, vitals strip drawing (' + cabinet.lit + ' lit pixels)');

// ---- ward -----------------------------------------------------------
const chapterLine = await page.textContent('.atlas-chapter');
if (!chapterLine || chapterLine.length < 5) problems.push('atlas chapter line empty');
log('ward atlas: ' + chapterLine);

// The home screen is artwork; if the plate does not render there is no screen.
await page.waitForTimeout(400);
const atlasPainted = await page.evaluate(() => {
  const c = document.querySelector('.atlas-canvas');
  if (!c) return { ok: false, why: 'no canvas' };
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) lit++;
  return { ok: lit > 2000, lit, total: d.length / 4 };
});
if (!atlasPainted.ok) {
  problems.push('atlas artwork did not render: ' + JSON.stringify(atlasPainted));
}
log('atlas painted: ' + atlasPainted.lit + ' lit pixels');

/* Each mode is a numbered callout on the plate. A callout has to be *on* the
   anatomy - not merely inside the box - so this samples the canvas under each
   lamp and fails if it is pointing at empty background. Editing the drawing
   without moving the sites is exactly how that breaks. */
const modePlacement = await page.evaluate(() => {
  const plate = document.querySelector('.atlas-plate').getBoundingClientRect();
  const canvas = document.querySelector('.atlas-canvas');
  const ctx = canvas.getContext('2d');
  const sx = canvas.width / plate.width;
  const sy = canvas.height / plate.height;
  return Array.from(document.querySelectorAll('.modepin')).map((el) => {
    const r = el.getBoundingClientRect();
    const cx = Math.round((r.left + r.width / 2 - plate.left) * sx);
    const cy = Math.round((r.top + r.height / 2 - plate.top) * sy);
    const half = Math.round(28 * sx);
    const x = Math.max(0, cx - half);
    const y = Math.max(0, cy - half);
    const w = Math.min(canvas.width - x, half * 2);
    const h = Math.min(canvas.height - y, half * 2);
    let ink = 0;
    if (w > 0 && h > 0) {
      const d = ctx.getImageData(x, y, w, h).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 8) ink++;
    }
    return {
      cls: el.className,
      label: el.getAttribute('aria-label'),
      inside:
        r.left >= plate.left - 4 && r.right <= plate.right + 4 &&
        r.top >= plate.top - 4 && r.bottom <= plate.bottom + 4,
      onAnatomy: ink > (w * h) / 4
    };
  });
});
const strayModes = modePlacement.filter((m) => !m.inside);
const floatingModes = modePlacement.filter((m) => !m.onAnatomy);
if (modePlacement.length !== 4) {
  problems.push('expected 4 mode callouts, found ' + modePlacement.length);
}
if (strayModes.length) {
  problems.push('mode callouts outside the plate: ' + strayModes.map((m) => m.label).join(', '));
}
if (floatingModes.length) {
  problems.push(
    'mode callouts not on the anatomy: ' + floatingModes.map((m) => m.label).join(', ')
  );
}
log(
  'mode callouts: ' + modePlacement.length +
    ', on the anatomy: ' + (modePlacement.length - floatingModes.length)
);

// Every mode in the legend must be reachable and named.
const legend = await page.$$eval('.modeentry-title', (els) => els.map((e) => e.textContent));
if (legend.length !== 4) problems.push('expected 4 legend entries, found ' + legend.length);
log('legend: ' + legend.join(' / '));

// ---- navigation -----------------------------------------------------
for (const [label, sel] of [
  ['36 Days', '.daygrid .daycell'],
  ['Emergencies', '.bossgrid .bosscard'],
  ['Progress', '.statgrid .statbox']
]) {
  await page.click(`.navbtn:text-is("${label}")`);
  await page.waitForTimeout(260);
  const n = await page.locator(sel).count();
  if (!n) problems.push(`nav "${label}" rendered nothing (${sel})`);
  log(`nav ${label}: ${n} elements`);
  await shot(page, label.toLowerCase().replace(/\s+/g, '-'));
}

// day detail
await page.click('.navbtn:text-is("36 Days")');
await page.waitForTimeout(200);
await page.locator('.daycell').nth(13).click();
await page.waitForTimeout(260);
const dayTitle = await page.textContent('.dayhead-title');
log('day detail: ' + dayTitle);
if (!dayTitle) problems.push('day detail title missing');
await shot(page, 'day');

// ---- helper: answer whatever question panel is showing ---------------
/* Answer the live question panel. Returns false when there is nothing
   answerable on screen (no panel, or the answer is already revealed). */
async function answerPanel(page, { correct = true } = {}) {
  const idx = await page.evaluate((wantCorrect) => {
    const panelRoot = document.querySelector('.qpanel');
    if (!panelRoot) return -1;
    const opts = Array.from(panelRoot.querySelectorAll('.qopt'));
    if (!opts.length || opts.some((o) => o.disabled)) return -1; // already revealed
    const texts = opts.map((o) => o.querySelector('.qopt-text').textContent);
    const key = window.__ngKeyText;
    if (key == null) return wantCorrect ? 0 : opts.length - 1;
    const found = texts.indexOf(key);
    if (wantCorrect) return found >= 0 ? found : 0;
    const wrong = texts.findIndex((_t, i) => i !== found);
    return wrong >= 0 ? wrong : 0;
  }, correct);
  if (idx < 0) return false;
  const btn = page.locator('.qopt').nth(idx);
  if (!(await btn.count())) return false;
  await btn.click({ timeout: 4000 }).catch(() => {});
  return true;
}

// Expose the current key (and the current localisation target) so the test can
// answer correctly or wrongly on purpose.
await page.addInitScript(() => {
  const hook = () => {
    if (!window.NG || !window.NG.QuizPanel || window.NG.__hooked) return;
    const proto = window.NG.QuizPanel.prototype;
    const origShow = proto.show;
    proto.show = function (prepared, onAnswer) {
      window.__ngKeyText = prepared.options[prepared.correct];
      window.__ngCurrent = prepared.correct;
      return origShow.call(this, prepared, onAnswer);
    };
    if (window.NG.deck && window.NG.deck.prepare) {
      const origPrepare = window.NG.deck.prepare;
      window.NG.deck.prepare = function (item, rand) {
        const prepared = origPrepare.call(this, item, rand);
        if (prepared && prepared.node) window.__ngLesionTarget = prepared.node;
        return prepared;
      };
    }
    window.NG.__hooked = true;
  };
  const iv = setInterval(() => {
    hook();
    if (window.NG && window.NG.__hooked) clearInterval(iv);
  }, 20);
});
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(500);

// ---- TRIAGE RUSH ----------------------------------------------------
await page.click('.modeentry-triage');
await page.waitForTimeout(1400);
if (!(await page.locator('.mode-triage').count())) problems.push('triage did not start');
let triageAnswered = 0;
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(700);
  const ok = await answerPanel(page, { correct: i % 4 !== 3 });
  if (ok) triageAnswered++;
  await page.keyboard.press('Space'); // skip the reading window
  await page.waitForTimeout(180);
  if (await page.locator('.page-results').count()) break;
}
log(`triage: answered ${triageAnswered}`);
if (triageAnswered < 6) problems.push('triage answered too few: ' + triageAnswered);

/* No explanation may expire on a timer - right or wrong. These used to be
   dismissed after 1.5s (correct) and 3.4s (wrong) with nothing to press, which
   is the one thing the whole design says must never happen: time pressure
   belongs on recall, not on reading why you were wrong. */
async function assertHolds(page, correct) {
  if (await page.locator('.page-results').count()) return;
  await page.waitForTimeout(700);
  if (!(await answerPanel(page, { correct }))) return;
  const kind = correct ? 'correct' : 'wrong';
  const stemAtReveal = await page.evaluate(
    () => (document.querySelector('.qpanel-stem') || {}).textContent
  );
  await page.waitForTimeout(6500);
  const held = await page.evaluate(() => ({
    verdict: !!document.querySelector('.qpanel-verdict'),
    stem: (document.querySelector('.qpanel-stem') || {}).textContent,
    button: !!document.querySelector('.readbar-btn')
  }));
  if (!held.verdict) problems.push(`explanation auto-dismissed after a ${kind} answer`);
  if (held.stem !== stemAtReveal) {
    problems.push(`question advanced on its own after a ${kind} answer`);
  }
  if (!held.button) problems.push(`no continue control after a ${kind} answer`);
  log(`${kind} answer holds its explanation: ` + (held.verdict && held.button));

  // and the control really does advance the run
  await page.click('.readbar-btn');
  await page.waitForTimeout(600);
  const moved = await page.evaluate(
    () => (document.querySelector('.qpanel-stem') || {}).textContent
  );
  if (moved === stemAtReveal && !(await page.locator('.page-results').count())) {
    problems.push(`continue button did not advance the run after a ${kind} answer`);
  }
}
await assertHolds(page, false);
await assertHolds(page, true);

/* The state of the question panel: what it is asking, and whether it is still
   accepting an answer. */
async function panelState(page) {
  return page.evaluate(() => {
    const stem = document.querySelector('.qpanel-stem');
    const opts = Array.from(document.querySelectorAll('.qopt'));
    if (!stem || !opts.length) return { stem: null, answerable: false };
    return { stem: stem.textContent, answerable: !opts.some((o) => o.disabled) };
  });
}

async function measureThinkWindows(page, samples) {
  const windows = [];
  let previous = (await panelState(page)).stem;
  for (let s = 0; s < samples; s++) {
    // Time from a stem *transition*, never from whatever happens to be on
    // screen when we start looking - otherwise the first sample measures the
    // remainder of a question already in progress and reads far too short.
    let first = null;
    for (let wait = 0; wait < 300; wait++) {
      const seen = await panelState(page);
      if (seen.stem && seen.answerable && seen.stem !== previous) {
        first = seen.stem;
        break;
      }
      // A held explanation blocks the run until the player continues, which is
      // the whole point of it. Clear it so the next question can be timed.
      if (seen.stem && !seen.answerable) await page.keyboard.press('Space');
      await page.waitForTimeout(100);
    }
    if (!first) break;
    previous = first;
    const started = Date.now();
    let elapsed = 0;
    /* Stop the clock when the panel stops *accepting an answer*, not when the
       stem is finally replaced. The earlier version measured the latter, which
       silently folded the whole explanation window into the number and
       reported think windows far longer than they really were. */
    for (let tick = 0; tick < 340; tick++) {
      await page.waitForTimeout(100);
      const now = await panelState(page);
      if (now.stem !== first || !now.answerable) {
        elapsed = (Date.now() - started) / 1000;
        break;
      }
    }
    if (!elapsed) break;
    windows.push(elapsed);
    // Leave the reveal so the next sample starts from a fresh question.
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    if (await page.locator('.page-results').count()) break;
  }
  return windows;
}

await shot(page, 'triage');
const triageState = await page.evaluate(() => ({
  score: (document.querySelector('.chip .chip-value') || {}).textContent,
  hasCanvas: !!document.querySelector('.stage-canvas'),
  canvasPainted: (() => {
    const c = document.querySelector('.stage-canvas');
    if (!c) return false;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, Math.min(c.width, 300), Math.min(c.height, 300)).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
    return false;
  })()
}));
log('triage canvas painted: ' + triageState.canvasPainted + ', score chip: ' + triageState.score);
if (!triageState.canvasPainted) problems.push('triage canvas is blank');

// quit out
await page.click('.btn-quit');
await page.waitForTimeout(500);
if (!(await page.locator('.page-results').count())) problems.push('triage did not reach results');
log('triage results reached');
await shot(page, 'results');

/* ---- think-window regression guard ---------------------------------------
   The complaint that prompted this check was "there isn't enough time to read
   the questions and think about the answers". So measure it end to end: how
   long a question stays answerable on screen with no input at all. That is
   wall-clock from the stem appearing to it being replaced - the number the
   player experiences, not the number the config claims.

   This runs as its own triage run because letting three questions expire costs
   three lives and ends the run, which is exactly the behaviour under test. */
await page.click('.brand');
await page.waitForTimeout(300);
await page.click('.modeentry-triage');
await page.waitForTimeout(1400);

const thinkWindows = await measureThinkWindows(page, 3);
if (!thinkWindows.length) {
  problems.push('could not measure any think window in triage');
} else {
  const shortest = Math.min(...thinkWindows);
  log(
    'triage think windows (s): ' +
      thinkWindows.map((w) => w.toFixed(1)).join(', ') +
      `  shortest ${shortest.toFixed(1)}`
  );
  // Every window is floored at 5s by the pace model before wave scaling, and
  // a queued case cannot start its clock until it is the one being shown.
  if (shortest < 4.8) {
    problems.push(
      `triage gave only ${shortest.toFixed(1)}s to read and answer (floor is 5s)`
    );
  }
}
// Letting questions expire may have ended the run; leave cleanly either way.
if (await page.locator('.btn-quit').count()) {
  await page.click('.btn-quit');
  await page.waitForTimeout(400);
}

/* ---- chapter selection ---------------------------------------------------
   The point of the feature is that a run contains only the chapters you picked,
   so assert exactly that: pick two, play, and check every question served came
   from one of them. */
await page.click('.brand');
await page.waitForTimeout(300);
await page.click('.navbtn:text-is("36 Days")');
await page.waitForTimeout(300);

const cellCount = await page.locator('.daycell').count();
const boxCount = await page.locator('.daycell-pick input').count();
if (boxCount !== cellCount) {
  problems.push(`chapter picker: ${boxCount} checkboxes for ${cellCount} chapters`);
}

// Clear, then tick days 3 and 4 (0-indexed 2 and 3).
await page.click('.segbtn:has-text("Clear")');
await page.waitForTimeout(250);
const clearedCount = await page.evaluate(() => window.NG.selection.count());
if (clearedCount !== 0) problems.push('Clear left ' + clearedCount + ' chapters selected');
const clearedBar = await page.textContent('.pickbar-sub');
if (!/at least one/i.test(clearedBar || '')) {
  problems.push('pickbar did not prompt after clearing: ' + clearedBar);
}

await page.locator('.daycell-pick input').nth(2).check();
await page.locator('.daycell-pick input').nth(3).check();
await page.waitForTimeout(250);
const picked = await page.evaluate(() => window.NG.selection.get());
log('chapter picker: selected ' + JSON.stringify(picked));
if (picked.length !== 2) problems.push('expected 2 chapters, got ' + JSON.stringify(picked));

const pickbar = await page.textContent('.pickbar-count');
if (!/2\s*\/\s*36/.test(pickbar || '')) {
  problems.push('pickbar count wrong: ' + pickbar);
}

// Selection must survive a reload - it is stored on the profile.
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(500);
const afterReloadSel = await page.evaluate(() => window.NG.selection.get());
if (JSON.stringify(afterReloadSel) !== JSON.stringify(picked)) {
  problems.push(
    `selection lost on reload: ${JSON.stringify(picked)} -> ${JSON.stringify(afterReloadSel)}`
  );
}
log('chapter selection survived reload: ' + JSON.stringify(afterReloadSel));

// Now play, and check every question came from the selected chapters.
await page.click('.modeentry-triage');
await page.waitForTimeout(1400);
const servedDays = new Set();
for (let i = 0; i < 10; i++) {
  const tag = await page.evaluate(() => {
    const el = document.querySelector('.qpanel-meta .tag-day');
    return el ? el.textContent : null;
  });
  if (tag) servedDays.add(tag.replace(/[^0-9]/g, ''));
  await answerPanel(page, { correct: true });
  await page.keyboard.press('Space');
  await page.waitForTimeout(260);
  if (await page.locator('.page-results').count()) break;
}
const servedList = [...servedDays].map(Number).sort((a, b) => a - b);
log('triage served chapters: ' + JSON.stringify(servedList));
if (!servedList.length) {
  problems.push('scoped triage served no identifiable chapters');
}
const strayDays = servedList.filter((d) => !picked.includes(d));
if (strayDays.length) {
  problems.push(
    `chapter filter leaked: served days ${JSON.stringify(strayDays)} outside selection ${JSON.stringify(picked)}`
  );
}
if (await page.locator('.btn-quit').count()) {
  await page.click('.btn-quit');
  await page.waitForTimeout(400);
}
await shot(page, 'chapters');

/* Not every chapter states a localisation outright, so a narrow selection can
   contain none. Force that case with the leanest chapter there is and check the
   mode refuses to start rather than opening an empty run. */
const leanest = await page.evaluate(() => {
  const byDay = {};
  window.NG.deck.all().forEach((it) => {
    byDay[it.d] = byDay[it.d] || 0;
    if (it.node) byDay[it.d]++;
  });
  return Object.keys(byDay)
    .map(Number)
    .sort((a, b) => byDay[a] - byDay[b])[0];
});
await page.evaluate((d) => window.NG.selection.set([d]), leanest);
await page.click('.brand');
await page.waitForTimeout(350);
const lesionBlocked = await page.evaluate(() => {
  const card = document.querySelector('.modeentry-lesion');
  return {
    disabled: !!card && card.disabled,
    reason: card ? (card.querySelector('.modeentry-block') || {}).textContent || '' : '',
    mappable: window.NG.selection.stats().mappable
  };
});
log(
  `lesion on leanest chapter (day ${leanest}, ${lesionBlocked.mappable} localisable): ` +
    `disabled=${lesionBlocked.disabled}`
);
if (lesionBlocked.mappable >= 5) {
  problems.push('expected a chapter with <5 localisation questions to test the guard');
} else {
  if (!lesionBlocked.disabled) {
    problems.push(
      'Lesion Lock offered with only ' + lesionBlocked.mappable + ' localisation questions'
    );
  }
  if (!/localisation/i.test(lesionBlocked.reason)) {
    problems.push('Lesion Lock disabled without explaining why: ' + lesionBlocked.reason);
  }
  // Triage must still be playable on the same narrow selection.
  const triageStillOk = await page.evaluate(
    () => !document.querySelector('.modeentry-triage').disabled
  );
  if (!triageStillOk) problems.push('Triage Rush wrongly disabled on a valid one-chapter set');
}

// Presets, then back to the whole guide for the remaining checks.
for (const preset of ['Today', 'This week', 'Weakest 6', 'Never seen']) {
  await page.click(`.setuprow .segbtn:has-text("${preset}")`);
  await page.waitForTimeout(220);
  const n = await page.evaluate(() => window.NG.selection.count());
  if (!n) problems.push(`preset "${preset}" selected nothing`);
}
await page.click('.setuprow .segbtn:has-text("All 36")');
await page.waitForTimeout(250);
const allBack = await page.evaluate(() => ({
  count: window.NG.selection.count(),
  isAll: window.NG.selection.isAll()
}));
log('presets ok; back to all: ' + allBack.count + ' chapters');
if (!allBack.isAll) problems.push('"All 36" preset did not restore the full set');

// ---- LESION LOCK ----------------------------------------------------
await page.click('.brand');
await page.waitForTimeout(300);
await page.click('.modeentry-lesion');
await page.waitForTimeout(1500);
if (!(await page.locator('.mode-lesion').count())) problems.push('lesion did not start');

const nodeInfo = await page.evaluate(() => ({
  nodes: window.NG.neuraxis.NODES.length,
  prompt: (document.querySelector('.lesion-text') || {}).textContent
}));
log(`lesion: ${nodeInfo.nodes} nodes, prompt "${String(nodeInfo.prompt).slice(0, 60)}"`);
if (!nodeInfo.prompt || nodeInfo.prompt === 'Locating...') {
  problems.push('lesion prompt never populated');
}

// Click the correct node a few times using the live layout.
let lesionLocks = 0;
for (let i = 0; i < 6; i++) {
  const point = await page.evaluate(() => {
    const canvas = document.querySelector('.stage-canvas');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    // The mode keeps its layout private; recompute it the same way.
    const stage = { w: rect.width, h: rect.height };
    /* The map is a 3D model now, so a site's screen position depends on the
       camera. Ask the module where it currently is rather than re-deriving it
       from coordinates it no longer has. */
    const L = window.NG.neuraxis.layout(stage);
    const target = window.__ngLesionTarget;
    const node = window.NG.neuraxis.byId(target) || window.NG.neuraxis.NODES[0];
    const at = window.NG.neuraxis.center(L, node.id);
    return { x: rect.left + at.x, y: rect.top + at.y, node: node.id };
  });
  if (!point) break;
  await page.mouse.click(point.x, point.y);
  lesionLocks++;
  await page.waitForTimeout(420);
  await page.keyboard.press('Space');
  await page.waitForTimeout(320);
  if (await page.locator('.page-results').count()) break;
}
log('lesion: clicked ' + lesionLocks + ' times');

/* The map is three-dimensional, and the two rules that keep that from making
   the game unfair are worth a guard: it must be perfectly still while you are
   aiming, and it must turn once there is nothing left to click. */
async function siteAt(page, id) {
  return page.evaluate((which) => {
    const c = document.querySelector('.stage-canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const L = window.NG.neuraxis.layout({ w: r.width, h: r.height });
    return window.NG.neuraxis.center(L, which);
  }, id);
}
if (await page.locator('.mode-lesion').count()) {
  const phase = await page.evaluate(() => !!document.querySelector('.lesion-verdict:not([hidden])'));
  if (!phase) {
    const a = await siteAt(page, 'cerebellum');
    await page.waitForTimeout(900);
    const b = await siteAt(page, 'cerebellum');
    const still = a && b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
    if (!still) problems.push('neuraxis moved while a finding was still answerable');
    log('neuraxis still while aiming: ' + still);

    /* Every site has to be named while you are aiming, and named inside the
       canvas. You cannot pick "internal capsule" if the game never says which
       sphere that is, and a name that ran off the top edge says nothing at
       all - which is what the first placement did to it. */
    const labels = await page.evaluate(() => {
      const c = document.querySelector('.stage-canvas');
      const r = c.getBoundingClientRect();
      const NX = window.NG.neuraxis;
      NX.layout({ w: r.width, h: r.height });
      const laid = NX.lastLabels || [];
      return {
        n: laid.length,
        sites: NX.NODES.length,
        off: laid
          .filter((it) => it.box.x < -1 || it.box.y < -1 ||
            it.box.x + it.box.w > r.width + 1 || it.box.y + it.box.h > r.height + 1)
          .map((it) => it.job.text)
      };
    });
    if (labels.n !== labels.sites) {
      problems.push(`neuraxis named ${labels.n} of ${labels.sites} sites while aiming`);
    }
    if (labels.off.length) {
      problems.push('neuraxis label off the canvas: ' + labels.off.join(', '));
    }
    log(`neuraxis labels: ${labels.n}/${labels.sites} named, ${labels.off.length} off-canvas`);

    /* The reveal has to show you the site it is naming. Lock one in, then
       check nothing ended up behind the explanation - the first version
       raised the model by a fixed fraction and left six of the seventeen,
       the whole peripheral chain among them, hidden under the panel. */
    const at = await siteAt(page, 'frontal');
    if (at) {
      const rect = await page.evaluate(() => {
        const r = document.querySelector('.stage-canvas').getBoundingClientRect();
        return { left: r.left, top: r.top };
      });
      await page.mouse.click(rect.left + at.x, rect.top + at.y);
      await page.waitForTimeout(1500);
      const reveal = await page.evaluate(() => {
        const c = document.querySelector('.stage-canvas');
        const v = document.querySelector('.lesion-verdict');
        if (!c || !v || v.hidden) return null;
        const cr = c.getBoundingClientRect();
        const vr = v.getBoundingClientRect();
        const NX = window.NG.neuraxis;
        const L = NX.layout({ w: cr.width, h: cr.height });
        const hidden = NX.NODES.filter((n) => {
          const s = L.sites[n.id];
          const px = cr.left + s.x;
          const py = cr.top + s.y;
          return px > vr.left && px < vr.right && py > vr.top && py < vr.bottom;
        });
        return { hidden: hidden.map((n) => n.id), total: NX.NODES.length, wide: cr.width >= 1060 };
      });
      if (reveal) {
        /* Only where the layout puts the explanation beside the model. On a
           phone a complete explanation is the whole screen and the map gives
           way to it, which is the right trade - the panel names both sites in
           words. */
        if (reveal.wide && reveal.hidden.length) {
          problems.push(
            `verdict panel hid ${reveal.hidden.length} of ${reveal.total} sites: ` +
              reveal.hidden.join(', ')
          );
        }
        log(
          `verdict: ${reveal.hidden.length}/${reveal.total} sites behind the panel` +
            (reveal.wide ? '' : ' (narrow layout, not asserted)')
        );
      }
      await page.keyboard.press('Space');
      await page.waitForTimeout(320);
    }
  }
}
const lesionPainted = await page.evaluate(() => {
  const c = document.querySelector('.stage-canvas');
  if (!c) return false;
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, Math.min(c.width, 400), Math.min(c.height, 400)).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
  return false;
});
if (!lesionPainted) problems.push('neuraxis canvas is blank');
log('lesion canvas painted: ' + lesionPainted);
await shot(page, 'lesion');
if (await page.locator('.btn-quit').count()) {
  await page.click('.btn-quit');
  await page.waitForTimeout(400);
}

// ---- BOSS -----------------------------------------------------------
await page.click('.brand');
await page.waitForTimeout(300);
await page.click('.navbtn:text-is("Emergencies")');
await page.waitForTimeout(300);
await page.locator('.bosscard').first().click();
await page.waitForTimeout(3000);
if (!(await page.locator('.mode-boss').count())) problems.push('boss did not start');
let bossAnswered = 0;
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(500);
  const ok = await answerPanel(page, { correct: true });
  if (ok) bossAnswered++;
  await page.keyboard.press('Space');
  await page.waitForTimeout(260);
  if (await page.locator('.page-results').count()) break;
}
log('boss: answered ' + bossAnswered);
if (bossAnswered < 4) problems.push('boss answered too few: ' + bossAnswered);
await shot(page, 'boss');
if (await page.locator('.btn-quit').count()) {
  await page.click('.btn-quit');
  await page.waitForTimeout(600);
}

// ---- ROUNDS ---------------------------------------------------------
await page.click('.brand');
await page.waitForTimeout(300);
await page.click('.modeentry-rounds');
await page.waitForTimeout(900);
if (!(await page.locator('.mode-rounds').count())) problems.push('rounds did not start');
let roundsAnswered = 0;
for (let i = 0; i < 10; i++) {
  const ok = await answerPanel(page, { correct: i % 3 !== 2 });
  if (ok) roundsAnswered++;
  await page.waitForTimeout(220);
  const next = page.locator('.rounds-footer .btn-primary');
  if (await next.count()) {
    const hidden = await next.isHidden();
    if (!hidden) await next.click();
  }
  await page.waitForTimeout(240);
  if (await page.locator('.page-results').count()) break;
}
log('rounds: answered ' + roundsAnswered);
if (roundsAnswered < 5) problems.push('rounds answered too few: ' + roundsAnswered);
await shot(page, 'rounds');

/* ---- rewards ---------------------------------------------------------

   The whole point of the reward rework is that it pays for retention work
   rather than for speed, which is an ordering between cases rather than a
   number. Assert the ordering directly against known card states - a real run
   will not reliably serve a leech, and "it did not crash" would not have
   caught the old score-derived model either. */
const rewards = await page.evaluate(() => {
  const NG = window.NG;
  const today = NG.srs.nowDays();
  const p = NG.store.get();
  const items = NG.data.items;
  const seen = {};

  function price(item, card, correct, elapsed) {
    p.cards[item.id] = card;
    const paid = NG.reward.answer(item, correct, elapsed, 10000);
    return { xp: paid.xp, tags: paid.tags };
  }
  const fresh = (over, lapse, wrong) => ({
    n: 3, ef: 2.5, ivl: 10, due: today - over, seen: 4,
    right: 4 - wrong, wrong: wrong, lapse: lapse, last: today - 10
  });

  // distinct items so no test contaminates the next
  const easy = price(items[0], { ...fresh(-6, 0, 0) }, true, 1000); // not due, fast
  const due = price(items[1], fresh(0, 0, 0), true, 5000);
  const stale = price(items[2], fresh(14, 0, 0), true, 5000);
  const back = price(items[3], fresh(0, 2, 3), true, 5000);
  const leech = price(items[4], fresh(0, 6, 7), true, 5000);
  const miss = price(items[5], fresh(0, 0, 0), false, 5000);
  const slow = price(items[6], fresh(0, 0, 0), true, 9800);

  /* Flush, so the persistence check downstream covers what the reward path
     wrote as well as what the modes did - the store batches writes, and
     leaving these in memory made the reload look like data loss. */
  NG.store.save(true);

  return {
    easy: easy.xp, due: due.xp, stale: stale.xp, back: back.xp,
    leech: leech.xp, miss: miss.xp, slow: slow.xp,
    tags: {
      due: due.tags.join('+'), back: back.tags.join('+'), leech: leech.tags.join('+')
    },
    goal: p.goal,
    counters: { dueCleared: p.stats.dueCleared, leechesBroken: p.stats.leechesBroken }
  };
});
log(
  `reward xp: easy ${rewards.easy}, due ${rewards.due}, 14d-overdue ${rewards.stale}, ` +
    `recovered ${rewards.back}, leech ${rewards.leech}, wrong ${rewards.miss}`
);
if (!(rewards.leech > rewards.back && rewards.back > rewards.stale &&
      rewards.stale > rewards.due && rewards.due > rewards.easy)) {
  problems.push(
    'reward ordering broken - harder retention work must pay more than an easy fast answer: ' +
      JSON.stringify(rewards)
  );
}
/* Speed must stay a garnish. A fast answer on an easy card beating a slow one
   on a due card is the exact failure the old model had. */
if (rewards.easy >= rewards.slow) {
  problems.push(`speed outweighs retention: fast-easy ${rewards.easy} >= slow-due ${rewards.slow}`);
}
if (rewards.miss < 1) problems.push('a wrong answer that was read earns nothing');
if (!/LEECH BROKEN/.test(rewards.tags.leech)) {
  problems.push('breaking a leech is not labelled: ' + rewards.tags.leech);
}
if (!rewards.counters.dueCleared || !rewards.counters.leechesBroken) {
  problems.push('reward counters not recorded: ' + JSON.stringify(rewards.counters));
}
if (!rewards.goal || !rewards.goal.target) problems.push('no daily objective was set');
else log(`daily objective: ${rewards.goal.done}/${rewards.goal.target}`);

const commends = await page.evaluate(() => {
  const rows = window.NG.commend.all();
  return {
    n: rows.length,
    named: rows.every((r) => r.name && r.what),
    progressed: rows.filter((r) => r.progress > 0).length,
    sane: rows.every((r) => r.progress >= 0 && r.progress <= 1)
  };
});
if (!commends.n || !commends.named || !commends.sane) {
  problems.push('commendations malformed: ' + JSON.stringify(commends));
}
log(`commendations: ${commends.n} defined, ${commends.progressed} started`);

// ---- persistence ----------------------------------------------------
const persisted = await page.evaluate(() => {
  const p = window.NG.store.get();
  return {
    cards: Object.keys(p.cards).length,
    answered: p.stats.answered,
    xp: p.xp,
    runs: p.runs.length,
    raw: !!window.localStorage.getItem('neurogame.profile.v1')
  };
});
log(
  `persisted: ${persisted.cards} cards scheduled, ${persisted.answered} answered, ${persisted.xp} xp, ${persisted.runs} runs`
);
if (!persisted.raw) problems.push('nothing written to localStorage');
if (persisted.cards < 10) problems.push('SRS recorded too few cards: ' + persisted.cards);
if (persisted.xp <= 0) problems.push('no XP awarded');

// survives a reload
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(500);
const afterReload = await page.evaluate(() => ({
  cards: Object.keys(window.NG.store.get().cards).length,
  xp: window.NG.store.get().xp
}));
if (afterReload.cards !== persisted.cards) {
  problems.push(`profile lost on reload: ${persisted.cards} -> ${afterReload.cards}`);
}
log(`after reload: ${afterReload.cards} cards, ${afterReload.xp} xp`);

// ---- mobile viewport ------------------------------------------------
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
const mobileProblems = [];
mobile.on('pageerror', (e) => mobileProblems.push('mobile pageerror: ' + e.message));
mobile.on('console', (m) => {
  if (m.type() === 'error') mobileProblems.push('mobile console.error: ' + m.text());
});
await mobile.goto(target, { waitUntil: 'load' });
await mobile.waitForTimeout(500);
const overflow = await mobile.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
if (overflow > 2) problems.push('mobile horizontal overflow: ' + overflow + 'px');
log('mobile overflow: ' + overflow + 'px');
await mobile.click('.modeentry-triage');
await mobile.waitForTimeout(1600);
if (!(await mobile.locator('.mode-triage').count())) problems.push('triage broken on mobile');
if (wantShots) await mobile.screenshot({ path: join(shotDir, '90-mobile.png') });
problems.push(...mobileProblems);
await mobile.close();

await browser.close();

console.log('\n' + '='.repeat(64));
if (problems.length) {
  console.log(`SMOKE FAILED - ${problems.length} problem(s):`);
  problems.forEach((p) => console.log('  ✗ ' + p));
  process.exit(1);
}
console.log('SMOKE PASSED - all modes played, nothing logged an error.');

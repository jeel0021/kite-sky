// The timing rules of the meme voices, and that every file in the config exists and is small enough.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createDirector } from '../src/game/director';
import { CLIPS, EFFECTS, QUIET, RARE, RULES, TAUNTS, linesOf, type Clip, type Moment } from '../src/game/memes';
import { mulberry } from '../src/game/sim';

const moments = Object.keys(RULES) as Moment[], langs = ['hi', 'en', 'gu'] as const, long = () => 1.5;
for (const lang of langs) for (const on of moments) assert.ok(linesOf(on, lang).length >= 3, `${on} has 3 lines or more in ${lang}`);
for (const lang of langs) assert.equal(linesOf('taunt', lang).length, TAUNTS);

// Never the same clip twice running, in any moment, language and mode; every line gets its turn; legends are rare.
for (const lang of langs) for (const on of moments) {
  const d = createDirector(mulberry(5)), seen = new Map<string, number>();
  let last = '', now = 0, rare = 0, all = 0;
  for (let i = 0; i < 4000; i++) {
    now += 100;
    const cue = d.ask(on, now, 'full', lang, long);
    if (!cue) continue;
    all++; if (cue.rare) rare++;
    assert.notEqual(cue.clip.file, last, 'no back to back repeat');
    last = cue.clip.file; seen.set(last, (seen.get(last) ?? 0) + 1);
  }
  assert.equal(seen.size, linesOf(on, lang).length, 'every line is heard');
  if (linesOf(on, lang).some((c) => c.rare)) assert.ok(Math.abs(rare / all - 1 / RARE) < 0.02, `legendary about 1 in ${RARE} (${(rare / all).toFixed(3)})`);
}

// A busy sky: one voice at a time, big moments cut in on small ones, small ones keep their distance.
{
  const rand = mulberry(9), d = createDirector(rand);
  let end = 0, busy = 0, lastEnd = -99, cuts = 0;
  for (let now = 0; now < 3600; now += 0.05) {
    if (rand() > 0.06) continue;
    const on = moments[Math.floor(rand() * moments.length)], cue = d.ask(on, now, 'normal', 'en', long), p = RULES[on].priority;
    if (!cue) continue;
    if (now < end) { assert.ok(cue.cutIn && p > busy, 'only a bigger moment interrupts'); cuts++; }
    if (p < 4) assert.ok(now - lastEnd >= QUIET - 1e-9 && now >= end, 'a minor moment waits');
    assert.ok(cue.wait <= 0.1 || cue.sting.length > 0, 'something is heard at once');
    busy = p; end = lastEnd = now + cue.wait + 1.5;
  }
  assert.ok(cuts > 5);
}
const d = createDirector();
assert.equal(d.ask('cut', 0, 'off', 'en', long), null, 'Off is off');
assert.equal(d.ask('cut', 0, 'full', 'en', () => 0), null, 'nothing loaded, nothing played');
assert.notEqual(d.ask('cut', 0, 'full', 'en', (c: Clip) => (c.file.startsWith('cut-3') ? 1 : 0))?.clip.file, undefined, 'missing files are skipped');

const dir = new URL('../public/audio/', import.meta.url).pathname;
let bytes = 0;
for (const f of [...new Set(CLIPS.map((c) => `memes/${c.file}`)), ...EFFECTS.map((e) => `fx/${e}`)]) {
  assert.ok(existsSync(`${dir}${f}.m4a`), `${f}.m4a is in public/audio`);
  bytes += statSync(`${dir}${f}.m4a`).size;
}
assert.ok(bytes < 3 * 1024 * 1024, 'the pack is under 3 MB');
const known = new Set([...CLIPS.map((c) => `${c.file}.m4a`)]);
for (const f of readdirSync(`${dir}memes`)) assert.ok(known.has(f), `${f} is used`);
console.log(`memes: all checks passed (${known.size} voices, ${EFFECTS.length} effects, ${(bytes / 1e6).toFixed(2)} MB)`);

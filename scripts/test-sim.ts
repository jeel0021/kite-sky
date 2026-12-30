import assert from 'node:assert/strict';
import { TERRACES, KITES, cleanDesign, cleanText } from '../src/game/data';
import { addBot, addFlyer, applyInput, applyTo, createWorld, cross, drainEvents, fly, kitePos, loadWorld, saveWorld, step, view, windAt } from '../src/game/sim';

// Bots alone must be able to fight: kites get cut, respawn, and nothing turns into NaN.
let cuts = 0, loots = 0;
const times: number[] = [];
for (let seed = 1; seed <= 20; seed++) {
  const w = createWorld(TERRACES[seed % TERRACES.length], seed);
  for (let i = 0; i < 4; i++) addBot(w, 0.6);
  let first = 0;
  for (let i = 0; i < 30 * 120; i++) {
    step(w, 1 / 30);
    for (const e of drainEvents(w)) { if (e.type === 'cut') { cuts++; first ||= w.t; } else loots++; }
  }
  times.push(Math.round(first));
  for (const f of w.flyers.values()) {
    const p = kitePos(f);
    assert.ok([p.x, p.y, p.z, f.health].every(Number.isFinite), 'finite state');
    assert.ok(p.y > f.y + 1.5, 'kite stays above the roof');
  }
  const copy = loadWorld(w.terrace, JSON.parse(JSON.stringify(saveWorld(w))));
  assert.deepEqual(view(copy).flyers, view(w).flyers, 'a checkpoint restores the sky');
}
console.log(`4 bots, 20 matches of 2 min: ${(cuts / 20).toFixed(1)} cuts and ${(loots / 20).toFixed(1)} loots per match; first cut at (s) ${times.join(' ')}`);
assert.ok(cuts / 20 >= 2 && cuts / 20 <= 40, 'cut rate is playable');

const w = createWorld(TERRACES[0], 9);
const me = addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' });
me.heading = 0; me.el = 0.5;
for (let i = 0; i < 20; i++) { applyInput(w, 'me', { tugs: 1, pull: false, dheel: false, reel: 0 }); step(w, 0.15); }
assert.ok(me.el > 0.75, `tugging upward climbs (el=${me.el.toFixed(2)})`);
const before = me.len;
for (let i = 0; i < 100; i++) applyInput(w, 'me', { tugs: 3, pull: false, dheel: false, reel: 0 });
assert.ok(before - me.len < 2, 'tug flood is limited');
for (let i = 0; i < 60; i++) { applyInput(w, 'me', { tugs: 0, pull: false, dheel: true, reel: 0 }); step(w, 1 / 30); }
assert.ok(me.len > before + 10, 'dheel lets line out');

assert.deepEqual(windAt(5, 10, 1), windAt(5, 10, 1));
const pt = (x: number, y: number) => ({ x, y });
assert.ok(cross(pt(0, 0), pt(1, 1), pt(1, 0), pt(0, 1))![2] > 0.99, 'a right angle bites fully');
assert.equal(cross(pt(0, 0), pt(1, 0), pt(0, 1), pt(1, 1)), null);

// A pench is decided by how you fly: same kites, same manjha, different hands.
function duel(a: (t: number) => Input, b: (t: number) => Input) {
  const s = createWorld(TERRACES[0], 4);
  const p = [addFlyer(s, 'a', { name: 'A', kiteId: 'gulab', manjhaId: 'saada' }), addFlyer(s, 'b', { name: 'B', kiteId: 'gulab', manjhaId: 'saada' })];
  Object.assign(p[1], { x: 10.5, y: 0, z: 0 });
  for (let i = 0; i < 60 * 25; i++) {
    for (const f of p) { f.grace = 0; f.el = 0.7; f.az = f === p[0] ? 0.5 : -0.35; f.len = Math.max(40, Math.min(70, f.len)); }
    applyInput(s, 'a', a(s.t)); applyInput(s, 'b', b(s.t));
    step(s, 1 / 60);
    const e = drainEvents(s).find((x) => x.type === 'cut');
    if (e) return { by: e.by, t: s.t };
  }
  return { by: '-', t: 25 };
}
type Input = Parameters<typeof applyInput>[2];
const still = (): Input => ({ tugs: 0, pull: false, dheel: false, reel: 0 });
let beat = 0;
const taps = (): Input => ({ ...still(), tugs: ++beat % 11 === 0 ? 1 : 0 }); // 5 a second
const loose = (): Input => ({ ...still(), dheel: true });
const quick = duel(taps, still), let_ = duel(loose, still), clash = duel(taps, loose);
console.log(`pench: taps beat a still line in ${quick.t.toFixed(1)}s, dheel beats a still line in ${let_.t.toFixed(1)}s, taps v dheel: ${clash.by} in ${clash.t.toFixed(1)}s`);
assert.equal(quick.by, 'a'); assert.equal(let_.by, 'a');
assert.ok(quick.t > 1 && quick.t < 6, 'a good pench lasts a few seconds');
assert.equal(duel(still, taps).by, 'b', 'the seat does not matter');

// Wind and weight: each case is one kite in a steady wind, `hold` is what the hand does, and the answer is how high it ends.
function soar(kiteId: string, s: number, hold: Partial<Input> = {}, seconds = 12, g = 0) {
  const f = addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId, manjhaId: 'saada' });
  Object.assign(f, { az: 0, el: 0.7, len: 50, heading: 0, tension: 0.3 });
  for (let i = 0; i < seconds * 60; i++) { applyTo(f, { ...still(), ...hold }); fly(f, { x: 0, s, g }, 1 / 60); }
  return f;
}
assert.ok(soar('gulab', 0.1).el < 0.25, 'without wind an idle kite comes down');
assert.ok(soar('gulab', 0.1, { pull: true }, 6).el > 0.7, 'pulling keeps it up without wind');
assert.ok(soar('mirchi', 0.4).el > soar('raja', 0.4).el + 0.2, 'a light kite floats where a heavy one sinks');
assert.ok(soar('gulab', 0.8).el > 0.55, 'an ordinary breeze carries it');
assert.ok(soar('raja', 1.6, {}, 3).tension > soar('mirchi', 1.6, {}, 3).tension * 1.4, 'a big kite pulls hard in strong wind');
assert.ok(soar('mirchi', 0.9, {}, 1, 0.4).el > soar('raja', 0.9, {}, 1, 0.4).el, 'a gust throws a light kite higher');
assert.ok(soar('gulab', 0.1, { dheel: true }, 3).len < 51 && soar('gulab', 1, { dheel: true }, 3).len > 65, 'dheel needs wind to take the line');
for (const terrace of TERRACES.slice(0, 5)) for (const kite of KITES) for (let seed = 1; seed < 5; seed++) {
  const s = createWorld(terrace, seed), f = addFlyer(s, 'me', { name: 'Me', kiteId: kite.id, manjhaId: 'saada' });
  for (let i = 0; i < 30 * 90; i++) step(s, 1 / 30);
  assert.ok(f.el > 0.45, `a beginner who does nothing stays up on ${terrace.name} with ${kite.name} (${f.el.toFixed(2)})`);
}
const winds = Array.from({ length: 1200 }, (_, i) => windAt(77, i / 2, TERRACES[18].wind).s * 5.2);
console.log(`last terrace wind: ${Math.min(...winds).toFixed(1)} to ${Math.max(...winds).toFixed(1)} m/s`);
assert.ok(Math.min(...winds) < 3 && Math.max(...winds) > 9, 'the last terrace has both lulls and strong gusts');

assert.equal(cleanText('<b>fuck</b>'), '');
assert.equal(cleanDesign({ a: 'url(x)' }, KITES[0].design).a, KITES[0].design.a);
assert.equal(cleanDesign({ photo: 'data:x' }, KITES[0].design).photo, undefined);
console.log('sim: all checks passed');

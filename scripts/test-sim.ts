import assert from 'node:assert/strict';
import { TERRACES, KITES, cleanDesign, cleanText } from '../src/game/data';
import { addBot, addFlyer, applyInput, createWorld, cross, drainEvents, kitePos, loadWorld, saveWorld, step, view, windAt } from '../src/game/sim';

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
    assert.ok(p.y > 1.5, 'kite stays above the roof');
  }
  const copy = loadWorld(w.terrace, JSON.parse(JSON.stringify(saveWorld(w))));
  assert.deepEqual(view(copy).flyers, view(w).flyers, 'a checkpoint restores the sky');
}
console.log(`4 bots, 20 matches of 2 min: ${(cuts / 20).toFixed(1)} cuts and ${(loots / 20).toFixed(1)} loots per match; first cut at (s) ${times.join(' ')}`);
assert.ok(cuts / 20 >= 3 && cuts / 20 <= 40, 'cut rate is playable');

const w = createWorld(TERRACES[0], 9);
const me = addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' });
me.heading = 0; me.el = 0.5;
for (let i = 0; i < 20; i++) { applyInput(w, 'me', { tugs: 1, dheel: false, reel: 0 }); step(w, 0.15); }
assert.ok(me.el > 0.75, `tugging upward climbs (el=${me.el.toFixed(2)})`);
const before = me.len;
for (let i = 0; i < 100; i++) applyInput(w, 'me', { tugs: 3, dheel: false, reel: 0 });
assert.ok(before - me.len < 2, 'tug flood is limited');
for (let i = 0; i < 60; i++) { applyInput(w, 'me', { tugs: 0, dheel: true, reel: 0 }); step(w, 1 / 30); }
assert.ok(me.len > before + 10, 'dheel lets line out');

assert.deepEqual(windAt(5, 10, 1), windAt(5, 10, 1));
assert.ok(cross([0, 0], [1, 1], [1, 0], [0, 1]));
assert.equal(cross([0, 0], [1, 0], [0, 1], [1, 1]), null);
assert.equal(cleanText('<b>fuck</b>'), '');
assert.equal(cleanDesign({ a: 'url(x)' }, KITES[0].design).a, KITES[0].design.a);
assert.equal(cleanDesign({ photo: 'data:x' }, KITES[0].design).photo, undefined);
console.log('sim: all checks passed');

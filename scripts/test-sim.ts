import assert from 'node:assert/strict';
import { TERRACES, KITES, cleanDesign, cleanText } from '../src/game/data';
import { Prediction } from '../src/game/session';
import { BACK_TIME, EYE, TOUCH, apart, handPos, MAX_LEN, aloft, behind, addBot, addFlyer, aimAt, applyInput, applyTo, createWorld, sight, drainEvents, fly, kitePos, loadWorld, round, saveWorld, step, view, windAt } from '../src/game/sim';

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
const me = aloft(addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }));
me.heading = 0; me.el = 0.5;
for (let i = 0; i < 20; i++) { applyInput(w, 'me', { tugs: 1, pull: false, dheel: false, reel: 0 }); step(w, 0.15); }
assert.ok(me.el > 0.75, `tugging upward climbs (el=${me.el.toFixed(2)})`);
const before = me.len;
for (let i = 0; i < 100; i++) applyInput(w, 'me', { tugs: 3, pull: false, dheel: false, reel: 0 });
assert.ok(before - me.len < 2, 'tug flood is limited');
for (let i = 0; i < 60; i++) { applyInput(w, 'me', { tugs: 0, pull: false, dheel: true, reel: 0 }); step(w, 1 / 30); }
assert.ok(me.len > before + 10, 'dheel lets line out');

assert.deepEqual(windAt(5, 10, 1), windAt(5, 10, 1));
// Lines cross in every direction round the eye: ahead, at the sides and behind; never through the back of the head.
for (const turn of [-2.3, -1.2, 0, 1.2, 2.3, 3.1]) {
  const at = (side: number, up: number) => ({ x: 30 * Math.sin(turn) + side * Math.cos(turn), y: up, z: -30 * Math.cos(turn) + side * Math.sin(turn) });
  const hit = sight(at(-9, 1), at(9, 19), at(9, 1), at(-9, 19));
  assert.ok(hit && Math.abs(hit[0] - 0.5) < 0.01 && hit[2] > 0.8, `lines cross at ${turn}`);
  assert.equal(sight(at(-9, 1), at(9, 1), at(-9, 19), at(9, 19)), null, 'side by side is no pench');
  const back = (p: { x: number; y: number; z: number }) => ({ x: -p.x, y: -p.y, z: -p.z });
  assert.equal(sight(at(-9, 1), at(9, 19), back(at(9, 1)), back(at(-9, 19))), null, 'nothing crosses with what is behind the eye');
}

// A pench is decided by how you fly: same kites, same manjha, different hands.
function duel(a: (t: number) => Input, b: (t: number) => Input) {
  const s = createWorld(TERRACES[0], 4);
  const p = [aloft(addFlyer(s, 'a', { name: 'A', kiteId: 'gulab', manjhaId: 'saada' })), aloft(addFlyer(s, 'b', { name: 'B', kiteId: 'gulab', manjhaId: 'saada' }))];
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
function soar(kiteId: string, s: number, hold: Partial<Input> = {}, seconds = 12) {
  const f = aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId, manjhaId: 'saada' }));
  Object.assign(f, { az: 0, el: 0.7, len: 50, heading: 0, tension: 0.3 });
  for (let i = 0; i < seconds * 60; i++) { applyTo(f, { ...still(), ...hold }); fly(f, { x: 0, s }, 1 / 60); }
  return f;
}
assert.ok(soar('gulab', 0.1).el < 0.25, 'without wind an idle kite comes down');
assert.ok(soar('gulab', 0.1, { pull: true }, 6).el > 0.7, 'pulling keeps it up without wind');
assert.ok(soar('mirchi', 0.25).el > soar('raja', 0.25).el + 0.2, 'a light kite floats where a heavy one sinks');
assert.ok(soar('gulab', 0.8).el > 0.55, 'an ordinary breeze carries it');
assert.ok(soar('raja', 1.6, {}, 3).tension > soar('mirchi', 1.6, {}, 3).tension * 1.4, 'a big kite pulls hard in strong wind');
assert.ok(soar('gulab', 0.1, { dheel: true }, 3).len < 51 && soar('gulab', 1, { dheel: true }, 3).len > 65, 'dheel needs wind to take the line');
for (const terrace of TERRACES.slice(0, 5)) for (const kite of KITES) for (let seed = 1; seed < 5; seed++) {
  const s = createWorld(terrace, seed), f = aloft(addFlyer(s, 'me', { name: 'Me', kiteId: kite.id, manjhaId: 'saada' }));
  for (let i = 0; i < 30 * 90; i++) step(s, 1 / 30);
  assert.ok(f.el > 0.45, `a beginner who does nothing stays up on ${terrace.name} with ${kite.name} (${f.el.toFixed(2)})`);
}
// Left alone, a kite drifts smoothly on every terrace: the wind never throws it about or moves it to another place.
for (const terrace of TERRACES) for (const kite of KITES) {
  const s = createWorld(terrace, 7), f = aloft(addFlyer(s, 'me', { name: 'Me', kiteId: kite.id, manjhaId: 'saada' }));
  let at = kitePos(f), was = { x: 0, y: 0 }, fast = 0, jolt = 0;
  for (let i = 0; i < 60 * 60; i++) {
    fly(f, windAt(7, i / 60, terrace.wind), 1 / 60);
    const now = kitePos(f), v = { x: (now.x - at.x) * 60, y: (now.y - at.y) * 60 };
    if (i > 60) { fast = Math.max(fast, Math.hypot(v.x, v.y)); jolt = Math.max(jolt, Math.hypot(v.x - was.x, v.y - was.y) * 60); }
    at = now; was = v;
  }
  assert.ok(fast < 3 && jolt < 2, `${kite.name} is calm on ${terrace.name} (${fast.toFixed(1)} m/s, ${jolt.toFixed(1)} m/s2)`);
}

assert.equal(cleanText('<b>fuck</b>'), '');
assert.equal(cleanDesign({ a: 'url(x)' }, KITES[0].design).a, KITES[0].design.a);
assert.equal(cleanDesign({ photo: 'data:x' }, KITES[0].design).photo, undefined);


// The whole sky is in play: rivals are spread round it, every one of them can be fought, and they come and fight.
{
  const sky = createWorld(TERRACES[4], 3), p = aloft(addFlyer(sky, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }));
  for (let i = 0; i < 9; i++) addBot(sky);
  const sectors = new Set<number>(), met = new Set<string>(), bots = [...sky.flyers.values()].filter((f) => f.bot);
  let penches = 0, was = false, crossings = 0;
  const layers = new Map<string, string>(), seen = new Set<string>();
  for (let i = 0; i < 30 * 240; i++) {
    p.down = 0; p.health = 100; p.az = i / 400; p.el = 0.7; p.len = 60; // we turn round and round and do nothing else
    step(sky, 1 / 30); drainEvents(sky);
    for (const f of bots) { sectors.add(Math.floor((round(0, f.az) + Math.PI) / (Math.PI / 4))); }
    // Of two crossed lines one is on top, and it stays on top for as long as they touch.
    const now = new Set(sky.contacts.map((c) => `${c.a} ${c.b}`));
    for (const k of layers.keys()) if (!now.has(k)) layers.delete(k);
    for (const c of sky.contacts) { const k = `${c.a} ${c.b}`; assert.ok(c.over === c.a || c.over === c.b); assert.equal(c.over, layers.get(k) ?? c.over, 'the upper line stays the upper line'); if (!layers.has(k)) { crossings++; if (c.a === 'me') seen.add(c.over === 'me' ? 'over' : 'under'); } layers.set(k, c.over); }
    if (p.contact && !was) penches++;
    if (p.contact) met.add(p.foe);
    was = p.contact;
  }
  for (const f of bots) for (const len of [45, 70]) { const [az, el] = aimAt(Object.assign(p, { len }), f); assert.ok(Math.abs(az - p.az) < 3.15 && el > 0 && el < 1.4, `${f.name} is in reach (${az.toFixed(2)}, ${el.toFixed(2)})`); }
  console.log(`9 rivals in 4 min: kites seen in ${sectors.size} of 8 parts of the sky, ${penches} penches for us with ${met.size} different rivals; ${crossings} crossings, our line lay ${[...seen].join(' and ')}`);
  assert.ok(sectors.size === 8 && crossings > 20, 'a sky full of rivals');
}
{ // They come for us from many roofs, in every sky, though we do nothing but turn round slowly.
  let penches = 0, rivals = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = createWorld(TERRACES[4], seed), p = aloft(addFlyer(s, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), met = new Set<string>();
    for (let i = 0; i < 9; i++) addBot(s);
    for (let i = 0, was = false; i < 30 * 240; i++) { Object.assign(p, { down: 0, health: 100, az: i / 400, el: 0.7, len: 60 }); step(s, 1 / 30); if (p.contact) { met.add(p.foe); if (!was) penches++; } was = p.contact; }
    assert.ok(met.size, `somebody finds us in sky ${seed}`); rivals += met.size;
  }
  assert.ok(penches >= 12 && rivals >= 9, `${penches} penches, ${rivals} rivals`);
}
// Pulling sideways again and again takes a kite the whole way round us: there is no wall in the sky.
{
  const f = aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }));
  Object.assign(f, { az: 0, el: 0.7, len: 40 });
  let s = 0;
  for (; s < 90 && f.az < 2 * Math.PI; s += 1 / 60) { f.heading = f.el > 0.65 ? 1.75 : 1.2; applyTo(f, { ...still(), pull: true }); f.len = 40; fly(f, { x: 0, s: 1 }, 1 / 60); }
  console.log(`once round the whole sky in ${s.toFixed(0)}s`);
  assert.ok(f.az >= 2 * Math.PI, 'all the way round');
}
// A long line: it runs out to 250 m, the kite stays up and still answers, and it can be wound in again in reasonable time.
for (const kite of KITES) {
  const f = aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId: kite.id, manjhaId: 'saada' }));
  Object.assign(f, { az: 0, el: 0.7, len: 50 });
  const run = (hold: Partial<Input>, until: () => boolean) => { let s = 0; for (; s < 90 && !until(); s += 1 / 60) { applyTo(f, { ...still(), ...hold }); fly(f, { x: 0, s: 1 }, 1 / 60); } return s; };
  const out = run({ dheel: true }, () => f.len >= MAX_LEN);
  assert.ok(f.len === 250 && out < 40 && f.el > 0.3, `${kite.name}: all the line is out after ${out.toFixed(0)}s, at ${f.el.toFixed(2)}`);
  f.heading = 1.3; const az = f.az; run({ pull: true }, () => f.az > az + 0.5 || f.len < 150);
  assert.ok(f.az > az + 0.5, `${kite.name} can be steered on a long line`);
  Object.assign(f, { len: 250, heading: 0 });
  const back = run({ pull: true }, () => f.len <= 60);
  assert.ok(back < 60, `${kite.name}: wound in after ${back.toFixed(0)}s`);
  if (kite === KITES[0]) console.log(`long line: out to 250 m in ${out.toFixed(0)}s, back to 60 m in ${back.toFixed(0)}s`);
}

// A kite leaves from the hand and climbs without a jump; nobody can hook it on the way; pulling helps it up.
{
  const rise = (tugs: number) => {
    const s = createWorld(TERRACES[2], 8), f = addFlyer(s, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' });
    const p0 = kitePos(f); let was = p0;
    assert.ok(p0.y < 3 && f.len < 2, 'it starts at the hand');
    while (f.rise && s.t < 9) {
      if (tugs) applyInput(s, 'me', { tugs, pull: false, dheel: false, reel: 0 });
      step(s, 1 / 60);
      const p = kitePos(f);
      assert.ok(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) < 1.4 && p.y > f.y + 1.6 && f.grace > 0, 'smooth and safe');
      was = p;
    }
    assert.ok(was.y > 20 && f.len > 40);
    return s.t;
  };
  const alone = rise(0), helped = rise(1);
  console.log(`take-off: ${alone.toFixed(1)}s, helped ${helped.toFixed(1)}s`);
  assert.ok(alone > 2.5 && alone < 6 && helped < alone - 0.5);
}
// Quick fingers: no press is lost, more presses never do less, and nobody out-pulls the limit.
{
  const pulled = (rate: number) => {
    const s = createWorld(TERRACES[0], 9), f = aloft(addFlyer(s, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }));
    f.len = 100; let due = 0, idle = 0;
    for (let i = 0; i < 480; i++) {
      if ((due += rate / 120) >= 1) { due--; const had = f.len; applyInput(s, 'me', { tugs: 1, pull: false, dheel: false, reel: 0 }); if (f.len === had) idle++; }
      step(s, 1 / 120);
    }
    assert.equal(idle, 0, `every press at ${rate} a second does something`);
    return 100 - f.len;
  };
  const [five, ten, fifteen, twenty] = [5, 10, 15, 20].map(pulled);
  console.log(`line taken in 4 s at 5, 10, 15 and 20 presses a second: ${[five, ten, fifteen, twenty].map((m) => m.toFixed(1)).join(', ')} m`);
  assert.ok(ten > five * 1.8 && fifteen >= ten * 0.98 && twenty >= ten * 0.98 && twenty < ten * 1.15);
}
// Online, our own kite is flown ahead of the server. With quick presses both must agree, or the kite jerks back.
{
  const drift = (know: boolean) => {
    const s = createWorld(TERRACES[0], 9), f = aloft(addFlyer(s, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), p = new Prediction();
    f.len = 150;
    const up: [number, Input][] = [], downs: [number, ReturnType<typeof view>][] = [], shown: number[] = [], real: number[] = [], WAY = 8; // frames of 1/120 s: 67 ms each way
    let seen: ReturnType<typeof view> | undefined;
    for (let i = 0; i < 720; i++) {
      if (seen && i % 10 === 0) up.push([i + WAY, p.send({ tugs: 1, pull: false, dheel: false, reel: 0 })]); // 12 a second
      while (up[0]?.[0] <= i) applyInput(s, 'me', up.shift()![1]);
      if (i % 4 === 0) step(s, 1 / 30);
      if (i % 8 === 0) downs.push([i + WAY, view(s)]);
      while (downs[0]?.[0] <= i) { seen = downs.shift()![1]; const k = { ...seen.flyers[0] }; if (!know) { const had = (p as unknown as { f: typeof k | null }).f; k.budget = had?.budget ?? 3; k.sinceTug = had?.sinceTug ?? 9; } p.correct(k, seen.wind); }
      shown.push(seen ? p.apply(seen.flyers[0], seen.wind, 1 / 120).len : NaN); real.push(f.len);
    }
    let worst = 0;
    for (let i = 240; i < 700; i++) worst = Math.max(worst, Math.abs(shown[i] - real[i + WAY])); // what we saw, against what came of it
    return worst;
  };
  const now = drift(true), was = drift(false);
  console.log(`own kite against the server at 12 presses a second: ${now.toFixed(2)} m apart at most (${was.toFixed(2)} without the hands)`);
  assert.ok(now < 0.8 && now < was);
}
// Two lines that only look crossed, one high up and one far below it, are no pench. When they come close in the air, they are.
{
  const s = createWorld(TERRACES[0], 4), P = { name: 'A', kiteId: 'gulab', manjhaId: 'saada' }, a = aloft(addFlyer(s, 'a', P)), b = aloft(addFlyer(s, 'b', { ...P, name: 'B' }));
  Object.assign(b, { x: 9, y: 0, z: -15 });
  const gap = () => apart(handPos(a), kitePos(a), handPos(b), kitePos(b)), eye = { x: EYE.x + 4.5, y: EYE.y, z: EYE.z };
  const seen = () => { const at = (p: { x: number; y: number; z: number }) => ({ x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }); return sight(at(handPos(a)), at(kitePos(a)), at(handPos(b)), at(kitePos(b))); };
  let far = 0, close = 0;
  for (let az = -2; az < 2; az += 0.05) for (let el = 0.2; el < 1.2; el += 0.05) {
    Object.assign(a, { az: 0.1, el: 0.7, len: 70, vel: 0, foe: '', contact: false, health: 100 }); Object.assign(b, { az, el, len: 60, vel: 0, foe: '', contact: false, health: 100 }); s.waiting.clear();
    const g = gap(), x = seen();
    for (let i = 0; i < 10; i++) { step(s, 1 / 60); Object.assign(a, { az: 0.1, el: 0.7 }); Object.assign(b, { az, el }); }
    if (x && g > TOUCH + 0.5) { far++; assert.ok(!a.contact, `crossed to the eye only, ${g.toFixed(1)} m apart`); }
    if (a.contact) { close++; assert.ok(g < TOUCH + 0.5); }
  }
  console.log(`only looks crossed: ${far} times, no pench; really close: ${close} penches`);
  assert.ok(far > 20 && close > 5);
}
// A line from a roof behind us hooks on only after a warning; one from the front almost at once.
{
  const meetAfter = (z: number, low = 0) => {
    const s = createWorld(TERRACES[0], 4), a = aloft(addFlyer(s, 'a', { name: 'A', kiteId: 'gulab', manjhaId: 'saada' })), b = aloft(addFlyer(s, 'b', { name: 'B', kiteId: 'gulab', manjhaId: 'saada' }, true, 0));
    Object.assign(b, { x: 9, y: 0, z });
    let crossed = 0, warned = 0;
    for (let i = 0; i < 60 * 8; i++) {
      Object.assign(a, { az: 0, el: 0.7, len: 55, vel: 0 }); const [az, el] = aimAt(b, a); Object.assign(b, { az: az - 0.12, el: el - low, len: 60, vel: 0, think: 99, target: '' });
      step(s, 1 / 60);
      if (a.risk || s.waiting.size) { crossed ||= s.t; if (a.risk) warned += 1 / 60; }
      if (a.contact) return { t: s.t - crossed, warned, back: behind(a, b) };
    }
    return null;
  };
  const front = meetAfter(-15), back = meetAfter(16, 0.2);
  assert.ok(front && !front.back && front.t < 0.3 && !front.warned, `from the front: ${JSON.stringify(front)}`);
  assert.ok(back && back.back && back.t > BACK_TIME - 0.1 && back.warned > BACK_TIME - 0.1, `from behind: ${JSON.stringify(back)}`);
}
// A kite has weight and flies on a dome.
{
  const make = () => Object.assign(aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), { az: 0, el: 0.6, len: 60, heading: 0 });
  const calm = { x: 0, s: 1 }, dt = 1 / 120;
  // Flown straight on, it follows a great circle: the plane through the hand that it started in.
  const f = make(); f.heading = Math.PI / 2; f.sinceTug = 0;
  const dir = () => [Math.cos(f.el) * Math.sin(f.az), Math.sin(f.el), Math.cos(f.el) * Math.cos(f.az)];
  const nose = () => { const s = Math.sin(f.heading), c = Math.cos(f.heading); return [s * Math.cos(f.az) - c * Math.sin(f.el) * Math.sin(f.az), c * Math.cos(f.el), -s * Math.sin(f.az) - c * Math.sin(f.el) * Math.cos(f.az)]; };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const plane = cross(dir(), nose());
  let off = 0;
  for (let i = 0; i < 120 * 3; i++) {
    const el = f.el, az = f.az; f.sinceTug = 0; f.vel = 14; fly(f, calm, dt);
    // Only the dome is tested here, so the climb comes from the nose alone, without lift and weight.
    f.el = el + ((f.az - az) * Math.cos(el)) / Math.tan(f.heading); f.v = 0;
    off = Math.max(off, Math.abs(dir().reduce((n, x, j) => n + x * plane[j], 0)));
  }
  assert.ok(f.az > 0.5 && off < 0.03, `straight on is a great circle (${f.az.toFixed(2)} round, off by ${off.toFixed(3)})`);
  // The turn starts gently, a pull stops it quickly, and it goes the way the nose leans.
  for (const way of [-1, 1]) {
    const g = make(); g.heading = way * 0.6; g.spin = -way; g.sinceTug = 0.31;
    fly(g, calm, dt); const first = Math.abs(g.turn); for (let i = 0; i < 120; i++) fly(g, calm, dt);
    assert.equal(Math.sign(g.turn), way, 'the nose falls to the side it leans to'); assert.ok(first < 0.2 && Math.abs(g.turn) > 1.2, 'slowly at first');
    applyTo(g, { ...still(), tugs: 1 }); for (let i = 0; i < 24; i++) fly(g, calm, dt);
    assert.ok(Math.abs(g.turn) < 0.12, `a pull stops the turn (${g.turn.toFixed(2)})`);
  }
  // It gathers speed and loses it; it never jumps to another course.
  const h = make(); h.heading = 1.2; let was = { u: h.u, v: h.v }, jump = 0;
  for (let i = 0; i < 240; i++) { if (i === 60) h.heading = -1.2; applyTo(h, { ...still(), pull: true }); fly(h, calm, dt); jump = Math.max(jump, Math.hypot(h.u - was.u, h.v - was.v)); was = { u: h.u, v: h.v }; }
  assert.ok(jump < 1.5, `no jump in speed (${jump.toFixed(2)} m/s in a step)`);
}
// The line: dheel hangs loose line in the air, a pull takes it in before the kite feels all of it, and the wind draws it straight again.
{
  const make = () => Object.assign(aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), { az: 0, el: 0.7, len: 60, heading: 0 });
  const run = (f: ReturnType<typeof make>, s: number, input: object, wind = 1) => { for (let i = 0; i < s * 120; i++) { applyTo(f, { ...still(), ...input }); fly(f, { x: 0, s: wind }, 1 / 120); } return f; };
  const f = run(make(), 2, { dheel: true }), hung = f.slack, soft = f.tension;
  assert.ok(hung > 0.4 && hung < 2, `dheel leaves line hanging (${hung.toFixed(2)} m)`);
  assert.ok(run(make(), 2, { dheel: true }, 0.5).slack > hung * 1.3, 'more of it in a weak wind');
  const loose = { ...f }, taut = { ...f, slack: 0 }, len = f.len;
  applyTo(loose, { ...still(), tugs: 1 }); applyTo(taut, { ...still(), tugs: 1 });
  assert.ok(loose.vel < taut.vel * 0.85 && loose.len > taut.len && loose.slack < hung, 'a tug on a loose line moves the kite less');
  const pulled = run({ ...f }, 0.5, { pull: true }); assert.ok(pulled.slack < 0.06 && pulled.tension > soft * 1.5, 'a pull makes it tight');
  run(f, 3, {}); assert.ok(f.slack < 0.05 && Math.abs(f.len - len - hung) < 0.1, `held, no line is lost or made (${(f.len - len).toFixed(2)} m)`);
}
// A free kite spins quickly; a full turn takes about two seconds in an ordinary wind.
{
  const turnTime = (dheel: boolean) => { const f = Object.assign(aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), { len: 50, el: 0.7, heading: 0, dheel }); let t = 0; while (Math.abs(f.heading) < 2 * Math.PI && t < 20) { fly(f, { x: 0, s: 1 }, 1 / 120); t += 1 / 120; } return t; };
  const free = turnTime(false), dheel = turnTime(true);
  console.log(`a full turn: ${free.toFixed(1)}s let go, ${dheel.toFixed(1)}s on dheel`);
  assert.ok(free > 1.4 && free < 2.3 && dheel < 4);
}
// A kite is never stuck: low over the roofs it climbs back by itself in a few seconds, and a pull to the side takes it well across the sky.
for (const wind of [0.6, 1]) {
  const make = (more: object) => Object.assign(aloft(addFlyer(createWorld(TERRACES[0], 1), 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), { az: 0, el: 0.7, len: 45, heading: 0 }, more);
  const low = make({ el: 0.25 }), side = make({ heading: Math.PI / 2 }); let t = 0;
  while (low.el < 0.5 && t < 30) { fly(low, { x: 0, s: wind }, 1 / 60); t += 1 / 60; }
  for (let i = 0; i < 120; i++) { applyTo(side, { ...still(), pull: true }); fly(side, { x: 0, s: wind }, 1 / 60); }
  assert.ok(t < 9, `up again after ${t.toFixed(1)}s in wind ${wind}`); assert.ok(side.az > 0.4, `two seconds of pulling: ${side.az.toFixed(2)} round`);
}
// Crooked kites: never the first one, about a third of the later ones, always round to their own side, and still possible to steer.
{
  const w = createWorld(TERRACES[0], 5), f = addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }); let bent = 0;
  assert.equal(f.quirk, 0, 'the first kite is a good one');
  for (let i = 0; i < 300; i++) { f.lost = 1; f.down = 0.01; step(w, 1 / 30); if (f.quirk) { bent++; assert.ok(Math.abs(f.quirk) >= 0.4 && Math.abs(f.quirk) <= 1); } }
  assert.ok(bent > 70 && bent < 135, `${bent} of 300 are crooked`);
  for (const quirk of [-1, 1]) {
    const g = Object.assign(aloft(f), { quirk, heading: -quirk * 0.6, len: 60, el: 0.7, down: 0, turn: 0, sinceTug: 9 });
    for (let i = 0; i < 60; i++) fly(g, { x: 0, s: 1 }, 1 / 60); assert.equal(Math.sign(g.turn), quirk, 'it goes round to its own side');
    g.heading = 0; g.turn = 0; for (let i = 0; i < 60; i++) { applyTo(g, { ...still(), pull: true }); fly(g, { x: 0, s: 1 }, 1 / 60); }
    assert.ok(g.heading * quirk > 0.2 && g.heading * quirk < 0.9, `a pull holds it, more or less (${g.heading.toFixed(2)})`);
  }
}
// The kinna breaks only under long hard pulling, and a rest saves it.
{
  const w = createWorld(TERRACES[0], 5), f = aloft(addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }));
  const pull = (every: number, seconds: number) => { let t = 0; for (; t < seconds && f.strain < 1; t += 1 / 60) { applyTo(f, { ...still(), pull: !every, tugs: every && Math.round(t * 60) % every === 0 ? 1 : 0 }); fly(f, { x: 0, s: 1.2 }, 1 / 60); f.len = 70; } return t; };
  pull(0, 30); assert.equal(f.strain, 0, 'a steady pull never breaks it');
  const lasts = pull(7, 30); assert.ok(lasts > 4 && lasts < 15, `wild tugging breaks it after ${lasts.toFixed(1)}s`);
  f.strain = 0.8; for (let i = 0; i < 60 * 6; i++) { applyTo(f, { ...still(), dheel: true }); fly(f, { x: 0, s: 1.2 }, 1 / 60); } assert.equal(f.strain, 0, 'dheel gives it a rest');
  drainEvents(w); Object.assign(f, { strain: 0.9999, tension: 1.3, power: 1.5, vel: 20 }); step(w, 1 / 60); const e = drainEvents(w);
  assert.ok(f.down > 0 && f.lost === 1 && w.loose.length === 1 && e.length === 1 && e[0].type === 'snap', 'then the kite is gone, free for anybody to catch');
}
// A good kite sometimes goes crooked in the air: seldom, never when fresh, sooner after fights. Down on the roof it is repaired.
{
  const flown = (fights: number) => { let bent = 0; for (let seed = 1; seed <= 200; seed++) { const w = createWorld(TERRACES[0], seed), f = addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' }); f.age = fights * 25; for (let t = 0; t < 120; t += 1 / 10) { step(w, 1 / 10); if (t + fights * 25 < 40) assert.equal(f.quirk, 0, 'a fresh kite flies true'); } if (f.quirk) bent++; } return bent / 200; };
  const calm = flown(0), fought = flown(3); assert.ok(calm > 0.05 && calm < 0.3 && fought > calm && fought < 0.6, `crooked after two minutes: ${calm}, and with three cuts ${fought}`);
  console.log(`goes crooked within 2 min: ${Math.round(calm * 100)}% of flights, ${Math.round(fought * 100)}% after three cuts`);
  const w = createWorld(TERRACES[0], 5), f = aloft(addFlyer(w, 'me', { name: 'Me', kiteId: 'gulab', manjhaId: 'saada' })), ask = () => applyTo(f, { ...still(), land: true });
  ask(); assert.equal(f.rise, 0, 'a good kite stays up');
  f.quirk = 0.8; f.contact = true; ask(); assert.equal(f.rise, 0, 'nobody lands out of a pench'); f.contact = false; f.len = 120; ask();
  let t = 0; for (; f.rise < 0 && t < 20; t += 1 / 60) { applyTo(f, { ...still(), tugs: 1 }); step(w, 1 / 60); }
  assert.ok(t > 3 && t < 8 && !f.quirk && f.rise > 0 && f.lost === 0, `repaired in ${t.toFixed(1)}s, no kite lost`);
  for (t = 0; f.rise && t < 10; t += 1 / 60) step(w, 1 / 60); assert.ok(!f.rise && f.len > 40, 'and up again');
}
console.log('sim: all checks passed');

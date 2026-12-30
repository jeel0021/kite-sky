// The whole game simulation. No DOM, no three.js: the browser runs it for solo play, the server for online play.
import { BOT_NAMES, KITES, MANJHAS, kiteById, manjhaById, type Design, type Terrace } from './data';

export type Vec = { x: number; y: number; z: number };
/** `tugs` are taps since the last message, `pull` is the pull button held down, `reel` is the mouse wheel. */
export type Input = { tugs: number; pull: boolean; dheel: boolean; reel: number; seq?: number };
export type Profile = { name: string; kiteId: string; manjhaId: string; design?: Design };
export type Flyer = {
  id: string; name: string; bot: boolean; skill: number; x: number; y: number; z: number;
  kiteId: string; manjhaId: string; design: Design;
  az: number; el: number; len: number; heading: number; spin: number; vel: number;
  power: number; sinceTug: number; pull: boolean; dheel: boolean; tension: number; slide: number; health: number; down: number;
  score: number; cuts: number; loots: number; lost: number; contact: boolean; grace: number;
  /** whose line ours is hooked on, and for how long */
  foe: string; held: number;
  think: number; wait: number; target: string; budget: number; ack: number;
};
export type Loose = { id: number; x: number; y: number; z: number; t: number; design: Design; owner: string; /** who cut it */ cutter: string };
export type Ev =
  | { type: 'cut'; by: string; victim: string; byName: string; victimName: string; at: Vec }
  | { type: 'loot'; by: string; byName: string; owner: string; cutter: string; at: Vec };
/** Two lines sawing at each other, and where on the line of `a`. */
export type Contact = Vec & { a: string; b: string };
/** Sideways push, strength (1 is about 5 m/s), how fast the strength is changing, and the rough air just above the roofs. */
export type Wind = { x: number; s: number; g?: number; r?: number };
export type World = {
  terrace: Terrace; seed: number; t: number; flyers: Map<string, Flyer>; loose: Loose[];
  events: Ev[]; contacts: Contact[]; nextLoose: number; rand: () => number;
};

export const MIN_LEN = 24, MAX_LEN = 110, DOWN_TIME = 3.5;
/** Hand and eye, measured from a flyer's spot on the roof. */
export const HAND: Vec = { x: 0.22, y: 1.5, z: 1.35 }, EYE: Vec = { x: 0, y: 2.05, z: 2.3 };

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wind strength alone. Windy terraces also have lulls, when the air almost stops. */
function strength(p: number, t: number, base: number) {
  const gust = Math.max(0, Math.sin(t * 0.37 + p) * Math.sin(t * 0.13 + p * 2.1));
  const lull = Math.max(0, 2.4 * (base - 0.95)) * Math.max(0, Math.sin(t * 0.17 + p * 1.3) * Math.sin(t * 0.29 + p)) ** 2;
  return base * (0.85 + 0.15 * Math.sin(t * 0.21 + p) + gust * 0.55) * (1 - Math.min(base > 1.4 ? 0.35 : 0.7, lull));
}
/** Same seed and time give the same wind, so a challenge link replays the same sky. */
export function windAt(seed: number, t: number, base: number): Wind {
  const p = (seed % 1000) / 37, s = strength(p, t, base);
  return { x: Math.sin(t * 0.09 + p) * 0.7 + Math.sin(t * 0.23 + p * 3) * 0.3, s, g: s - strength(p, t - 0.8, base), r: base > 0.94 ? Math.sin(t * 2.1 + p) + 0.6 * Math.sin(t * 3.7 + p * 2) : 0 };
}

export function createWorld(terrace: Terrace, seed: number): World {
  return { terrace, seed, t: 0, flyers: new Map(), loose: [], events: [], contacts: [], nextLoose: 1, rand: mulberry(seed) };
}

/** Plain data copy of a world, so another server instance can take it over. */
export const saveWorld = (w: World) => ({ seed: w.seed, t: w.t, nextLoose: w.nextLoose, flyers: [...w.flyers.values()], loose: w.loose });
export function loadWorld(terrace: Terrace, s: ReturnType<typeof saveWorld>): World {
  const w = createWorld(terrace, s.seed);
  w.t = s.t; w.nextLoose = s.nextLoose; w.loose = s.loose;
  for (const f of s.flyers) w.flyers.set(f.id, f);
  return w;
}

/** Every flyer has a roof of their own. Rows further out are lower, so nobody stands in the way, and none is behind a corner pillar of ours. */
export const SPOTS: Vec[] = ([[0, 0], [8.6, 1], [-8.6, 1], [21, 0], [-21, 0], [0, 2], [31.5, 1], [-31.5, 1], [25, 2], [-25, 2]] as const)
  .map(([x, row]) => ({ x, y: 0 - 1.3 * row, z: 0 - 15 * row }));
const freeSpot = (w: World) => SPOTS.find((s) => ![...w.flyers.values()].some((f) => f.x === s.x && f.z === s.z)) ?? SPOTS[0];

function launch(w: World, f: Flyer) {
  f.az = (w.rand() - 0.5) * 0.5 - f.x * 0.009;
  f.el = 0.55 + w.rand() * 0.25;
  f.len = 45 + w.rand() * 15;
  f.heading = (w.rand() - 0.5) * 2;
  f.spin = w.rand() < 0.5 ? -1 : 1;
  f.vel = 0; f.power = 0; f.sinceTug = 9; f.health = 100; f.down = 0; f.contact = false; f.foe = ''; f.held = 0; f.grace = 2.5; f.dheel = false; f.pull = false; f.tension = 0.3; f.slide = 0;
}

export function addFlyer(w: World, id: string, p: Profile, bot = false, skill = 0.5): Flyer {
  const f: Flyer = {
    id, name: p.name, bot, skill, ...freeSpot(w),
    kiteId: p.kiteId, manjhaId: p.manjhaId, design: p.design ?? kiteById(p.kiteId).design,
    az: 0, el: 0, len: 0, heading: 0, spin: 1, vel: 0, power: 0, sinceTug: 9, pull: false, dheel: false, tension: 0.3, slide: 0, health: 100, down: 0,
    score: 0, cuts: 0, loots: 0, lost: 0, contact: false, foe: '', held: 0, grace: 0, think: 0, wait: 0, target: '', budget: 3, ack: 0,
  };
  launch(w, f);
  w.flyers.set(id, f);
  return f;
}

export function addBot(w: World, skill = w.terrace.skill): Flyer {
  const used = new Set([...w.flyers.values()].map((f) => f.name));
  const names = BOT_NAMES.filter((n) => !used.has(n));
  const kite = KITES[Math.floor(w.rand() * (4 + skill * (KITES.length - 4)))];
  let n = 1;
  while (w.flyers.has(`bot${n}`)) n++;
  return addFlyer(w, `bot${n}`, { name: names[Math.floor(w.rand() * names.length)] ?? `Padosi ${n}`, kiteId: kite.id, manjhaId: MANJHAS[Math.min(MANJHAS.length - 1, Math.floor(skill * 4))].id }, true, skill);
}

export const handPos = (f: { x: number; y: number; z: number }): Vec => ({ x: f.x + HAND.x, y: f.y + HAND.y, z: f.z + HAND.z });
export function kitePos(f: Flyer): Vec {
  const h = Math.cos(f.el) * f.len, o = handPos(f);
  return { x: o.x + h * Math.sin(f.az), y: o.y + Math.sin(f.el) * f.len, z: o.z - h * Math.cos(f.az) };
}

/** Which way a flyer looks: up at their kite, but never so far that the town is lost. */
export function gaze(p: Vec, eye: Vec) {
  const flat = Math.hypot(p.x - eye.x, p.z - eye.z);
  return { pitch: Math.min(0.72, Math.max(0.03, Math.atan2(p.y - eye.y, flat) - 0.36)), yaw: Math.atan2(p.x - eye.x, eye.z - p.z) * 0.85 };
}
/** Where a flyer sees the line leave their own hand: it moves with their view, as a raised arm does. */
function ownGrip(f: Flyer): Vec {
  const eye = { x: f.x + EYE.x, y: f.y + EYE.y, z: f.z + EYE.z }, { pitch, yaw } = gaze(kitePos(f), eye), sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), r = 0.3, u = -0.28;
  return { x: eye.x + sy * cp + r * cy - u * sy * sp, y: eye.y + sp + u * cp, z: eye.z - cy * cp + r * sy + u * cy * sp };
}

const TUG_LINE = 0.5; // metres of line one tug brings in
export function tug(f: Flyer) {
  if (f.down > 0 || f.budget < 1) return; // the budget caps how fast anyone, human or modified client, can tug
  f.budget -= 1;
  const arm = Math.min(1, f.sinceTug / 0.18); // a full pull of the arm moves more line than a nervous twitch
  f.sinceTug = 0;
  f.power = Math.min(1.5, f.power + 0.5);
  f.vel = Math.min(26, f.vel + 7.5 * kiteById(f.kiteId).speed);
  if (f.len > MIN_LEN) { f.len = Math.max(MIN_LEN, f.len - TUG_LINE); f.slide = Math.min(16, f.slide + 5 * arm); }
}

export function applyTo(f: Flyer, input: Input) {
  f.dheel = input.dheel;
  if (input.seq) f.ack = input.seq;
  f.pull = input.pull && !input.dheel;
  for (let i = 0; i < Math.min(3, input.tugs); i++) tug(f);
  if (input.reel && f.down <= 0) f.len = Math.min(MAX_LEN, Math.max(MIN_LEN, f.len + Math.sign(input.reel) * 1.2));
}
export function applyInput(w: World, id: string, input: Input) {
  const f = w.flyers.get(id);
  if (f) applyTo(f, input);
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Move one kite. The browser runs this too, to show the player's own kite without waiting for the server. */
export function fly(f: Flyer, ground: Wind, dt: number) {
  const kite = kiteById(f.kiteId);
  const wind = { x: ground.x, s: ground.s * (0.88 + (0.24 * Math.sin(f.el) * f.len) / 60) }; // more wind higher up
  f.budget = Math.min(3, f.budget + dt * 10);
  f.sinceTug += dt;
  f.power *= Math.exp(-dt * 2.2);
  f.slide *= Math.exp(-dt * 3.2);
  f.grace = Math.max(0, f.grace - dt);
  if (f.pull) { // a steady pull: slower than quick taps, but it holds the nose on its course
    f.power = Math.max(f.power, 0.42);
    // With no wind only line coming in keeps a kite up, so with none left to take in it sinks until line is let out again.
    f.vel += (9.5 * kite.speed * (f.len <= MIN_LEN && wind.s < 0.5 ? 0.35 : 1) - f.vel) * Math.min(1, dt * 4);
    if (f.len > MIN_LEN) { f.len = Math.max(MIN_LEN, f.len - 2.2 * dt); f.slide = Math.max(f.slide, 4.5); }
  }
  // A loose line lets the kite turn; a tight one bends the bow and keeps it straight.
  if (f.sinceTug > 0.3 && !f.pull) f.heading += f.spin * kite.spin * (0.5 + 0.28 * wind.s) * Math.exp(-1.2 * Math.max(0, f.tension - 0.3)) * (f.dheel ? 0.6 : 1) * dt;
  f.vel += 30 * Math.max(0, Math.min(1.2, f.tension) - 0.35 - 0.55 * f.power) * dt; // a loaded kite runs wherever its nose points, up or down
  f.vel *= Math.exp(-dt * 2.6);
  const lift = 0.62 + 0.14 * wind.s * kite.lift; // the angle this wind can hold the kite at
  let du = Math.sin(f.heading) * f.vel + wind.x * 1.8;
  let dv = Math.cos(f.heading) * f.vel + (lift - f.el) * 2.4 * wind.s * kite.lift;
  // Air, from the wind or from being pulled through it, carries the weight. Too little and the kite sinks, a heavy one first.
  const carry = Math.min(1, (wind.s + 0.05 * f.vel) / (0.5 * kite.weight)), over = clamp((f.el - 1.05) / 0.15, 0, 1);
  dv -= 4 * kite.weight * (1 - carry * carry);
  dv += (9 * (ground.g ?? 0)) / kite.weight; // a gust throws it up, a lull drops it, and a light one feels both more
  dv -= 9 * over; // straight overhead the wind only slides along the paper
  const low = Math.max(0, 1 - (Math.sin(f.el) * f.len) / 20);
  du += 0.8 * wind.s * low * (ground.r ?? 0);
  if (f.dheel) {
    if (f.len < MAX_LEN) {
      const out = Math.min(MAX_LEN - f.len, 8.5 * Math.max(0, wind.s - 0.2 * kite.weight) * dt); // no wind, nothing to take the line
      f.len += out;
      f.slide = Math.max(f.slide, 7.5 * wind.s);
    }
    du += wind.x * 1.8;
    dv -= 1.3 / kite.lift;
  }
  if (f.contact) { du *= 0.15; dv *= 0.35; } // crossed lines catch on each other
  const pullOf = (1 - 0.6 * over) * 0.2 * wind.s * wind.s * kite.size * kite.size + 0.55 * f.power + f.vel * 0.008;
  f.tension += ((f.dheel ? pullOf * 0.35 : pullOf) - f.tension) * Math.min(1, dt * 9);
  f.az = clamp(f.az + (du / (f.len * Math.max(0.3, Math.cos(f.el)))) * dt, -0.95, 0.95);
  f.el = clamp(f.el + (dv / f.len) * dt, 0.16, 1.2);
}

/** Two lines cross when they cross on screen, seen from (between) the eyes of the people who fly them. */
type Seen = { x: number; y: number; d: number };
const see = (p: Vec, eye: Vec): Seen => { const d = Math.max(0.5, eye.z - p.z); return { x: (p.x - eye.x) / d, y: (p.y - eye.y) / d, d }; };
const eyeOf = (a: Flyer, b: Flyer): Vec => {
  const e = a.bot && !b.bot ? b : b.bot && !a.bot ? a : null;
  const s = e ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: Math.max(a.z, b.z) };
  return { x: s.x + EYE.x, y: s.y + EYE.y, z: s.z + EYE.z };
};
/** How far along the real line a point is that appears at `t` on screen. */
export const depth = (t: number, a: { d: number }, b: { d: number }) => (t * a.d) / (b.d * (1 - t) + a.d * t);

/** Where two segments cross (0..1 on each) and the sine of the angle between them. */
export function cross(a0: Pt, a1: Pt, b0: Pt, b1: Pt): [number, number, number] | null {
  const rx = a1.x - a0.x, ry = a1.y - a0.y, sx = b1.x - b0.x, sy = b1.y - b0.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((b0.x - a0.x) * sy - (b0.y - a0.y) * sx) / den;
  const u = ((b0.x - a0.x) * ry - (b0.y - a0.y) * rx) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? [t, u, Math.abs(den) / (Math.hypot(rx, ry) * Math.hypot(sx, sy))] : null;
}
type Pt = { x: number; y: number };

function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/**
 * Wear on line `a` per second. Like real manjha: a running line spreads its wear over many metres, a still one is
 * sawn at one point. A tight line parts sooner than a slack one, and a clean crossing bites more than a graze.
 */
export function wear(a: { slide: number; tension: number; manjhaId: string }, b: { slide: number; tension: number; manjhaId: string }, sine: number) {
  const run = (f: { slide: number }) => 0.12 + Math.min(1.3, f.slide / 9);
  return (36 * run(b) * (0.6 + 0.5 * b.tension) * (0.45 + 0.6 * a.tension) * (0.5 + 0.5 * sine) * manjhaById(b.manjhaId).power) / ((0.42 + 0.6 * run(a)) * manjhaById(a.manjhaId).tough);
}
const lerp3 = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/** The judge of a pench is the person in it, so their line starts where they see it start. */
const lineStart = (f: Flyer, other: Flyer) => (!f.bot && other.bot ? ownGrip(f) : handPos(f));
/** Where the lines of two flyers cross, or null: how far along each, and the sine of the angle. */
function meet(a: Flyer, b: Flyer): [number, number, number] | null {
  const eye = eyeOf(a, b), ga = lineStart(a, b), gb = lineStart(b, a), sa = see(ga, eye), ea = see(kitePos(a), eye), sb = see(gb, eye), eb = see(kitePos(b), eye), hit = cross(sa, ea, sb, eb);
  if (!hit) return null;
  const ta = depth(hit[0], sa, ea), tb = depth(hit[1], sb, eb);
  // Right at somebody's fingers does not count, and neither does a kite that only just brushes past.
  const tip = a.foe === b.id && b.foe === a.id ? 1 : 0.94;
  return ta < 0.03 || tb < 0.03 || ta > tip || tb > tip ? null : [ta, tb, hit[2]];
}

function cutDown(w: World, victim: Flyer, by: Flyer, at: Vec) {
  w.loose.push({ id: w.nextLoose++, ...kitePos(victim), t: 0, design: victim.design, owner: victim.id, cutter: by.id });
  victim.down = DOWN_TIME; victim.lost++; victim.contact = false;
  by.cuts++; by.score += 100; by.health = Math.max(45, by.health); by.target = '';
  w.events.push({ type: 'cut', by: by.id, victim: victim.id, byName: by.name, victimName: victim.name, at });
}

/** Where `f` must point to cover the line of `t`, as it looks from the eye they share. */
export function aimAt(f: Flyer, t: Flyer): [number, number] {
  const eye = eyeOf(f, t), p = lerp3(lineStart(t, f), kitePos(t), 0.72), d = eye.z - p.z, o = handPos(f), reach = Math.cos(f.el) * f.len * Math.cos(f.az), far = reach + eye.z - o.z;
  const x = eye.x + ((p.x - eye.x) / d) * far - o.x, y = eye.y + ((p.y - eye.y) / d) * far - o.y;
  return [Math.atan2(x, reach), Math.atan2(y, Math.hypot(x, reach))];
}

function think(w: World, f: Flyer, dt: number) {
  f.think -= dt; f.wait -= dt;
  const others = [...w.flyers.values()].filter((o) => o !== f && o.down <= 0);
  if (f.think <= 0) {
    f.think = 2 + w.rand() * 3;
    const aggressive = w.t > 14 - f.skill * 8 && w.rand() < 0.25 + f.skill * 0.6;
    const humans = others.filter((o) => !o.bot && o.grace <= 0); // bots prefer people
    const pool = humans.length && w.rand() < 0.65 ? humans : others;
    f.target = aggressive && pool.length ? pool[Math.floor(w.rand() * pool.length)].id : '';
    if (f.target) f.think += 3;
  }
  const t = w.flyers.get(f.target);
  let az = Math.sin(w.t * 0.3 + f.x) * 0.45, el = 0.65 + Math.sin(w.t * 0.41 + f.x * 2) * 0.2;
  if (t && t.down <= 0) {
    [az, el] = aimAt(f, t);
    az += Math.sign(az - f.az) * 0.12; // aim a little past the line so the two cross
  }
  if (f.contact) {
    // Good neighbours let line run when it is short and pull hard when it is long; beginners mostly watch.
    f.dheel = f.skill > 0.35 && (f.len < 32 || Math.sin(w.t * 0.8 + f.x) > 1.1 - f.skill);
    if (!f.dheel && f.wait <= 0) { tug(f); f.wait = 0.6 - f.skill * 0.45 + w.rand() * 0.2; }
    return;
  }
  f.dheel = f.len < 38 && f.el > 0.4;
  if (f.el < 0.3) el = 0.8;
  const want = Math.atan2((az - f.az) * Math.cos(f.el), el - f.el);
  const off = Math.atan2(Math.sin(want - f.heading), Math.cos(want - f.heading));
  if (Math.abs(off) < 0.75 - f.skill * 0.35 && Math.hypot(az - f.az, el - f.el) > 0.07 && f.wait <= 0) {
    tug(f);
    f.wait = 0.5 - f.skill * 0.3 + w.rand() * 0.25;
  }
  if (f.len > 75 && f.wait <= 0) { tug(f); f.wait = 0.4; }
}

export function step(w: World, dt: number) {
  w.t += dt;
  const wind = windAt(w.seed, w.t, w.terrace.wind);
  const flyers = [...w.flyers.values()], was = new Map(flyers.map((f) => [f, { az: f.az, el: f.el }]));
  for (const f of flyers) {
    if (f.down > 0) { f.down -= dt; if (f.down <= 0) launch(w, f); continue; }
    if (f.bot) think(w, f, dt);
    fly(f, wind, dt);
  }

  w.contacts = [];
  const touching = new Set<Flyer>();
  for (let i = 0; i < flyers.length; i++) {
    for (let j = i + 1; j < flyers.length; j++) {
      const a = flyers[i], b = flyers[j];
      if (a.down > 0 || b.down > 0 || a.grace > 0 || b.grace > 0) continue;
      let hit = meet(a, b);
      if (!hit && a.contact && b.contact && a.foe === b.id && b.foe === a.id) {
        // Coated lines hook on each other: once a pench starts they stay crossed until one of them parts.
        for (const f of [a, b]) Object.assign(f, was.get(f));
        hit = meet(a, b);
      }
      if (!hit) continue;
      const by = !a.bot || b.bot ? a : b, at = lerp3(lineStart(by, by === a ? b : a), kitePos(by), by === a ? hit[0] : hit[1]);
      w.contacts.push({ a: a.id, b: b.id, ...at });
      touching.add(a); touching.add(b);
      if (a.foe !== b.id) { a.foe = b.id; a.held = 0; }
      if (b.foe !== a.id) { b.foe = a.id; b.held = 0; }
      const tired = 1 + Math.max(0, a.held - 5) * 0.2; // a long pench wears both lines thin, so it always ends
      const edge = (f: Flyer) => (f.bot ? 0.5 + f.skill * 0.5 : 1); // neighbours' lines are blunter on easy terraces
      a.health -= wear(a, b, hit[2]) * edge(b) * tired * dt;
      b.health -= wear(b, a, hit[2]) * edge(a) * tired * dt;
      if (a.health <= 0 || b.health <= 0) {
        const [loser, winner] = a.health < b.health ? [a, b] : [b, a];
        cutDown(w, loser, winner, at);
      }
    }
  }
  for (const f of flyers) {
    f.contact = touching.has(f) && f.down <= 0;
    if (f.contact) f.held += dt; else { f.foe = ''; f.held = 0; }
    if (!f.contact && f.down <= 0) f.health = Math.min(100, f.health + 3 * dt);
  }

  for (let i = w.loose.length - 1; i >= 0; i--) {
    const k = w.loose[i];
    k.t += dt;
    // It jumps up when the line parts, then sways down on the wind.
    k.x += (wind.x * 3 + Math.sin(k.t * 1.9) * 2.4) * dt;
    k.y += (3 * Math.exp(-k.t * 2) - 1.9 - Math.sin(k.t * 3.8) * 0.8) * dt;
    k.z -= wind.s * 2.2 * dt;
    const taker = k.t > 0.8 && flyers.find((f) => {
      if (f.down > 0 || f.id === k.owner) return false;
      const eye = eyeOf(f, f), at = see(k, eye);
      return segDist(at, see(f.bot ? handPos(f) : ownGrip(f), eye), see(kitePos(f), eye)) < (f.bot ? 0.012 : 0.03);
    });
    if (taker) {
      taker.loots++; taker.score += 40;
      w.events.push({ type: 'loot', by: taker.id, byName: taker.name, owner: k.owner, cutter: k.cutter, at: { x: k.x, y: k.y, z: k.z } });
    }
    if (taker || k.y < -4 || k.t > 30) w.loose.splice(i, 1);
  }
}

export function drainEvents(w: World): Ev[] {
  const e = w.events;
  w.events = [];
  return e;
}

/** What the renderer and the HUD read. The server sends exactly this to every player. */
export type KiteView = {
  id: string; name: string; bot: boolean; hx: number; hy: number; hz: number; x: number; y: number; z: number; heading: number;
  kiteId: string; manjhaId: string; design: Design; health: number; down: boolean; len: number; contact: boolean; /** seconds in the pench */ held: number;
  score: number; cuts: number; loots: number; lost: number; dheel: boolean; pull: boolean; power: number; tension: number; slide: number; el: number; az: number; vel: number; spin: number; ack: number; foe: string;
};
export type View = { t: number; wind: Wind; flag: Wind; flyers: KiteView[]; loose: { id: number; x: number; y: number; z: number; t: number; design: Design }[]; contacts: Contact[] };

const r = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;

export function view(w: World): View {
  return {
    t: r(w.t),
    wind: windAt(w.seed, w.t, w.terrace.wind),
    flag: windAt(w.seed, w.t + 1.8, w.terrace.wind), // the flag feels a gust before the kite does
    flyers: [...w.flyers.values()].map((f) => {
      const p = kitePos(f);
      return {
        id: f.id, name: f.name, bot: f.bot, hx: f.x, hy: f.y, hz: f.z, x: r(p.x), y: r(p.y), z: r(p.z), heading: r(f.heading),
        kiteId: f.kiteId, manjhaId: f.manjhaId, design: f.design, health: Math.round(f.health), down: f.down > 0,
        len: r(f.len), contact: f.contact, held: r(f.held), score: f.score, cuts: f.cuts, loots: f.loots, lost: f.lost, dheel: f.dheel, pull: f.pull, power: r(f.power), tension: r(f.tension), slide: r(f.slide), el: r3(f.el), az: r3(f.az), vel: r(f.vel), spin: f.spin, ack: f.ack, foe: f.foe,
      };
    }),
    loose: w.loose.map((k) => ({ id: k.id, x: r(k.x), y: r(k.y), z: r(k.z), t: r(k.t), design: k.design })),
    contacts: w.contacts.map((c) => ({ a: c.a, b: c.b, x: r(c.x), y: r(c.y), z: r(c.z) })),
  };
}

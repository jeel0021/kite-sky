// The whole game simulation. No DOM, no three.js: the browser runs it for solo play, the server for online play.
import { BOT_NAMES, KITES, MANJHAS, kiteById, manjhaById, type Design, type Terrace } from './data';

export type Vec = { x: number; y: number; z: number };
/** `tugs` are taps since the last message, `pull` is the pull button held down, `reel` is the mouse wheel, `land` asks to bring a crooked kite down and repair it. */
export type Input = { land?: boolean; tugs: number; pull: boolean; dheel: boolean; reel: number; seq?: number };
export type Profile = { name: string; kiteId: string; manjhaId: string; design?: Design };
export type Flyer = {
  id: string; name: string; bot: boolean; skill: number; x: number; y: number; z: number;
  kiteId: string; manjhaId: string; design: Design;
  az: number; el: number; len: number; heading: number; spin: number; vel: number;
  /** how fast the nose is turning, radians a second */ turn: number; /** how fast the kite really moves, m/s: sideways and up */ u: number; v: number;
  power: number; sinceTug: number; pull: boolean; dheel: boolean; tension: number; slide: number; /** metres of line in the air beyond the straight way to the kite: it hangs in a belly, and has to come in before a pull reaches the kite */ slack: number; health: number; down: number;
  score: number; cuts: number; loots: number; lost: number; contact: boolean; grace: number;
  /** whose line ours is hooked on, and for how long */
  foe: string; held: number;
  think: number; wait: number; target: string; budget: number; ack: number;
  /** taking off: the length of line at which the kite is up, 0 once it is. Below 0: it is coming down to be repaired, and then the seconds of work left */ rise: number;
  /** whose line, from a roof behind us, is lying across ours and will hook on in a moment */ risk: string;
  /** Computer neighbours have a character. `nerve` 0..1: careful or bold, and it moves with luck. `style` 0..1: likes to let line run, or to pull. */
  nerve: number; style: number;
  /** Not every kite is well made. 0 flies true; towards -1 or 1 its bamboo is crooked, and it goes round to that side. */ quirk: number; /** seconds this kite has flown; every kite it cuts counts for many */ age: number;
  /** 0..1: how near the kinna, the bridle that holds the kite, is to breaking */ strain: number;
  /** who cut us last */ grudge: string;
  /** seconds until the next decision in a pench, and what the hands are doing: letting line run, pulling, or nothing for a moment */ beat: number; hands: 'dheel' | 'khench' | 'still';
  /** where it idles, as steps away from home */ rx: number; ry: number;
};
export type Loose = { id: number; x: number; y: number; z: number; t: number; design: Design; owner: string; /** who cut it */ cutter: string; /** the way it drifts: on, away from the roof it was flown from */ out: number };
export type Ev =
  | { type: 'cut'; by: string; victim: string; byName: string; victimName: string; at: Vec }
  | { type: 'snap'; by: ''; victim: string; victimName: string; at: Vec }
  | { type: 'loot'; by: string; byName: string; owner: string; cutter: string; at: Vec };
/** Two lines sawing at each other, and where on the line of `a`. `over` is whose line lies on top: the one nearer to the eye when they met. It stays on top until they part. */
export type Contact = Vec & { a: string; b: string; over: string };
/** Sideways push, and strength (1 is about 5 m/s). */
export type Wind = { x: number; s: number };
export type World = {
  terrace: Terrace; seed: number; t: number; flyers: Map<string, Flyer>; loose: Loose[];
  events: Ev[]; contacts: Contact[]; /** lines that have just met, and for how long */ waiting: Map<string, number>; nextLoose: number; rand: () => number;
};

export const MIN_LEN = 24, MAX_LEN = 250, DOWN_TIME = 2.6;
/** Beyond this many metres a line is long: the kite still answers as quickly to the eye, the wind grows no stronger, and each pull winds in more. */
const LONG = 110;
const winding = (f: { len: number }) => 1 + Math.max(0, f.len - LONG) / 40;
/** How long a line from behind lies across a person's line before it hooks on. */
export const BACK_TIME = 1.4;
/** Hand and eye, measured from the middle of a flyer's roof: everybody stands near the front wall, a little to the left, with the town below. */
export const HAND: Vec = { x: -0.18, y: 1.5, z: -3.55 }, EYE: Vec = { x: -0.4, y: 2.05, z: -2.6 };

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Same seed and time give the same wind, so a challenge link replays the same sky. It only ever changes slowly. */
export function windAt(seed: number, t: number, base: number): Wind {
  const p = (seed % 1000) / 37;
  const gust = Math.max(0, Math.sin(t * 0.37 + p) * Math.sin(t * 0.13 + p * 2.1));
  return { x: Math.sin(t * 0.09 + p) * 0.7 + Math.sin(t * 0.23 + p * 3) * 0.3, s: base * (0.85 + 0.15 * Math.sin(t * 0.21 + p) + gust * 0.55) };
}

export function createWorld(terrace: Terrace, seed: number): World {
  return { terrace, seed, t: 0, flyers: new Map(), loose: [], events: [], contacts: [], waiting: new Map(), nextLoose: 1, rand: mulberry(seed) };
}

/** Plain data copy of a world, so another server instance can take it over. */
export const saveWorld = (w: World) => ({ seed: w.seed, t: w.t, nextLoose: w.nextLoose, flyers: [...w.flyers.values()], loose: w.loose });
export function loadWorld(terrace: Terrace, s: ReturnType<typeof saveWorld>): World {
  const w = createWorld(terrace, s.seed);
  w.t = s.t; w.nextLoose = s.nextLoose; w.loose = s.loose;
  for (const f of s.flyers) w.flyers.set(f.id, { ...f, slack: f.slack ?? 0, quirk: f.quirk ?? 0, strain: f.strain ?? 0, age: f.age ?? 0 });
  return w;
}

/** Every flyer has a roof of their own, on all sides of ours, filled so that even three or four rivals stand round us. The town behind us is the town in front turned round, so the roofs there are turned too. */
export const SPOTS: Vec[] = [[0, 0], [8.6, -15], [-8.6, 16], [-21, 0], [21, 0], [-8.6, -15], [8.6, 16], [0, -30], [0, 31], [31.5, -15]]
  .map(([x, z]) => ({ x, y: 0 - 1.3 * Math.floor(Math.abs(z) / 15), z }));
const freeSpot = (w: World, bot: boolean) => SPOTS.find((s, i) => !(bot && !i) && ![...w.flyers.values()].some((f) => f.x === s.x && f.z === s.z)) ?? SPOTS[0];
/** Kites fly all the way round. A direction keeps counting past a full turn; this gives the same direction as `to`, the short way from `from`. */
export const round = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Computer neighbours fly outwards from the middle of the town, so their kites are spread all round the sky. */
const homeOf = (f: { bot: boolean; x: number; z: number }) => (f.bot && (f.x || f.z) ? Math.atan2(f.x, -f.z) : 0);

/** One kite in three is a little crooked. */
const CROOKED = 0.34;
function launch(w: World, f: Flyer) {
  f.az = homeOf(f) + (w.rand() - 0.5) * 0.5;
  f.el = 0.3; f.len = 1.5; f.rise = 45 + w.rand() * 12; // it leaves from the hand and climbs
  f.heading = 0; f.risk = '';
  f.spin = w.rand() < 0.5 ? -1 : 1;
  // The first kite was chosen with care; the next ones come off the pile. Harmless neighbours, as in the lesson, always have a good one.
  f.quirk = (f.bot ? f.skill > 0 : f.lost > 0) && w.rand() < CROOKED ? f.spin * (0.4 + 0.6 * w.rand()) : 0;
  f.strain = 0; f.age = 0;
  f.vel = 0; f.turn = 0; f.u = 0; f.v = 0; f.power = 0; f.sinceTug = 9; f.health = 100; f.down = 0; f.contact = false; f.foe = ''; f.held = 0; f.grace = 2.5; f.dheel = false; f.pull = false; f.tension = 0.3; f.slide = 0; f.slack = 0;
}

export function addFlyer(w: World, id: string, p: Profile, bot = false, skill = 0.5): Flyer {
  const f: Flyer = {
    id, name: p.name, bot, skill, ...freeSpot(w, bot),
    kiteId: p.kiteId, manjhaId: p.manjhaId, design: p.design ?? kiteById(p.kiteId).design,
    az: 0, el: 0, len: 0, heading: 0, spin: 1, vel: 0, turn: 0, u: 0, v: 0, power: 0, sinceTug: 9, pull: false, dheel: false, tension: 0.3, slide: 0, slack: 0, health: 100, down: 0,
    score: 0, cuts: 0, loots: 0, lost: 0, contact: false, foe: '', held: 0, grace: 0, think: 0, wait: 0, target: '', budget: 3, ack: 0, rise: 0, risk: '', quirk: 0, strain: 0, age: 0,
    nerve: 0.5, style: 0.5, grudge: '', beat: 0, hands: 'still', rx: 0, ry: 0,
  };
  launch(w, f);
  w.flyers.set(id, f);
  return f;
}

export function addBot(w: World, skill = w.terrace.skill): Flyer {
  const used = new Set([...w.flyers.values()].map((f) => f.name));
  const names = BOT_NAMES.filter((n) => !used.has(n));
  // A sky of many colours: a kite and a manjha that few others are flying.
  const rare = <T extends { id: string }>(list: T[], key: 'kiteId' | 'manjhaId') => { const n = (x: T) => [...w.flyers.values()].filter((f) => f[key] === x.id).length, low = Math.min(...list.map(n)), some = list.filter((x) => n(x) === low); return some[Math.floor(w.rand() * some.length)]; };
  const kite = rare(KITES.slice(0, Math.round(6 + skill * (KITES.length - 6))), 'kiteId'), manjha = rare(MANJHAS.slice(0, Math.min(MANJHAS.length, 3 + Math.floor(skill * 4))), 'manjhaId');
  let n = 1;
  while (w.flyers.has(`bot${n}`)) n++;
  // No two neighbours are equally good; at skill 0 (the lesson) they all stay harmless.
  const f = addFlyer(w, `bot${n}`, { name: names[Math.floor(w.rand() * names.length)] ?? `Padosi ${n}`, kiteId: kite.id, manjhaId: manjha.id }, true, skill && clamp(skill + (w.rand() - 0.45) * 0.24, 0.05, 1));
  f.nerve = 0.25 + w.rand() * 0.6; f.style = w.rand();
  return f;
}

export const handPos = (f: { x: number; y: number; z: number }): Vec => ({ x: f.x + HAND.x, y: f.y + HAND.y, z: f.z + HAND.z });
export function kitePos(f: Flyer): Vec {
  const h = Math.cos(f.el) * f.len, o = handPos(f);
  return { x: o.x + h * Math.sin(f.az), y: o.y + Math.sin(f.el) * f.len, z: o.z - h * Math.cos(f.az) };
}

/** Which way a flyer looks: up at their kite, but never so far that the town is lost. */
export function gaze(p: Vec, eye: Vec) {
  const flat = Math.hypot(p.x - eye.x, p.z - eye.z);
  return { pitch: Math.min(0.72, Math.max(0.03, Math.atan2(p.y - eye.y, flat) - 0.36)), yaw: Math.atan2(p.x - eye.x, eye.z - p.z) };
}
/** Where a flyer sees the line leave their own hand: it moves with their view, as a raised arm does. */
function ownGrip(f: Flyer): Vec {
  const eye = { x: f.x + EYE.x, y: f.y + EYE.y, z: f.z + EYE.z }, { pitch, yaw } = gaze(kitePos(f), eye), sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), r = 0.3, u = -0.28;
  return { x: eye.x + sy * cp + r * cy - u * sy * sp, y: eye.y + sp + u * cp, z: eye.z - cy * cp + r * sy + u * cy * sp };
}

/** Up at once, for tests and lessons that start in the air. */
export const aloft = (f: Flyer) => { if (f.rise) { f.len = f.rise; f.rise = 0; f.el = 0.65; f.grace = 0; } return f; };
const TUG_LINE = 0.5; // metres of line one tug brings in
const TUG_SLACK = 0.8; // and how much loose line it can take up, which is easier
/** How fast a free kite spins. */
const SPIN = 1.9;
/** Seconds of work to straighten the bamboo and tie the kinna again, down on the roof. */
const REPAIR = 2;
/** Bring a crooked kite down to repair it. Not in the middle of a pench. */
export function land(f: Flyer) {
  if (!f.quirk || f.rise || f.down > 0 || f.contact) return;
  f.rise = -REPAIR; f.slack = 0; f.target = '';
}
/** A good kite can go crooked in the air too: seldom, at random, and sooner after a long flight and hard fights. */
const FRESH = 45, FIGHT = 25;
const bends = (w: World, f: Flyer, dt: number) => {
  f.age += dt;
  if (!f.quirk && !f.contact && f.age > FRESH && w.rand() < (Math.min(180, f.age) / 36_000) * dt) f.quirk = (w.rand() < 0.5 ? -1 : 1) * (0.4 + 0.6 * w.rand());
};
export function tug(f: Flyer) {
  if (f.rise < 0) return;
  // The budget caps how much anyone, human or modified client, can pull in a second. No press is lost to it: very quick ones each do a smaller part.
  const part = Math.min(1, f.budget);
  if (f.down > 0 || part < 0.05) return;
  f.budget -= part;
  if (f.rise) { f.len = Math.min(f.rise, f.len + 0.8 * part); f.sinceTug = 0; f.power = Math.min(1, f.power + 0.4 * part); return; } // each pull helps it up
  const arm = Math.min(1, f.sinceTug / 0.18); // a full pull of the arm moves more line than a nervous twitch
  f.sinceTug = 0;
  f.power = Math.min(1.5, f.power + 0.5 * part);
  const loose = Math.min(f.slack, TUG_SLACK * part), firm = 1 - loose / (TUG_SLACK * part); // the arm first takes in what hangs loose; only the rest of the pull reaches the kite
  f.slack -= loose;
  f.vel = Math.min(30, f.vel + 9.5 * kiteById(f.kiteId).speed * (0.5 + 0.5 * firm) * part);
  if (f.len > MIN_LEN) { f.len = Math.max(MIN_LEN, f.len - TUG_LINE * winding(f) * firm * part); f.slide = Math.min(16, f.slide + 5 * arm * part); }
}

export function applyTo(f: Flyer, input: Input) {
  f.dheel = input.dheel;
  if (input.seq) f.ack = input.seq;
  f.pull = input.pull && !input.dheel;
  if (input.land) land(f);
  for (let i = 0; i < Math.min(6, input.tugs); i++) tug(f);
  if (input.reel && f.down <= 0 && !f.rise) f.len = Math.min(MAX_LEN, Math.max(MIN_LEN, f.len + Math.sign(input.reel) * 1.2 * winding(f)));
}
export function applyInput(w: World, id: string, input: Input) {
  const f = w.flyers.get(id);
  if (f) applyTo(f, input);
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Move one kite. The browser runs this too, to show the player's own kite without waiting for the server. */
export function fly(f: Flyer, ground: Wind, dt: number) {
  const kite = kiteById(f.kiteId), far = Math.min(LONG, f.len);
  const wind = { x: ground.x, s: ground.s * (0.88 + (0.24 * Math.sin(f.el) * far) / 60) }; // more wind higher up
  f.budget = Math.min(3, f.budget + dt * 10);
  f.sinceTug += dt;
  f.power *= Math.exp(-dt * 2.2);
  f.slide *= Math.exp(-dt * 3.2);
  if (f.rise < 0) { // coming down to be repaired: the line is wound in quickly, then the hands do their work, and up it goes again
    f.grace = 1.5; f.turn = 0; f.u = 0; f.v = 0; f.slide = 0; f.slack = 0; f.strain = 0; f.tension += (0.4 - f.tension) * Math.min(1, dt * 6);
    f.heading = round(0, f.heading) * Math.exp(-dt * 4); f.el += (0.35 - f.el) * Math.min(1, dt * 1.2);
    if (f.len > 1.5) f.len = Math.max(1.5, f.len - (9 + 0.55 * f.len) * dt);
    else if ((f.rise += dt) >= 0) { f.rise = 50; f.quirk = 0; f.age = 0; }
    return;
  }
  if (f.rise) { // taking off: line runs out faster and faster while the nose stays up, swaying a little
    f.grace = 1.5;
    f.len = Math.min(f.rise, f.len + (3.5 + 0.42 * f.len) * (f.pull || f.dheel ? 1.25 : 1) * dt);
    const up = f.len / f.rise;
    f.heading = Math.sin(f.len * 0.28) * 0.45 * up;
    f.el = 0.3 + 0.36 * Math.sqrt(up); f.az += Math.sin(f.heading) * 0.12 * dt;
    f.vel = 5; f.turn = 0; f.u = 0; f.v = 2; f.tension += (0.4 - f.tension) * Math.min(1, dt * 6); f.slide = 0; f.slack = 0;
    if (f.len >= f.rise) f.rise = 0;
    return;
  }
  f.grace = Math.max(0, f.grace - dt);
  if (f.pull) { // a steady pull: slower than quick taps, but it holds the nose on its course
    f.power = Math.max(f.power, 0.42);
    // With no wind only line coming in keeps a kite up, so with none left to take in it sinks until line is let out again.
    f.vel += (15 * kite.speed * (f.len <= MIN_LEN && wind.s < 0.5 ? 0.35 : 1) - f.vel) * Math.min(1, dt * 4);
    if (f.slack > 0.05) { f.slack = Math.max(0, f.slack - 4 * dt); f.slide = Math.max(f.slide, 4.5); } // loose line first
    else if (f.len > MIN_LEN) { f.len = Math.max(MIN_LEN, f.len - 2.2 * winding(f) * dt); f.slide = Math.max(f.slide, 4.5); }
  }
  // A loose line lets the kite turn; a tight one keeps it straight.
  // Let go, the nose falls to the side it leans to, slowly at first; a pull stops the turn almost at once. Bigger kites are lazier.
  const free = f.sinceTug > 0.3 && !f.pull, lean = Math.sin(f.heading);
  if (f.quirk) f.spin = Math.sign(f.quirk); // a crooked one always goes round the same way, faster, and even a pull does not keep it quite straight
  else if (free && Math.abs(f.turn) < 0.12 && Math.abs(lean) > 0.2) f.spin = Math.sign(lean);
  const spin = free ? f.spin * SPIN * kite.spin * (0.5 + 0.28 * wind.s) * (f.dheel ? 0.55 : 1) * (1 + 0.35 * Math.abs(f.quirk)) : f.quirk * 0.6;
  f.turn += (spin - f.turn) * (1 - Math.exp((-dt * (free ? 6 : 24)) / kite.size));
  f.heading += f.turn * dt;
  f.vel *= Math.exp(-dt * 2.6);
  const lift = 0.62 + 0.14 * wind.s * kite.lift; // the angle this wind can hold the kite at
  let du = Math.sin(f.heading) * f.vel + wind.x * 1.8;
  let dv = Math.cos(f.heading) * f.vel + (lift - f.el) * (2.4 + (f.dheel ? 0 : 0.16 * far)) * wind.s * kite.lift; // held against the wind it climbs back to that angle in a few seconds, on any length of line
  // Air, from the wind or from being pulled through it, carries the weight. Too little and the kite sinks, a heavy one first.
  const carry = Math.min(1, (wind.s + 0.05 * f.vel) / (0.35 * kite.weight)), over = clamp((f.el - 1.05) / 0.15, 0, 1);
  dv -= 4 * kite.weight * (1 - carry * carry);
  dv -= 4 * over; // straight overhead the wind only slides along the paper
  if (f.dheel) {
    if (f.len < MAX_LEN) {
      const out = Math.min(MAX_LEN - f.len, 8.5 * Math.max(0, wind.s - 0.1 * kite.weight) * dt); // no wind, nothing to take the line
      f.len += out;
      f.slide = Math.max(f.slide, 7.5 * wind.s);
    }
    du += wind.x * 1.8;
    dv -= 1.3 / kite.lift;
    // Line leaves the reel faster than the kite takes it, most of all in a weak wind. The rest hangs.
    f.slack += (Math.min(5, (0.008 * far) / Math.max(0.35, wind.s)) - f.slack) * Math.min(1, dt * 2.5);
  } else if (f.slack > 0) { // held again, the kite drifts back on the wind until the line is straight
    const out = f.slack * (1 - Math.exp(-dt * (0.4 + 1.8 * wind.s)));
    f.slack = f.slack - out < 0.005 ? 0 : f.slack - out; f.len = Math.min(MAX_LEN, f.len + out);
  }
  if (f.contact) { du *= 0.3; dv *= 0.5; } // crossed lines catch on each other, but they slide
  const pullOf = (1 - 0.6 * over) * 0.2 * wind.s * wind.s * kite.size * kite.size + 0.55 * f.power + f.vel * 0.008;
  const hold = f.dheel ? 0.35 : 1 - 0.65 * Math.min(1, f.slack / (0.007 * far)); // a hanging line passes on little of the pull
  f.tension += (pullOf * hold - f.tension) * Math.min(1, dt * 9);
  // The kinna takes the whole pull. Hard pulling without a rest wears it through; a crooked kite tugs at it unevenly. Wind alone does not break it.
  f.strain = clamp(f.strain + (f.tension > 0.85 && f.power > 0.3 ? (f.tension - 0.85) * 0.4 * (1 + 0.5 * Math.abs(f.quirk)) : -0.15) * dt, 0, 1);
  // Paper is light but the air it drags along is not: the kite swings into a new course, it does not jump into it.
  const grip = 1 - Math.exp((-dt * 7) / kite.weight);
  f.u += (du - f.u) * grip; f.v += (dv - f.v) * grip;
  const across = (f.u / (far * Math.max(0.3, Math.cos(f.el)))) * dt;
  f.az += across;
  f.heading += across * Math.sin(f.el); // the sky is a dome: who flies straight on across it is seen to climb, level off and come down
  const el = f.el + (f.v / far) * dt;
  f.el = clamp(el, 0.16, 1.2);
  if (f.el !== el) f.v = 0;
}

/** Two lines cross when they are seen to cross, from (between) the eyes of the people who fly them. This works in every direction round the eye. */
const from = (p: Vec, eye: Vec): Vec => ({ x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z, size = (a: Vec) => Math.hypot(a.x, a.y, a.z) || 1e-9;
const normal = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
/** Where two lines cover each other, seen from the origin: how far along each (0..1), and the sine of the angle between them. */
export function sight(a0: Vec, a1: Vec, b0: Vec, b1: Vec): [number, number, number] | null {
  const n = normal(a0, a1), m = normal(b0, b1), p = dot(m, a0), q = dot(m, a1), u = dot(n, b0), v = dot(n, b1);
  if (p * q >= 0 || u * v >= 0) return null; // one lies wholly to one side of the other
  const t = p / (p - q), k = u / (u - v), a = lerp3(a0, a1, t), b = lerp3(b0, b1, k);
  return dot(a, b) > 0 ? [t, k, size(normal(n, m)) / (size(n) * size(m))] : null;
}
/** The place on a line (0..1) that looks nearest to a point, and the angle between them, seen from the origin. */
export function nearest(p: Vec, a: Vec, b: Vec): [number, number] {
  const off = (t: number) => { const q = lerp3(a, b, t); return Math.acos(clamp(dot(p, q) / (size(p) * size(q)), -1, 1)); };
  let at = 0.5;
  for (let i = 0, step = 0.25; i < 9; i++, step /= 2) at += off(at - step) < off(at + step) ? -step : step;
  return [at, off(at)];
}
const eyeOf = (a: Flyer, b: Flyer): Vec => {
  const e = a.bot && !b.bot ? b : b.bot && !a.bot ? a : null;
  const s = e ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: Math.max(a.z, b.z) };
  return { x: s.x + EYE.x, y: s.y + EYE.y, z: s.z + EYE.z };
};
/**
 * Wear on line `a` per second. Like real manjha: a running line spreads its wear over many metres, a still one is
 * sawn at one point. A tight line parts sooner than a slack one, and a clean crossing bites more than a graze.
 */
export function wear(a: { slide: number; tension: number; manjhaId: string }, b: { slide: number; tension: number; manjhaId: string }, sine: number) {
  const run = (f: { slide: number }) => 0.12 + Math.min(1.3, f.slide / 9);
  return (36 * run(b) * (0.6 + 0.5 * b.tension) * (0.45 + 0.6 * a.tension) * (0.5 + 0.5 * sine) * manjhaById(b.manjhaId).power) / ((0.42 + 0.6 * run(a)) * manjhaById(a.manjhaId).tough);
}
const lerp3 = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/** Lines nearer to each other than this many metres can hook on. */
export const TOUCH = 2.5;
/** The shortest way through the air between two lines. */
export function apart(a0: Vec, a1: Vec, b0: Vec, b1: Vec) {
  const u = from(a1, a0), v = from(b1, b0), w = from(a0, b0), a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w), den = a * c - b * b;
  let t = den > 1e-6 ? clamp((b * e - c * d) / den, 0, 1) : 0;
  const k = clamp((b * t + e) / c, 0, 1);
  t = clamp((b * k - d) / a, 0, 1);
  return size(from(lerp3(a0, a1, t), lerp3(b0, b1, k)));
}

/** The judge of a pench is the person in it, so their line starts where they see it start. */
const lineStart = (f: Flyer, other: Flyer) => (!f.bot && other.bot ? ownGrip(f) : handPos(f));
/** Where the lines of two flyers cross, or null: how far along each, and the sine of the angle. */
function meet(a: Flyer, b: Flyer): [number, number, number] | null {
  const eye = eyeOf(a, b), hit = sight(from(lineStart(a, b), eye), from(kitePos(a), eye), from(lineStart(b, a), eye), from(kitePos(b), eye));
  if (!hit) return null;
  const [ta, tb, sine] = hit;
  // Right at somebody's fingers does not count, and neither does a kite that only just brushes past.
  const hooked = a.foe === b.id && b.foe === a.id, tip = hooked ? 1 : 0.94;
  if (ta < 0.03 || tb < 0.03 || ta > tip || tb > tip) return null;
  // Looking crossed is not enough: one line may be high up and the other far below it. They have to be close in the air too.
  return apart(handPos(a), kitePos(a), handPos(b), kitePos(b)) < (hooked ? TOUCH * 2 : TOUCH) ? hit : null;
}

function cutDown(w: World, victim: Flyer, by: Flyer, at: Vec) {
  w.loose.push({ id: w.nextLoose++, ...kitePos(victim), t: 0, design: victim.design, owner: victim.id, cutter: by.id, out: victim.az });
  victim.down = DOWN_TIME; victim.lost++; victim.contact = false;
  victim.grudge = by.id; victim.target = ''; victim.nerve = Math.max(0.15, victim.nerve - 0.12);
  by.nerve = Math.min(1, by.nerve + 0.15); by.think = 1.2 + w.rand() * 1.6; // a moment to enjoy it
  if (by.grudge === victim.id) by.grudge = '';
  by.cuts++; by.age += FIGHT; by.score += 100; by.health = Math.max(45, by.health); by.target = '';
  w.events.push({ type: 'cut', by: by.id, victim: victim.id, byName: by.name, victimName: victim.name, at });
}

/** The kinna breaks: the kite is gone, and nobody gets points for it but whoever catches it. */
function snap(w: World, f: Flyer) {
  const at = kitePos(f);
  w.loose.push({ id: w.nextLoose++, ...at, t: 0, design: f.design, owner: f.id, cutter: '', out: f.az });
  f.down = DOWN_TIME; f.lost++; f.contact = false; f.target = '';
  w.events.push({ type: 'snap', by: '', victim: f.id, victimName: f.name, at });
}

/** Where `f` must point so that its kite is seen at `p` from `eye`. */
function pointAt(f: Flyer, p: Vec, eye: Vec): [number, number] {
  const d = from(p, eye), l = size(d), o = from(eye, handPos(f)), b = dot(o, d) / l, in2 = b * b - dot(o, o) + f.len * f.len, far = Math.max(1, -b + Math.sqrt(Math.max(0, in2)));
  const x = o.x + (d.x / l) * far, y = o.y + (d.y / l) * far, z = o.z + (d.z / l) * far;
  return [round(f.az, Math.atan2(x, -z)), Math.atan2(y, Math.hypot(x, z))];
}
/** Where `f` must point so that its line runs through the line of `t`, and how much line that takes. */
export function aimAt(f: Flyer, t: Flyer): [number, number, number] {
  const d = from(lerp3(handPos(t), kitePos(t), 0.72), handPos(f)), flat = Math.hypot(d.x, d.z);
  return [round(f.az, Math.atan2(d.x, -d.z)), Math.atan2(d.y, flat), size(d)];
}

/** Is the roof of `o` behind the back of `f`, who is looking at their own kite? */
export const behind = (f: Flyer, o: Flyer) => (o.x - f.x) * Math.sin(f.az) - (o.z - f.z) * Math.cos(f.az) < -4;

/** A computer neighbour. It sees only what a person on that roof would see, and works its line with the same pulls. */
function think(w: World, f: Flyer, dt: number) {
  f.think -= dt; f.wait -= dt;
  const home = round(f.az, homeOf(f)), pull = (rest: number) => { if (f.wait <= 0) { tug(f); f.wait = rest + w.rand() * 0.14; } };
  f.pull = false;
  if (f.rise) { f.dheel = false; pull(0.5); return; }
  if (f.quirk && w.rand() < dt * 0.03) land(f); // sooner or later they have had enough of it
  if (f.strain > 0.5 + f.nerve * 0.6) { f.dheel = true; return; } // spares the kinna, the bold ones late
  if (f.contact) {
    // In a pench a person decides, sees what comes of it, and decides again. It takes them a moment to notice that lines have met.
    const foe = w.flyers.get(f.foe), notice = 0.5 - f.skill * 0.3;
    if (f.held < notice) f.beat = 0;
    else if ((f.beat -= dt) <= 0) {
      const losing = !!foe && f.health < foe.health - 8, short = f.len < MIN_LEN + 5, long = f.len > LONG - 8;
      // Their pull is best met with running line, their still line with a pull; how surely that is seen depends on skill.
      const read = !foe ? 0 : foe.slide < 2 ? 0.35 : foe.tension > 0.75 ? -0.35 : 0;
      const khench = 0.32 + (f.style - 0.5) * 0.5 + read * f.skill + (f.hands === 'dheel' ? 0.22 : -0.12) + (losing ? 0.12 : 0);
      f.hands = w.rand() < 0.2 * (1 - f.skill) ? 'still' : f.skill <= 0.25 || long || (!short && w.rand() < khench) ? 'khench' : 'dheel';
      f.beat = (f.hands === 'still' ? 0.25 : f.hands === 'dheel' ? 1.1 : 0.7) * (0.6 + w.rand() * 0.9) * (losing ? 0.7 : 1); // hurried when it goes badly
    }
    f.dheel = f.hands === 'dheel' && f.held >= notice;
    if (f.hands === 'khench' && f.held >= notice && w.rand() < 0.35 + f.skill) pull(0.46 - f.skill * 0.34);
    return;
  }
  f.hands = 'still';
  const others = [...w.flyers.values()].filter((o) => o !== f && o.down <= 0 && o.grace <= 0 && (o.bot || !behind(o, f))); // nobody sneaks up on a person from behind
  const weak = f.health < 40 + f.skill * 25; // a worn line is wound in and rested, not risked
  if (f.think <= 0) {
    f.think = 1.6 + w.rand() * 2.6;
    f.target = '';
    if (w.rand() < 0.6) { f.rx = (w.rand() - 0.5) * 1.1; f.ry = 0.56 + w.rand() * 0.34; } // somewhere else to idle
    if (!weak && w.t > 12 - f.skill * 7 && w.rand() < 0.1 + f.skill * 0.5 + f.nerve * 0.4) {
      // The nearest kites in the sky are the likeliest, a person's a little more so; nobody is mobbed by the whole town.
      const crowd = (o: Flyer) => [...w.flyers.values()].filter((b) => b !== f && b.target === o.id).length;
      const near = others.map((o) => ({ o, d: Math.hypot(aimAt(f, o)[0] - f.az, (o.el - f.el) * 0.5) - (o.bot ? 0 : 0.55) - (o.id === f.grudge ? 0.4 : 0) - (o.health < 60 ? f.skill * 0.3 : 0) }))
        .filter(({ o, d }) => d < 1.5 && aimAt(f, o)[2] < 85 && crowd(o) < (o.bot || f.skill < 0.6 ? 1 : 2)).sort((a, b) => a.d - b.d);
      const pick = near[w.rand() < 0.7 ? 0 : Math.floor(w.rand() * near.length)];
      if (pick) { f.target = pick.o.id; f.think += 8; }
    }
  }
  const aim = w.flyers.get(f.target), t = aim && !aim.bot && behind(aim, f) ? undefined : aim, prize = w.loose.find((k) => k.owner !== f.id && k.t > 1.2 - f.skill * 0.5 && k.y > 4 && Math.abs(pointAt(f, k, eyeOf(f, f))[0] - f.az) < 0.35 + f.skill * 0.7);
  let az = home + f.rx + Math.sin(w.t * 0.23 + f.x) * 0.12, el = (f.ry || 0.7) + Math.sin(w.t * 0.31 + f.x * 2) * 0.06;
  let reach = 0; // line needed to get to the other's
  // A worn line keeps out of the way of whoever comes near.
  const near = weak && f.skill > 0.3 ? others.find((o) => Math.abs(aimAt(f, o)[0] - f.az) < 0.35) : undefined;
  if (near) az = f.az - (Math.sign(aimAt(f, near)[0] - f.az) || 1) * 0.4;
  if (prize && !weak) { // a falling kite belongs to whoever is quick: get above it and let the line come down across it
    [az, el] = pointAt(f, prize, eyeOf(f, f)); el += 0.1;
  } else if (t && t.down <= 0 && !weak) {
    [az, el, reach] = aimAt(f, t);
    az += Math.sign(az - f.az) * 0.12; // aim a little past the line so the two cross
  }
  if (f.el < 0.3) el = 0.8;
  f.dheel = f.len < Math.max(t ? 34 : 42, Math.min(LONG, reach * 1.35)) && f.el > 0.42;
  // The kite swings on for a moment, and so does its nose: reckon from where they will be, not from where they are.
  const ahead = 0.14, far = Math.min(LONG, f.len), a = az - f.az - (f.u / (far * Math.max(0.3, Math.cos(f.el)))) * ahead, e = el - f.el - (f.v / far) * ahead, nose = f.heading + f.turn * 0.05;
  const want = Math.atan2(a * Math.cos(f.el), e), off = Math.abs(Math.atan2(Math.sin(want - nose), Math.cos(want - nose))), left = Math.hypot(az - f.az, el - f.el);
  // Wait for the nose, then go: a steady pull for a long way, quick taps for the last of it.
  const short = reach > 0 && f.len < Math.min(LONG, reach * 1.08) && f.el > 0.35; // first enough line to get there
  if (short) f.dheel = true;
  else if (off < 0.8 - f.skill * 0.35 && left > 0.07) {
    f.dheel = false;
    if (left > 0.3 && f.len > 40 && f.sinceTug > 0.25) f.pull = true; else pull(0.42 - f.skill * 0.26);
  } else if (f.len > Math.max(78, reach * 1.5)) pull(0.35);
}

export function step(w: World, dt: number) {
  w.t += dt;
  const wind = windAt(w.seed, w.t, w.terrace.wind);
  const lesson = [...w.flyers.values()].some((f) => f.bot && !f.skill); // in the lesson every kite stays a good one
  const flyers = [...w.flyers.values()], was = new Map(flyers.map((f) => [f, { az: f.az, el: f.el }]));
  for (const f of flyers) {
    if (f.down > 0) { f.down -= dt; if (f.down <= 0) launch(w, f); continue; }
    if (f.bot) think(w, f, dt);
    fly(f, wind, dt);
    if (!lesson && !f.rise) bends(w, f, dt);
    if (f.strain >= 1) snap(w, f);
  }

  const before = w.contacts, waiting = w.waiting; w.contacts = []; w.waiting = new Map();
  for (const f of flyers) f.risk = '';
  const touching = new Set<Flyer>();
  for (let i = 0; i < flyers.length; i++) {
    for (let j = i + 1; j < flyers.length; j++) {
      const a = flyers[i], b = flyers[j];
      if (a.down > 0 || b.down > 0 || a.grace > 0 || b.grace > 0) continue;
      let hit = meet(a, b);
      if (!hit && a.contact && b.contact && a.foe === b.id && b.foe === a.id) {
        // Coated lines hook on each other: once a pench starts they stay crossed until one of them parts.
        for (const f of [a, b]) Object.assign(f, was.get(f), { u: 0, v: 0 });
        hit = meet(a, b);
      }
      if (!hit) continue;
      if (a.foe !== b.id || b.foe !== a.id) {
        // Lines have to lie across each other for a moment before they hook, so a line that only sweeps past is no pench. One that comes
        // from behind a person's back cannot be seen coming: they are told, and have time to move away.
        const back = [!a.bot && behind(a, b), !b.bot && behind(b, a)], key = `${a.id} ${b.id}`, held = (waiting.get(key) ?? 0) + dt;
        if (held < (back[0] || back[1] ? BACK_TIME : a.bot && b.bot ? 0 : 0.12)) {
          w.waiting.set(key, held);
          if (back[0]) a.risk = b.id;
          if (back[1]) b.risk = a.id;
          continue;
        }
      }
      const by = !a.bot || b.bot ? a : b, at = lerp3(lineStart(by, by === a ? b : a), kitePos(by), by === a ? hit[0] : hit[1]);
      const eye = eyeOf(a, b), deep = (f: Flyer, o: Flyer, t: number) => size(from(lerp3(lineStart(f, o), kitePos(f), t), eye));
      const over = before.find((c) => c.a === a.id && c.b === b.id)?.over ?? (deep(a, b, hit[0]) <= deep(b, a, hit[1]) ? a.id : b.id);
      w.contacts.push({ a: a.id, b: b.id, over, ...at });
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
    const away = wind.s * 2.2, side = wind.x * 3 + Math.sin(k.t * 1.9) * 2.4, out = k.out ?? 0;
    k.x += (side * Math.cos(out) + away * Math.sin(out)) * dt;
    k.y += (3 * Math.exp(-k.t * 2) - 1.9 - Math.sin(k.t * 3.8) * 0.8) * Math.max(1, k.y / 80) * dt; // from high up it has a long way to come
    k.z += (side * Math.sin(out) - away * Math.cos(out)) * dt;
    const taker = k.t > 0.8 && flyers.find((f) => {
      if (f.down > 0 || f.id === k.owner) return false;
      const eye = eyeOf(f, f);
      return nearest(from(k, eye), from(f.bot ? handPos(f) : ownGrip(f), eye), from(kitePos(f), eye))[1] < (f.bot ? 0.014 : 0.03);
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
  score: number; cuts: number; loots: number; lost: number; dheel: boolean; pull: boolean; power: number; tension: number; slide: number; el: number; az: number; vel: number; spin: number; ack: number; foe: string; rise: number; risk: string; turn: number; u: number; v: number; slack: number; quirk: number; strain: number; /** what the hands can still pull, and how long ago they last did: without these a browser would count quick presses twice */ budget: number; sinceTug: number;
};
export type View = { t: number; wind: Wind; flag: Wind; flyers: KiteView[]; loose: { id: number; x: number; y: number; z: number; t: number; out: number; design: Design }[]; contacts: Contact[] };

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
        len: r(f.len), contact: f.contact, held: r(f.held), score: f.score, cuts: f.cuts, loots: f.loots, lost: f.lost, dheel: f.dheel, pull: f.pull, power: r(f.power), tension: r(f.tension), slide: r(f.slide), el: r3(f.el), az: r3(f.az), vel: r(f.vel), spin: f.spin, ack: f.ack, foe: f.foe, rise: r(f.rise), risk: f.risk, turn: r(f.turn), u: r(f.u), v: r(f.v), slack: r(f.slack), quirk: r(f.quirk), strain: r3(f.strain), budget: r(f.budget), sinceTug: r(Math.min(0.4, f.sinceTug)),
      };
    }),
    loose: w.loose.map((k) => ({ id: k.id, x: r(k.x), y: r(k.y), z: r(k.z), t: r(k.t), out: r(k.out ?? 0), design: k.design })),
    contacts: w.contacts.map((c) => ({ a: c.a, b: c.b, over: c.over, x: r(c.x), y: r(c.y), z: r(c.z) })),
  };
}

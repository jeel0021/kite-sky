// The whole game simulation. No DOM, no three.js: the browser runs it for solo play, the server for online play.
import { BOT_NAMES, KITES, MANJHAS, kiteById, manjhaById, type Design, type Terrace } from './data';

export type Vec = { x: number; y: number; z: number };
export type Input = { tugs: number; dheel: boolean; reel: number };
export type Profile = { name: string; kiteId: string; manjhaId: string; design?: Design };
export type Flyer = {
  id: string; name: string; bot: boolean; skill: number; x: number;
  kiteId: string; manjhaId: string; design: Design;
  az: number; el: number; len: number; heading: number; spin: number; vel: number;
  power: number; sinceTug: number; dheel: boolean; health: number; down: number;
  score: number; cuts: number; loots: number; lost: number; contact: boolean; grace: number;
  think: number; wait: number; target: string; budget: number;
};
export type Loose = { id: number; x: number; y: number; z: number; t: number; design: Design; owner: string };
export type Ev =
  | { type: 'cut'; by: string; victim: string; byName: string; victimName: string; at: Vec }
  | { type: 'loot'; by: string; byName: string; at: Vec };
export type Wind = { x: number; s: number };
export type World = {
  terrace: Terrace; seed: number; t: number; flyers: Map<string, Flyer>; loose: Loose[];
  events: Ev[]; contacts: Vec[]; nextLoose: number; rand: () => number;
};

export const MIN_LEN = 24, MAX_LEN = 110, HAND_Y = 1.5, DOWN_TIME = 3.5;

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Same seed and time give the same wind, so a challenge link replays the same sky. */
export function windAt(seed: number, t: number, base: number): Wind {
  const p = (seed % 1000) / 37;
  const gust = Math.max(0, Math.sin(t * 0.37 + p) * Math.sin(t * 0.13 + p * 2.1));
  return { x: Math.sin(t * 0.09 + p) * 0.7 + Math.sin(t * 0.23 + p * 3) * 0.3, s: base * (0.85 + 0.15 * Math.sin(t * 0.21 + p) + gust * 0.55) };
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

/** Terrace spots spread out from the middle: 0, +1, -1, +2, -2 ... */
const SPOTS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7].map((n) => n * 4.5);
const freeSpot = (w: World) => SPOTS.find((x) => ![...w.flyers.values()].some((f) => f.x === x)) ?? 0;

function launch(w: World, f: Flyer) {
  f.az = (w.rand() - 0.5) * 0.5 - f.x * 0.004;
  f.el = 0.55 + w.rand() * 0.25;
  f.len = 45 + w.rand() * 15;
  f.heading = (w.rand() - 0.5) * 2;
  f.spin = w.rand() < 0.5 ? -1 : 1;
  f.vel = 0; f.power = 0; f.sinceTug = 9; f.health = 100; f.down = 0; f.contact = false; f.grace = 2.5; f.dheel = false;
}

export function addFlyer(w: World, id: string, p: Profile, bot = false, skill = 0.5): Flyer {
  const f: Flyer = {
    id, name: p.name, bot, skill, x: freeSpot(w),
    kiteId: p.kiteId, manjhaId: p.manjhaId, design: p.design ?? kiteById(p.kiteId).design,
    az: 0, el: 0, len: 0, heading: 0, spin: 1, vel: 0, power: 0, sinceTug: 9, dheel: false, health: 100, down: 0,
    score: 0, cuts: 0, loots: 0, lost: 0, contact: false, grace: 0, think: 0, wait: 0, target: '', budget: 3,
  };
  launch(w, f);
  w.flyers.set(id, f);
  return f;
}

export function addBot(w: World, skill = w.terrace.skill): Flyer {
  const used = new Set([...w.flyers.values()].map((f) => f.name));
  const names = BOT_NAMES.filter((n) => !used.has(n));
  const kite = KITES[Math.min(KITES.length - 1, Math.floor(skill * 6) + Math.floor(w.rand() * 3))];
  let n = 1;
  while (w.flyers.has(`bot${n}`)) n++;
  return addFlyer(w, `bot${n}`, { name: names[Math.floor(w.rand() * names.length)] ?? `Padosi ${n}`, kiteId: kite.id, manjhaId: MANJHAS[Math.min(MANJHAS.length - 1, Math.floor(skill * 4))].id }, true, skill);
}

export function kitePos(f: Flyer): Vec {
  const h = Math.cos(f.el) * f.len;
  return { x: f.x + h * Math.sin(f.az), y: HAND_Y + Math.sin(f.el) * f.len, z: -h * Math.cos(f.az) };
}

export function tug(f: Flyer) {
  if (f.down > 0 || f.budget < 1) return; // the budget caps how fast anyone, human or modified client, can tug
  f.budget -= 1;
  f.sinceTug = 0;
  f.power = Math.min(1.5, f.power + 0.5);
  f.vel = Math.min(24, f.vel + 7.5 * kiteById(f.kiteId).speed);
  f.len = Math.max(MIN_LEN, f.len - 0.45);
}

export function applyInput(w: World, id: string, input: Input) {
  const f = w.flyers.get(id);
  if (!f) return;
  f.dheel = input.dheel;
  for (let i = 0; i < Math.min(3, input.tugs); i++) tug(f);
  if (input.reel && f.down <= 0) f.len = Math.min(MAX_LEN, Math.max(MIN_LEN, f.len + Math.sign(input.reel) * 2.5));
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function fly(f: Flyer, wind: Wind, dt: number) {
  const kite = kiteById(f.kiteId);
  f.budget = Math.min(3, f.budget + dt * 10);
  f.sinceTug += dt;
  f.power *= Math.exp(-dt * 2.2);
  f.grace = Math.max(0, f.grace - dt);
  if (f.sinceTug > 0.3) f.heading += f.spin * kite.spin * (0.7 + 0.3 * wind.s) * (f.dheel ? 0.3 : 1) * dt;
  f.vel *= Math.exp(-dt * 2.6);
  let du = Math.sin(f.heading) * f.vel + wind.x * 1.8;
  let dv = Math.cos(f.heading) * f.vel + (0.7 - f.el) * 2.2 * wind.s * kite.lift;
  if (f.dheel) {
    f.len = Math.min(MAX_LEN, f.len + 9 * dt);
    du += wind.x * 1.5;
    dv -= 2.4 / kite.lift;
  }
  f.az = clamp(f.az + (du / (f.len * Math.max(0.3, Math.cos(f.el)))) * dt, -0.95, 0.95);
  f.el = clamp(f.el + (dv / f.len) * dt, 0.16, 1.25);
}

/** Crossing test in the view from behind the middle roof, so it matches what a player sees. */
const project = (p: Vec): [number, number] => [p.x / (14 - p.z), (p.y - 1.7) / (14 - p.z)];
const hand = (f: Flyer): Vec => ({ x: f.x, y: HAND_Y, z: 0 });

export function cross(a0: [number, number], a1: [number, number], b0: [number, number], b1: [number, number]): [number, number] | null {
  const rx = a1[0] - a0[0], ry = a1[1] - a0[1], sx = b1[0] - b0[0], sy = b1[1] - b0[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((b0[0] - a0[0]) * sy - (b0[1] - a0[1]) * sx) / den;
  const u = ((b0[0] - a0[0]) * ry - (b0[1] - a0[1]) * rx) / den;
  return t > 0.2 && t < 1 && u > 0.2 && u < 1 ? [t, u] : null;
}

function segDist(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/** How hard a moving line saws the other one. A still line hardly cuts. */
const saw = (f: Flyer) => 0.15 + Math.min(1, f.power) * 1.05 + (f.dheel ? 0.8 : 0);
const lerp3 = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

function cutDown(w: World, victim: Flyer, by: Flyer, at: Vec) {
  w.loose.push({ id: w.nextLoose++, ...kitePos(victim), t: 0, design: victim.design, owner: victim.id });
  victim.down = DOWN_TIME; victim.lost++; victim.contact = false;
  by.cuts++; by.score += 100; by.target = '';
  w.events.push({ type: 'cut', by: by.id, victim: victim.id, byName: by.name, victimName: victim.name, at });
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
  }
  const t = w.flyers.get(f.target);
  let az = Math.sin(w.t * 0.3 + f.x) * 0.45, el = 0.65 + Math.sin(w.t * 0.41 + f.x * 2) * 0.2;
  if (t && t.down <= 0) {
    const p = lerp3(hand(t), kitePos(t), 0.72);
    az = Math.atan2(p.x - f.x, -p.z);
    el = Math.atan2(p.y - HAND_Y, Math.hypot(p.x - f.x, p.z));
    az += Math.sign(az - f.az) * 0.12; // aim a little past the line so the two cross
  }
  if (f.contact) {
    f.dheel = f.skill > 0.45 && Math.sin(w.t * 0.8 + f.x) > 0.2;
    if (!f.dheel && f.wait <= 0) { tug(f); f.wait = 0.55 - f.skill * 0.38 + w.rand() * 0.2; }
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
  const flyers = [...w.flyers.values()];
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
      const ka = kitePos(a), kb = kitePos(b);
      const hit = cross(project(hand(a)), project(ka), project(hand(b)), project(kb));
      if (!hit) continue;
      const at = lerp3(lerp3(hand(a), ka, hit[0]), lerp3(hand(b), kb, hit[1]), 0.5);
      w.contacts.push(at);
      touching.add(a); touching.add(b);
      const ma = manjhaById(a.manjhaId), mb = manjhaById(b.manjhaId);
      const edge = (f: Flyer) => (f.bot ? 0.6 + f.skill * 0.45 : 1); // bot lines are blunter on easy terraces
      a.health -= (16 * saw(b) * mb.power * edge(b) * (0.7 + w.rand() * 0.6) / ma.tough) * dt;
      b.health -= (16 * saw(a) * ma.power * edge(a) * (0.7 + w.rand() * 0.6) / mb.tough) * dt;
      if (a.health <= 0 || b.health <= 0) {
        const [loser, winner] = a.health < b.health ? [a, b] : [b, a];
        cutDown(w, loser, winner, at);
        winner.health = Math.max(35, winner.health);
      }
    }
  }
  for (const f of flyers) {
    f.contact = touching.has(f) && f.down <= 0;
    if (!f.contact && f.down <= 0) f.health = Math.min(100, f.health + 9 * dt);
  }

  for (let i = w.loose.length - 1; i >= 0; i--) {
    const k = w.loose[i];
    k.t += dt;
    k.x += (wind.x * 3 + Math.sin(k.t * 2.3) * 2) * dt;
    k.y -= 2.6 * dt;
    k.z -= wind.s * 1.2 * dt;
    const taker = k.t > 1 && flyers.find((f) => f.down <= 0 && f.id !== k.owner && segDist(project(k), project(hand(f)), project(kitePos(f))) < 0.016);
    if (taker) {
      taker.loots++; taker.score += 40;
      w.events.push({ type: 'loot', by: taker.id, byName: taker.name, at: { x: k.x, y: k.y, z: k.z } });
    }
    if (taker || k.y < 3 || k.t > 25) w.loose.splice(i, 1);
  }
}

export function drainEvents(w: World): Ev[] {
  const e = w.events;
  w.events = [];
  return e;
}

/** What the renderer and the HUD read. The server sends exactly this to every player. */
export type KiteView = {
  id: string; name: string; bot: boolean; hx: number; x: number; y: number; z: number; heading: number;
  kiteId: string; manjhaId: string; design: Design; health: number; down: boolean; len: number; contact: boolean;
  score: number; cuts: number; loots: number; lost: number; dheel: boolean; power: number;
};
export type View = { t: number; wind: Wind; flag: Wind; flyers: KiteView[]; loose: { id: number; x: number; y: number; z: number; t: number; design: Design }[]; contacts: Vec[] };

const r = (n: number) => Math.round(n * 100) / 100;

export function view(w: World): View {
  return {
    t: r(w.t),
    wind: windAt(w.seed, w.t, w.terrace.wind),
    flag: windAt(w.seed, w.t + 1.8, w.terrace.wind), // the flag feels a gust before the kite does
    flyers: [...w.flyers.values()].map((f) => {
      const p = kitePos(f);
      return {
        id: f.id, name: f.name, bot: f.bot, hx: f.x, x: r(p.x), y: r(p.y), z: r(p.z), heading: r(f.heading),
        kiteId: f.kiteId, manjhaId: f.manjhaId, design: f.design, health: Math.round(f.health), down: f.down > 0,
        len: Math.round(f.len), contact: f.contact, score: f.score, cuts: f.cuts, loots: f.loots, lost: f.lost, dheel: f.dheel, power: r(f.power),
      };
    }),
    loose: w.loose.map((k) => ({ id: k.id, x: r(k.x), y: r(k.y), z: r(k.z), t: r(k.t), design: k.design })),
    contacts: w.contacts.map((c) => ({ x: r(c.x), y: r(c.y), z: r(c.z) })),
  };
}

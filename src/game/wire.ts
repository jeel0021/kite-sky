// What travels from the server to the browser 15 times a second, made small. A full picture goes out when the sky has somebody
// or something new in it, and every two seconds for whoever has just arrived or missed one. In between only what changed is sent,
// and numbers travel as the step from the last one.
import type { Ev, KiteView, View } from './sim';

const WHO = ['name', 'bot', 'hx', 'hy', 'hz', 'kiteId', 'manjhaId', 'design'] as const;
const LIVE = ['x', 'y', 'z', 'heading', 'len', 'tension', 'slide', 'power', 'vel', 'health', 'el', 'az', 'ack', 'spin', 'held', 'dheel', 'pull', 'contact', 'foe', 'down', 'score', 'cuts', 'loots', 'lost', 'rise', 'risk', 'turn', 'u', 'v', 'slack', 'quirk', 'strain', 'budget', 'sinceTug'] as const; // new fields go at the end: browsers with yesterday's game skip what they do not know
type Known = Pick<KiteView, (typeof WHO)[number]>;
type AllSent = Exclude<keyof KiteView, 'id' | (typeof WHO)[number] | (typeof LIVE)[number]> extends never ? true : never;
const allSent: AllSent = true; void allSent; // a new field in KiteView has to be added to one of the two lists

/** Only a kite's own player needs these at every step; nobody plays a computer neighbour, so theirs wait for the full picture. */
const OWN = new Set<string>(['el', 'az', 'ack', 'spin', 'held', 'rise', 'risk', 'turn', 'u', 'v', 'strain', 'budget', 'sinceTug']);
/** Seen only as a slight bend or shake: for computer neighbours a small change is not worth sending. */
const ROUGH: Record<string, number> = { tension: 60, power: 80, slide: 600, vel: 600, slack: 100 };

type Loose = View['loose'][number];
type Value = number | string;
export type Packet = {
  type: 'state'; /** counts the pictures: a gap means one was missed */ n: number; t: number; w: number[]; events?: Ev[]; c?: View['contacts']; l?: number[][];
  /** full: every kite */ f?: Value[][]; who?: { f: [string, ...unknown[]][]; l: Record<string, Loose['design']> };
  /** or, in the same order: which fields changed, as bits, and their steps */ d?: (Value[] | 0)[];
};
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** Numbers are whole thousandths on the way, so adding steps never drifts. */
const small = (v: unknown): Value => (typeof v === 'string' ? v : Math.round(Number(v) * 1000));

export function packer() {
  let ids = '', n = 0, last: Value[][] = [];
  return (v: View, events: Ev[], again = false): Packet => {
    const now = [...v.flyers.map((f) => f.id), ...v.loose.map((l) => l.id)].join();
    const p: Packet = { type: 'state', n: ++n, t: v.t, w: [v.wind.x, v.wind.s, v.flag.x, v.flag.s].map(r3) };
    if (events.length) p.events = events;
    if (v.contacts.length) p.c = v.contacts;
    if (v.loose.length) p.l = v.loose.map((l) => [l.id, l.x, l.y, l.z, l.t, l.out]);
    const rows = v.flyers.map((f) => LIVE.map((k) => small(f[k])));
    if (again || now !== ids) {
      ids = now; last = rows; p.f = rows;
      p.who = { f: v.flyers.map((f) => [f.id, ...WHO.map((k) => f[k])]), l: Object.fromEntries(v.loose.map((l) => [l.id, l.design])) };
      return p;
    }
    p.d = rows.map((row, i) => {
      const had = last[i], steps: Value[] = [], bot = v.flyers[i].bot;
      let bits = 0;
      row.forEach((x, j) => {
        const was = had[j], k = LIVE[j];
        if (x === was || (bot && (OWN.has(k) || (typeof x === 'number' && Math.abs(x - (was as number)) < (ROUGH[k] ?? 0))))) return;
        bits += 2 ** j; /* more than 32 fields: no bit operators */ steps.push(typeof x === 'number' ? x - (was as number) : x); had[j] = x;
      });
      return bits ? [bits, ...steps] : 0;
    });
    return p;
  };
}

const FLAGS = new Set<string>(['dheel', 'pull', 'contact', 'down']);
/** One per connection. Null until the first full picture, and after a missed one until the next. */
export function unpacker() {
  let who: (Known & { id: string })[] = [], loose = new Map<string, Loose['design']>(), rows: Value[][] = [], n = -1;
  return (p: Packet): View | null => {
    if (p.f && p.who) {
      who = p.who.f.map(([id, ...row]) => ({ id, ...Object.fromEntries(WHO.map((k, i) => [k, row[i]])) }) as unknown as Known & { id: string });
      loose = new Map(Object.entries(p.who.l)); rows = p.f;
    } else {
      if (n < 0 || p.n !== n + 1 || p.d?.length !== rows.length) { n = -1; return null; }
      p.d.forEach((step, i) => {
        if (!step) return;
        const bits = step[0] as number, row = rows[i];
        for (let j = 0, at = 1; j < LIVE.length; j++) if (Math.floor(bits / 2 ** j) % 2) { const x = step[at++]; row[j] = typeof x === 'number' ? (row[j] as number) + x : x; }
      });
    }
    n = p.n;
    return {
      t: p.t, wind: { x: p.w[0], s: p.w[1] }, flag: { x: p.w[2], s: p.w[3] }, contacts: p.c ?? [],
      flyers: who.map((f, i) => ({ ...f, ...Object.fromEntries(LIVE.map((k, j) => { const x = rows[i][j] ?? 0; return [k, typeof x === 'string' ? x : FLAGS.has(k) ? !!x : x / 1000]; })) }) as KiteView),
      loose: (p.l ?? []).filter(([id]) => loose.has(String(id))).map(([id, x, y, z, t, out]) => ({ id, x, y, z, t, out, design: loose.get(String(id))! })),
    };
  };
}

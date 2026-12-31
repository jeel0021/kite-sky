// What travels from the server to the browser 15 times a second, made small. Who somebody is (name, kite, colours, roof)
// goes along only when the sky has somebody or something new in it, and once a second for whoever has just arrived.
import type { Ev, KiteView, View } from './sim';

const WHO = ['name', 'bot', 'hx', 'hy', 'hz', 'kiteId', 'manjhaId', 'design'] as const;
const LIVE = ['id', 'x', 'y', 'z', 'heading', 'health', 'down', 'len', 'contact', 'held', 'score', 'cuts', 'loots', 'lost', 'dheel', 'pull', 'power', 'tension', 'slide', 'el', 'az', 'vel', 'spin', 'ack', 'foe'] as const;
type Known = Pick<KiteView, (typeof WHO)[number]>;
type AllSent = Exclude<keyof KiteView, (typeof WHO)[number] | (typeof LIVE)[number]> extends never ? true : never;
const allSent: AllSent = true; void allSent; // a new field in KiteView has to be added to one of the two lists

type Loose = View['loose'][number];
export type Packet = {
  type: 'state'; t: number; w: number[]; f: unknown[][]; l: number[][]; c: View['contacts']; events: Ev[];
  who?: { f: Record<string, unknown[]>; l: Record<string, Loose['design']> };
};
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** `sent` is the list of kites the receivers already know, from the packet before. */
export function pack(v: View, events: Ev[], sent: string, again: boolean): { packet: Packet; sent: string } {
  const now = [...v.flyers.map((f) => f.id), ...v.loose.map((l) => l.id)].join();
  const packet: Packet = {
    type: 'state', t: v.t, w: [v.wind.x, v.wind.s, v.flag.x, v.flag.s].map(r3), c: v.contacts, events,
    f: v.flyers.map((f) => LIVE.map((k) => f[k])), l: v.loose.map((l) => [l.id, l.x, l.y, l.z, l.t, l.out]),
  };
  if (again || now !== sent) packet.who = { f: Object.fromEntries(v.flyers.map((f) => [f.id, WHO.map((k) => f[k])])), l: Object.fromEntries(v.loose.map((l) => [l.id, l.design])) };
  return { packet, sent: now };
}

/** One per connection. A kite nobody has introduced yet is left out until the next packet that does. */
export function unpacker() {
  let flyers = new Map<string, Known>(), loose = new Map<string, Loose['design']>();
  return (p: Packet): View => {
    if (p.who) {
      flyers = new Map(Object.entries(p.who.f).map(([id, row]) => [id, Object.fromEntries(WHO.map((k, i) => [k, row[i]])) as unknown as Known]));
      loose = new Map(Object.entries(p.who.l));
    }
    return {
      t: p.t, wind: { x: p.w[0], s: p.w[1] }, flag: { x: p.w[2], s: p.w[3] }, contacts: p.c,
      flyers: p.f.filter((row) => flyers.has(row[0] as string)).map((row) => ({ ...flyers.get(row[0] as string)!, ...Object.fromEntries(LIVE.map((k, i) => [k, row[i]])) }) as KiteView),
      loose: p.l.filter(([id]) => loose.has(String(id))).map(([id, x, y, z, t, out]) => ({ id, x, y, z, t, out, design: loose.get(String(id))! })),
    };
  };
}

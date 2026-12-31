// Where the sky comes from: a simulation in this tab, or the online terrace.
import { TERRACES, type Terrace } from './data';
import { addBot, addFlyer, applyInput, applyTo, createWorld, drainEvents, fly, kitePos, step, view, type Ev, type Flyer, type Input, type KiteView, type Profile, type View, type World } from './sim';
import type { VoiceTicket } from './voice';
import { unpacker } from './wire';

/** What reaches us from other people besides kites: a soundboard button, a place in today's top three, or the answer about voice. */
export type Note = { type: 'taunt'; id: string; n: number } | { type: 'rank'; id: string; rank: number } | /** the way into the voice room, or why there is none */ ({ type: 'voice'; off?: string } & Partial<VoiceTicket>);
export type Session = {
  id: string;
  status: 'connecting' | 'live' | 'offline' | /** no place free; we keep asking */ 'full' | /** the server does not answer; we keep trying */ 'down';
  view: View | null;
  /** only for games in this tab */
  world?: World;
  send(input: Input): void;
  /** Advance and return what happened since the last call. */
  update(dt: number): (Ev | Note)[];
  /** Press a soundboard button. Only online. */
  taunt?(n: number): void;
  /** This server has voice chat. */
  canTalk?: boolean;
  /** Ask to join the voice room, or say that we left it. */
  voice?(on: boolean): void;
  close(): void;
};

const STEP = 1 / 120;
export function localSession(terrace: Terrace, profile: Profile, o: { seed: number; bots: number; skill?: number; rival?: Profile }): Session {
  const world = createWorld(terrace, o.seed);
  addFlyer(world, 'me', profile);
  if (o.rival) addFlyer(world, 'rival', o.rival, true, o.skill ?? terrace.skill);
  else for (let i = 0; i < o.bots; i++) addBot(world, o.skill ?? terrace.skill);
  let acc = 0;
  const s: Session = {
    id: 'me', status: 'live', view: view(world), world,
    send: (input) => applyInput(world, 'me', input),
    update(dt) {
      acc = Math.min(0.25, acc + dt);
      while (acc >= STEP) { step(world, STEP); acc -= STEP; } // small steps, so that a 120 Hz screen has something new to show every time
      s.view = view(world);
      return drainEvents(world);
    },
    close: () => {},
  };
  return s;
}

// Other people's kites are shown a little late, between two pictures we already have. How late follows the line: a steady one needs
// little more than the time between two pictures, a restless one more. When a picture is late all the same, kites fly on for a moment.
const LAG = 0.08, MAX_LAG = 0.3, FLY_ON = 0.25;
const RENEW = 270_000; // Vercel ends a connection after five minutes: we move to a new one before that
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Our own kite, flown ahead of the server's answer. */
class Prediction {
  private f: Flyer | null = null;
  private past: { input: Input; dt: number }[] = [];
  private seq = 0;

  send(input: Input): Input {
    const sent = { ...input, seq: ++this.seq };
    this.past.push({ input: sent, dt: 0 });
    if (this.past.length > 120) this.past.shift();
    if (this.f) applyTo(this.f, sent);
    return sent;
  }
  /** Start again from what the server knows and repeat what it has not heard yet. */
  correct(k: KiteView, wind: View['wind']) {
    const old = this.f;
    const f = { ...(old ?? { sinceTug: 9, budget: 3, grace: 0 }), ...k, x: k.hx, y: k.hy, z: k.hz, down: k.down ? 1 : 0 } as unknown as Flyer;
    while (this.past.length && this.past[0].input.seq! <= k.ack) this.past.shift();
    for (const p of this.past) { applyTo(f, p.input); if (p.dt) fly(f, wind, p.dt); }
    if (old && !k.down && Math.abs(old.az - f.az) < 0.35 && Math.abs(old.el - f.el) < 0.35) {
      f.az = mix(old.az, f.az, 0.25); f.el = mix(old.el, f.el, 0.25); f.len = mix(old.len, f.len, 0.25); f.heading = turn(old.heading, f.heading, 0.25);
    }
    this.f = f;
  }
  apply(k: KiteView, wind: View['wind'], dt: number): KiteView {
    const f = this.f;
    if (!f || k.down) return k;
    f.contact = k.contact;
    fly(f, wind, dt);
    const last = this.past.at(-1);
    if (last) last.dt += dt;
    return { ...k, ...kitePos(f), heading: f.heading, len: f.len, power: f.power, tension: f.tension, slide: f.slide, slack: f.slack, strain: f.strain, dheel: f.dheel, pull: f.pull, vel: f.vel, el: f.el, az: f.az };
  }
}

export function onlineSession(terrace: number, profile: Profile, secret: string): Session {
  const tab = Math.random().toString(36).slice(2, 10);
  let ws: WebSocket, closed = false, full = false, fails = 0, delay = 500, events: (Ev | Note)[] = [];
  let retry: ReturnType<typeof setTimeout>, renew: ReturnType<typeof setTimeout>, heard = 0, shown = false; // `shown`: this connection has brought a picture
  let shots: View[] = [], clock = 0, lag = LAG, unrest = 0, came = 0, talks = false; // `clock` is our estimate of the server's time
  const mine = new Prediction();
  const s: Session = {
    id: '', status: 'connecting', view: null,
    send(input) {
      if (ws.readyState !== WebSocket.OPEN || !s.id) return;
      ws.send(JSON.stringify({ type: 'input', ...mine.send(input) }));
    },
    taunt(n) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'taunt', n })); },
    voice(on) { talks = on; if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'voice', on })); },
    update(dt) {
      const last = shots.at(-1);
      if (last) {
        clock += dt;
        clock = Math.abs(last.t - clock) > 1 ? last.t : clock + (last.t - clock) * 0.04;
        lag += (Math.min(MAX_LAG, LAG + unrest) - lag) * Math.min(1, dt * (unrest > lag - LAG ? 4 : 0.5));
        s.view = between(clock - lag, last);
        s.view.flyers = s.view.flyers.map((f) => (f.id === s.id ? mine.apply(last.flyers.find((x) => x.id === f.id) ?? f, last.wind, dt) : f));
      }
      const e = events; events = []; return e;
    },
    close() {
      closed = true;
      clearTimeout(retry); clearTimeout(renew); clearInterval(ping);
      if (ws.readyState === WebSocket.OPEN) ws.send('{"type":"bye"}');
      ws.close();
    },
  };
  /** No newer picture yet: everything keeps going the way it went. */
  function ahead(s: number, a: View, b: View): View {
    const k = b.t > a.t ? s / (b.t - a.t) : 0;
    const on = <T extends { id: string | number; x: number; y: number; z: number }>(q: T, p?: T): T => (p ? { ...q, x: q.x + (q.x - p.x) * k, y: q.y + (q.y - p.y) * k, z: q.z + (q.z - p.z) * k } : q);
    return { ...b, flyers: b.flyers.map((q) => { const p = a.flyers.find((f) => f.id === q.id); return q.down || p?.down ? q : on(q, p); }), loose: b.loose.map((q) => on(q, a.loose.find((l) => l.id === q.id))) };
  }
  function between(t: number, last: View): View {
    if (t > last.t && shots.length > 1) return ahead(Math.min(FLY_ON, t - last.t), shots.at(-2)!, last);
    const i = shots.findIndex((v) => v.t > t), b = i < 0 ? last : shots[i], a = shots[Math.max(0, (i < 0 ? shots.length : i) - 1)];
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
    const flyers = last.flyers.map((n) => {
      const p = a.flyers.find((f) => f.id === n.id), q = b.flyers.find((f) => f.id === n.id);
      return !p || !q || p.down !== q.down ? (q ?? n) : { ...q, x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), z: mix(p.z, q.z, k), heading: turn(p.heading, q.heading, k), len: mix(p.len, q.len, k) };
    });
    const loose = last.loose.map((n) => { const p = a.loose.find((l) => l.id === n.id), q = b.loose.find((l) => l.id === n.id); return p && q ? { ...q, x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), z: mix(p.z, q.z, k), t: mix(p.t, q.t, k) } : n; });
    return { ...last, flyers, loose };
  }
  /** Open a connection. A renewal keeps the old one until the new one has shown its first picture. */
  function connect(old?: WebSocket) {
    const next = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`), unpack = unpacker();
    if (!old) { ws = next; shown = false; }
    heard = Date.now();
    next.onopen = () => next.send(JSON.stringify({ type: 'join', terrace: TERRACES[terrace].id, secret, tab, ...profile, design: { ...profile.design, photo: undefined } }));
    next.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (next === ws || m.type === 'state') heard = Date.now();
      if (m.type === 'welcome') { s.id = m.id; s.canTalk = m.voice === true; if (talks) next.send('{"type":"voice"}'); } // perhaps we are in another sky now
      if (m.type === 'voice') events.push(m);
      if ((m.type === 'taunt' || m.type === 'rank') && next === ws) events.push(m);
      if (m.type === 'full') full = true; // the server closes the line after this
      if (m.type !== 'state') return;
      const v = unpack(m);
      shown = true;
      if (!v) { if (next === ws && m.events) events.push(...m.events); return; } // the next full picture is at most two seconds away
      if (next !== ws) { if (!old) return; const was = ws; ws = next; was.onclose = null; was.onmessage = null; was.close(); }
      if (shots.length && v.t < shots.at(-1)!.t - 2) shots = [];
      const now = performance.now() / 1000, before = shots.at(-1);
      if (before && came) unrest = Math.max(Math.min(1, Math.abs(now - came - (v.t - before.t))), unrest * 0.985);
      came = now;
      shots.push(v);
      if (shots.length > 12) shots.shift();
      const me = v.flyers.find((f) => f.id === s.id);
      if (me) mine.correct(me, v.wind);
      s.status = 'live'; delay = 500; fails = 0;
      if (m.events) events.push(...m.events);
    };
    next.onclose = () => { if (next === ws) again(); };
    clearTimeout(renew);
    renew = setTimeout(() => connect(ws), RENEW);
  }
  /** The connection broke, or went silent: join again and keep the same kite and score. A dead line may never say it closed, so we do not wait for it. */
  function again() {
    if (closed) return;
    const was = ws;
    was.onclose = was.onmessage = was.onopen = null; was.close();
    s.status = full ? 'full' : ++fails > 3 ? 'down' : 'offline';
    clearTimeout(renew); clearTimeout(retry);
    retry = setTimeout(connect, full ? 8000 + Math.random() * 4000 : delay); // not all at the same moment
    if (full) full = false; else delay = Math.min(8000, delay * 2);
  }
  connect();
  const ping = setInterval(() => {
    const state = ws.readyState;
    if (state === WebSocket.CLOSING || state === WebSocket.CLOSED) return; // already on its way back
    if (Date.now() - heard > (shown ? 4000 : 12_000)) again();
    else if (state === WebSocket.OPEN) ws.send('{"type":"ping"}');
  }, 2000);
  return s;
}

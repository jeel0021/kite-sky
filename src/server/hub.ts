// Online terraces. Each server instance holds its own players' sockets. For every room, the one instance
// holding the leader lock runs the simulation and the others relay through the store.
import { createHash } from 'node:crypto';
import type { WebSocket } from 'ws';
import { TERRACES, cleanDesign, kiteById, manjhaById } from '../game/data';
import { addBot, addFlyer, applyInput, createWorld, drainEvents, loadWorld, saveWorld, step, view, type Input, type Profile, type World } from '../game/sim';
import { TAUNTS, TAUNT_PAUSE } from '../game/memes';
import { packer } from '../game/wire';
import { nameFor } from './names';
import { STALE, type Store } from './store';
import { livekit, type Voice } from './voice';

export const MAX_PLAYERS = 10;
/** Everybody online together, over all terraces. The default suits the free plans of Vercel and Redis; see the README. */
export const MAX_ONLINE = Number(process.env.MAX_ONLINE) || 50;
/** Computer neighbours in a sky with this many people. */
export const neighbours = (people: number) => Math.max(0, 7 - people);
const TICK = 30;

/** `since` tells an old socket from the one that replaced it, also when they are on different instances. */
type Member = { profile: Profile; pid: string; inst: string; seen: number; since: number; /** last use of the soundboard */ said?: number };
type Client = { id: string; member: Member; heard: number; /** in the voice room */ voice?: boolean; /** last asked for a voice ticket */ asked?: number };
type Room = {
  key: string; terrace: number; clients: Map<WebSocket, Client>; world?: World; remote: boolean;
  timer?: NodeJS.Timeout; closed: boolean; busy: boolean; pass: number; /** neighbours say nothing before this time */ hush: number;
  /** each player's key on the boards */ pids: Map<string, string>;
  /** what our players pressed since the last post, for a leader on another instance */ pressed: Map<string, Input>;
  /** remembers what everybody has been told */ pack: ReturnType<typeof packer>;
};

/** Puts points on the boards. Gives the new place when that is a better one in today's top three; alone on the board there is no top three. */
export async function climb(store: Store, pid: string, name: string, terrace: number, points: number) {
  const before = await store.place(pid, 'today', null);
  await store.addScore(pid, name, terrace, points);
  const { rank, of } = await store.place(pid, 'today', null);
  return rank < before.rank && rank <= 3 && of > 1 ? rank : 0;
}

export function createHub(store: Store, instance: string, max = MAX_ONLINE, voice: Voice = livekit) {
  const rooms = new Map<string, Promise<Room>>(), ready = new Map<string, Room>(), closing = new Map<string, Promise<void>>();

  // Instances talk through one channel. Whatever an instance has to say, for all its rooms, goes out as one message at most 15 times
  // a second: small databases allow about a hundred commands a second for everybody together.
  let mail: string[] = [];
  let bus: Promise<() => void> | undefined, clock: NodeJS.Timeout | undefined, frame = 0;
  const listen = () => (bus ??= store.subscribe('bus', (m) => {
    const [from, ...lines] = m.split('\n');
    if (from === instance) return;
    for (const line of lines) {
      const cut = line.indexOf('|'), room = ready.get(line.slice(1, cut)), text = line.slice(cut + 1);
      if (!room) continue;
      if (line[0] === '>') deliver(room, text);
      else if (room.world) for (const [id, input] of JSON.parse(text) as [string, Input][]) applyInput(room.world, id, input);
    }
  }).then((off) => { clock ??= setInterval(beat, 1000 / TICK); return off; }).catch((e) => { bus = undefined; throw e; }));
  const tell = (room: Room, message: string) => { mail.push(`>${room.key}|${message}`); };
  /** One clock for every terrace, so that their pictures are ready together and leave at once, in one message. */
  function beat() {
    frame++;
    let urgent = false;
    for (const room of ready.values()) try { urgent = tick(room) || urgent; } catch (e) { console.error(e); }
    if (urgent || frame % 2 === 0) flush(); // 15 posts a second, and at once when something happens
  }
  function flush() {
    for (const room of ready.values()) if (room.pressed.size) { if (!room.world) mail.push(`<${room.key}|${JSON.stringify([...room.pressed])}`); room.pressed.clear(); }
    if (!mail.length) return;
    const all = [instance, ...mail].join('\n');
    mail = [];
    void store.publish('bus', all).catch(console.error);
  }

  const deliver = (room: Room, message: string) => {
    for (const ws of room.clients.keys()) if (ws.readyState === 1 && ws.bufferedAmount < 256_000) ws.send(message);
  };

  /** Tell everybody on the terrace, on every instance. */
  const announce = (room: Room, what: object) => {
    const message = JSON.stringify(what);
    deliver(room, message);
    tell(room, message);
  };

  async function reward(room: Room, id: string, pid: string, name: string, points: number) {
    const rank = await climb(store, pid, name, room.terrace, points);
    if (rank) announce(room, { type: 'rank', id, rank });
  }

  /** The soundboard: only a number travels, and each player has to wait between two. */
  const said = new Map<string, number>();
  function taunt(room: Room, c: Client, n: unknown) {
    const t = Date.now();
    if (!Number.isInteger(n) || (n as number) < 0 || (n as number) >= TAUNTS) return;
    if (t - Math.max(said.get(c.member.pid) ?? 0, c.member.said ?? 0) < TAUNT_PAUSE) return;
    said.set(c.member.pid, t); c.member.said = t;
    if (said.size > 5000) said.clear();
    announce(room, { type: 'taunt', id: c.id, n });
  }

  /** A ticket for the voice room of this very terrace. Whoever lost a name after reports does not get one. */
  async function letTalk(room: Room, c: Client, ws: WebSocket) {
    const t = Date.now();
    if (!voice.ready() || t - (c.asked ?? 0) < 1500) return;
    c.asked = t;
    if (await store.quiet(c.member.pid)) { ws.send('{"type":"voice","off":"quiet"}'); return; }
    const ticket = await voice.ticket(room.key, c.id);
    if (room.clients.get(ws) !== c) return; // gone in the meantime
    c.voice = true;
    ws.send(JSON.stringify({ type: 'voice', ...ticket }));
  }
  const endTalk = (key: string, id: string) => voice.remove(key, id).catch((e) => { if (e?.status !== 404 && e?.code !== 'not_found') console.error(e); }); // most have left by themselves
  /** Reports count for people who are talking already, too. */
  async function checkTalk(room: Room) {
    for (const [ws, c] of room.clients) if (c.voice && (await store.quiet(c.member.pid))) { c.voice = false; ws.send('{"type":"voice","off":"quiet"}'); void endTalk(room.key, c.id); }
  }

  /** Make the world's flyers match the room's members, then top up with computer neighbours. */
  function sync(room: Room, members: Record<string, string>) {
    const world = room.world;
    if (!world) return;
    const live = new Map<string, Member>(), here = new Set([...room.clients.values()].map((c) => c.id));
    for (const [id, raw] of Object.entries(members)) {
      const m = JSON.parse(raw) as Member;
      if (Date.now() - m.seen < STALE || here.has(id)) live.set(id, m); // a slow database must not throw out people who are talking to us
      else void store.dropMember(room.key, id).catch(console.error);
    }
    for (const c of room.clients.values()) if (!live.has(c.id)) live.set(c.id, c.member); // whoever talks to us is here, whatever the database remembers
    room.pids = new Map([...live].map(([id, m]) => [id, m.pid]));
    room.remote = [...live.values()].some((m) => m.inst !== instance);
    for (const f of [...world.flyers.values()]) if (!f.bot && !live.has(f.id)) world.flyers.delete(f.id);
    const newcomers = [...live].filter(([id]) => !world.flyers.has(id));
    // The more people, the fewer neighbours: six for somebody alone, one less for every person who comes, none from seven people on.
    // They keep their kites and points when somebody joins, and one in the middle of a pench with a person stays until it is over.
    const want = neighbours(live.size), all = [...world.flyers.values()].filter((f) => f.bot).sort((a, b) => b.score - a.score);
    const busy = (f: (typeof all)[number]) => f.contact && !world.flyers.get(f.foe)?.bot, bots = all.slice(0, want);
    for (const f of all.slice(want)) if (busy(f) && live.size + bots.length < MAX_PLAYERS) bots.push(f); else world.flyers.delete(f.id);
    for (const [id, m] of newcomers) addFlyer(world, id, m.profile);
    for (let i = bots.length; i < want; i++) addBot(world, Math.max(0.3, world.terrace.skill * 0.8));
  }

  function tick(room: Room) {
    const world = room.world;
    if (!world) return false;
    step(world, 1 / TICK);
    const events = drainEvents(world);
    for (const e of events) {
      const f = world.flyers.get(e.by);
      if (f && !f.bot) {
        const pid = room.pids.get(e.by), points = e.type === 'cut' ? 100 : 40;
        if (pid) void Promise.all([reward(room, e.by, pid, f.name, points), store.pay(pid, points / 5)]).catch(console.error);
      }
    }
    for (const e of events) {
      // Now and then a neighbour has something to say about it, a moment later, as people do.
      const by = world.flyers.get(e.by), victim = e.type === 'cut' ? world.flyers.get(e.victim) : undefined;
      if (!by || !victim || by.bot === victim.bot || Date.now() < room.hush || Math.random() > 0.3) continue;
      const id = by.bot ? by.id : victim.id, n = by.bot ? [1, 4, 5][Math.floor(Math.random() * 3)] : 3; // a boast, or praise for a good cut
      room.hush = Date.now() + 20_000;
      setTimeout(() => { if (!room.closed && room.world?.flyers.has(id)) announce(room, { type: 'taunt', id, n }); }, 700 + Math.random() * 1100);
    }
    if (frame % 2 && !events.length) return false; // 15 pictures a second, at once when something happens
    const message = JSON.stringify(room.pack(view(world), events, frame % (TICK * 2) < 2));
    deliver(room, message);
    if (room.remote) tell(room, message);
    return room.remote && events.length > 0;
  }

  /** Once a second: keep or take the leader lock, refresh members, save a checkpoint. */
  async function housekeeping(room: Room) {
    if (room.busy || room.closed) return;
    room.busy = true;
    try {
      const keep: Record<string, string> = {}, renew = room.pass++ % 3 === 0;
      for (const [ws, c] of room.clients) {
        if (Date.now() - c.heard > STALE) { ws.terminate(); continue; }
        c.member.seen = Date.now();
        if (renew) keep[c.id] = JSON.stringify(c.member);
      }
      const { lead, members, saved } = await store.beat(room.key, instance, keep, store.shared && room.world ? JSON.stringify(saveWorld(room.world)) : null);
      if (room.closed) return;
      if (room.pass % 15 === 0) void checkTalk(room).catch(console.error);
      if (lead) {
        room.world ??= saved ? loadWorld(TERRACES[room.terrace], JSON.parse(saved)) : createWorld(TERRACES[room.terrace], Math.floor(Math.random() * 1e9));
        sync(room, members);
      } else room.world = undefined;
    } catch (e) {
      console.error(e);
    } finally {
      room.busy = false;
    }
  }

  function open(key: string, terrace: number) {
    let found = rooms.get(key);
    if (found) return found;
    found = (async () => {
      await closing.get(key); // somebody just left it: its last checkpoint comes first
      await listen();
      const room: Room = { key, terrace, clients: new Map(), remote: false, closed: false, busy: false, pass: 0, hush: 0, pack: packer(), pids: new Map(), pressed: new Map() };
      ready.set(key, room);
      room.timer = setInterval(() => void housekeeping(room), 1000);
      return room;
    })();
    rooms.set(key, found);
    found.catch(() => rooms.delete(key));
    return found;
  }

  async function shut(room: Room) {
    if (room.closed) return;
    room.closed = true;
    clearInterval(room.timer);
    rooms.delete(room.key); ready.delete(room.key);
    const done = (async () => {
      if (room.world) await store.setCheckpoint(room.key, JSON.stringify(saveWorld(room.world))).catch(console.error); // someone may be on their way back
      room.world = undefined;
      await store.release(room.key, instance).catch(console.error);
    })();
    closing.set(room.key, done);
    await done;
    if (closing.get(room.key) === done) closing.delete(room.key);
  }

  /** The number goes up when server and browser, or two servers, learn a new way to talk. */
  const skies = (terrace: number) => Array.from({ length: Math.ceil(max / MAX_PLAYERS) + 1 }, (_, n) => `v6-${terrace}-${n}`);
  /** Where this player can fly. Without the database we cannot know how full the shared terraces are, so newcomers get one of our own;
   *  whoever was already flying here goes back to their sky. */
  const choices = (terrace: number, id: string) => {
    if (!store.alone?.()) return skies(terrace);
    const theirs = [...ready.values()].filter((r) => r.terrace === terrace && r.world?.flyers.has(id)).map((r) => r.key);
    return theirs.length ? theirs : skies(terrace).map((k) => `${k}-${instance}`);
  };

  return {
    connect(ws: WebSocket) {
      let room: Room | undefined;
      let client: Client | undefined;
      let joining = false, gone = false, left = false, count = 0, windowStart = Date.now();
      ws.on('error', () => ws.terminate());
      ws.on('message', (raw) => {
        if (Date.now() - windowStart > 1000) { windowStart = Date.now(); count = 0; }
        if (++count > 60) return;
        let m: any;
        try { m = JSON.parse(String(raw)); } catch { return; }
        if (client) client.heard = Date.now();
        if (m?.type === 'bye') left = true;
        if (m?.type === 'join' && !joining) {
          joining = true;
          void (async () => {
            const terrace = Number.isInteger(m.terrace) && TERRACES[m.terrace] ? (m.terrace as number) : 0;
            // The browser keeps a secret; only its hash is stored. The tab id lets a reconnect keep its kite.
            const hash = (s: string) => createHash('sha256').update(s).digest('hex');
            const pid = hash(String(m.secret)).slice(0, 16);
            const id = hash(`${m.secret}:${m.tab}`).slice(0, 8);
            if (gone) return;
            // Few trips to the database, side by side: it may be far away, and many people come at once.
            const [wallet, name, quiet] = await Promise.all([store.shared && !store.alone?.() ? store.wallet(pid) : null, nameFor(store, pid, m.name), store.quiet(pid)]);
            const owned = (item: string) => (!wallet || wallet.items.includes(item) ? item : ''); // with a database, players can only fly what they have bought
            const kite = kiteById(owned(String(m.kiteId)));
            const profile: Profile = { name, kiteId: kite.id, manjhaId: manjhaById(owned(String(m.manjhaId))).id, design: cleanDesign(m.design, kite.design) };
            if (profile.design?.text && quiet) profile.design.text = '';
            if (gone) return;
            const member: Member = { profile, pid, inst: instance, seen: Date.now(), since: Date.now() };
            const place = await store.enter(choices(terrace, id), id, JSON.stringify(member), MAX_PLAYERS, max);
            if (!place) { ws.send('{"type":"full"}'); ws.close(1013); return; }
            if (gone) { if (left) await store.dropMember(place.room, id); return; }
            if (place.before) member.said = (JSON.parse(place.before) as Member).said; // a reconnect does not reset the pause
            let r = await open(place.room, terrace);
            while (r.closed) r = await open(place.room, terrace);
            if (gone) { if (left) await store.dropMember(place.room, id); if (!r.clients.size) await shut(r); return; }
            room = r;
            client = { id, member, heard: Date.now() };
            r.clients.set(ws, client);
            ws.send(JSON.stringify({ type: 'welcome', id, terrace, voice: voice.ready() }));
            await housekeeping(r);
          })().catch((e) => { console.error(e); ws.close(1011); });
        } else if (m?.type === 'taunt' && room && client) {
          taunt(room, client, m.n);
        } else if (m?.type === 'voice' && room && client) {
          if (m.on === false) client.voice = false; else void letTalk(room, client, ws).catch(console.error);
        } else if (m?.type === 'input' && room && client) {
          const input: Input = { tugs: Number(m.tugs) || 0, pull: m.pull === true, dheel: m.dheel === true, land: m.land === true, reel: Number(m.reel) || 0, seq: Number.isInteger(m.seq) ? m.seq : undefined };
          if (room.world) applyInput(room.world, client.id, input);
          else {
            const had = room.pressed.get(client.id); // taps and reeling add up, the rest is as it is now
            room.pressed.set(client.id, had ? { ...input, tugs: had.tugs + input.tugs, reel: had.reel + input.reel, land: had.land || input.land } : input);
          }
        }
      });
      ws.on('close', () => {
        gone = true;
        const r = room, c = client;
        if (!r || !c) return;
        r.clients.delete(ws);
        // Nobody stays to listen without being seen. A line that only broke, or was renewed, has time to come back.
        if (c.voice) setTimeout(() => void store.members(r.key).then((all) => { if (!all[c.id]) return endTalk(r.key, c.id); }).catch(console.error), left ? 500 : STALE + 1000);
        void (async () => {
          // Only a player who says goodbye loses the kite at once. A broken connection has STALE ms to come back.
          const kept = left && (await store.members(r.key))[c.id];
          if (kept && (JSON.parse(kept) as Member).since === c.member.since) await store.dropMember(r.key, c.id);
          if (!r.clients.size) await shut(r);
          else await housekeeping(r);
        })().catch(console.error);
      });
    },
    async close() {
      for (const p of [...rooms.values()]) await shut(await p);
      flush(); clearInterval(clock); (await bus)?.();
    },
  };
}

const g = globalThis as { __hub?: ReturnType<typeof createHub> };
export const hubFor = (store: Store, instance: string) => (g.__hub ??= createHub(store, instance));

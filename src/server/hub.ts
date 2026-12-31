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

export const MAX_PLAYERS = 10;
/** Everybody online together, over all terraces. The default suits the free plans of Vercel and Redis; see the README. */
export const MAX_ONLINE = Number(process.env.MAX_ONLINE) || 50;
const TICK = 30;

/** `since` tells an old socket from the one that replaced it, also when they are on different instances. */
type Member = { profile: Profile; pid: string; inst: string; seen: number; since: number; /** last use of the soundboard */ said?: number };
type Client = { id: string; member: Member; heard: number };
type Room = {
  key: string; terrace: number; clients: Map<WebSocket, Client>; world?: World; remote: boolean;
  timers: NodeJS.Timeout[]; off: (() => void)[]; closed: boolean; busy: boolean; frame: number; pass: number;
  /** remembers what everybody has been told */ pack: ReturnType<typeof packer>;
};

/** Puts points on the boards. Gives the new place when that is a better one in today's top three; alone on the board there is no top three. */
export async function climb(store: Store, pid: string, name: string, terrace: number, points: number) {
  const before = await store.place(pid, 'today', null);
  await store.addScore(pid, name, terrace, points);
  const { rank, of } = await store.place(pid, 'today', null);
  return rank < before.rank && rank <= 3 && of > 1 ? rank : 0;
}

export function createHub(store: Store, instance: string, max = MAX_ONLINE) {
  const rooms = new Map<string, Promise<Room>>();

  /** With a database, players can only fly what they have bought. */
  const owned = async (pid: string, item: string) => (!store.shared || (await store.wallet(pid)).items.includes(item) ? item : '');

  const deliver = (room: Room, message: string) => {
    for (const ws of room.clients.keys()) if (ws.readyState === 1 && ws.bufferedAmount < 256_000) ws.send(message);
  };

  /** Tell everybody on the terrace, on every instance. */
  const announce = (room: Room, what: object) => {
    const message = JSON.stringify(what);
    deliver(room, message);
    void store.publish(`out:${room.key}`, `${instance}|${message}`).catch(console.error);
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

  /** Make the world's flyers match the room's members, then top up with computer neighbours. */
  async function sync(room: Room, members: Record<string, string>) {
    const world = room.world;
    if (!world) return;
    const live = new Map<string, Member>();
    for (const [id, raw] of Object.entries(members)) {
      const m = JSON.parse(raw) as Member;
      if (Date.now() - m.seen < STALE) live.set(id, m);
      else await store.dropMember(room.key, id);
    }
    room.remote = [...live.values()].some((m) => m.inst !== instance);
    for (const f of [...world.flyers.values()]) if (!f.bot && !live.has(f.id)) world.flyers.delete(f.id);
    const newcomers = [...live].filter(([id]) => !world.flyers.has(id));
    // Neighbours fill the sky up to six kites, so nobody waits alone. The others keep their kites and points when somebody joins.
    const want = Math.max(0, 6 - live.size), bots = [...world.flyers.values()].filter((f) => f.bot).sort((a, b) => b.score - a.score);
    for (const f of bots.splice(want)) world.flyers.delete(f.id);
    for (const [id, m] of newcomers) addFlyer(world, id, m.profile);
    for (let i = bots.length; i < want; i++) addBot(world, Math.max(0.3, world.terrace.skill * 0.8));
  }

  function tick(room: Room) {
    const world = room.world;
    if (!world) return;
    step(world, 1 / TICK);
    const events = drainEvents(world);
    for (const e of events) {
      const f = world.flyers.get(e.by);
      if (f && !f.bot) {
        void store.members(room.key).then((all) => {
          const raw = all[e.by];
          const points = e.type === 'cut' ? 100 : 40;
          if (raw) { const { pid } = JSON.parse(raw) as Member; return Promise.all([reward(room, e.by, pid, f.name, points), store.pay(pid, points / 5)]); }
        }).catch(console.error);
      }
    }
    room.frame++;
    if (room.frame % 2 && !events.length) return; // 15 pictures a second, at once when something happens
    const message = JSON.stringify(room.pack(view(world), events, room.frame % (TICK * 2) < 2));
    deliver(room, message);
    if (room.remote) void store.publish(`out:${room.key}`, `${instance}|${message}`).catch(console.error);
  }

  /** Once a second: keep or take the leader lock, refresh members, save a checkpoint. */
  async function housekeeping(room: Room) {
    if (room.busy || room.closed) return;
    room.busy = true;
    try {
      const all = await store.members(room.key), mine: Record<string, string> = {}, renew = room.pass++ % 3 === 0; // few commands: the database has a limit per second
      for (const [ws, c] of room.clients) {
        if (Date.now() - c.heard > STALE) { ws.terminate(); continue; }
        c.member.seen = Date.now();
        const kept = all[c.id];
        if (!kept || (renew && (JSON.parse(kept) as Member).since <= c.member.since)) mine[c.id] = JSON.stringify(c.member);
      }
      if (Object.keys(mine).length) await store.setMembers(room.key, mine);
      if (room.closed) return;
      if (await store.lead(room.key, instance)) {
        if (!room.world) {
          const saved = await store.getCheckpoint(room.key);
          room.world = saved ? loadWorld(TERRACES[room.terrace], JSON.parse(saved)) : createWorld(TERRACES[room.terrace], Math.floor(Math.random() * 1e9));
        }
        await sync(room, { ...all, ...mine });
        if (store.shared && room.world) await store.setCheckpoint(room.key, JSON.stringify(saveWorld(room.world)));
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
      const room: Room = { key, terrace, clients: new Map(), remote: false, timers: [], off: [], closed: false, busy: false, frame: 0, pass: 0, pack: packer() };
      room.off.push(await store.subscribe(`out:${key}`, (m) => {
        const cut = m.indexOf('|');
        if (m.slice(0, cut) !== instance) deliver(room, m.slice(cut + 1));
      }));
      room.off.push(await store.subscribe(`in:${key}`, (m) => {
        const { id, input } = JSON.parse(m) as { id: string; input: Input };
        if (room.world) applyInput(room.world, id, input);
      }));
      room.timers.push(setInterval(() => tick(room), 1000 / TICK), setInterval(() => void housekeeping(room), 1000));
      return room;
    })();
    rooms.set(key, found);
    return found;
  }

  async function shut(room: Room) {
    room.closed = true;
    room.timers.forEach(clearInterval);
    if (room.world) await store.setCheckpoint(room.key, JSON.stringify(saveWorld(room.world))).catch(console.error); // someone may be on their way back
    room.off.forEach((f) => f());
    rooms.delete(room.key);
    room.world = undefined;
    await store.release(room.key, instance);
  }

  async function pickRoom(terrace: number, id: string) {
    for (let n = 0; ; n++) {
      const key = `v2-${terrace}-${n}`; // the number goes up when server and browser learn a new way to talk
      const live = Object.entries(await store.members(key)).filter(([, v]) => Date.now() - (JSON.parse(v) as Member).seen < STALE);
      if (live.length < MAX_PLAYERS || live.some(([k]) => k === id)) return key;
    }
  }

  // Joins run one at a time so two newcomers cannot both take the last place.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(fn: () => Promise<T>) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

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
          void inTurn(async () => {
            const terrace = Number.isInteger(m.terrace) && TERRACES[m.terrace] ? (m.terrace as number) : 0;
            // The browser keeps a secret; only its hash is stored. The tab id lets a reconnect keep its kite.
            const hash = (s: string) => createHash('sha256').update(s).digest('hex');
            const pid = hash(String(m.secret)).slice(0, 16);
            const id = hash(`${m.secret}:${m.tab}`).slice(0, 8);
            if (gone) return;
            if (!(await store.seat(id, max))) { ws.send('{"type":"full"}'); ws.close(1013); return; }
            const kite = kiteById(await owned(pid, String(m.kiteId)));
            const profile: Profile = { name: await nameFor(store, pid, m.name), kiteId: kite.id, manjhaId: manjhaById(await owned(pid, String(m.manjhaId))).id, design: cleanDesign(m.design, kite.design) };
            if (profile.design?.text && (await store.quiet(pid))) profile.design.text = '';
            const key = await pickRoom(terrace, id);
            const r = await open(key, terrace);
            if (gone) { if (!r.clients.size) await shut(r); return; }
            room = r;
            client = { id, member: { profile, pid, inst: instance, seen: Date.now(), since: Date.now() }, heard: Date.now() };
            const before = (await store.members(key))[id];
            if (before) client.member.said = (JSON.parse(before) as Member).said; // a reconnect does not reset the pause
            r.clients.set(ws, client);
            await store.setMembers(key, { [id]: JSON.stringify(client.member) });
            ws.send(JSON.stringify({ type: 'welcome', id, terrace }));
            await housekeeping(r);
          }).catch((e) => { console.error(e); ws.close(1011); });
        } else if (m?.type === 'taunt' && room && client) {
          taunt(room, client, m.n);
        } else if (m?.type === 'input' && room && client) {
          const input: Input = { tugs: Number(m.tugs) || 0, pull: m.pull === true, dheel: m.dheel === true, reel: Number(m.reel) || 0, seq: Number.isInteger(m.seq) ? m.seq : undefined };
          if (room.world) applyInput(room.world, client.id, input);
          else void store.publish(`in:${room.key}`, JSON.stringify({ id: client.id, input })).catch(console.error);
        }
      });
      ws.on('close', () => {
        gone = true;
        const r = room, c = client;
        if (!r || !c) return;
        r.clients.delete(ws);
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
    },
  };
}

const g = globalThis as { __hub?: ReturnType<typeof createHub> };
export const hubFor = (store: Store, instance: string) => (g.__hub ??= createHub(store, instance));

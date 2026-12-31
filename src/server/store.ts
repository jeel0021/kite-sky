// Everything server instances share: room members, the leader lock, messages, checkpoints, scores.
// With REDIS_URL set it lives in Redis. Without it, it lives in this process, which is enough for local play.
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { TERRACES } from '../game/data';

export type Range = 'today' | 'week' | 'all';
export type Score = { name: string; points: number };
export type Wallet = { coins: number; items: string[]; unlocked: number };
export const FIRST_COINS = 50, FREE_ITEMS = ['gulab', 'gulabi'];
export interface Store {
  shared: boolean;
  /** The database does not answer: this instance manages alone for now. */
  alone?(): boolean;
  members(room: string): Promise<Record<string, string>>;
  /** Also gives up the seat. */
  dropMember(room: string, id: string): Promise<void>;
  /** Take a seat in the game and a place in one of these rooms, as one step, so that two instances never give away the same place.
   *  Somebody who is still in one of them stays there, and `before` is what was written about them. Null when all `max` seats are taken. */
  enter(rooms: string[], id: string, member: string, cap: number, max: number): Promise<{ room: string; before?: string } | null>;
  /** Everything a room needs once a second, in one trip: keep these members and their seats, take or renew the leader lock,
   *  and save the leader's checkpoint. `saved` is the last checkpoint, for a leader who has none. A lock not renewed for three seconds is free. */
  beat(room: string, owner: string, keep: Record<string, string>, checkpoint: string | null): Promise<{ lead: boolean; members: Record<string, string>; saved: string | null }>;
  /** Seats taken now. */
  seated(): Promise<number>;
  release(room: string, owner: string): Promise<void>;
  publish(channel: string, message: string): Promise<void>;
  subscribe(channel: string, fn: (message: string) => void): Promise<() => void>;
  setCheckpoint(room: string, value: string): Promise<void>;
  addScore(pid: string, name: string, terrace: number, points: number): Promise<void>;
  top(range: Range, terrace: number | null): Promise<Score[]>;
  /** Place on a board, from 1, and how many people are on it. */
  place(pid: string, range: Range, terrace: number | null): Promise<{ rank: number; of: number }>;
  /** Take or keep a name; a player has one at a time. False when somebody else has it. Unused for 90 days, it is free again. */
  claim(pid: string, key: string): Promise<boolean>;
  /** Somebody finds this name offensive. When enough different players do, its owner loses it and nobody can take it again. */
  report(by: string, key: string): Promise<void>;
  /** A player who lost a name that way: their kite carries no text either. */
  quiet(pid: string): Promise<boolean>;
  /** Everything kept about this player goes: name, coins, purchases, terraces and places on the boards. */
  forget(pid: string): Promise<void>;
  wallet(pid: string): Promise<Wallet>;
  pay(pid: string, coins: number): Promise<void>;
  /** False when there are not enough coins. */
  buy(pid: string, item: string, price: number): Promise<boolean>;
  unlock(pid: string, terrace: number): Promise<void>;
  /** A run ticket: written when a solo game starts, taken once when it ends. */
  putRun(id: string, value: string): Promise<void>;
  takeRun(id: string): Promise<string | null>;
}

/** Somebody not heard of for this long is gone, and their seat is free. */
export const STALE = 8000;
const NAME_KEPT = 90 * 86400, BANNED = 365 * 86400, REPORTS = 3;
const DAY = 86_400_000, IST = 19_800_000;
/** Board keys follow India time; a week starts on Monday. */
export function boardKey(range: Range, terrace: number | null, now = Date.now()) {
  const day = Math.floor((now + IST) / DAY);
  const period = range === 'today' ? `d${day}` : range === 'week' ? `w${Math.floor((day + 3) / 7)}` : 'all';
  return `board:${period}:${terrace ?? 'any'}`;
}
const scoreKeys = (terrace: number) =>
  (['today', 'week', 'all'] as Range[]).flatMap((r) => [{ key: boardKey(r, terrace), ttl: r }, { key: boardKey(r, null), ttl: r }]);

/** Every board a player can still be on. */
const allBoards = (now = Date.now()) => [null, ...TERRACES.map((t) => t.id)].flatMap((t) =>
  [boardKey('all', t), ...[0, 1, 2].map((d) => boardKey('today', t, now - d * DAY)), ...[0, 7, 14].map((d) => boardKey('week', t, now - d * DAY))]);

export function memoryStore(): Store {
  const seats = new Map<string, number>(), count = () => { for (const [id, at] of seats) if (Date.now() - at >= STALE) seats.delete(id); return seats.size; };
  const members = new Map<string, Record<string, string>>(), locks = new Map<string, { owner: string; at: number }>();
  const subs = new Map<string, Set<(m: string) => void>>(), checkpoints = new Map<string, { v: string; at: number }>();
  const wallets = new Map<string, Wallet>(), runs = new Map<string, string>();
  const open = (pid: string) => { let w = wallets.get(pid); if (!w) wallets.set(pid, (w = { coins: FIRST_COINS, items: [...FREE_ITEMS], unlocked: 0 })); return w; };
  const boards = new Map<string, Map<string, number>>(), names = new Map<string, string>(), owners = new Map<string, string>();
  const reports = new Map<string, Set<string>>(), banned = new Set<string>(), hushed = new Set<string>();
  return {
    shared: false,
    members: async (room) => ({ ...members.get(room) }),
    dropMember: async (room, id) => { delete members.get(room)?.[id]; seats.delete(id); },
    enter: async (rooms, id, member, cap, max) => {
      if (count() >= max && !seats.has(id)) return null;
      const live = (room: string) => Object.entries(members.get(room) ?? {}).filter(([, v]) => Date.now() - JSON.parse(v).seen < STALE).map(([k]) => k);
      const room = rooms.find((x) => live(x).includes(id)) ?? rooms.find((x) => live(x).length < cap);
      if (!room) return null;
      const before = members.get(room)?.[id];
      members.set(room, { ...members.get(room), [id]: member }); seats.set(id, Date.now());
      return { room, before };
    },
    seated: async () => count(),
    beat: async (room, owner, keep, checkpoint) => {
      const all = members.get(room) ?? {};
      members.set(room, all);
      for (const [id, v] of Object.entries(keep)) if (!all[id] || JSON.parse(all[id]).since <= JSON.parse(v).since) { all[id] = v; seats.set(id, Date.now()); }
      const lock = locks.get(room), lead = !lock || lock.owner === owner || Date.now() - lock.at > 3000;
      if (lead) { locks.set(room, { owner, at: Date.now() }); if (checkpoint) checkpoints.set(room, { v: checkpoint, at: Date.now() }); }
      const c = checkpoints.get(room);
      return { lead, members: { ...all }, saved: lead && !checkpoint && c && Date.now() - c.at < 30_000 ? c.v : null };
    },
    release: async (room, owner) => { if (locks.get(room)?.owner === owner) locks.delete(room); },
    publish: async (ch, m) => { for (const fn of subs.get(ch) ?? []) fn(m); },
    subscribe: async (ch, fn) => { const s = subs.get(ch) ?? new Set(); subs.set(ch, s.add(fn)); return () => { s.delete(fn); }; },
    setCheckpoint: async (room, v) => { checkpoints.set(room, { v, at: Date.now() }); },
    addScore: async (pid, name, terrace, points) => {
      names.set(pid, name);
      for (const { key } of scoreKeys(terrace)) {
        const b = boards.get(key) ?? new Map<string, number>();
        boards.set(key, b.set(pid, (b.get(pid) ?? 0) + points));
      }
    },
    top: async (range, terrace) =>
      [...(boards.get(boardKey(range, terrace)) ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([pid, points]) => ({ name: names.get(pid)!, points })),
    place: async (pid, range, terrace) => { const b = boards.get(boardKey(range, terrace)) ?? new Map<string, number>(), mine = b.get(pid) ?? 0; return { rank: 1 + [...b.values()].filter((v) => v > mine).length, of: b.size }; },
    claim: async (pid, key) => { if (banned.has(key) || (owners.get(key) ?? pid) !== pid) return false; for (const [k, who] of owners) if (who === pid && k !== key) owners.delete(k); owners.set(key, pid); return true; },
    report: async (by, key) => {
      const who = owners.get(key), all = reports.get(key) ?? new Set();
      if (!who || who === by) return;
      reports.set(key, all.add(by));
      if (all.size < REPORTS) return;
      banned.add(key); hushed.add(who); owners.delete(key); reports.delete(key);
      if (names.has(who)) names.set(who, 'Patang');
    },
    quiet: async (pid) => hushed.has(pid),
    forget: async (pid) => { wallets.delete(pid); names.delete(pid); for (const [k, who] of owners) if (who === pid) owners.delete(k); for (const b of boards.values()) b.delete(pid); },
    wallet: async (pid) => structuredClone(open(pid)),
    pay: async (pid, coins) => { open(pid).coins += Math.round(coins); },
    buy: async (pid, item, price) => { const w = open(pid); if (w.items.includes(item)) return true; if (w.coins < price) return false; w.coins -= price; w.items.push(item); return true; },
    unlock: async (pid, terrace) => { const w = open(pid); w.unlocked = Math.max(w.unlocked, terrace); },
    putRun: async (id, v) => { runs.set(id, v); if (runs.size > 5000) runs.delete(runs.keys().next().value!); },
    takeRun: async (id) => { const v = runs.get(id) ?? null; runs.delete(id); return v; },
  };
}

function redisStore(url: string): Store {
  const redis = new Redis(url, { maxRetriesPerRequest: 1, commandTimeout: 2500, connectTimeout: 5000 }); // a player waits for these answers: better none than a late one
  const sub = new Redis(url);
  const subs = new Map<string, Set<(m: string) => void>>();
  redis.on('error', (e) => console.error('redis', e.message));
  sub.on('error', (e) => console.error('redis sub', e.message));
  sub.on('message', (ch: string, m: string) => { for (const fn of subs.get(ch) ?? []) fn(m); });
  // KEYS: seats, then the rooms. ARGV: now, stale, max, cap, id, member.
  const ENTER = `local now, stale, id = tonumber(ARGV[1]), tonumber(ARGV[2]), ARGV[5]
    redis.call('zremrangebyscore', KEYS[1], '-inf', now - stale)
    if redis.call('zcard', KEYS[1]) >= tonumber(ARGV[3]) and not redis.call('zscore', KEYS[1], id) then return false end
    local free, mine, before
    for i = 2, #KEYS do
      local all, n = redis.call('hgetall', KEYS[i]), 0
      for j = 1, #all, 2 do
        if now - cjson.decode(all[j + 1]).seen < stale then n = n + 1 if all[j] == id then mine = i before = all[j + 1] end end
      end
      if mine then break end
      if not free and n < tonumber(ARGV[4]) then free = i end
    end
    local at = mine or free
    if not at then return false end
    redis.call('hset', KEYS[at], id, ARGV[6]) redis.call('expire', KEYS[at], 60) redis.call('zadd', KEYS[1], ARGV[1], id)
    return {at - 2, before or ''}`;
  // KEYS: members, lock, checkpoint, seats. ARGV: now, owner, checkpoint, then id, since and member of everybody to keep.
  const BEAT = `for i = 4, #ARGV, 3 do
      local had = redis.call('hget', KEYS[1], ARGV[i])
      if not had or cjson.decode(had).since <= tonumber(ARGV[i + 1]) then
        redis.call('hset', KEYS[1], ARGV[i], ARGV[i + 2]) redis.call('zadd', KEYS[4], ARGV[1], ARGV[i])
      end
    end
    if #ARGV > 3 then redis.call('expire', KEYS[1], 60) end
    local who, lead, saved = redis.call('get', KEYS[2]), 0, ''
    if not who or who == ARGV[2] then
      lead = 1 redis.call('set', KEYS[2], ARGV[2], 'PX', 3000)
      if ARGV[3] ~= '' then redis.call('set', KEYS[3], ARGV[3], 'EX', 30) else saved = redis.call('get', KEYS[3]) or '' end
    end
    return {lead, saved, redis.call('hgetall', KEYS[1])}`;
  const CLAIM = `if redis.call('exists', KEYS[2]) == 1 then return 0 end local who = redis.call('get', KEYS[1])
    if who and who ~= ARGV[1] then return 0 end
    redis.call('set', KEYS[1], ARGV[1], 'EX', ARGV[2])
    local old = redis.call('get', KEYS[3]) redis.call('set', KEYS[3], ARGV[3], 'EX', ARGV[2]) return old or ''`;
  const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`;
  const BUY = `if redis.call('sismember', KEYS[2], ARGV[1]) == 1 then return 1 end
    if tonumber(redis.call('hget', KEYS[1], 'coins') or '0') + ARGV[3] < tonumber(ARGV[2]) then return 0 end
    redis.call('hincrby', KEYS[1], 'coins', -ARGV[2]) redis.call('sadd', KEYS[2], ARGV[1]) return 1`;
  const UNLOCK = `if tonumber(redis.call('hget', KEYS[1], 'unlocked') or '0') < tonumber(ARGV[1]) then redis.call('hset', KEYS[1], 'unlocked', ARGV[1]) end return 1`;
  return {
    shared: true,
    members: (room) => redis.hgetall(`m:${room}`),
    dropMember: async (room, id) => { await redis.pipeline().hdel(`m:${room}`, id).zrem('seats', id).exec(); },
    enter: async (rooms, id, member, cap, max) => {
      const got = (await redis.eval(ENTER, rooms.length + 1, 'seats', ...rooms.map((r) => `m:${r}`), Date.now(), STALE, max, cap, id, member)) as [number, string] | null;
      return got && { room: rooms[got[0]], before: got[1] || undefined };
    },
    seated: () => redis.zcount('seats', Date.now() - STALE, '+inf'),
    beat: async (room, owner, keep, checkpoint) => {
      const people = Object.entries(keep).flatMap(([id, v]) => [id, JSON.parse(v).since as number, v]);
      const [lead, saved, flat] = (await redis.eval(BEAT, 4, `m:${room}`, `lock:${room}`, `cp:${room}`, 'seats', Date.now(), owner, checkpoint ?? '', ...people)) as [number, string, string[]];
      const members: Record<string, string> = {};
      for (let i = 0; i < flat.length; i += 2) members[flat[i]] = flat[i + 1];
      return { lead: lead === 1, members, saved: saved || null };
    },
    release: async (room, owner) => { await redis.eval(RELEASE, 1, `lock:${room}`, owner); },
    publish: async (ch, m) => { await redis.publish(ch, m); },
    subscribe: async (ch, fn) => {
      let s = subs.get(ch);
      if (!s) {
        subs.set(ch, (s = new Set()));
        const mine = s, listen = (): Promise<void> => sub.subscribe(ch).then(() => {}, async () => { await new Promise((r) => setTimeout(r, 3000)); if (subs.get(ch) === mine) await listen(); });
        await Promise.race([listen(), new Promise((r) => setTimeout(r, 2500))]); // a silent database keeps nobody out; we go on trying
      }
      s.add(fn);
      return () => { s.delete(fn); if (!s.size) { subs.delete(ch); void sub.unsubscribe(ch).catch(() => {}); } };
    },
    setCheckpoint: async (room, v) => { await redis.set(`cp:${room}`, v, 'EX', 30); },
    addScore: async (pid, name, terrace, points) => {
      const tx = redis.multi().hset('board:names', pid, name);
      for (const { key, ttl } of scoreKeys(terrace)) {
        tx.zincrby(key, points, pid);
        if (ttl !== 'all') tx.expire(key, ttl === 'today' ? 2 * 86400 : 8 * 86400);
      }
      await tx.exec();
    },
    top: async (range, terrace) => {
      const flat = await redis.zrevrange(boardKey(range, terrace), 0, 19, 'WITHSCORES');
      if (!flat.length) return [];
      const pids = flat.filter((_, i) => i % 2 === 0);
      const names = await redis.hmget('board:names', ...pids);
      return pids.map((_, i) => ({ name: names[i] ?? '?', points: Number(flat[i * 2 + 1]) }));
    },
    place: async (pid, range, terrace) => { const key = boardKey(range, terrace), [rank, of] = await Promise.all([redis.zrevrank(key, pid), redis.zcard(key)]); return { rank: (rank ?? of) + 1, of }; },
    claim: async (pid, key) => {
      const old = await redis.eval(CLAIM, 3, `name:${key}`, `ban:${key}`, `named:${pid}`, pid, NAME_KEPT, key);
      if (old === 0) return false;
      if (old && old !== key) await redis.eval(RELEASE, 1, `name:${old}`, pid);
      return true;
    },
    report: async (by, key) => {
      const who = await redis.get(`name:${key}`), box = `rep:${key}`;
      if (!who || who === by) return;
      await redis.pipeline().sadd(box, by).expire(box, NAME_KEPT).exec();
      if ((await redis.scard(box)) < REPORTS) return;
      const tx = redis.multi().set(`ban:${key}`, 1, 'EX', BANNED).set(`quiet:${who}`, 1, 'EX', BANNED).del(`name:${key}`, `named:${who}`, box);
      if (await redis.hexists('board:names', who)) tx.hset('board:names', who, 'Patang');
      await tx.exec();
    },
    quiet: async (pid) => (await redis.exists(`quiet:${pid}`)) === 1,
    forget: async (pid) => {
      const key = await redis.get(`named:${pid}`);
      if (key) await redis.eval(RELEASE, 1, `name:${key}`, pid);
      const tx = redis.multi().del(`w:${pid}`, `wi:${pid}`, `named:${pid}`).hdel('board:names', pid);
      for (const b of allBoards()) tx.zrem(b, pid);
      const done = await tx.exec();
      if (!done || done.some(([e]) => e)) throw new Error('not everything could be deleted');
    },
    wallet: async (pid) => {
      const [h, items] = await Promise.all([redis.hgetall(`w:${pid}`), redis.smembers(`wi:${pid}`)]);
      return { coins: FIRST_COINS + Number(h.coins ?? 0), items: [...FREE_ITEMS, ...items], unlocked: Number(h.unlocked ?? 0) };
    },
    pay: async (pid, coins) => { await redis.hincrby(`w:${pid}`, 'coins', Math.round(coins)); },
    buy: async (pid, item, price) => FREE_ITEMS.includes(item) || (await redis.eval(BUY, 2, `w:${pid}`, `wi:${pid}`, item, price, FIRST_COINS)) === 1,
    unlock: async (pid, terrace) => { await redis.eval(UNLOCK, 1, `w:${pid}`, terrace); },
    putRun: async (id, v) => { await redis.set(`run:${id}`, v, 'EX', 1800); },
    takeRun: (id) => redis.getdel(`run:${id}`),
  };
}

/** What a terrace needs to keep flying. The rest (coins, boards, reports) waits for the database: a wrong answer there would be worse than none. */
const LIVE = ['members', 'dropMember', 'enter', 'beat', 'seated', 'release', 'publish', 'setCheckpoint', 'claim', 'quiet'] as const;
const PATIENCE = 2500, PAUSE = 5000;
/**
 * A database can stop answering: a network fault, or a plan whose commands are used up. Then every join failed and every terrace
 * that another instance was flying stood still. With this, after a few seconds of nothing but errors the instance flies its
 * terraces alone from memory, and looks every few seconds whether the database is back.
 */
export function guarded(db: Store, fresh: () => Store): Store {
  let spare = fresh();
  let failing = 0, until = 0, probing = false; // since when only errors came; when to try again
  const alone = () => until > 0;
  const good = () => { if (alone()) { console.warn('Kite Sky: the database answers again.'); spare = fresh(); /* nothing about players stays behind in memory */ } failing = until = 0; };
  const bad = (e: unknown) => {
    failing ||= Date.now();
    if (Date.now() - failing < PATIENCE) return;
    if (!alone()) console.error('Kite Sky: the database does not answer, terraces fly from memory.', (e as Error)?.message);
    until = Date.now() + PAUSE;
  };
  const wrapped = Object.fromEntries(LIVE.map((k) => [k, async (...a: unknown[]) => {
    const call = (s: Store) => (s[k] as (...x: unknown[]) => Promise<unknown>)(...a), down = alone();
    if (down && (Date.now() < until || probing)) return call(spare);
    probing = down; // one call finds out for everybody
    try { const answer = await call(db); good(); return answer; } catch (e) { bad(e); if (alone()) return call(spare); throw e; } finally { if (down) probing = false; }
  }])) as unknown as Store;
  return { ...db, ...wrapped, alone };
}

/** Vercel names these after the store and its prefix (KV_URL, STORAGE_REDIS_URL ...), so go by what they hold. */
export function redisAddress(env: Record<string, string | undefined>) {
  const direct = env.REDIS_URL || env.KV_URL || Object.keys(env).sort().map((k) => env[k]).find((v) => /^rediss?:\/\//.test(v ?? ''));
  if (direct) return direct;
  // Upstash can also give only a web address and a token. The same pair opens its ordinary port.
  const key = Object.keys(env).sort().find((k) => /(KV|REDIS)_REST(_API)?_URL$/.test(k)), token = key && env[key.replace(/URL$/, 'TOKEN')];
  return key && token ? `rediss://default:${encodeURIComponent(token)}@${new URL(env[key]!).hostname}:6379` : undefined;
}

const g = globalThis as { __manjha?: { store: Store; instance: string } };
export function shared() {
  const url = redisAddress(process.env);
  if (!url && !g.__manjha) console.warn('Kite Sky: REDIS_URL or KV_URL is not set. Scores and coins are NOT saved, and players on different server instances cannot meet.');
  return (g.__manjha ??= { store: url ? guarded(redisStore(url), memoryStore) : memoryStore(), instance: randomUUID().slice(0, 8) });
}

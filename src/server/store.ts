// Everything server instances share: room members, the leader lock, messages, checkpoints, scores.
// With REDIS_URL set it lives in Redis. Without it, it lives in this process, which is enough for local play.
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';

export type Range = 'today' | 'week' | 'all';
export type Score = { name: string; points: number };
export interface Store {
  shared: boolean;
  members(room: string): Promise<Record<string, string>>;
  setMember(room: string, id: string, value: string): Promise<void>;
  dropMember(room: string, id: string): Promise<void>;
  /** Take or renew the room's leader lock. True when `owner` holds it. */
  lead(room: string, owner: string): Promise<boolean>;
  release(room: string, owner: string): Promise<void>;
  publish(channel: string, message: string): Promise<void>;
  subscribe(channel: string, fn: (message: string) => void): Promise<() => void>;
  getCheckpoint(room: string): Promise<string | null>;
  setCheckpoint(room: string, value: string): Promise<void>;
  addScore(pid: string, name: string, terrace: number, points: number): Promise<void>;
  top(range: Range, terrace: number | null): Promise<Score[]>;
}

const DAY = 86_400_000, IST = 19_800_000;
/** Board keys follow India time; a week starts on Monday. */
export function boardKey(range: Range, terrace: number | null, now = Date.now()) {
  const day = Math.floor((now + IST) / DAY);
  const period = range === 'today' ? `d${day}` : range === 'week' ? `w${Math.floor((day + 3) / 7)}` : 'all';
  return `board:${period}:${terrace ?? 'any'}`;
}
const scoreKeys = (terrace: number) =>
  (['today', 'week', 'all'] as Range[]).flatMap((r) => [{ key: boardKey(r, terrace), ttl: r }, { key: boardKey(r, null), ttl: r }]);

function memoryStore(): Store {
  const members = new Map<string, Record<string, string>>(), locks = new Map<string, string>();
  const subs = new Map<string, Set<(m: string) => void>>(), checkpoints = new Map<string, string>();
  const boards = new Map<string, Map<string, number>>(), names = new Map<string, string>();
  return {
    shared: false,
    members: async (room) => ({ ...members.get(room) }),
    setMember: async (room, id, v) => { members.set(room, { ...members.get(room), [id]: v }); },
    dropMember: async (room, id) => { delete members.get(room)?.[id]; },
    lead: async (room, owner) => { if (!locks.has(room)) locks.set(room, owner); return locks.get(room) === owner; },
    release: async (room, owner) => { if (locks.get(room) === owner) locks.delete(room); },
    publish: async (ch, m) => { for (const fn of subs.get(ch) ?? []) fn(m); },
    subscribe: async (ch, fn) => { const s = subs.get(ch) ?? new Set(); subs.set(ch, s.add(fn)); return () => { s.delete(fn); }; },
    getCheckpoint: async (room) => checkpoints.get(room) ?? null,
    setCheckpoint: async (room, v) => { checkpoints.set(room, v); },
    addScore: async (pid, name, terrace, points) => {
      names.set(pid, name);
      for (const { key } of scoreKeys(terrace)) {
        const b = boards.get(key) ?? new Map<string, number>();
        boards.set(key, b.set(pid, (b.get(pid) ?? 0) + points));
      }
    },
    top: async (range, terrace) =>
      [...(boards.get(boardKey(range, terrace)) ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([pid, points]) => ({ name: names.get(pid)!, points })),
  };
}

function redisStore(url: string): Store {
  const redis = new Redis(url, { maxRetriesPerRequest: 3 });
  const sub = new Redis(url);
  const subs = new Map<string, Set<(m: string) => void>>();
  redis.on('error', (e) => console.error('redis', e.message));
  sub.on('error', (e) => console.error('redis sub', e.message));
  sub.on('message', (ch: string, m: string) => { for (const fn of subs.get(ch) ?? []) fn(m); });
  const LEAD = `local v = redis.call('get', KEYS[1])
    if not v or v == ARGV[1] then redis.call('set', KEYS[1], ARGV[1], 'PX', 3000) return 1 end return 0`;
  const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`;
  return {
    shared: true,
    members: (room) => redis.hgetall(`m:${room}`),
    setMember: async (room, id, v) => { await redis.multi().hset(`m:${room}`, id, v).expire(`m:${room}`, 60).exec(); },
    dropMember: async (room, id) => { await redis.hdel(`m:${room}`, id); },
    lead: async (room, owner) => (await redis.eval(LEAD, 1, `lock:${room}`, owner)) === 1,
    release: async (room, owner) => { await redis.eval(RELEASE, 1, `lock:${room}`, owner); },
    publish: async (ch, m) => { await redis.publish(ch, m); },
    subscribe: async (ch, fn) => {
      let s = subs.get(ch);
      if (!s) { subs.set(ch, (s = new Set())); await sub.subscribe(ch); }
      s.add(fn);
      return () => { s.delete(fn); if (!s.size) { subs.delete(ch); void sub.unsubscribe(ch); } };
    },
    getCheckpoint: (room) => redis.get(`cp:${room}`),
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
  };
}

const g = globalThis as { __manjha?: { store: Store; instance: string } };
export function shared() {
  const url = process.env.REDIS_URL ?? process.env.KV_URL;
  return (g.__manjha ??= { store: url ? redisStore(url) : memoryStore(), instance: randomUUID().slice(0, 8) });
}

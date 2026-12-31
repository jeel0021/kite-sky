// Two hubs with one store stand in for two Vercel instances.
// Run with REDIS_URL set to check the Redis store as well.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { cleanText, KITES, TERRACES } from '../src/game/data';
import { nameFor, nameKey } from '../src/server/names';
import { climb, createHub, MAX_PLAYERS, neighbours as botsFor } from '../src/server/hub';
import { packer, unpacker } from '../src/game/wire';
import { addBot, addFlyer, createWorld, drainEvents, step, view } from '../src/game/sim';
import { redisAddress, shared } from '../src/server/store';

assert.equal(redisAddress({ STORAGE_REDIS_URL: 'redis://a:1' }), 'redis://a:1', 'any prefix works');
assert.equal(redisAddress({ KV_REST_API_URL: 'https://x.upstash.io', KV_REST_API_TOKEN: 't' }), 'rediss://default:t@x.upstash.io:6379');
assert.equal(redisAddress({ DATABASE_URL: 'postgres://a' }), undefined);

// What the browser puts together is what the server saw, also after a lost message; and it stays small.
{
  const w = createWorld(TERRACES[4], 5), pack = packer(), unpack = unpacker(), late = unpacker();
  for (const id of ['a', 'b']) addFlyer(w, id, { name: id, kiteId: 'gulab', manjhaId: 'gulabi', design: KITES[0].design });
  for (let i = 0; i < 8; i++) addBot(w, 0.8);
  let size = 0, blind = 0;
  for (let f = 0; f < 1800; f++) {
    step(w, 1 / 30);
    const events = drainEvents(w);
    if (f % 2 && !events.length) continue;
    const seen = view(w), text = JSON.stringify(pack(seen, events, f % 60 < 2)), got = unpack(JSON.parse(text))!;
    size += text.length;
    assert.deepEqual(got.flyers.filter((x) => !x.bot), JSON.parse(JSON.stringify(seen.flyers.filter((x) => !x.bot))), 'players exactly');
    for (const [i, x] of got.flyers.entries()) for (const k of ['x', 'y', 'z', 'heading', 'len', 'health', 'score', 'down', 'contact'] as const) assert.ok(x[k] === seen.flyers[i][k], `${k}: ${x[k]} is not ${seen.flyers[i][k]}`);
    assert.deepEqual([got.loose, got.contacts], JSON.parse(JSON.stringify([seen.loose, seen.contacts])));
    if (f % 200 < 4) continue; // this receiver loses a message now and then
    const other = late(JSON.parse(text));
    if (other) { blind = 0; assert.deepEqual(other.flyers.filter((x) => !x.bot), got.flyers.filter((x) => !x.bot), 'right again after a loss'); } else assert.ok(++blind <= 32, 'and soon');
  }
  console.log(`a full terrace: ${(size / 60 / 1024).toFixed(1)} KB a second for each player`);
  assert.ok(size / 60 < 11 * 1024);
}

const { store } = shared();
const backend = store.shared ? 'Redis' : 'memory';
store.shared = true; // always exercise checkpoints and takeover
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function instance(name: string, max?: number) {
  const hub = createHub(store, name, max);
  const server = createServer();
  const wss = new WebSocketServer({ server });
  wss.on('connection', (ws) => hub.connect(ws));
  await new Promise<void>((r) => server.listen(0, r));
  const url = `ws://localhost:${(server.address() as { port: number }).port}`;
  return { hub, url, stop: async () => { await hub.close(); wss.clients.forEach((c) => c.terminate()); server.close(); } };
}

const sockets: WebSocket[] = [];
function join(url: string, name: string) {
  return new Promise<{ ws: WebSocket; id: string; view: () => any; notes: any[] }>((resolve) => {
    const notes: any[] = [];
    const ws = new WebSocket(url);
    sockets.push(ws);
    let state: any, id = '';
    const unpack = unpacker();
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', terrace: 2, name, secret: name, tab: 't', kiteId: 'gulab', manjhaId: 'saada' })));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.type === 'welcome') id = m.id;
      if (m.type === 'taunt' || m.type === 'rank') notes.push(m);
      if (m.type === 'state') {
        const first = !state?.flyers.some((f: any) => f.id === id);
        state = unpack(m) ?? state;
        if (!state) return;
        if (first && state.flyers.some((f: any) => f.id === id)) resolve({ ws, id, view: () => state, notes });
      }
    });
  });
}
const keepAlive = setInterval(() => sockets.forEach((s) => s.readyState === 1 && s.send('{"type":"ping"}')), 2000);

const A = await instance('A'), B = await instance('B');
const asha = await join(A.url, 'Asha');
assert.equal(asha.view().flyers.filter((f: any) => f.bot).length, 6, 'one player gets 6 neighbours');
const neighbours = asha.view().flyers.filter((f: any) => f.bot).map((f: any) => `${f.name} ${f.hx} ${f.hz}`);

const bharat = await join(B.url, 'Bharat');
await wait(1500);
for (const p of [asha, bharat]) {
  const names = p.view().flyers.map((f: any) => f.name);
  assert.ok(names.includes('Asha') && names.includes('Bharat'), 'both instances show one sky');
}
const stayed = asha.view().flyers.filter((f: any) => f.bot).map((f: any) => `${f.name} ${f.hx} ${f.hz}`);
assert.equal(stayed.length, 5);
assert.ok(stayed.every((n: string) => neighbours.includes(n)), 'the neighbours stay, with their points, when somebody joins');

// Bharat is on the follower instance: their input has to reach the leader.
const len = () => asha.view().flyers.find((f: any) => f.id === bharat.id).len;
const start = len();
for (let i = 0; i < 20; i++) { bharat.ws.send(JSON.stringify({ type: 'input', tugs: 0, dheel: true, reel: 0 })); await wait(60); }
assert.ok(len() > start + 2, `input crosses instances (${start} -> ${len()})`);
asha.ws.send('not json');

// The soundboard reaches the other instance, once per pause, and only with a real button number.
for (const n of [2, 3, 'x', 99, -1, 1.5]) bharat.ws.send(JSON.stringify({ type: 'taunt', n }));
await wait(300);
for (const p of [asha, bharat]) assert.deepEqual(p.notes.filter((x) => x.type === 'taunt'), [{ type: 'taunt', id: bharat.id, n: 2 }], 'one taunt gets through');
asha.ws.send(JSON.stringify({ type: 'taunt', n: 5 })); // somebody else has their own pause
await wait(4900);
bharat.ws.send(JSON.stringify({ type: 'taunt', n: 4 }));
await wait(300);
assert.deepEqual(asha.notes.filter((x) => x.type === 'taunt').map((x) => x.n), [2, 5, 4]);

// One owner per name, however it is written.
const who = (n: number) => createHash('sha256').update(`${Date.now()}-${n}`).digest('hex').slice(0, 16), [p1, p2, p3] = [who(1), who(2), who(3)], wish = `R${Date.now() % 1e6}`;
assert.equal(await nameFor(store, p1, wish), wish);
assert.equal(await nameFor(store, p1, wish), wish, 'coming back keeps the name');
const second = await nameFor(store, p2, ` ${wish.toLowerCase()} `);
assert.notEqual(nameKey(second), nameKey(wish), 'taken, also in small letters'); assert.ok(second.startsWith(wish.toLowerCase().slice(0, 8)) && second.length <= 12);
assert.equal(await nameFor(store, p2, wish), await nameFor(store, p2, wish), 'asking twice gives the same name');
assert.equal(await nameFor(store, p1, `${wish}b`), `${wish}b`);
assert.equal(await nameFor(store, p3, wish), wish, 'a name given up is free');
const plain = [await nameFor(store, p1, ''), await nameFor(store, p2, 'Patangbaaz')];
assert.ok(plain.every((n) => /^Patang\d+$/.test(n)) && plain[0] !== plain[1], 'no name typed: still told apart');
assert.equal(await nameFor(store, p1, 'રવિ'), 'રવિ');

// Bad words, also dressed up; real names stay.
for (const bad of ['FuCk', 'b1tch', 'ch u t i y a', 'मादरचोद', 'ભોસડી']) assert.equal(cleanText(bad), '', bad);
for (const good of ['Gandhi', 'Nazia', 'Pornima', 'Chodhari', 'લંડન', 'लंडन', 'રવિ', 'Asha 5']) assert.equal(cleanText(good), good);

// Three different players have to report a name; then it is gone, for its owner and for everybody.
{
  const [bad, r1, r2, r3] = [who(11), who(12), who(13), who(14)], rude = `X${Date.now() % 1e6}`, key = nameKey(rude);
  assert.equal(await nameFor(store, bad, rude), rude);
  await store.addScore(bad, rude, 4, 5e8);
  for (const by of [bad, r1, r1, r1, r2]) await store.report(by, key);
  assert.equal(await nameFor(store, bad, rude), rude, 'one player cannot do it alone');
  assert.equal(await store.quiet(bad), false);
  await store.report(r3, key);
  assert.notEqual(await nameFor(store, bad, rude), rude); assert.notEqual(await nameFor(store, r1, rude), rude);
  assert.equal(await store.quiet(bad), true);
  assert.equal((await store.top('today', 4))[0].name, 'Patang', 'off the board too');
  // Delete my data.
  await store.pay(bad, 500); await store.unlock(bad, 3);
  const mine = await nameFor(store, bad, `${rude}ok`);
  await store.forget(bad);
  assert.deepEqual(await store.wallet(bad), { coins: 50, items: ['gulab', 'gulabi'], unlocked: 0 });
  for (const r of ['today', 'week', 'all'] as const) for (const t of [4, null]) assert.ok(!(await store.top(r, t)).some((x) => x.points >= 5e8), 'no scores left');
  assert.equal(await nameFor(store, r2, mine), mine, 'the name is free');
}

// Places on a board.
await store.addScore('p1', 'One', 1, 300); await store.addScore('p2', 'Two', 1, 200);
assert.deepEqual([await store.place('p1', 'today', 1), await store.place('p2', 'today', 1)].map((x) => x.rank), [1, 2]);

const run = `${Date.now()}`, up = (who: string, n: number) => climb(store, `${run}${who}`, who, 3, 1e7 + n);
await up('a', 300); await up('b', 200); // whatever else is on the board, these lead it
assert.equal(await up('c', 0), 3, 'into the top three');
assert.equal(await up('c', 0), 1, 'and every climb after that is told too');
assert.equal(await up('c', 0), 0, 'staying first is no news');

const rest = [];
for (let i = 0; i < MAX_PLAYERS - 1; i++) rest.push(await join(i % 2 ? A.url : B.url, `P${i}`));
await wait(1500);
assert.equal(asha.view().flyers.length, MAX_PLAYERS, 'a terrace holds 10');
assert.ok(!asha.view().flyers.some((f: any) => f.bot), 'a full terrace has people only');
const last = rest.at(-1)!;
assert.ok(!asha.view().flyers.some((f: any) => f.id === last.id), 'player 11 gets a new terrace');

// Fewer neighbours with every person, never more than fits.
for (let n = 1; n <= MAX_PLAYERS; n++) assert.ok(botsFor(n) <= botsFor(n - 1) && n + botsFor(n) <= MAX_PLAYERS);

// Everybody at once, on both instances: nobody waits in line, no terrace gets an eleventh, and whoever comes back finds their own sky.
{
  const t0 = Date.now(), at: Record<string, string> = {}, skies = [0, 1, 2].map((n) => `v6-9-${n}`);
  const come = (url: string, name: string) => new Promise<WebSocket>((resolve) => {
    const ws = new WebSocket(url); sockets.push(ws);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', terrace: 9, name: '', secret: name, tab: 't' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'welcome') at[name] = m.id; if (m.type === 'state') resolve(ws); });
  });
  const crowd = await Promise.all(Array.from({ length: 24 }, (_, i) => come(i % 2 ? A.url : B.url, `crowd${i}`)));
  assert.ok(Date.now() - t0 < 4000, `24 people inside after ${Date.now() - t0} ms`);
  const inside = await Promise.all(skies.map(async (k) => Object.keys(await store.members(k))));
  assert.deepEqual(inside.map((x) => x.length), [10, 10, 4]);
  const second = Object.keys(at).find((n) => inside[1].includes(at[n]))!, first = Object.keys(at).find((n) => inside[0].includes(at[n]))!;
  const out = crowd[Number(first.slice(5))]; out.send('{"type":"bye"}'); out.close();
  await wait(300);
  await come(A.url, second);
  assert.ok(Object.keys(await store.members(skies[1])).includes(at[second]) && !Object.keys(await store.members(skies[0])).includes(at[second]), 'a renewed connection stays in its sky, also when an earlier one has room');
  crowd.forEach((ws) => { if (ws.readyState === 1) ws.send('{"type":"bye"}'); ws.close(); });
  sockets.at(-1)!.close();
  await wait(500);
}

// The leader instance goes away: the other one takes the room over from the checkpoint.
{
  const t = bharat.view().t;
  await A.stop();
  await wait(5000);
  assert.ok(bharat.view().t > t + 1, 'the follower took over the simulation');
}

// A full game: told so and sent away, the people inside keep their places, and a free place can be taken.
{
  const taken = await store.seated(), C = await instance('C', taken + 1), D = await instance('D', taken + 1);
  const knock = (url: string, name: string, tab = 't') => new Promise<string>((resolve) => {
    const ws = new WebSocket(url);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', terrace: 7, name, secret: name, tab })));
    ws.on('message', (d) => { const { type } = JSON.parse(String(d)); if (type === 'full' || type === 'welcome') { resolve(type); if (type === 'welcome') ws.terminate(); } });
  });
  const both = await Promise.all([knock(C.url, 'Last'), knock(D.url, 'Late')]);
  assert.deepEqual([...both].sort(), ['full', 'welcome'], 'one place, two instances: only one gets it');
  const [inside, outside] = both[0] === 'welcome' ? ['Last', 'Late'] : ['Late', 'Last'];
  assert.equal(await knock(D.url, inside), 'welcome', 'coming back after a broken line keeps the place');
  assert.equal(await knock(C.url, outside), 'full');
  bharat.ws.send('{"type":"bye"}'); bharat.ws.close();
  await wait(500);
  assert.equal(await knock(C.url, outside), 'welcome', 'a place that comes free can be taken');
  await C.stop(); await D.stop();
}

// Voice: a ticket only for somebody who is on the terrace, for that terrace and the microphone alone; none after reports; and out when they leave.
{
  const { livekit } = await import('../src/server/voice');
  const real = { ...process.env };
  for (const k of ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET']) delete process.env[k];
  assert.equal(livekit.ready(), false, 'no keys, no voice');
  Object.assign(process.env, { LIVEKIT_URL: 'wss://voice.test', LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: 'a-secret-only-for-this-test-0123456789' });
  const { token, room } = await livekit.ticket('v5-1-0', 'abcd1234'), claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  assert.deepEqual([claims.sub, claims.video.room, claims.video.canPublishSources, claims.video.canPublishData, claims.video.roomAdmin], ['abcd1234', room, ['microphone'], false, undefined]);
  assert.ok(claims.exp - Date.now() / 1000 < 601 && !claims.name && !claims.metadata, 'short-lived, and no player name');
  process.env = real;

  const removed: string[] = [], hub = createHub(store, 'V', undefined, { ready: () => true, ticket: async (key, id) => ({ url: 'u', token: id, room: key }), remove: async (key, id) => { removed.push(id); } });
  const server = createServer(), wss = new WebSocketServer({ server }); wss.on('connection', (ws) => hub.connect(ws));
  await new Promise<void>((r) => server.listen(0, r));
  const url = `ws://localhost:${(server.address() as { port: number }).port}`;
  const visit = async (name: string) => {
    const got: any[] = [], ws = new WebSocket(url); ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'voice' || m.type === 'welcome') got.push(m); });
    await new Promise((r) => ws.on('open', r)); ws.send('{"type":"voice"}'); await wait(150); assert.equal(got.length, 0, 'nothing before joining');
    ws.send(JSON.stringify({ type: 'join', terrace: 9, name, secret: `voice-${name}`, tab: 't' })); while (!got.length) await wait(20);
    ws.send('{"type":"voice"}'); ws.send('{"type":"voice"}'); await wait(400);
    return { ws, got };
  };
  const good = await visit('Bolta'); assert.equal(good.got[0].voice, true);
  assert.deepEqual(good.got.slice(1).map((m) => m.token), [good.got[0].id], 'one ticket, though asked twice');
  const pid = createHash('sha256').update('voice-Bolta').digest('hex').slice(0, 16), quiet = store.quiet;
  store.quiet = async (p) => p === pid || quiet(p);
  good.ws.send('{"type":"voice"}'); await wait(1600); good.ws.send('{"type":"voice"}'); await wait(300);
  assert.equal(good.got.at(-1).off, 'quiet', 'no voice after reports');
  store.quiet = quiet;
  good.ws.send('{"type":"bye"}'); good.ws.close(); await wait(1100);
  assert.deepEqual(removed, [good.got[0].id], 'who leaves the terrace leaves the voice room');
  await hub.close(); wss.clients.forEach((c) => c.terminate()); server.close();
}

clearInterval(keepAlive);
sockets.forEach((s) => s.close());
await wait(500);
await A.stop().catch(() => {});
await B.stop();
console.log(`online: all checks passed (${backend} store)`);
process.exit(0);

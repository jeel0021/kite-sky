// Two hubs with one store stand in for two Vercel instances.
// Run with REDIS_URL set to check the Redis store as well.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { createHub, MAX_PLAYERS } from '../src/server/hub';
import { redisAddress, shared } from '../src/server/store';

assert.equal(redisAddress({ STORAGE_REDIS_URL: 'redis://a:1' }), 'redis://a:1', 'any prefix works');
assert.equal(redisAddress({ KV_REST_API_URL: 'https://x.upstash.io', KV_REST_API_TOKEN: 't' }), 'rediss://default:t@x.upstash.io:6379');
assert.equal(redisAddress({ DATABASE_URL: 'postgres://a' }), undefined);

const { store } = shared();
const backend = store.shared ? 'Redis' : 'memory';
store.shared = true; // always exercise checkpoints and takeover
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function instance(name: string) {
  const hub = createHub(store, name);
  const server = createServer();
  const wss = new WebSocketServer({ server });
  wss.on('connection', (ws) => hub.connect(ws));
  await new Promise<void>((r) => server.listen(0, r));
  const url = `ws://localhost:${(server.address() as { port: number }).port}`;
  return { hub, url, stop: async () => { await hub.close(); wss.clients.forEach((c) => c.terminate()); server.close(); } };
}

const sockets: WebSocket[] = [];
function join(url: string, name: string) {
  return new Promise<{ ws: WebSocket; id: string; view: () => any }>((resolve) => {
    const ws = new WebSocket(url);
    sockets.push(ws);
    let state: any, id = '';
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', terrace: 2, name, secret: name, tab: 't', kiteId: 'gulab', manjhaId: 'saada' })));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.type === 'welcome') id = m.id;
      if (m.type === 'state') {
        const first = !state?.flyers.some((f: any) => f.id === id);
        state = m.view;
        if (first && state.flyers.some((f: any) => f.id === id)) resolve({ ws, id, view: () => state });
      }
    });
  });
}
const keepAlive = setInterval(() => sockets.forEach((s) => s.readyState === 1 && s.send('{"type":"ping"}')), 2000);

const A = await instance('A'), B = await instance('B');
const asha = await join(A.url, 'Asha');
assert.equal(asha.view().flyers.filter((f: any) => f.bot).length, 3, 'one player gets 3 neighbours');

const bharat = await join(B.url, 'Bharat');
await wait(1500);
for (const p of [asha, bharat]) {
  const names = p.view().flyers.map((f: any) => f.name);
  assert.ok(names.includes('Asha') && names.includes('Bharat'), 'both instances show one sky');
}
assert.equal(asha.view().flyers.filter((f: any) => f.bot).length, 2);

// Bharat is on the follower instance: their input has to reach the leader.
const len = () => asha.view().flyers.find((f: any) => f.id === bharat.id).len;
const start = len();
for (let i = 0; i < 20; i++) { bharat.ws.send(JSON.stringify({ type: 'input', tugs: 0, dheel: true, reel: 0 })); await wait(60); }
assert.ok(len() > start + 2, `input crosses instances (${start} -> ${len()})`);
asha.ws.send('not json');

const rest = [];
for (let i = 0; i < MAX_PLAYERS - 1; i++) rest.push(await join(i % 2 ? A.url : B.url, `P${i}`));
await wait(1500);
assert.equal(asha.view().flyers.length, MAX_PLAYERS, 'a terrace holds 10');
const last = rest.at(-1)!;
assert.ok(!asha.view().flyers.some((f: any) => f.id === last.id), 'player 11 gets a new terrace');

// The leader instance goes away: the other one takes the room over from the checkpoint.
{
  const t = bharat.view().t;
  await A.stop();
  await wait(5000);
  assert.ok(bharat.view().t > t + 1, 'the follower took over the simulation');
}

clearInterval(keepAlive);
sockets.forEach((s) => s.close());
await wait(500);
await A.stop().catch(() => {});
await B.stop();
console.log(`online: all checks passed (${backend} store)`);
process.exit(0);

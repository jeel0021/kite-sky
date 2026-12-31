// The database stops answering in the middle of a game. Nobody may be thrown out, new people must still get in, and when it comes back
// everybody meets again. The database here is a memory store with a switch on it, shared by two hubs that stand in for two instances.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { createHub, MAX_PLAYERS } from '../src/server/hub';
import { guarded, memoryStore, type Store } from '../src/server/store';
import { unpacker } from '../src/game/wire';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });
console.error = console.warn = () => {}; // the outage is reported in the log; here it is expected

let broken = false;
const spares: Store[] = [];
const base = memoryStore(); base.shared = true;
const flaky = new Proxy(base, { get: (o, k: keyof Store) => (typeof o[k] !== 'function' ? o[k] : async (...a: unknown[]) => {
  if (broken) throw new Error('ERR max requests limit exceeded');
  if (k === 'subscribe') { const fn = a[1] as (m: string) => void; a[1] = (m: string) => { if (!broken) fn(m); }; }
  return (o[k] as (...x: unknown[]) => unknown)(...a);
}) });

async function instance(name: string) {
  const store = guarded(flaky, () => { const s = memoryStore(); spares.push(s); return s; }), hub = createHub(store, name), server = createServer(), wss = new WebSocketServer({ server });
  wss.on('connection', (ws) => hub.connect(ws));
  await new Promise<void>((r) => server.listen(0, r));
  return { store, url: `ws://localhost:${(server.address() as { port: number }).port}` };
}
type P = { name: string; frames: number; closed: number; state: any; ws: WebSocket; id: string };
/** Joins as the browser does: when the line breaks, it tries again. */
function join(url: string, name: string): P {
  const p = { name, frames: 0, closed: 0, state: null, id: '' } as unknown as P;
  const go = () => {
    const ws = (p.ws = new WebSocket(url)), un = unpacker();
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', terrace: 2, name, secret: name, tab: 't' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'welcome') p.id = m.id; if (m.type === 'state') { p.frames++; p.state = un(m) ?? p.state; } });
    ws.on('close', () => { p.closed++; setTimeout(go, 500); });
  };
  go(); return p;
}
const names = (p: P) => (p.state?.flyers ?? []).filter((f: any) => !f.bot).map((f: any) => f.name).sort().join();
const A = await instance('A'), B = await instance('B'), all: P[] = [];
setInterval(() => all.forEach((p) => p.ws.readyState === 1 && p.ws.send('{"type":"ping"}')), 1000);
const rate = async (s: number) => { all.forEach((p) => (p.frames = 0)); await wait(s * 1000); return all.map((p) => p.frames / s); };

all.push(join(A.url, 'asha')); await wait(500); all.push(join(B.url, 'bharat')); await wait(2000);
assert.equal(names(all[0]), 'asha,bharat'); assert.equal(names(all[1]), 'asha,bharat');

broken = true; await wait(6500); // longer than it takes to notice
all.push(join(A.url, 'chetan'), join(B.url, 'divya')); await wait(1500);
const during = await rate(3);
assert.ok(during.every((n) => n > 12), `everybody's sky moves during the outage: ${during.map((n) => n.toFixed(0))}`);
assert.deepEqual(all.slice(0, 2).map((p) => p.closed), [0, 0], 'nobody was thrown out');
for (const p of all) assert.ok(names(p).includes(p.name), `${p.name} flies`);

broken = false; await wait(8500);
const after = await rate(3);
assert.ok(after.every((n) => n > 12 && n < 20), `one server flies each sky again: ${after.map((n) => n.toFixed(0))}`);
assert.deepEqual([names(all[0]), names(all[1])], ['asha,bharat', 'asha,bharat'], 'they meet again');
assert.ok(all.every((p) => (p.state.flyers.length <= MAX_PLAYERS)));
assert.equal(spares.length, 4, 'each instance has thrown its memory of the outage away');
for (const s of spares.slice(2)) assert.equal(await s.seated(), 0, 'and keeps nobody in the new one');
console.log('outage: all checks passed');
process.exit(0);

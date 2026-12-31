// Coins, kites, manjha and unlocked terraces. The server decides; the browser only shows them.
import { createHash, randomUUID } from 'node:crypto';
import { KITES, MANJHAS, TERRACES } from '@/game/data';
import { nameFor, nameKey } from '@/server/names';
import { shared } from '@/server/store';

export const dynamic = 'force-dynamic';

const asked = new Map<string, { n: number; from: number }>();
function tooMany(pid: string) {
  const now = Date.now(), a = asked.get(pid);
  if (!a || now - a.from > 10_000) { if (asked.size > 5000) asked.clear(); asked.set(pid, { n: 1, from: now }); return false; }
  return ++a.n > 25;
}
const whole = (x: unknown, max: number) => (Number.isInteger(x) && (x as number) >= 0 ? Math.min(max, x as number) : 0);

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 1000) return new Response(null, { status: 413 });
  let m: Record<string, unknown>;
  try { m = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  if (typeof m?.secret !== 'string' || m.secret.length < 8 || m.secret.length > 80) return new Response(null, { status: 400 });
  const pid = createHash('sha256').update(m.secret).digest('hex').slice(0, 16), { store } = shared();
  if (tooMany(pid)) return new Response(null, { status: 429 });

  const ticket = async (terrace: number) => { run = randomUUID(); await store.putRun(run, JSON.stringify({ pid, terrace, at: Date.now() })); };
  let run: string | undefined, name: string | undefined, earned = 0, ok = true;
  if (m.op === 'get' && typeof m.name === 'string') name = await nameFor(store, pid, m.name);
  if (m.op === 'forget') { await store.forget(pid); return Response.json({ ok: true }); }
  if (m.op === 'report') { if (typeof m.name === 'string') await store.report(pid, nameKey(m.name.slice(0, 12))); return Response.json({ ok: true }); }
  if (m.op === 'buy') {
    const item = [...KITES, ...MANJHAS].find((x) => x.id === m.item);
    ok = !!item && (await store.buy(pid, item.id, item.price));
  } else if (m.op === 'start') {
    const terrace = whole(m.terrace, TERRACES.length - 1);
    await ticket(terrace);
  } else if (m.op === 'finish') {
    // Solo games run in the browser, so their results are only believed as far as the clock allows.
    const raw = typeof m.run === 'string' ? await store.takeRun(m.run.slice(0, 40)) : null, was = raw && (JSON.parse(raw) as { pid: string; terrace: number; at: number });
    if (was && was.pid === pid) {
      const seconds = (Date.now() - was.at) / 1000, terrace = m.terrace === undefined ? was.terrace : whole(m.terrace, TERRACES.length - 1), t = TERRACES[terrace], most = Math.floor(seconds / 4);
      const cuts = Math.min(most, whole(m.cuts, 99)), loots = Math.min(most, whole(m.loots, 99));
      earned = Math.min(200, Math.round((cuts * 100 + loots * 40) / 5));
      await store.pay(pid, earned);
      if (m.won === true && cuts >= t.goal && loots >= t.loots && terrace <= (await store.wallet(pid)).unlocked) await store.unlock(pid, Math.min(TERRACES.length - 1, terrace + 1));
      await ticket(terrace); // for the next round, so that it need not ask
    } else ok = false;
  }
  return Response.json({ ok, run, name, earned, saved: store.shared, ...(await store.wallet(pid)) });
}

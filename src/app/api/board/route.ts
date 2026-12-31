import { shared, type Range } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const range = (['today', 'week', 'all'].includes(q.get('range') ?? '') ? q.get('range') : 'all') as Range;
  const t = q.get('terrace');
  const { store } = shared();
  const terrace = t === null ? null : Number(t), pid = q.get('pid') ?? '';
  // One player's own place.
  if (/^[0-9a-f]{16}$/.test(pid)) { const me = await store.place(pid, range, terrace); return Response.json({ me: me.rank <= me.of ? me : null }); }
  // The board itself is the same for everybody: Vercel keeps it for a moment, and most people never reach our server or Redis.
  const [rows, { of }] = await Promise.all([store.top(range, terrace), store.place('', range, terrace)]);
  return Response.json({ rows, of, saved: store.shared }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=30' } });
}

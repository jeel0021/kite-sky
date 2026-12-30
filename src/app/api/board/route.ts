import { shared, type Range } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const range = (['today', 'week', 'all'].includes(q.get('range') ?? '') ? q.get('range') : 'all') as Range;
  const t = q.get('terrace');
  const { store } = shared();
  const terrace = t === null ? null : Number(t), pid = q.get('pid') ?? '';
  const [rows, me] = await Promise.all([store.top(range, terrace), /^[0-9a-f]{16}$/.test(pid) ? store.place(pid, range, terrace) : null]);
  return Response.json({ rows, me: me && me.rank <= me.of ? me : null, saved: store.shared });
}

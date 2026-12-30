import { shared, type Range } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const range = (['today', 'week', 'all'].includes(q.get('range') ?? '') ? q.get('range') : 'all') as Range;
  const t = q.get('terrace');
  const { store } = shared();
  return Response.json({ rows: await store.top(range, t === null ? null : Number(t)), saved: store.shared });
}

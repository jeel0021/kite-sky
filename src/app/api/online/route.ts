import { MAX_ONLINE } from '@/server/hub';
import { shared } from '@/server/store';

export const dynamic = 'force-dynamic';

/** How many people are flying online now, and how many fit. */
export async function GET() {
  return Response.json({ playing: await shared().store.seated(), max: MAX_ONLINE }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=20' } });
}

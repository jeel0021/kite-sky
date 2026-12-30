// The online endpoint on Vercel. Local development uses server.ts, which serves the same hub.
import { upgradeWebSocket } from '@vercel/functions';
import { connection } from 'next/server';
import { hubFor } from '@/server/hub';
import { shared } from '@/server/store';

export const maxDuration = 300; // the client reconnects by itself when this ends

export async function GET() {
  await connection();
  const { store, instance } = shared();
  return upgradeWebSocket((ws) => hubFor(store, instance).connect(ws), { maxPayload: 2048 });
}

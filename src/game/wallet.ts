// Asks the server about coins and purchases. When the server has no database it says so, and the browser keeps its own.
import { KITES, MANJHAS } from './data';
import type { Save } from './save';

export type Wallet = { ok: boolean; run?: string; /** The name the server knows this player by. */ name?: string; earned: number; saved: boolean; coins: number; items: string[]; unlocked: number };
export async function wallet(secret: string, op: 'get' | 'buy' | 'start' | 'finish' | 'report' | 'forget', more: Record<string, unknown> = {}): Promise<Wallet | null> {
  try {
    const r = await fetch('/api/wallet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret, op, ...more }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** What to change in the save after the server has answered. Nothing, if the server cannot remember. */
export function fromServer(w: Wallet | null, s: Save): Partial<Save> {
  if (!w?.saved) return {};
  const kites = KITES.filter((k) => w.items.includes(k.id)).map((k) => k.id), manjhas = MANJHAS.filter((m) => w.items.includes(m.id)).map((m) => m.id);
  return { coins: w.coins, unlocked: w.unlocked, kites, manjhas, kite: kites.includes(s.kite) ? s.kite : 'gulab', manjha: manjhas.includes(s.manjha) ? s.manjha : 'gulabi' };
}

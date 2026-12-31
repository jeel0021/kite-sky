// One owner per name. A player is known by the secret in their browser; the name is only what others read.
import { cleanText } from '../game/data';
import type { Store } from './store';

const NOBODY = 'patangbaaz';
/** How a name reads: capitals, spaces and signs do not make it another one. */
export const nameKey = (name: string) => { const low = name.normalize('NFKC').toLowerCase(); return low.replace(/[^\p{L}\p{M}\p{N}]/gu, '') || low; };

/** The name this player goes by: the one they want, or when somebody else has it, the same with a number. */
export async function nameFor(store: Store, pid: string, wanted: unknown): Promise<string> {
  const wish = cleanText(wanted), free = !!wish && nameKey(wish) !== NOBODY;
  if (free && (await store.claim(pid, nameKey(wish)))) return wish;
  const base = (free ? wish : 'Patang').slice(0, 8);
  let name = '';
  // The number comes from the player, so that asking twice gives the same name.
  for (let i = 0; i < 6; i++) {
    name = `${base}${1 + (parseInt(pid.slice(i, i + 8), 16) % (i < 2 ? 99 : 9999))}`;
    if (await store.claim(pid, nameKey(name))) break;
  }
  return name;
}

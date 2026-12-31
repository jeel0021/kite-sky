// What the player has, and everything the game asks the server outside of an online round.
// The rule: the server is asked only when the player does something that needs it, and an answer is kept until something changes it.
// Opening the game, moving through the menus and playing alone without scoring ask nothing.
import { MutationObserver, QueryClient, useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { eraseAll, loadSave, storeSave, type Save } from '@/game/save';
import { fromServer, wallet, type Wallet } from '@/game/wallet';

/** The save, shared by the menu and the game, and written to this browser at every change. */
export const useSave = create<Save>(() => loadSave());
storeSave(useSave.getState()); // a new player keeps the key they were just given
useSave.subscribe(storeSave);
export const update = useSave.setState;

const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: 1 },
    mutations: { retry: 2 }, // without internet they wait, and go out when it is back
  },
});

/** Ask about coins, purchases and names, and take over what the server says. Throws when it does not answer. */
async function ask(op: Parameters<typeof wallet>[1], more?: Record<string, unknown>): Promise<Wallet> {
  const w = await wallet(useSave.getState().secret, op, more);
  if (!w) throw new Error('no answer');
  if ('coins' in w) { update((s) => ({ ...fromServer(w, s), synced: w.saved })); client.setQueryData(['wallet'], w); }
  return w;
}
const send = <V, R>(mutationFn: (v: V) => Promise<R>) => (v: V) => new MutationObserver(client, { mutationFn }).mutate(v);

/** Coins and purchases, checked when the shop opens; once, until an online round has earned something. */
export const useWallet = (on: boolean) =>
  useQuery({ queryKey: ['wallet'], queryFn: () => ask('get'), enabled: on, initialData: () => (useSave.getState().synced ? ({ saved: true } as Wallet) : undefined) }, client).data;
export const buy = (item: string) => ask('buy', { item }).catch(() => null);
/** Tell the server a new name. It comes back with a number when somebody else has it. */
export const rename = send(async (name: string) => {
  const { name: given } = await ask('get', { name });
  if (given) update((s) => ({ named: given, ...(s.name.trim() === name ? { name: given } : {}) })); // unless they typed on in the meantime
  return given ?? name;
});
export const hide = (name: string, on: boolean) => update((s) => ({ hidden: on ? [...s.hidden.filter((n) => n !== name), name].slice(-200) : s.hidden.filter((n) => n !== name) }));
const tell = send((name: string) => ask('report', { name }));
export const report = (name: string) => { hide(name, true); void tell(name).catch(() => {}); };
/** The server first: without the key in this browser nobody could ask for it any more. */
export async function forget() {
  if (!(await ask('forget').catch(() => null))?.ok) return false;
  await eraseAll().catch(() => {});
  location.replace('/');
  return true;
}

// A solo round needs a ticket from the server, so that it can believe the result. Each result brings the ticket for the next
// round, and a round without points keeps its ticket: at most one call a round, and often none.
let ticket: { run: Promise<string | undefined>; at: number } | undefined;
const LASTS = 25 * 60_000; // the server forgets a ticket after 30 minutes
export function startRun(terrace: number) {
  if (ticket && Date.now() - ticket.at < LASTS) return;
  ticket = { at: Date.now(), run: ask('start', { terrace }).then((w) => w.run, () => { ticket = undefined; return undefined; }) };
}
type Round = { terrace: number; cuts: number; loots: number; won: boolean };
const deliver = send(async ({ run, ...r }: Round & { run: string }) => ask('finish', { run, ...r }));
export async function finishRun(r: Round) {
  if (!r.cuts && !r.loots) return;
  const had = ticket, run = await had?.run;
  if (!run) return;
  if (ticket === had) ticket = undefined;
  const w = await deliver({ run, ...r }).catch(() => null);
  if (w?.run && !ticket) ticket = { at: Date.now(), run: Promise.resolve(w.run) };
}
/** An online round paid coins and points on the server: what we kept is out of date. */
export function earnedOnline() {
  update({ synced: false });
  for (const queryKey of [['wallet'], ['board'], ['place']]) void client.invalidateQueries({ queryKey });
}

const get = async <R,>(url: string): Promise<R> => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}`); return r.json(); };
/** Only a hint for the terrace list; the server decides at the door. */
export const useCrowd = (on: boolean) => useQuery({ queryKey: ['online'], queryFn: () => get<{ playing: number; max: number }>('/api/online'), enabled: on, staleTime: 60_000 }, client).data;

export type Range = 'today' | 'week' | 'all';
/** The board is the same for everybody, so one answer serves many people. It is renewed only while somebody is looking at it. */
export function useBoard(range: Range, terrace: string) {
  const { name, named, secret } = useSave(), where = `/api/board?range=${range}${terrace && `&terrace=${terrace}`}`;
  const board = useQuery({ queryKey: ['board', range, terrace], queryFn: () => get<{ rows: { name: string; points: number }[]; of: number; saved: boolean }>(where), staleTime: 25_000, refetchInterval: 30_000 }, client);
  // Names have one owner, so we find ourselves by name. Only somebody below the first twenty has to ask.
  const mine = named && named === name ? (board.data?.rows.findIndex((r) => r.name === named) ?? -1) : -1;
  const below = useQuery({
    queryKey: ['place', range, terrace], staleTime: 5 * 60_000, enabled: !!named && mine < 0 && (board.data?.rows.length ?? 0) >= 20,
    // The board knows players by a fingerprint of their secret, never by the secret itself.
    queryFn: async () => {
      const print = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
      return (await get<{ me: { rank: number; of: number } | null }>(`${where}&pid=${print}`)).me;
    },
  }, client);
  return { ...board, mine, place: mine >= 0 ? { rank: mine + 1, of: board.data!.of } : (below.data ?? null) };
}

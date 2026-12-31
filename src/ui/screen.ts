// Full screen, edge to edge, on every device that can. On a phone the browser's own bars leave the game only a narrow strip.
import { useEffect, useState } from 'react';

// Older Safari on Mac and iPad knows these only by their own names.
type Page = HTMLElement & { webkitRequestFullscreen?(): void };
type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?(): void };
const touch = () => matchMedia('(pointer: coarse)').matches;
const isFull = () => !!(document.fullscreenElement ?? (document as Doc).webkitFullscreenElement);
const canFull = () => { const page = document.documentElement as Page; return !!(page.requestFullscreen ?? page.webkitRequestFullscreen); };
/** Opened from the Home Screen, or with the browser's own full screen key: there are no bars to hide. */
const noBars = () => ['fullscreen', 'standalone'].some((m) => matchMedia(`(display-mode: ${m})`).matches) || !!(navigator as { standalone?: boolean }).standalone;

/** Call from a tap. Where a page may not do it (iPhone), the game fills the screen when opened from the Home Screen. */
export async function goFull() {
  const page = document.documentElement as Page;
  try {
    if (!isFull()) await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen?.());
    if (isFull()) await (screen.orientation as { lock?(to: string): Promise<void> } | undefined)?.lock?.('landscape');
  } catch { /* the browser said no: the game fits whatever room there is */ }
}
export const toggleFull = () => { if (!isFull()) void goFull(); else if (document.exitFullscreen) void document.exitFullscreen(); else (document as Doc).webkitExitFullscreen?.(); };
/** Phones and tablets go full screen by themselves when a game starts. */
export const fullOnPhone = () => { if (touch() && !noBars()) void goFull(); };
/** What can still be done about the browser's bars: a button ('tap'), adding to the Home Screen ('home'), or nothing. */
export function useBars() {
  const [bars, setBars] = useState<'' | 'tap' | 'home'>('');
  useEffect(() => {
    const look = () => setBars(isFull() || noBars() ? '' : canFull() ? 'tap' : touch() ? 'home' : '');
    const events = ['fullscreenchange', 'webkitfullscreenchange', 'resize'];
    look();
    events.forEach((e) => { document.addEventListener(e, look); addEventListener(e, look); });
    return () => events.forEach((e) => { document.removeEventListener(e, look); removeEventListener(e, look); });
  }, []);
  return bars;
}

/** In the installed app, keep a copy of the game on the phone so that the solo modes open without internet. */
export async function keepCopy(load: () => Promise<unknown>) {
  if (!('serviceWorker' in navigator) || !(noBars() || document.referrer.startsWith('android-app://'))) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    void navigator.storage?.persist?.(); // the player's key lives here: ask the phone not to clear it when space runs low
    await load();
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage(performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin).map((u) => u.pathname));
  } catch { /* the game still runs, only not without internet */ }
}

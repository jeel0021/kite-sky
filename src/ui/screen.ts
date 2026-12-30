// Full screen, edge to edge. On a phone the browser's own bars leave the game only a narrow strip.
import { useEffect, useState } from 'react';

const touch = () => matchMedia('(pointer: coarse)').matches;
/** Call from a tap. iPhones do not allow it for a page: there the game fills the screen when opened from the Home Screen. */
export async function goFull() {
  const page = document.documentElement;
  if (!document.fullscreenElement) await page.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  if (document.fullscreenElement) await (screen.orientation as { lock?(to: string): Promise<void> }).lock?.('landscape').catch(() => {});
}
/** Phones and tablets go full screen by themselves when a game starts. */
export const fullOnPhone = () => { if (touch()) void goFull(); };
/** True while a phone still shows the browser's bars and could hide them. */
export function useBars() {
  const [bars, setBars] = useState(false);
  useEffect(() => {
    const look = () => setBars(touch() && !!document.documentElement.requestFullscreen && !document.fullscreenElement);
    look();
    document.addEventListener('fullscreenchange', look);
    return () => document.removeEventListener('fullscreenchange', look);
  }, []);
  return bars;
}

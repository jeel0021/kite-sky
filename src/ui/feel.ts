// What a finger feels: a soft tick for every button, a firm one for the main ones, long ones for big moments in the game.
// Where the device cannot vibrate (iPhones, computers), or vibration is switched off, a button makes a small sound instead.
import { tap } from '@/game/audio';
import { useSave } from './state';

export const SOFT = 18, FIRM = 35;
const can = () => useSave.getState().haptics && !!navigator.vibrate && matchMedia('(pointer: coarse)').matches;
export function feel(pattern: number | number[]) { if (can()) navigator.vibrate(pattern); }

/** One listener for every button and link of the menus and the game. The two big flying buttons have their own feel. */
export function feelButtons() {
  const click = (e: MouseEvent) => {
    const on = (e.target as Element).closest?.('button, .button, a, select, input[type=checkbox]');
    if (!on || on.matches('.round')) return;
    const firm = on.matches('.primary, .terrace');
    if (can()) navigator.vibrate(firm ? FIRM : SOFT); else tap(firm, useSave.getState().fxVol);
  };
  document.addEventListener('click', click, true);
  return () => document.removeEventListener('click', click, true);
}

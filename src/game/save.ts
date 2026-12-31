// Everything about the player that stays in this browser.
import { KITES, type Design } from './data';
import type { MemeMode } from './memes';
import type { Quality } from './scene';

export type Lang = 'en' | 'hi' | 'gu';
export type Save = {
  name: string; coins: number; unlocked: number; kites: string[]; manjhas: string[]; kite: string; manjha: string;
  designs: Record<string, Design>; lang: Lang; swap: boolean; /** 0 to 1 */ musicVol: number; fxVol: number; voiceVol: number; memeMode: MemeMode; haptics: boolean; quality: Quality; tutored: boolean; /** the rules for playing with others */ agreed: boolean; /** has read what voice chat does */ voiced: boolean; /** names this player does not want to see */ hidden: string[]; stars: Record<number, number>; secret: string;
  /** the name the server last gave us */ named: string; /** the server has confirmed the coins and purchases above */ synced: boolean;
};

const fresh = (): Save => ({
  name: '', coins: 50, unlocked: 0, kites: ['gulab'], manjhas: ['gulabi'], kite: 'gulab', manjha: 'gulabi',
  designs: {}, lang: 'en', swap: false, musicVol: 0.7, fxVol: 1, voiceVol: 1, memeMode: 'full', haptics: true, quality: 'auto', named: '', synced: false, tutored: false, agreed: false, voiced: false, hidden: [], stars: {}, secret: Math.random().toString(36).slice(2) + Date.now().toString(36),
});

const KEY = 'manjha-sky';
export function loadSave(): Save {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}'), s: Save = { ...fresh(), ...old };
    if (old.music === false && old.musicVol === undefined) s.musicVol = 0; // from the time of simple on and off switches
    if (old.sound === false && old.fxVol === undefined) s.fxVol = s.voiceVol = 0;
    if (old.memes === 'off' && !old.memeMode) s.memeMode = 'off';
    return s;
  } catch { return fresh(); }
}
export function storeSave(s: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play without saving */ }
}
/** Nothing about the player stays in this browser: not the save, and not the copy of the game for playing offline. */
export async function eraseAll() {
  localStorage.removeItem(KEY);
  if ('caches' in window) for (const name of await caches.keys()) await caches.delete(name);
}
export const designOf = (s: Save, kiteId = s.kite): Design => s.designs[kiteId] ?? KITES.find((k) => k.id === kiteId)!.design;

export const levelsOf = (s: Save) => ({ music: s.musicVol, fx: s.fxVol, voice: s.voiceVol, mode: s.memeMode, lang: s.lang });

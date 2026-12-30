// Everything about the player that stays in this browser.
import { KITES, type Design } from './data';
import type { Quality } from './scene';

export type Lang = 'en' | 'hi' | 'gu';
export type Save = {
  name: string; coins: number; unlocked: number; kites: string[]; manjhas: string[]; kite: string; manjha: string;
  designs: Record<string, Design>; lang: Lang; swap: boolean; sound: boolean; music: boolean; haptics: boolean; quality: Quality; tutored: boolean; stars: Record<number, number>; secret: string;
};

const fresh = (): Save => ({
  name: '', coins: 50, unlocked: 0, kites: ['gulab'], manjhas: ['gulabi'], kite: 'gulab', manjha: 'gulabi',
  designs: {}, lang: 'en', swap: false, sound: true, music: true, haptics: true, quality: 'auto', tutored: false, stars: {}, secret: Math.random().toString(36).slice(2) + Date.now().toString(36),
});

const KEY = 'manjha-sky';
export function loadSave(): Save {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return fresh(); }
}
export function storeSave(s: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play without saving */ }
}
export const designOf = (s: Save, kiteId = s.kite): Design => s.designs[kiteId] ?? KITES.find((k) => k.id === kiteId)!.design;

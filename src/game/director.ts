// Decides which meme voice speaks, and when. No sound and no DOM here, so the timing rules can be tested.
import { CLIPS, QUIET, RARE, RULES, type Clip, type MemeMode, type Moment } from './memes';
import type { Lang } from './save';

export type Cue = { clip: Clip; caption: string; sting: string[]; wait: number; rare: boolean; cutIn: boolean };

export function createDirector(rand: () => number = Math.random) {
  const bags = new Map<string, Clip[]>(), stings = new Map<Moment, number>(), spoke = new Map<Moment, number>(), last = new Map<string, Clip>();
  const legend = new Set<Moment>(); // moments whose last line was a legendary one
  let busyUntil = -1, busyWith = 0, lastEnd = -99;

  /** A shuffled list that is used up before it starts again, and never starts with the clip that ended the last one. */
  function draw(key: string, from: Clip[]) {
    let bag = (bags.get(key) ?? []).filter((c) => from.includes(c));
    if (!bag.length) {
      bag = [...from];
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && bag[bag.length - 1] === last.get(key)) bag.unshift(bag.pop()!);
    }
    const clip = bag.pop()!;
    bags.set(key, bag); last.set(key, clip);
    return clip;
  }

  return {
    /**
     * Something happened at `now` (seconds). `ready` says whether a clip is loaded and how long it is.
     * Gives back what to play, or null when this moment should stay quiet.
     */
    ask(on: Moment, now: number, mode: MemeMode, lang: Lang, ready: (c: Clip) => number, only?: number): Cue | null {
      if (mode === 'off') return null;
      const rule = RULES[on], speaking = now < busyUntil;
      if (speaking && rule.priority <= busyWith) return null;
      if (now - (spoke.get(on) ?? -999) < rule.cooldown) return null;
      if (rule.priority < 4 && now - lastEnd < (mode === 'full' ? QUIET / 2 : QUIET)) return null;
      const all = CLIPS.filter((c) => c.on === on && c[lang]), asked = only === undefined ? all : all.slice(only, only + 1), have = asked.filter((c) => ready(c) > 0);
      if (!have.length) return null;
      if (rand() >= rule.chance[mode === 'full' ? 1 : 0]) { spoke.set(on, now); return null; } // stay quiet for a whole pause, not only for this frame
      const legends = have.filter((c) => c.rare), plain = have.filter((c) => !c.rare), rare = legends.length > 0 && (!plain.length || (!legend.has(on) && rand() < 1 / RARE));
      if (rare) legend.add(on); else legend.delete(on);
      const clip = rare ? draw(`${on}!`, legends) : draw(on, plain);
      const groups = rule.sting ?? [], was = stings.get(on) ?? -1;
      let pick = Math.floor(rand() * groups.length);
      if (groups.length > 1 && pick === was) pick = (pick + 1) % groups.length;
      stings.set(on, pick);
      const wait = rare ? 0.75 : rule.wait ?? 0, end = now + wait + ready(clip);
      busyUntil = end; busyWith = rule.priority; lastEnd = end;
      spoke.set(on, now);
      return { clip, caption: clip[lang]!, sting: rare ? ['legend'] : groups[pick] ?? [], wait, rare, cutIn: speaking };
    },
    /** Silence was forced (the game was left, or a player was muted). */
    hush() { busyUntil = -1; busyWith = 0; },
  };
}

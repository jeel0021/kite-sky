'use client';
// Every sound of the game on one page: tap a line to hear it. Reads the same lists the game plays from.
import { useEffect, useRef, useState } from 'react';
import { CLIPS, EFFECTS, type Moment } from '@/game/memes';

const WHEN: Record<Moment, string> = {
  cut: 'I cut a kite', streak: 'Two or more cuts in a row', lost: 'My kite is cut', loot: 'I loot a kite', stolen: 'Someone takes my loot', escape: 'Close escape',
  gust: 'Strong gust', idle: 'No wind, or waiting', unlock: 'New terrace unlocked', top3: 'Leaderboard top 3', street: 'Around the roofs', taunt: 'Soundboard, online',
};
type Item = { src: string; text: string; note: string };
const groups: [string, Item[]][] = [
  ...(Object.keys(WHEN) as Moment[]).map((on): [string, Item[]] => [WHEN[on], CLIPS.filter((c) => c.on === on).map((c) => ({
    src: `memes/${c.file}`, text: (c.hi ?? c.gu ?? c.en)!, note: [c.hi && 'Hindi', c.en && 'Hinglish', c.gu && 'Gujarati', c.rare && 'legendary'].filter(Boolean).join(', ') }))]),
  ['Effects', EFFECTS.map((f) => ({ src: `fx/${f}`, text: f, note: '' }))],
  ['Music', [{ src: 'day', text: 'Day', note: '' }, { src: 'night', text: 'Night', note: '' }]],
];

export default function Sounds() {
  const player = useRef<HTMLAudioElement | null>(null), queue = useRef<string[]>([]), [now, setNow] = useState('');
  const next = () => {
    const src = queue.current.shift(); setNow(src ?? '');
    if (!src || !player.current) return;
    player.current.src = `/audio/${src}.m4a`; player.current.play().catch(() => {});
    document.getElementById(src)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const stop = () => { queue.current = []; player.current?.pause(); setNow(''); };
  const play = (list: string[]) => { queue.current = [...list]; next(); };
  useEffect(() => { const p = player.current; return () => p?.pause(); }, []);
  return (
    <main className="menu"><section className="panel sounds">
      <audio ref={player} onEnded={next} onError={next} />
      <a className="button" href="/">‹ Manjha Sky</a>
      <h1>All sounds</h1>
      <p>Tap a line to hear it. The name under each line is its file.</p>
      {groups.map(([title, items]) => (
        <div key={title}>
          <h3>{title} <button onClick={() => play(items.map((i) => i.src))}>▶ Play all {items.length}</button></h3>
          <div className="lines">{items.map((i) => (
            <button key={i.src} id={i.src} className={now === i.src ? 'primary' : ''} onClick={() => (now === i.src ? stop() : play([i.src]))}>{i.text}<small>{[i.src.split('/').pop(), i.note].filter(Boolean).join(' · ')}</small></button>
          ))}</div>
        </div>
      ))}
    </section></main>
  );
}

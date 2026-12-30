'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KITES, MANJHAS, PATTERNS, TERRACES, cleanText, cleanDesign, kiteById, manjhaById, type Design, type Pattern } from '@/game/data';
import { translator, type Key } from '@/game/i18n';
import { designOf, loadSave, storeSave, type Save } from '@/game/save';
import { paintKite } from '@/game/textures';
import { initAudio, setVolumes } from '@/game/audio';
import Game, { type Result } from './Game';

export type Mode =
  | { kind: 'online'; terrace: number }
  | { kind: 'festival'; terrace: number }
  | { kind: 'free'; terrace: number }
  | { kind: 'challenge'; terrace: number; seed: number; rival?: Challenge };
export type Challenge = { t: number; s: number; n: string; p: number; k: string; m: string; d: Design };
export type T = ReturnType<typeof translator>;

export const encodeChallenge = (c: Challenge) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(c)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function readChallenge(): Challenge | null {
  try {
    const raw = new URLSearchParams(location.search).get('c');
    if (!raw) return null;
    const bytes = Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
    const c = JSON.parse(new TextDecoder().decode(bytes));
    if (!TERRACES[c.t] || !Number.isFinite(c.s)) return null;
    const kite = kiteById(c.k);
    return { t: c.t, s: c.s, n: cleanText(c.n) || 'Dost', p: Math.max(0, Math.floor(Number(c.p)) || 0), k: kite.id, m: manjhaById(c.m).id, d: cleanDesign(c.d, kite.design) };
  } catch { return null; }
}

type Screen = 'home' | 'online' | 'festival' | 'free' | 'shop' | 'design' | 'board' | 'settings';

export default function App() {
  const [save, setSave] = useState<Save>(loadSave);
  const [screen, setScreen] = useState<Screen>('home');
  const [mode, setMode] = useState<Mode | null>(null);
  const [run, setRun] = useState(0);
  const [challenge, setChallenge] = useState<Challenge | null>(readChallenge);
  const t = useMemo(() => translator(save.lang), [save.lang]);
  const update = (patch: Partial<Save> | ((s: Save) => Partial<Save>)) => setSave((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
  useEffect(() => storeSave(save), [save]);
  useEffect(() => setVolumes(save.sound, save.music), [save.sound, save.music]);
  useEffect(() => { document.documentElement.lang = save.lang; }, [save.lang]);

  const start = (m: Mode) => {
    initAudio(save.sound, save.music);
    setRun((n) => n + 1);
    setMode(m);
  };

  const finish = (r: Result) => update((s) => ({
    coins: s.coins + Math.round(r.score / 5),
    unlocked: r.won && mode?.kind === 'festival' ? Math.max(s.unlocked, Math.min(TERRACES.length - 1, mode.terrace + 1)) : s.unlocked,
  }));

  if (mode) {
    return (
      <Game key={run} mode={mode} save={save} t={t} onFinish={finish}
        onExit={() => setMode(null)}
        onAgain={() => start(mode)}
        onNext={mode.kind === 'festival' && mode.terrace < TERRACES.length - 1 ? () => start({ kind: 'festival', terrace: mode.terrace + 1 }) : undefined} />
    );
  }

  const head = (title: Key) => (
    <header className="head">
      <button className="ghost" onClick={() => setScreen('home')}>‹ {t('back')}</button>
      <h2>{t(title)}</h2>
      <span className="coins">{save.coins} {t('coins')}</span>
    </header>
  );

  return (
    <main className="menu">
      <Backdrop />
      {screen === 'home' && (
        <section className="home">
          <div className="hero">
            <h1>Manjha<br />Sky</h1>
            <p>{t('tagline')}</p>
            <input value={save.name} maxLength={12} placeholder={t('name')} aria-label={t('name')} onChange={(e) => update({ name: e.target.value })} />
            <p className="small">{t('help')}</p>
          </div>
          <nav>
            {challenge && (
              <div className="card">
                <p>{t('challengeFrom', { a: challenge.n, n: challenge.p })}</p>
                <button className="primary" onClick={() => { const c = challenge; setChallenge(null); history.replaceState(null, '', '/'); start({ kind: 'challenge', terrace: c.t, seed: c.s, rival: c }); }}>{t('accept')}</button>
              </div>
            )}
            <button className="primary" onClick={() => setScreen('online')}>{t('online')}</button>
            <button onClick={() => setScreen('festival')}>{t('festival')}</button>
            <button onClick={() => setScreen('free')}>{t('free')}</button>
            <button onClick={() => start({ kind: 'challenge', terrace: Math.floor(Math.random() * (save.unlocked + 1)), seed: Math.floor(Math.random() * 1e9) })}>{t('challenge')}</button>
            <div className="row">
              <button onClick={() => setScreen('shop')}>{t('shop')}</button>
              <button onClick={() => setScreen('design')}>{t('design')}</button>
            </div>
            <div className="row">
              <button onClick={() => setScreen('board')}>{t('board')}</button>
              <button onClick={() => setScreen('settings')}>{t('settings')}</button>
            </div>
          </nav>
        </section>
      )}

      {(screen === 'online' || screen === 'festival' || screen === 'free') && (
        <section className="panel">
          {head('terrace')}
          <div className="grid">
            {TERRACES.map((x) => {
              const locked = screen !== 'online' && x.id > save.unlocked;
              return (
                <button key={x.id} className={`terrace ${x.sky}`} disabled={locked} onClick={() => start({ kind: screen, terrace: x.id })}>
                  <b>{locked ? '🔒 ' : ''}{x.name}</b>
                  <span>{x.city}</span>
                  {screen === 'festival' && <span>{t('goal', { n: x.goal })}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {screen === 'shop' && (
        <section className="panel">
          {head('shop')}
          <div className="grid">
            {[...KITES.map((k) => ({ item: k, kite: true })), ...MANJHAS.map((m) => ({ item: m, kite: false }))].map(({ item, kite }) => {
              const owned = (kite ? save.kites : save.manjhas).includes(item.id);
              const used = (kite ? save.kite : save.manjha) === item.id;
              return (
                <div key={(kite ? 'k' : 'm') + item.id} className="card item">
                  {kite
                    ? <KiteArt design={designOf(save, item.id)} />
                    : <div className="reel" style={{ background: `repeating-linear-gradient(100deg, ${(item as typeof MANJHAS[number]).color} 0 3px, #0005 3px 5px)` }} />}
                  <b>{item.name}</b>
                  <Stats values={'speed' in item ? [['⚡', item.speed, 1.4], ['↑', item.lift, 1.25]] : [['✂', item.power, 1.8], ['🛡', item.tough, 1.55]]} />
                  <button disabled={used || (!owned && save.coins < item.price)}
                    onClick={() => update((s) => {
                      const list = kite ? s.kites : s.manjhas;
                      const next = list.includes(item.id) ? {} : { coins: s.coins - item.price, [kite ? 'kites' : 'manjhas']: [...list, item.id] };
                      return { ...next, [kite ? 'kite' : 'manjha']: item.id };
                    })}>
                    {used ? t('using') : owned ? t('use') : `${t('buy')} · ${item.price}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {screen === 'design' && <section className="panel">{head('design')}<Designer save={save} update={update} t={t} /></section>}
      {screen === 'board' && <section className="panel">{head('board')}<Board t={t} /></section>}
      {screen === 'settings' && (
        <section className="panel narrow">
          {head('settings')}
          <label className="set">{t('lang')}
            <select value={save.lang} onChange={(e) => update({ lang: e.target.value as Save['lang'] })}>
              <option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option>
            </select>
          </label>
          {(['sound', 'music', 'swap'] as const).map((k) => (
            <label key={k} className="set">{t(k)}<input type="checkbox" checked={save[k]} onChange={(e) => update({ [k]: e.target.checked })} /></label>
          ))}
          <button onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>{t('full')}</button>
          <p className="small">{t('keys')}</p>
        </section>
      )}
    </main>
  );
}

function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 8) % 100}%`, top: `${(i * 23 + 6) % 60}%`, background: KITES[i].design.a, animationDelay: `${-i * 1.3}s`, scale: `${0.5 + (i % 3) * 0.3}` }} />)}
    </div>
  );
}

export function KiteArt({ design }: { design: Design }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = (source: HTMLCanvasElement) => { const g = ref.current?.getContext('2d'); g?.clearRect(0, 0, 160, 160); g?.drawImage(source, 0, 0); };
    let live = true;
    const source: HTMLCanvasElement = paintKite(design, 160, () => live && draw(source));
    draw(source);
    return () => { live = false; };
  }, [design.a, design.b, design.pattern, design.text, design.photo]);
  return <canvas ref={ref} width={160} height={160} className="kiteart" />;
}

function Stats({ values }: { values: [string, number, number][] }) {
  return <div className="stats">{values.map(([icon, v, max]) => <span key={icon}>{icon}<i><em style={{ width: `${(v / max) * 100}%` }} /></i></span>)}</div>;
}

function Designer({ save, update, t }: { save: Save; update: (p: Partial<Save>) => void; t: T }) {
  const design = designOf(save);
  const set = (patch: Partial<Design>) => update({ designs: { ...save.designs, [save.kite]: { ...design, ...patch } } });
  const photo = async (file?: File) => {
    if (!file) return;
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) return;
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const m = Math.min(img.width, img.height);
    c.getContext('2d')!.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 160, 160);
    set({ photo: c.toDataURL('image/jpeg', 0.8) });
  };
  return (
    <div className="designer">
      <KiteArt design={design} />
      <div className="controls">
        <b>{kiteById(save.kite).name}</b>
        <div className="row">
          <input type="color" value={design.a} aria-label="colour 1" onChange={(e) => set({ a: e.target.value })} />
          <input type="color" value={design.b} aria-label="colour 2" onChange={(e) => set({ b: e.target.value })} />
        </div>
        <div className="chips">
          {PATTERNS.map((p: Pattern) => <button key={p} className={design.pattern === p ? 'primary' : ''} onClick={() => set({ pattern: p })}>{p}</button>)}
        </div>
        <input value={design.text} maxLength={8} placeholder={t('text')} onChange={(e) => set({ text: e.target.value })} />
        <label className="set">{t('photo')}<input type="file" accept="image/*" onChange={(e) => void photo(e.target.files?.[0])} /></label>
        {design.photo && <button onClick={() => set({ photo: undefined })}>{t('remove')}</button>}
      </div>
    </div>
  );
}

function Board({ t }: { t: T }) {
  const [range, setRange] = useState<'today' | 'week' | 'all'>('today');
  const [terrace, setTerrace] = useState('');
  const [data, setData] = useState<{ rows: { name: string; points: number }[]; saved: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    fetch(`/api/board?range=${range}${terrace && `&terrace=${terrace}`}`).then((r) => r.json()).then((d) => live && setData(d)).catch(() => live && setData({ rows: [], saved: true }));
    return () => { live = false; };
  }, [range, terrace]);
  return (
    <div className="boardlist">
      <div className="row">
        {(['today', 'week', 'all'] as const).map((r) => <button key={r} className={r === range ? 'primary' : ''} onClick={() => setRange(r)}>{t(r)}</button>)}
        <select value={terrace} onChange={(e) => setTerrace(e.target.value)}>
          <option value="">{t('everywhere')}</option>
          {TERRACES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      {!data ? <p>…</p> : data.rows.length ? <ol>{data.rows.map((r, i) => <li key={i}><span>{r.name}</span><b>{r.points}</b></li>)}</ol> : <p>{t('empty')}</p>}
      {data && !data.saved && <p className="small">{t('tempBoard')}</p>}
    </div>
  );
}

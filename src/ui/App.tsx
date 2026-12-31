'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KITES, MANJHAS, artOf, PATTERNS, STICKERS, TERRACES, cleanText, cleanDesign, kiteById, manjhaById, type Design, type Pattern } from '@/game/data';
import { translator, type Key } from '@/game/i18n';
import { designOf, eraseAll, levelsOf, loadSave, storeSave, type Save } from '@/game/save';
import { paintKite } from '@/game/textures';
import { fromServer, wallet, type Wallet } from '@/game/wallet';
import { initAudio, setLevels, setTheme } from '@/game/audio';
import { fullOnPhone, keepCopy, toggleFull, useBars } from './screen';
import type { Result } from './Game';

// The 3D game is large, and the menu does not need it: it is fetched once a player heads for a terrace.
const loadGame = () => import('./Game');
const Game = dynamic(() => loadGame().catch((e) => { location.reload(); throw e; }), { ssr: false, loading: () => <div className="game"><div className="curtain" /></div> });

export type Mode =
  | { kind: 'online'; terrace: number }
  | { kind: 'festival'; terrace: number }
  | { kind: 'free'; terrace: number; /** 1 is about 5 m/s; left out, the terrace has its own */ wind?: number }
  | { kind: 'tutorial'; terrace: number }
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

/** Our other games, on Google Play. */
const MORE = [
  { app: 'com.khanak.game', art: 'khanak', name: 'Khanak', about: 'moreKhanak' },
  { app: 'com.multicodegenius.blockpatch', art: 'block-patch', name: 'Block Patch', about: 'moreBlock' },
  { app: 'com.multicodegenius.shipstream', art: 'slipstream-rush', name: 'Slipstream Rush', about: 'moreSlip' },
] as const;

type Screen = 'home' | 'online' | 'festival' | 'free' | 'shop' | 'design' | 'board' | 'settings' | 'more';

export default function App() {
  const [save, setSave] = useState<Save>(loadSave);
  const [screen, setScreen] = useState<Screen>('home');
  const [mode, setMode] = useState<Mode | null>(null);
  const [run, setRun] = useState(0);
  const [wind, setWind] = useState<number | undefined>();
  const [challenge, setChallenge] = useState<Challenge | null>(readChallenge);
  const bars = useBars(), t = useMemo(() => translator(save.lang), [save.lang]);
  const update = (patch: Partial<Save> | ((s: Save) => Partial<Save>)) => setSave((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
  useEffect(() => storeSave(save), [save]);
  useEffect(() => setLevels(levelsOf(save)), [save.musicVol, save.fxVol, save.voiceVol, save.memeMode, save.lang]);
  useEffect(() => { document.documentElement.lang = save.lang; }, [save.lang]);

  const server = useRef<Wallet | null>(null), runId = useRef<string | undefined>(undefined);
  const heard = (w: Wallet | null) => { if (w) server.current = w; update((s) => fromServer(w, s)); return w; };
  const secret = save.secret, playing = mode?.kind;
  // The name goes along, and comes back with a number when somebody else has it.
  const [taken, setTaken] = useState('');
  const sync = () => {
    const sent = save.name, wish = sent.trim();
    void wallet(secret, 'get', { name: wish }).then((w) => {
      const name = heard(w)?.name;
      if (!name) return;
      setTaken(wish && name !== wish ? wish : '');
      update((s) => (s.name === sent ? { name } : {})); // unless they typed on in the meantime
    });
  };
  useEffect(() => { if (!playing) sync(); }, [secret, playing]);

  const [crowd, setCrowd] = useState<{ playing: number; max: number } | null>(null);
  useEffect(() => {
    if (screen !== 'online' || playing) return;
    let gone = false;
    setCrowd(null);
    void fetch('/api/online').then((r) => (r.ok ? r.json() : null)).then((c) => { if (!gone) setCrowd(c); }).catch(() => {}); // only a hint; the server decides at the door
    return () => { gone = true; };
  }, [screen, playing]);

  useEffect(() => { if (screen !== 'home') loadGame().catch(() => {}); }, [screen]);
  useEffect(() => { void keepCopy(loadGame); }, []);

  // The phone's Back button goes to the menu first, and only from there out of the game.
  const away = !!mode || screen !== 'home';
  useEffect(() => {
    if (!away) { if (history.state?.away) history.back(); return; }
    history.pushState({ away: true }, '');
    const back = () => { setMode(null); setScreen('home'); };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, [away]);

  const start = (m: Mode) => {
    runId.current = undefined;
    if (m.kind === 'festival' || m.kind === 'challenge') void wallet(secret, 'start', { terrace: m.terrace }).then((w) => { runId.current = w?.run; });
    setTheme(TERRACES[m.terrace].sky === 'night'); // first, so that only the right music is fetched
    initAudio(levelsOf(save));
    fullOnPhone();
    setRun((n) => n + 1);
    setMode(m);
  };

  const finish = (r: Result) => {
    if (mode?.kind === 'tutorial') return update({ tutored: true });
    const festival = mode?.kind === 'festival' ? mode.terrace : -1;
    update((s) => ({
      ...(festival >= 0 ? { stars: { ...s.stars, [festival]: Math.max(s.stars[festival] ?? 0, r.stars) } } : {}),
      // With a database the server keeps the coins; without one they stay on this device.
      ...(server.current?.saved ? {} : { coins: s.coins + Math.round((r.cuts * 100 + r.loots * 40) / 5), unlocked: r.won && festival >= 0 ? Math.max(s.unlocked, Math.min(TERRACES.length - 1, festival + 1)) : s.unlocked }),
    }));
    if (mode?.kind !== 'online' && runId.current) void wallet(secret, 'finish', { run: runId.current, cuts: r.cuts, loots: r.loots, won: r.won }).then(heard);
  };
  const take = async (item: { id: string; price: number }, kite: boolean) => {
    const s = save, use = { [kite ? 'kite' : 'manjha']: item.id }, list = kite ? s.kites : s.manjhas;
    if (list.includes(item.id)) return update(use);
    if (server.current?.saved) { const w = await wallet(secret, 'buy', { item: item.id }); if (heard(w)?.ok) update(use); return; }
    if (s.coins >= item.price) update({ ...use, coins: s.coins - item.price, [kite ? 'kites' : 'manjhas']: [...list, item.id] });
  };

  const hide = (name: string, on: boolean) => update((s) => ({ hidden: on ? [...s.hidden.filter((n) => n !== name), name].slice(-200) : s.hidden.filter((n) => n !== name) }));
  const report = (name: string) => { hide(name, true); void wallet(secret, 'report', { name }); };
  const [erase, setErase] = useState<'' | 'ask' | 'busy' | 'failed'>('');
  const forget = async () => {
    setErase('busy');
    // The server first: without the key in this browser nobody could ask for it any more.
    if (!(await wallet(secret, 'forget'))?.ok) return setErase('failed');
    await eraseAll().catch(() => {});
    location.replace('/');
  };

  if (mode) {
    return (
      <Game onHide={hide} onReport={report} key={run} mode={mode} save={save} t={t} onFinish={finish}
        onExit={() => setMode(null)}
        onAgain={() => start(mode)}
        onAlone={() => start({ kind: 'free', terrace: mode.terrace <= save.unlocked ? mode.terrace : 0 })}
        onNext={mode.kind === 'tutorial' ? () => start({ kind: 'festival', terrace: 0 }) : mode.kind === 'festival' && mode.terrace < TERRACES.length - 1 ? () => start({ kind: 'festival', terrace: mode.terrace + 1 }) : undefined} />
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
      {screen === 'home' && (
        <section className="home">
          <div className="hero">
            <h1>Kite<br />Sky</h1>
            <p>{t('tagline')}</p>
            <input value={save.name} maxLength={12} placeholder={t('name')} aria-label={t('name')} onChange={(e) => { setTaken(''); update({ name: e.target.value }); }} onBlur={sync} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            {taken && <p className="small warn" role="status">{t('nameTaken', { a: taken, b: save.name })}</p>}
            <p className="small">{t('help')} <a href={{ en: '/how-to-play', hi: '/hi', gu: '/gu' }[save.lang]}>{t('guide')}</a></p>
            {bars === 'home' && <p className="small">{t('addHome')}</p>}
          </div>
          <nav className={save.tutored ? '' : 'odd'}>
            {challenge && (
              <div className="card">
                <p>{t('challengeFrom', { a: challenge.n, n: challenge.p })}</p>
                <button className="primary" onClick={() => { const c = challenge; setChallenge(null); history.replaceState(null, '', '/'); start({ kind: 'challenge', terrace: c.t, seed: c.s, rival: c }); }}>{t('accept')}</button>
              </div>
            )}
            {!save.tutored && <button className="primary" onClick={() => start({ kind: 'tutorial', terrace: 0 })}>{t('tutorial')}</button>}
            <button className={save.tutored ? 'primary' : ''} onClick={() => setScreen('online')}>{t('online')}</button>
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
            <button onClick={() => setScreen('more')}>{t('more')}</button>
          </nav>
        </section>
      )}

      {(screen === 'online' || screen === 'festival' || screen === 'free') && (
        <section className="panel">
          {head('terrace')}
          {screen === 'free' && <div className="chips" aria-label={t('wind')}>
            {([['windOwn', undefined], ['windCalm', 0.35], ['windLight', 0.6], ['windStrong', 1.5], ['windWild', 2.2]] as const).map(([k, v]) => <button key={k} className={wind === v ? 'primary' : ''} onClick={() => setWind(v)}>{t(k)}</button>)}
          </div>}
          {screen === 'online' && !save.agreed ? <div className="card rules">
            <h3>{t('rulesTitle')}</h3><p>{t('rules')}</p>
            <div className="row"><button className="primary" onClick={() => update({ agreed: true })}>{t('agree')}</button><a className="button" href="/privacy">{t('privacy')}</a></div>
          </div> : <>
          {screen === 'online' && crowd && <p className={crowd.playing >= crowd.max ? 'warn' : 'small crowd'} role="status">{crowd.playing >= crowd.max && `${t('full1')}: `}{t('crowd', { n: crowd.playing, m: crowd.max })}</p>}
          <div className="grid">
            {TERRACES.map((x) => {
              const locked = screen !== 'online' && x.id > save.unlocked;
              return (
                <button key={x.id} className="terrace" style={{ backgroundImage: `linear-gradient(transparent 20%, #0c1322d9), url(/art/far-${x.style}.webp), url(/art/sky-${x.sky}.webp)` }} disabled={locked} onClick={() => start(screen === 'free' ? { kind: 'free', terrace: x.id, wind } : { kind: screen, terrace: x.id })}>
                  <b>{locked ? '🔒 ' : ''}{x.name}</b>
                  <span>{x.city}</span>
                  <span>{screen === 'festival' ? t('goal', { n: x.goal, m: x.loots }) : screen === 'online' ? t('players') : ''}</span>
                  {screen === 'festival' && !locked && <span className="stars">{[1, 2, 3].map((n) => <i key={n} className={n <= (save.stars[x.id] ?? 0) ? 'on' : ''}>★</i>)}</span>}
                </button>
              );
            })}
          </div></>}
        </section>
      )}

      {screen === 'shop' && (
        <section className="panel">
          {head('shop')}
          {server.current && !server.current.saved && <p className="small warn">{t('localCoins')}</p>}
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
                  <Stats values={'speed' in item ? [['⚡', item.speed, 1.4], ['↑', item.lift, 1.25], ['⚖', item.weight, 1.25]] : [['✂', item.power, 1.8], ['🛡', item.tough, 1.55]]} />
                  <button disabled={used || (!owned && save.coins < item.price)}
                    onClick={() => void take(item, kite)}>
                    {used ? t('using') : owned ? t('use') : `${t('buy')} · ${item.price}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {screen === 'design' && <section className="panel">{head('design')}<Designer save={save} update={update} t={t} /></section>}
      {screen === 'board' && <section className="panel">{head('board')}<Board t={t} secret={secret} hidden={save.hidden} onReport={report} /></section>}
      {screen === 'more' && (
        <section className="panel">
          {head('more')}
          <div className="grid">
            {MORE.map((g) => (
              <a key={g.app} className="card more" href={`https://play.google.com/store/apps/details?id=${g.app}`} target="_blank" rel="noopener">
                <img src={`/art/more/${g.art}.webp`} alt="" width={64} height={64} />
                <span><b>{g.name}</b><small>{t(g.about)}</small></span>
                <span className="button">Google Play</span>
              </a>
            ))}
          </div>
        </section>
      )}
      {screen === 'settings' && (
        <section className="panel narrow">
          {head('settings')}
          <label className="set">{t('lang')}
            <select value={save.lang} onChange={(e) => update({ lang: e.target.value as Save['lang'] })}>
              <option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option>
            </select>
          </label>
          {([['musicVol', 'music'], ['fxVol', 'sound'], ['voiceVol', 'voices']] as const).map(([k, name]) => (
            <label key={k} className="set">{t(name)}<input type="range" min={0} max={1} step={0.05} value={save[k]} onChange={(e) => update({ [k]: Number(e.target.value) })} /></label>
          ))}
          <div className="set">{t('memes')}<span className="chips">
            {(['off', 'normal', 'full'] as const).map((m) => <button key={m} className={save.memeMode === m ? 'primary' : ''} aria-pressed={save.memeMode === m} onClick={() => update({ memeMode: m })}>{t(`meme_${m}`)}</button>)}
          </span></div>
          {(['haptics', 'swap'] as const).map((k) => (
            <label key={k} className="set">{t(k)}<input type="checkbox" checked={save[k]} onChange={(e) => update({ [k]: e.target.checked })} /></label>
          ))}
          <label className="set">{t('quality')}
            <select value={save.quality} onChange={(e) => update({ quality: e.target.value as Save['quality'] })}>
              {(['auto', 'low', 'medium', 'high'] as const).map((q) => <option key={q} value={q}>{t(q)}</option>)}
            </select>
          </label>
          <button onClick={() => start({ kind: 'tutorial', terrace: 0 })}>{t('tutorial')}</button>
          {bars === 'home' ? <p className="small">{t('addHome')}</p> : <button onClick={toggleFull}>{t('full')}</button>}
          <p className="small">{t('keys')}</p>
          <a className="button" href="/sounds">♪ {t('allSounds')}</a>
          <a className="button" href="/privacy">{t('privacy')}</a>
          {!erase ? <button onClick={() => setErase('ask')}>{t('forget')}</button> : <div className="card rules" role="alert">
            <p>{t(erase === 'failed' ? 'forgetNo' : 'forgetAsk')}</p>
            <div className="row"><button disabled={erase === 'busy'} onClick={() => void forget()}>{t('forget')}</button><button className="primary" disabled={erase === 'busy'} onClick={() => setErase('')}>{t('back')}</button></div>
          </div>}
          <p className="small">{t('credits')}</p>
        </section>
      )}
    </main>
  );
}

export function KiteArt({ design }: { design: Design }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = (source: HTMLCanvasElement) => { const g = ref.current?.getContext('2d'); g?.clearRect(0, 0, 160, 160); g?.drawImage(source, 0, 0); };
    let live = true;
    const source: HTMLCanvasElement = paintKite(design, 160, () => live && draw(source));
    draw(source);
    const art = artOf(design), img = art && new Image();
    if (img) { img.onload = () => { const g = ref.current?.getContext('2d'); if (live && g) { g.clearRect(0, 0, 160, 160); g.drawImage(img, 0, 0, 160, 160); } }; img.src = `/art/kite-${art}.webp`; }
    return () => { live = false; };
  }, [design.a, design.b, design.pattern, design.text, design.photo, design.sticker]);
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
        <div className="chips" aria-label={t('sticker')}>
          {STICKERS.map((x) => <button key={x || 'none'} className={(design.sticker ?? '') === x ? 'primary' : ''} onClick={() => set({ sticker: x || undefined })}>{x || t('none')}</button>)}
        </div>
        <input value={design.text} maxLength={8} placeholder={t('text')} onChange={(e) => set({ text: e.target.value })} />
        <label className="set">{t('photo')}<input type="file" accept="image/*" onChange={(e) => void photo(e.target.files?.[0])} /></label>
        {design.photo && <button onClick={() => set({ photo: undefined })}>{t('remove')}</button>}
      </div>
    </div>
  );
}

function Board({ t, secret, hidden, onReport }: { t: T; secret: string; hidden: string[]; onReport: (name: string) => void }) {
  const [range, setRange] = useState<'today' | 'week' | 'all'>('today');
  const [terrace, setTerrace] = useState('');
  const [data, setData] = useState<{ rows: { name: string; points: number }[]; me?: { rank: number; of: number } | null; saved: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    // The board knows players by a fingerprint of their secret, never by the secret itself.
    const who = crypto.subtle?.digest('SHA-256', new TextEncoder().encode(secret)).then((d) => [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('')).catch(() => '') ?? Promise.resolve('');
    const ask = () => who.then((pid) => fetch(`/api/board?range=${range}&pid=${pid}${terrace && `&terrace=${terrace}`}`)).then((r) => r.json()).then((d) => live && setData(d)).catch(() => live && setData((old) => old ?? { rows: [], saved: true }));
    void ask();
    const again = setInterval(ask, 5000); // scores move while you look
    return () => { live = false; clearInterval(again); };
  }, [range, terrace, secret]);
  return (
    <div className="boardlist">
      <div className="row">
        {(['today', 'week', 'all'] as const).map((r) => <button key={r} className={r === range ? 'primary' : ''} onClick={() => setRange(r)}>{t(r)}</button>)}
        <select value={terrace} onChange={(e) => setTerrace(e.target.value)}>
          <option value="">{t('everywhere')}</option>
          {TERRACES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      {!data ? <p>…</p> : data.rows.length ? <ol>{data.rows.map((r, i) => <li key={i} className={data.me?.rank === i + 1 ? 'me' : ''}><i>{i + 1}</i><span>{hidden.includes(r.name) && data.me?.rank !== i + 1 ? t('player') : r.name}</span><b>{r.points}</b>{data.me?.rank !== i + 1 && !hidden.includes(r.name) && <button className="ghost flag" aria-label={`${t('report')}: ${r.name}`} title={t('report')} onClick={() => onReport(r.name)}>⚑</button>}</li>)}</ol> : <p>{t('empty')}</p>}
      {data?.me && <p className="small">{t('yourPlace', { n: data.me.rank, m: data.me.of })}</p>}
      {data && !data.saved && <p className="small warn">{t('tempBoard')}</p>}
    </div>
  );
}

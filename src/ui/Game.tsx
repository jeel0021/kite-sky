'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TERRACES, manjhaById } from '@/game/data';
import { play, quiet, setAir, setTheme, shout } from '@/game/audio';
import { designOf, type Save } from '@/game/save';
import { Scene } from '@/game/scene';
import { localSession, onlineSession, type Session } from '@/game/session';
import { MAX_LEN, MIN_LEN, aimAt, type KiteView, type Wind } from '@/game/sim';
import type { Key } from '@/game/i18n';
import { goFull, useBars } from './screen';
import { encodeChallenge, type Mode, type T } from './App';

export type Result = { score: number; cuts: number; loots: number; won: boolean; stars: number };
type Hud = { me?: KiteView; foe?: KiteView; top: KiteView[]; status: Session['status']; left: number; ready: boolean; wind: Wind };
const LIVES = 4, CHALLENGE_TIME = 90;
const GUJARATI = new Set(['Ahmedabad', 'Vadodara', 'Rajkot', 'Surat', 'Khambhat']);
const LESSONS: Key[] = ['tutTap', 'tutDheel', 'tutSteer', 'tutCross', 'tutLoot'];

export default function Game({ mode, save, t, onFinish, onExit, onAgain, onNext }: {
  mode: Mode; save: Save; t: T; onFinish(r: Result): void; onExit(): void; onAgain(): void; onNext?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef({ tugs: 0, pull: false, dheel: false, reel: 0 });
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const kick = useRef<() => void>(() => {});
  const [hud, setHud] = useState<Hud>({ top: [], status: 'connecting', left: CHALLENGE_TIME, ready: false, wind: { x: 0, s: 1 } });
  const [toast, setToast] = useState<{ text: string; big: boolean; id: number } | null>(null);
  const [lesson, setLesson] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState<number | null>(0);
  const [noGl, setNoGl] = useState(false);
  const terrace = TERRACES[mode.terrace], school = mode.kind === 'tutorial';
  // Values that must not restart the game when they change.
  const props = useRef({ save, t, onFinish });
  props.current = { save, t, onFinish };

  const buzz = useCallback((p: number | number[]) => { if (props.current.save.haptics) navigator.vibrate?.(p); }, []);
  const tug = useCallback((down: boolean) => {
    clearTimeout(hold.current);
    input.current.pull = false;
    if (!down) return;
    input.current.tugs++;
    hold.current = setTimeout(() => { input.current.pull = true; }, 220); // keep holding for a steady pull
    play.tug(); buzz(12); kick.current();
  }, [buzz]);
  const dheel = useCallback((on: boolean) => { input.current.dheel = on; }, []);

  useEffect(() => {
    const { save } = props.current;
    const profile = { name: save.name.trim() || 'Patangbaaz', kiteId: save.kite, manjhaId: save.manjha, design: designOf(save) };
    const rival = mode.kind === 'challenge' ? mode.rival : undefined, seed = Date.now() % 1e9;
    let session: Session, gone = false;
    const join = (): Session =>
      mode.kind === 'online' ? onlineSession(mode.terrace, profile, save.secret)
      : mode.kind === 'free' ? localSession({ ...terrace, wind: mode.wind ?? terrace.wind }, profile, { seed, bots: 0 })
      : mode.kind === 'tutorial' ? localSession(terrace, profile, { seed: 7, bots: 1, skill: 0 })
      : mode.kind === 'festival' ? localSession(terrace, profile, { seed, bots: terrace.bots })
      : localSession(terrace, profile, { seed: mode.seed, bots: 2, rival: rival && { name: rival.n, kiteId: rival.k, manjhaId: rival.m, design: rival.d } });

    let scene: Scene;
    try { scene = new Scene(canvas.current!, terrace, save.quality); } catch (e) { console.error(e); setNoGl(true); return; }
    kick.current = () => scene.tug();
    setTheme(terrace.sky === 'night');
    const resize = () => scene.resize();
    addEventListener('resize', resize);
    const tongue = GUJARATI.has(terrace.city) ? 'gu' : 'hi';

    let frame = 0, last = 0, sendIn = 0, hudIn = 0, buzzIn = 0, slow = 0, done = false, wasTouching = false;
    let paid = { score: 0, cuts: 0, loots: 0 }, step = 0, taps = 0, eased = 0, startY = 0, stepAge = 0;
    const next = () => { step++; stepAge = 0; setLesson(step); play.step(); };
    const end = (me: KiteView, won: boolean) => {
      done = true;
      input.current.dheel = input.current.pull = false;
      const r: Result = { score: me.score, cuts: me.cuts, loots: me.loots, won, stars: won ? (me.lost === 0 ? 3 : me.lost === 1 ? 2 : 1) : 0 };
      setResult(r); quiet();
      if (won) { play.cheer(); shout('win', tongue); }
      props.current.onFinish(r);
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const real = Math.min(0.1, (now - last) / 1000);
      last = now;
      slow = Math.max(0, slow - real);
      const dt = real * (done ? 0.35 : slow > 0 ? 0.22 : 1); // a cut plays in slow motion; the sky drifts on behind the result
      const i = input.current;
      sendIn -= real;
      if (i.tugs || i.reel || sendIn <= 0) { taps += i.tugs; session.send({ ...i }); i.tugs = 0; i.reel = 0; sendIn = 1 / 20; }
      const events = session.update(dt);
      const v = session.view;
      if (!v) return;
      const me = v.flyers.find((f) => f.id === session.id);
      const { t } = props.current;
      for (const e of events) {
        const mine = e.by === session.id;
        if (e.type === 'cut') {
          const lost = e.victim === session.id;
          scene.cut(e.at, mine || lost);
          setToast({ id: now, big: mine || lost, text: mine ? t('youCut') : lost ? t('youLost') : t('cut', { a: e.byName, b: e.victimName }) });
          play.cut();
          if ((mine || lost) && mode.kind !== 'online') slow = 0.6;
          if (mine) { play.cheer(); shout('win', tongue); buzz([70, 40, 140]); } else if (lost) { play.sad(); shout('lose', tongue); buzz(220); } else { play.farCheer(); shout('other', tongue); }
          if (school && mine && step === 3) next();
        } else {
          setToast({ id: now, big: false, text: mine ? t('looted') : t('loot', { a: e.byName }) });
          if (mine) { play.loot(); buzz([30, 30, 60]); }
          if (school && mine && step === 4) next();
        }
      }
      if (me?.contact && !wasTouching) { play.touch(); if (Math.random() < 0.6) shout('fight', tongue); }
      wasTouching = !!me?.contact;
      buzzIn -= real;
      if (me?.contact && buzzIn <= 0) { buzz(18); buzzIn = 0.12; }
      if (!done) setAir({ wind: v.wind.s, slide: me && !me.down ? me.slide : 0, tension: me?.tension ?? 0, speed: me?.vel ?? 0, contact: !!me?.contact });
      scene.render(v, session.id, dt);

      if (school && me && !done) {
        stepAge += real;
        const w = session.world!, f = w.flyers.get('me')!, bot = [...w.flyers.values()].find((x) => x.bot);
        f.health = Math.max(f.health, 60); // nobody loses a kite in school
        if (bot) { if (step === 3) {
          // The teacher brings a worn line right across ours and stays there.
          bot.target = 'me'; bot.think = 9; bot.health = Math.min(bot.health, 55);
          // Until the lines meet, the lesson holds our kite in the middle and sweeps the teacher's line across it.
          f.len = Math.max(f.len, 42);
          if (!bot.contact) {
            const [az, el] = aimAt(bot, f), k = Math.min(1, real * 3), hold = Math.min(1, real * 8);
            f.vel = Math.min(f.vel, 2); bot.vel = Math.min(bot.vel, 2);
            f.az += (0.12 - f.az) * hold; f.el += (0.62 - f.el) * hold;
            bot.az += (az - Math.sign(bot.x - f.x) * (0.12 + 0.07 * Math.sin(stepAge * 1.6)) - bot.az) * k; bot.el += (el + 0.03 - bot.el) * k;
          }
        } else if (step < 3) { bot.grace = 1; bot.target = ''; bot.think = 9; } }
        if (step === 0 && taps >= 4) next();
        else if (step === 1) { eased += i.dheel ? real : 0; if (eased > 1.3) { startY = me.y; next(); } }
        else if (step === 2) { startY = Math.min(startY, me.y); if (me.y > startY + 7 || stepAge > 9) next(); }
        else if (step === 4 && stepAge > (v.loose.length ? 7 : 3)) next();
        if (step >= LESSONS.length) end(me, true);
      }
      // Online play has no end, so what was earned is reported as it comes.
      if (mode.kind === 'online' && me && me.score > paid.score) { props.current.onFinish({ score: me.score - paid.score, cuts: me.cuts - paid.cuts, loots: me.loots - paid.loots, won: false, stars: 0 }); paid = { score: me.score, cuts: me.cuts, loots: me.loots }; }
      const left = Math.max(0, CHALLENGE_TIME - v.t);
      if (!done && me && mode.kind === 'festival') { const won = me.cuts >= terrace.goal && me.loots >= terrace.loots; if (won || me.lost >= LIVES + me.loots) end(me, won); }
      if (!done && me && mode.kind === 'challenge' && left === 0) end(me, !rival || me.score > rival.p);
      hudIn -= real;
      if (hudIn <= 0 || events.length) {
        hudIn = 0.1;
        setHud({ me, foe: me?.contact ? v.flyers.find((f) => f.id === me.foe) : undefined, top: [...v.flyers].sort((a, b) => b.score - a.score).slice(0, 5), status: session.status, left, ready: true, wind: v.wind });
      }
    };
    // Nothing moves until everything is ready: the first picture the player sees is already smooth.
    const show = (part: number) => { if (!gone) setLoading(part); };
    void (async () => {
      setLoading(0);
      await scene.load(show); if (gone) return;
      session = join();
      while (!session.view?.flyers.some((f) => f.id === session.id)) { session.update(0); await new Promise((r) => setTimeout(r, 40)); if (gone) return session.close(); }
      await scene.warm(session.view, session.id, show); if (gone) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
      setLoading(null);
    })().catch((e) => { console.error(e); if (!gone) setNoGl(true); });
    return () => { gone = true; cancelAnimationFrame(frame); removeEventListener('resize', resize); clearTimeout(hold.current); quiet(); session?.close(); scene.dispose(); };
  }, [mode, terrace, school, buzz]);

  useEffect(() => {
    const key = (e: KeyboardEvent, down: boolean) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (['Space', 'KeyW', 'KeyS', 'ArrowUp'].includes(e.code)) { e.preventDefault(); if (!e.repeat) tug(down); }
      if (['KeyD', 'ArrowDown', 'ArrowRight'].includes(e.code)) { e.preventDefault(); dheel(down); }
      if (e.code === 'Escape' && down) onExit();
    };
    const down = (e: KeyboardEvent) => key(e, true), up = (e: KeyboardEvent) => key(e, false);
    const release = () => { dheel(false); tug(false); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', release);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', release); };
  }, [tug, dheel, onExit]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(id);
  }, [toast]);

  const share = () => {
    if (mode.kind !== 'challenge' || !result) return '';
    const c = encodeChallenge({ t: mode.terrace, s: mode.seed, n: save.name.trim() || 'Patangbaaz', p: result.score, k: save.kite, m: save.manjha, d: { ...designOf(save), photo: undefined } });
    return `${location.origin}/?c=${c}`;
  };

  const bars = useBars(), me = hud.me;
  const press = (act: (on: boolean) => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); act(true); },
    onPointerUp: () => act(false), onPointerCancel: () => act(false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const kitesLeft = Math.max(0, LIVES + (me?.loots ?? 0) - (me?.lost ?? 0));
  const foe = hud.foe, pench = !!me?.contact && !!foe;
  const word: Key | '' = !pench ? '' : me.len < MIN_LEN + 2 && !me.dheel ? 'shortLine' : me.len > MAX_LEN - 3 && me.dheel ? 'lineOut' : me.slide < 2 ? 'penchStill' : me.health >= foe.health ? 'penchWin' : 'penchLose';
  const tip = result || pench ? '' : // the pench panel says what to do, and the sky stays clear for the crossing
    school && lesson < LESSONS.length ? t(LESSONS[lesson]) : me?.contact ? '' : me && !me.down && me.len < MIN_LEN + 3 ? t('shortLine') : !me || me.down || me.el > 0.62 ? '' : hud.wind.s < 0.5 ? t('calmWind') : hud.wind.s > 1.35 ? t('wildWind') : '';

  return (
    <div className="game">
      <canvas ref={canvas} className="view"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (e.button === 2) dheel(true); else tug(true); }}
        onPointerUp={(e) => { if (e.button === 2) dheel(false); else tug(false); }}
        onPointerCancel={() => { dheel(false); tug(false); }}
        onWheel={(e) => { input.current.reel = Math.sign(e.deltaY); }} />

      <div className="hud top">
        <button className="ghost" onClick={onExit} aria-label={t('menu')}>‹</button>
        {bars && <button className="ghost" onClick={() => void goFull()} aria-label={t('full')}><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></button>}
        <div className="plate">
          <b>{terrace.name}</b><small>{terrace.city}</small>
          {mode.kind === 'festival' && <span className="aim"><em>✂ {me?.cuts ?? 0}/{terrace.goal}</em><em>◈ {me?.loots ?? 0}/{terrace.loots}</em></span>}
          {mode.kind !== 'festival' && !school && <span className="aim"><em>✂ {me?.cuts ?? 0}</em><em>◈ {me?.loots ?? 0}</em></span>}
          {mode.kind === 'festival' && <span className="kitesleft" aria-label={`${t('lives')}: ${kitesLeft}`}>{Array.from({ length: Math.min(8, kitesLeft) }, (_, i) => <i key={i} />)}</span>}
        </div>
        {!school && mode.kind !== 'free' && <div className="score">{me?.score ?? 0}</div>}
        {mode.kind === 'challenge' && <div className="score time">{Math.ceil(hud.left)}s{mode.rival && <small>{mode.rival.n} {mode.rival.p}</small>}</div>}
      </div>

      <div className="hud side">
        <div className="wind"><svg viewBox="-12 -12 24 24" style={{ rotate: `${Math.atan2(hud.wind.s, hud.wind.x * 1.4) * -57.3 + 90}deg` }}><path d="M0-9 6 7 0 3.5-6 7Z" /></svg><span><small>{t('wind')}</small>{(hud.wind.s * 5.2).toFixed(1)} m/s</span></div>
        {mode.kind === 'online' && <ol>{hud.top.map((f) => <li key={f.id} className={f.id === me?.id ? 'me' : ''}><i style={{ background: f.design.a }} />{f.name}<b>{f.score}</b></li>)}</ol>}
      </div>

      {me && !result && (
        <div className={`hud gauges ${save.swap ? 'swap' : ''}`}>
          <label>{t('line')}<b>{Math.round(me.len)} m</b><i><em style={{ width: `${((me.len - MIN_LEN) / (MAX_LEN - MIN_LEN)) * 100}%`, background: manjhaById(me.manjhaId).color }} /></i></label>
          <label>{t('tension')}<b>{Math.min(100, Math.round(me.tension * 85))}%</b><i><em style={{ width: `${Math.min(100, me.tension * 85)}%`, background: me.tension > 0.85 ? '#ff5a4f' : '#f3b63f' }} /></i></label>
        </div>
      )}

{pench && !result && (
        <div className={`hud pench ${word}`}>
          <strong>PENCH</strong>
          <div><span>{t('you')}<i><em style={{ width: `${me.health}%` }} /></i></span><b>×</b><span>{foe.name}<i><em style={{ width: `${foe.health}%` }} /></i></span></div>
          {word && <p>{t(word)}</p>}
        </div>
      )}
      {tip && <div key={tip} className={`hud tip ${school ? 'lesson' : ''}`}>{tip}{school && <span>{LESSONS.map((l, i) => <i key={l} className={i <= lesson ? 'on' : ''} />)}</span>}</div>}
      {toast && !result && <div key={toast.id} className={`hud toast ${toast.big ? 'big' : ''}`}>{toast.text}</div>}

      {!result && (
        <div className={`hud pad ${save.swap ? 'swap' : ''}`}>
          <button className="round dheel" {...press(dheel)}>{t('dheel')}</button>
          <button className="round tug" {...press(tug)}>{t('tug')}</button>
        </div>
      )}

      {mode.kind === 'online' && hud.status !== 'live' && <div className="overlay pass"><p className="tipbox">{t(hud.ready ? 'offline' : 'connecting')}</p></div>}
      <div className={`curtain ${loading === null || noGl ? 'open' : ''}`} style={{ backgroundImage: `linear-gradient(#0b122233, #0b1222cc), url(/art/far-${terrace.style}.webp), url(/art/sky-${terrace.sky}.webp)` }}>
        <h2>{terrace.name}</h2><p>{terrace.city}</p><i><em style={{ transform: `scaleX(${loading ?? 1})` }} /></i><small>{t('loading')}</small>
      </div>
      {noGl && <div className="overlay"><p>WebGL is not available in this browser.</p><button onClick={onExit}>{t('menu')}</button></div>}
      <div className="rotate"><svg viewBox="0 0 48 48"><rect x="15" y="6" width="18" height="34" rx="3" /><path d="M39 18a18 18 0 0 1-6 22M9 30A18 18 0 0 1 15 8" /></svg><p>{t('rotate')}</p></div>

      {result && (
        <div className="overlay">
          <div className="card result">
            <h2>{school ? t('tutDone') : mode.kind === 'festival' ? t(result.won ? 'won' : 'lost') : `${t('score')} ${result.score}`}</h2>
            {mode.kind === 'festival' && result.won && <p className="stars" aria-label={`${result.stars}/3`}>{[1, 2, 3].map((n) => <i key={n} className={n <= result.stars ? 'on' : ''}>★</i>)}</p>}
            {!school && <p>✂ {result.cuts} &nbsp; ◈ {result.loots} &nbsp; +{Math.round((result.cuts * 100 + result.loots * 40) / 5)} {t('coins')}</p>}
            {mode.kind === 'challenge' && (
              <div className="row">
                <a className="button primary" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${t('challengeFrom', { a: save.name.trim() || 'Patangbaaz', n: result.score })} ${share()}`)}`}>{t('share')}</a>
                <button onClick={() => void navigator.clipboard.writeText(share()).then(() => setCopied(true))}>{t(copied ? 'copied' : 'copy')}</button>
              </div>
            )}
            <div className="row">
              {!school && <button onClick={onAgain}>{t('again')}</button>}
              {result.won && onNext && <button className="primary" onClick={onNext}>{t(school ? 'start' : 'next')}</button>}
              <button onClick={onExit}>{t('menu')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

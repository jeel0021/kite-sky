'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TERRACES, manjhaById } from '@/game/data';
import { play, setWind } from '@/game/audio';
import { designOf, type Save } from '@/game/save';
import { Scene } from '@/game/scene';
import { localSession, onlineSession, type Session } from '@/game/session';
import type { KiteView } from '@/game/sim';
import { encodeChallenge, type Mode, type T } from './App';

export type Result = { score: number; won: boolean };
type Hud = { me?: KiteView; top: KiteView[]; status: Session['status']; left: number; ready: boolean };
const LIVES = 3, CHALLENGE_TIME = 90;

export default function Game({ mode, save, t, onFinish, onExit, onAgain, onNext }: {
  mode: Mode; save: Save; t: T; onFinish(r: Result): void; onExit(): void; onAgain(): void; onNext?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef({ tugs: 0, dheel: false, reel: 0 });
  const [hud, setHud] = useState<Hud>({ top: [], status: 'connecting', left: CHALLENGE_TIME, ready: false });
  const [toast, setToast] = useState<{ text: string; big: boolean; id: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const terrace = TERRACES[mode.terrace];
  // Values that must not restart the game when they change.
  const props = useRef({ save, t, onFinish });
  props.current = { save, t, onFinish };

  const tug = useCallback(() => { input.current.tugs++; play.tug(); }, []);
  const dheel = useCallback((on: boolean) => { input.current.dheel = on; }, []);

  useEffect(() => {
    const { save } = props.current;
    const profile = { name: save.name.trim() || 'Patangbaaz', kiteId: save.kite, manjhaId: save.manjha, design: designOf(save) };
    const rival = mode.kind === 'challenge' ? mode.rival : undefined;
    const session: Session =
      mode.kind === 'online' ? onlineSession(mode.terrace, profile, save.secret)
      : mode.kind === 'free' ? localSession(terrace, profile, { seed: Date.now() % 1e9, bots: 0 })
      : mode.kind === 'festival' ? localSession(terrace, profile, { seed: Date.now() % 1e9, bots: terrace.bots })
      : localSession(terrace, profile, { seed: mode.seed, bots: 2, rival: rival && { name: rival.n, kiteId: rival.k, manjhaId: rival.m, design: rival.d } });

    let scene: Scene;
    try { scene = new Scene(canvas.current!, terrace); } catch { setNoGl(true); session.close(); return; }
    const resize = () => scene.resize();
    addEventListener('resize', resize);

    let frame = 0, last = performance.now(), sendIn = 0, hudIn = 0, sawIn = 0, done = false, paid = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const i = input.current;
      sendIn -= dt;
      if (i.tugs || i.reel || sendIn <= 0) { session.send({ ...i }); i.tugs = 0; i.reel = 0; sendIn = 0.1; }
      const events = session.update(dt);
      const v = session.view;
      if (!v) return;
      const me = v.flyers.find((f) => f.id === session.id);
      const { t } = props.current;
      for (const e of events) {
        const mine = e.by === session.id;
        if (e.type === 'cut') {
          const lost = e.victim === session.id;
          setToast({ id: now, big: mine || lost, text: mine ? t('youCut') : lost ? t('youLost') : t('cut', { a: e.byName, b: e.victimName }) });
          if (mine) play.cheer(); else if (lost) play.sad(); else play.cut();
        } else {
          setToast({ id: now, big: false, text: t('loot', { a: e.byName }) });
          if (mine) play.cheer();
        }
      }
      sawIn -= dt;
      if (me?.contact && sawIn <= 0) { play.saw(); sawIn = 0.12; }
      setWind(v.wind.s);
      scene.render(v, session.id, dt);

      // Online play has no end, so coins are paid as points arrive.
      if (mode.kind === 'online' && me && me.score > paid) { props.current.onFinish({ score: me.score - paid, won: false }); paid = me.score; }
      const left = Math.max(0, CHALLENGE_TIME - v.t);
      if (!done && me && mode.kind !== 'online' && mode.kind !== 'free') {
        const won = mode.kind === 'festival' ? me.cuts >= terrace.goal : left === 0 && (!rival || me.score > rival.p);
        const over = mode.kind === 'festival' ? won || me.lost >= LIVES : left === 0;
        if (over) {
          done = true;
          input.current.dheel = false;
          const r = { score: me.score, won };
          setResult(r);
          props.current.onFinish(r);
          cancelAnimationFrame(frame); // freeze the sky behind the result card
        }
      }
      hudIn -= dt;
      if (hudIn <= 0 || events.length) {
        hudIn = 0.12;
        setHud({ me, top: [...v.flyers].sort((a, b) => b.score - a.score).slice(0, 5), status: session.status, left, ready: true });
      }
    };
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', resize); session.close(); scene.dispose(); };
  }, [mode, terrace]);

  useEffect(() => {
    const key = (e: KeyboardEvent, down: boolean) => {
      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') { e.preventDefault(); if (down && !e.repeat) tug(); }
      if (e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'ArrowDown') { e.preventDefault(); dheel(down); }
      if (e.code === 'Escape' && down) onExit();
    };
    const down = (e: KeyboardEvent) => key(e, true), up = (e: KeyboardEvent) => key(e, false);
    const release = () => dheel(false);
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', release);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', release); };
  }, [tug, dheel, onExit]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const share = () => {
    if (mode.kind !== 'challenge' || !result) return '';
    const c = encodeChallenge({ t: mode.terrace, s: mode.seed, n: save.name.trim() || 'Patangbaaz', p: result.score, k: save.kite, m: save.manjha, d: { ...designOf(save), photo: undefined } });
    return `${location.origin}/?c=${c}`;
  };

  const me = hud.me;
  const hold = {
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); dheel(true); },
    onPointerUp: () => dheel(false),
    onPointerCancel: () => dheel(false),
    onLostPointerCapture: () => dheel(false),
  };

  return (
    <div className="game">
      <canvas ref={canvas} className="view"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { if (e.button === 2) dheel(true); else tug(); }}
        onPointerUp={(e) => { if (e.button === 2) dheel(false); }}
        onWheel={(e) => { input.current.reel = Math.sign(e.deltaY); }} />

      <div className="hud top">
        <button className="ghost" onClick={onExit}>‹ {t('menu')}</button>
        <div className="pill"><b>{terrace.name}</b> <span>{terrace.city}</span></div>
        {mode.kind === 'festival' && <div className="pill">{t('goal', { n: terrace.goal })}: <b>{me?.cuts ?? 0}/{terrace.goal}</b> · {t('lives')} <b>{'◆'.repeat(Math.max(0, LIVES - (me?.lost ?? 0)))}</b></div>}
        {mode.kind === 'challenge' && <div className="pill"><b>{Math.ceil(hud.left)}s</b>{mode.rival && ` · ${mode.rival.n}: ${mode.rival.p}`}</div>}
      </div>

      {mode.kind !== 'free' && (
        <ol className="hud scores">
          {hud.top.map((f) => <li key={f.id} className={f.id === me?.id ? 'me' : ''}><i style={{ background: f.design.a }} />{f.name}<b>{f.score}</b></li>)}
        </ol>
      )}

      {me && (
        <div className="hud meters">
          <span>{t('score')} <b>{me.score}</b></span>
          <span>✂ {me.cuts} · 🪁 {me.loots}</span>
          <span style={{ color: manjhaById(me.manjhaId).color }}>{manjhaById(me.manjhaId).name} · {me.len} m</span>
          <div className={`health ${me.contact ? 'hot' : ''}`}><i style={{ width: `${me.health}%` }} /></div>
        </div>
      )}

      {me?.contact && <div className="hud pench">{t('pench')}</div>}
      {toast && <div key={toast.id} className={`hud toast ${toast.big ? 'big' : ''}`}>{toast.text}</div>}

      {!result && (
        <div className={`hud pad ${save.swap ? 'swap' : ''}`}>
          <button className="round dheel" {...hold} onContextMenu={(e) => e.preventDefault()}>{t('dheel')}</button>
          <button className="round tug" onPointerDown={(e) => { e.preventDefault(); tug(); }} onContextMenu={(e) => e.preventDefault()}>{t('tug')}</button>
        </div>
      )}

      {mode.kind === 'online' && hud.status !== 'live' && <div className="overlay pass"><p>{t(hud.ready ? 'offline' : 'connecting')}</p></div>}
      {noGl && <div className="overlay"><p>WebGL is not available in this browser.</p><button onClick={onExit}>{t('menu')}</button></div>}
      <div className="rotate">⟳ {t('rotate')}</div>

      {result && (
        <div className="overlay">
          <div className="card result">
            <h2>{mode.kind === 'festival' ? t(result.won ? 'won' : 'lost') : `${t('score')}: ${result.score}`}</h2>
            {mode.kind === 'festival' && <p>{t('score')}: {result.score}</p>}
            <p>+{Math.round(result.score / 5)} {t('coins')}</p>
            {mode.kind === 'challenge' && (
              <div className="row">
                <a className="button primary" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${t('challengeFrom', { a: save.name.trim() || 'Patangbaaz', n: result.score })} ${share()}`)}`}>{t('share')}</a>
                <button onClick={() => void navigator.clipboard.writeText(share()).then(() => setCopied(true))}>{t(copied ? 'copied' : 'copy')}</button>
              </div>
            )}
            <div className="row">
              <button onClick={onAgain}>{t('again')}</button>
              {result.won && onNext && <button className="primary" onClick={onNext}>{t('next')}</button>}
              <button onClick={onExit}>{t('menu')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

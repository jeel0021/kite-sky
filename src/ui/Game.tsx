'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TERRACES, manjhaById } from '@/game/data';
import { loadMemes, meme, penchDrums, play, quiet, setAir, setEar, setTheme } from '@/game/audio';
import { RULES, TAUNT_PAUSE, linesOf, type Moment } from '@/game/memes';
import { designOf } from '@/game/save';
import { feel, FIRM, SOFT } from './feel';
import { createVoice, type VoiceState } from '@/game/voice';
import { hide, report, update, useSave } from './state';
import { Scene } from '@/game/scene';
import { localSession, onlineSession, type Session } from '@/game/session';
import { MAX_LEN, MIN_LEN, SPOTS, aimAt, type KiteView, type Wind } from '@/game/sim';
import type { Key } from '@/game/i18n';
import { goFull, useBars } from './screen';
import { encodeChallenge, type Mode, type T } from './App';

export type Result = { score: number; cuts: number; loots: number; won: boolean; stars: number };
type Hud = { me?: KiteView; foe?: KiteView; /** the best on this terrace, and always us */ top: (KiteView & { place: number })[]; /** what flies where round us: across and ahead, 1 is far */ dots: { x: number; y: number; c: string; kind: 'kite' | 'foe' | 'loose' }[]; people: KiteView[]; status: Session['status']; canTalk?: boolean; left: number; ready: boolean; wind: Wind };
/** The shortest time (ms) that letting line run lasts: longer than the server takes between two looks at the hands. */
const TOUCHED = 80;
const LIVES = 4, CHALLENGE_TIME = 90;
const LESSONS: Key[] = ['tutTap', 'tutDheel', 'tutSteer', 'tutCross', 'tutLoot'];

const Mic = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;

export default function Game({ mode, t, onFinish, onExit, onAgain, onAlone, onNext }: {
  mode: Mode; t: T; onFinish(r: Result): void; onExit(): void; onAgain(): void; onAlone(): void; onNext?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef({ tugs: 0, pull: false, dheel: false, reel: 0, land: false });
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const kick = useRef<() => void>(() => {}), fire = useRef<() => void>(() => {}); // `fire` hands the input over at once, without waiting for the next picture
  const easing = useRef({ since: 0, end: undefined as ReturnType<typeof setTimeout> | undefined });
  const [hud, setHud] = useState<Hud>({ top: [], dots: [], people: [], status: 'connecting', left: CHALLENGE_TIME, ready: false, wind: { x: 0, s: 1 } });
  const [toast, setToast] = useState<{ text: string; big: boolean; rare?: boolean; rank?: number; id: number } | null>(null);
  const [gain, setGain] = useState(0); // when we last caught a kite
  const [said, setSaid] = useState<{ text: string; id: number } | null>(null); // what a neighbour just shouted
  const [board, setBoard] = useState(false), [resting, setResting] = useState(false);
  const taunt = useRef<(n: number) => void>(() => {});
  // Voice chat. The button is there only when the server offers it.
  const [voice, setVoice] = useState<VoiceState>('off'), [asking, setAsking] = useState(false), [live, setLive] = useState(false), [talkers, setTalkers] = useState<string[]>([]);
  const line = useRef<ReturnType<typeof createVoice>>(undefined), callIn = useRef<(on: boolean) => void>(() => {});
  const talk = useCallback((on: boolean) => { if (on) feel(SOFT); line.current?.talk(on); }, []);
  const [lesson, setLesson] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState<number | null>(0);
  const [noGl, setNoGl] = useState(false);
  const terrace = TERRACES[mode.terrace], school = mode.kind === 'tutorial';
  // Values that must not restart the game when they change.
  const save = useSave(), props = useRef({ save, t, onFinish });
  props.current = { save, t, onFinish };

  const tug = useCallback((down: boolean) => {
    clearTimeout(hold.current);
    input.current.pull = false;
    if (!down) return fire.current();
    input.current.tugs++;
    fire.current();
    hold.current = setTimeout(() => { input.current.pull = true; fire.current(); }, 220); // keep holding for a steady pull
    play.tug(); feel(SOFT); kick.current();
  }, []);
  const dheel = useCallback((on: boolean) => {
    const e = easing.current, now = performance.now(), set = () => { input.current.dheel = on; fire.current(); };
    clearTimeout(e.end);
    if (on) { e.since = now; if (!input.current.dheel) feel(SOFT); set(); }
    else if (now - e.since < TOUCHED) e.end = setTimeout(set, TOUCHED - (now - e.since)); // a quick touch still lets a little line out
    else set();
  }, []);
  // Which fingers are on what: lifting one never lets go of what another still holds.
  const fingers = useRef(new Map<number | string, (on: boolean) => void>());
  const touch = useCallback((id: number | string, act: (on: boolean) => void) => { fingers.current.set(id, act); act(true); }, []);
  const lift = useCallback((id: number | string) => { const act = fingers.current.get(id); fingers.current.delete(id); if (act && ![...fingers.current.values()].includes(act)) act(false); }, []);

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
    // Follows the canvas itself: phones turn, and browser bars come and go, without always telling the window in time.
    const room = new ResizeObserver(() => scene.resize()); room.observe(canvas.current!);
    const roof = () => { const s = SPOTS[1 + Math.floor(Math.random() * (SPOTS.length - 1))]; return { x: s.x, y: s.y + 1.6, z: s.z }; };
    /** Let a voice comment on what happened. Returns its caption, or nothing when it stays quiet. */
    const say = (on: Moment, at = roof(), only?: number) => {
      const cue = meme(on, at, only), party = cue && RULES[on].party;
      if (party) scene.party(cue.rare ? party * 1.8 : party);
      return cue;
    };
    const mutter = (on: Moment) => { const cue = say(on); if (cue) setSaid({ id: performance.now(), text: cue.caption }); };
    let streak = 0, still = 0, calm = 0, lowWind = 9, streetIn = 6, freed = -1, worst = 100, crooked = false, landing = false;

    let frame = 0, last = 0, sendIn = 0, hudIn = 0, buzzIn = 0, slow = 0, done = false, wasTouching = false;
    let paid = { score: 0, cuts: 0, loots: 0 }, step = 0, taps = 0, tapped = 0, eased = 0, startY = 0, stepAge = 0;
    const next = () => { step++; stepAge = 0; setLesson(step); play.step(); };
    const end = (me: KiteView, won: boolean) => {
      done = true;
      input.current.dheel = input.current.pull = false;
      const r: Result = { score: me.score, cuts: me.cuts, loots: me.loots, won, stars: won ? (me.lost === 0 ? 3 : me.lost === 1 ? 2 : 1) : 0 };
      setResult(r); quiet(); feel(won ? [60, 50, 60, 50, 160] : FIRM);
      if (won) {
        const fresh = mode.kind === 'festival' && mode.terrace >= props.current.save.unlocked && mode.terrace < TERRACES.length - 1, cue = fresh ? say('unlock') : null;
        if (cue) setSaid({ id: performance.now(), text: cue.caption }); else play.cheer();
      }
      props.current.onFinish(r);
    };

    let skip = false, told = '';
    const hand = () => { const i = input.current; told = `${i.pull}${i.dheel}`; taps += i.tugs; session.send({ ...i }); i.tugs = 0; i.reel = 0; i.land = false; sendIn = 1 / 20; };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (scene.pace > 1 && (skip = !skip)) return;
      const real = Math.min(0.1, (now - last) / 1000);
      last = now;
      slow = Math.max(0, slow - real);
      const dt = real * (done ? 0.35 : slow > 0 ? 0.22 : 1); // a cut plays in slow motion; the sky drifts on behind the result
      const i = input.current;
      sendIn -= real;
      if (i.tugs || i.reel || i.land || `${i.pull}${i.dheel}` !== told || sendIn <= 0) hand();
      const events = session.update(dt);
      const v = session.view;
      if (!v) return;
      const people = v.flyers.filter((f) => !f.bot && f.id !== session.id), { hidden } = props.current.save;
      if (people.some((f) => hidden.includes(f.name))) v.flyers = v.flyers.map((f) => (!f.bot && f.id !== session.id && hidden.includes(f.name) ? { ...f, name: props.current.t('player'), design: { ...f.design, text: '' } } : f));
      const me = v.flyers.find((f) => f.id === session.id);
      if (mode.kind === 'online' && me && me.name !== props.current.save.named) update({ name: me.name, named: me.name }); // the terrace knows our name: no need to ask
      const { t } = props.current;
      if (me && !me.down) { // a good kite that goes crooked in the air, and one that comes back repaired
        if (me.quirk && !crooked && !me.rise) { setToast({ id: now, big: true, text: t('wobbly') }); feel(FIRM); }
        if (!me.quirk && landing && me.rise >= 0) { setToast({ id: now, big: true, text: t('fixed') }); play.step(); }
        crooked = !!me.quirk; landing = me.rise < 0;
      }
      if (mode.kind === 'online') line.current?.hear(people.filter((f) => !hidden.includes(f.name)).map((f) => f.id));
      const { at: ear, to: facing } = scene.ear();
      setEar(ear, facing);
      for (const e of events) {
        if (e.type === 'voice') {
          if (e.token && e.url && e.room) void line.current?.join({ url: e.url, token: e.token, room: e.room });
          else { session.voice?.(false); line.current?.leave(); setToast({ id: now, big: false, text: t('voiceQuiet') }); }
          continue;
        }
        if (e.type === 'taunt') {
          const who = v.flyers.find((f) => f.id === e.id);
          if (!who || e.id === session.id || people.some((f) => f.id === e.id && hidden.includes(f.name))) continue;
          const cue = say('taunt', { x: who.hx, y: who.hy + 1.6, z: who.hz }, e.n), line = cue?.caption ?? linesOf('taunt', props.current.save.lang)[e.n]?.[props.current.save.lang];
          if (line) setSaid({ id: now, text: `${who.name}: ${line}` });
          continue;
        }
        if (e.type === 'rank') {
          if (e.id !== session.id) continue;
          const cue = say('top3');
          setToast({ id: now, big: false, rank: e.rank, text: '' }); if (cue) setSaid({ id: now, text: cue.caption }); else play.cheer();
          continue;
        }
        if (e.type === 'snap') {
          const ours = e.victim === session.id;
          if (ours) { streak = 0; freed = -1; worst = 100; play.cut(); play.sad(); feel([120, 60, 120]); scene.shock(); }
          setToast({ id: now, big: ours, text: ours ? t('kinnaBroke') : t('kinnaOther', { a: v.flyers.find((f) => f.id === e.victim)?.name ?? e.victimName }) });
          continue;
        }
        const mine = e.by === session.id;
        if (e.type === 'cut') {
          const lost = e.victim === session.id;
          if (mine || lost) { freed = -1; worst = 100; }
          streak = lost ? 0 : mine ? streak + 1 : streak;
          play.cut();
          const cue = mine ? say(streak > 1 ? 'streak' : 'cut') : lost ? say('lost') : null;
          scene.cut(e.at, mine || lost);
          setToast({ id: now, big: mine || lost, rare: cue?.rare, text: cue?.caption ?? (mine ? t('youCut') : lost ? t('youLost') : t('cut', { a: e.byName, b: e.victimName })) });
          if ((mine || lost) && mode.kind !== 'online') slow = 0.6;
          if (mine) { if (cue) play.farCheer(); else play.cheer(); feel([70, 40, 140]); } else if (lost) { if (!cue) play.sad(); feel(220); } else play.farCheer();
          if (school && mine && step === 3) next();
        } else {
          const robbed = !mine && (e.cutter === session.id || e.owner === session.id), cue = mine ? say('loot') : robbed ? say('stolen') : null;
          setToast({ id: now, big: false, rare: cue?.rare, text: cue?.caption ?? (mine ? t('looted') : t('loot', { a: e.byName })) });
          if (mine) { if (!cue) play.loot(); feel([30, 30, 60]); if (mode.kind !== 'free' && !school) setGain(now); }
          if (school && mine && step === 4) next();
        }
      }
      if (me && !done) {
        const foe = me.contact ? v.flyers.find((f) => f.id === me.foe) : undefined;
        penchDrums(foe ? me.held : 0, me.tension, foe ? Math.min(me.health, foe.health) : 100);
        // Out of a pench alive with a badly worn line, and it stays that way for a moment: that was close.
        if (me.contact) { worst = Math.min(worst, me.health); freed = 0; }
        else if (freed >= 0 && !me.down && (freed += real) > 0.7) { if (worst < 45) mutter('escape'); freed = -1; worst = 100; }
        if (!school && !me.contact) {
          const s = v.wind.s;
          lowWind = Math.min(lowWind, s);
          if (s > lowWind * 1.35 && s > 0.95) { lowWind = s; mutter('gust'); }
          still = i.pull || i.dheel || taps !== tapped ? 0 : still + real; tapped = taps;
          calm = s < 0.45 ? calm + real : 0;
          if (still > 9 || calm > 4) { still = calm = 0; mutter('idle'); }
          if ((streetIn -= real) < 0) { streetIn = 5 + Math.random() * 6; mutter('street'); }
        }
      }
      if (me?.contact && !wasTouching) { play.touch(); }
      wasTouching = !!me?.contact;
      buzzIn -= real;
      if (me?.contact && buzzIn <= 0) { feel(18); buzzIn = 0.12; }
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
      if (me && me.score < paid.score) paid = { score: me.score, cuts: me.cuts, loots: me.loots }; // the terrace began again
      if (mode.kind === 'online' && me && me.score > paid.score) { props.current.onFinish({ score: me.score - paid.score, cuts: me.cuts - paid.cuts, loots: me.loots - paid.loots, won: false, stars: 0 }); paid = { score: me.score, cuts: me.cuts, loots: me.loots }; }
      const left = Math.max(0, CHALLENGE_TIME - v.t);
      if (!done && me && mode.kind === 'festival') { const won = me.cuts >= terrace.goal && me.loots >= terrace.loots; if (won || me.lost >= LIVES + me.loots) end(me, won); }
      if (!done && me && mode.kind === 'challenge' && left === 0) end(me, !rival || me.score > rival.p);
      hudIn -= real;
      if (hudIn <= 0 || events.length) {
        hudIn = 0.1;
        const order = [...v.flyers].sort((a, b) => b.score - a.score || b.cuts - a.cuts || a.lost - b.lost).map((f, i) => ({ ...f, place: i + 1 })), top = order.slice(0, 5), own = order.find((f) => f.id === session.id);
        if (own && own.place > 5) top[4] = own;
        const dot = (p: { x: number; z: number }) => { const x = p.x - (me?.hx ?? 0), z = p.z - (me?.hz ?? 0), a = Math.atan2(x, -z) - scene.yaw, d = Math.min(1, Math.hypot(x, z) / 100); return { x: Math.sin(a) * d, y: -Math.cos(a) * d }; };
        const dots: Hud['dots'] = [...v.flyers.filter((f) => f.id !== session.id && !f.down).map((f) => ({ ...dot(f), c: f.design.a, kind: (me?.contact && f.id === me.foe) || f.id === me?.risk ? 'foe' as const : 'kite' as const })), ...v.loose.map((l) => ({ ...dot(l), c: '#fbbf24', kind: 'loose' as const }))];
        setHud({ me, foe: me?.contact ? v.flyers.find((f) => f.id === me.foe) : undefined, top, dots, people, status: session.status, canTalk: !!session.canTalk, left, ready: true, wind: v.wind });
      }
    };
    // Nothing moves until everything is ready: the first picture the player sees is already smooth.
    let playing = false; // once the game runs, nothing may bring the loading screen back
    const show = (part: number) => { if (!gone && !playing) setLoading(part); };
    void (async () => {
      setLoading(0);
      await scene.load(show); if (gone) return;
      session = join();
      while (!session.view?.flyers.some((f) => f.id === session.id)) { session.update(0); const { status } = session; setHud((h) => (h.status === status ? h : { ...h, status })); await new Promise((r) => setTimeout(r, 40)); if (gone) return session.close(); }
      await scene.warm(session.view, session.id, show); if (gone) return;
      taunt.current = (n) => {
        const cue = say('taunt', undefined, n), { save: s } = props.current;
        session.taunt?.(n);
        setSaid({ id: performance.now(), text: cue?.caption ?? linesOf('taunt', s.lang)[n]?.[s.lang] ?? '' });
      };
      if (mode.kind === 'online') {
        const say = (k: Key) => setToast({ id: performance.now(), big: false, text: props.current.t(k) });
        line.current = createVoice({
          state: (s) => { setVoice(s); if (s === 'on') say('voiceHold'); }, talkers: setTalkers, live: setLive,
          trouble: (what) => { if (what === 'lost') session.voice?.(false); say(what === 'lost' ? 'voiceLost' : 'voiceDenied'); },
        });
        callIn.current = (on) => { if (on) setVoice('joining'); else line.current?.leave(); session.voice?.(on); };
      }
      last = performance.now(); fire.current = hand;
      frame = requestAnimationFrame(loop);
      playing = true; setLoading(null);
      void loadMemes(props.current.save.lang); // only now: the game itself never waits for a joke
    })().catch((e) => { console.error(e); if (!gone) setNoGl(true); });
    return () => { gone = true; cancelAnimationFrame(frame); room.disconnect(); clearTimeout(hold.current); clearTimeout(easing.current.end); fire.current = () => {}; quiet(); line.current?.leave(); line.current = undefined; session?.close(); scene.dispose(); };
  }, [mode, terrace, school]);

  useEffect(() => {
    const key = (e: KeyboardEvent, down: boolean) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const finger = (act: (on: boolean) => void) => { if (!down) lift(e.code); else if (!e.repeat) touch(e.code, act); }; // two keys for one thing: the other may still be down
      if (['Space', 'KeyW', 'KeyS', 'ArrowUp'].includes(e.code)) { e.preventDefault(); finger(tug); }
      if (['KeyD', 'ArrowDown', 'ArrowRight'].includes(e.code)) { e.preventDefault(); finger(dheel); }
      if (e.code === 'KeyV') finger(talk);
      if (e.code === 'KeyF' && down && !e.repeat) input.current.land = true;
      if (e.code === 'Escape' && down) onExit();
    };
    const down = (e: KeyboardEvent) => key(e, true), up = (e: KeyboardEvent) => key(e, false);
    const release = () => { fingers.current.clear(); dheel(false); tug(false); talk(false); }; // also when a call or another app takes the screen
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', release); document.addEventListener('visibilitychange', release);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', release); document.removeEventListener('visibilitychange', release); };
  }, [tug, dheel, talk, touch, lift, onExit]);

  const press6 = useCallback((n: number) => {
    if (resting) return;
    taunt.current(n); setBoard(false); setResting(true);
  }, [resting]);
  useEffect(() => { if (!resting) return; const id = setTimeout(() => setResting(false), TAUNT_PAUSE + 150); return () => clearTimeout(id); }, [resting]);
  useEffect(() => {
    if (mode.kind !== 'online') return;
    const key = (e: KeyboardEvent) => { const n = Number(e.key) - 1; if (!e.repeat && n >= 0 && n < 6 && (e.target as HTMLElement).tagName !== 'INPUT') press6(n); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [mode.kind, press6]);
  useEffect(() => { if (!said) return; const id = setTimeout(() => setSaid(null), 2600); return () => clearTimeout(id); }, [said]);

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

  const shut = mode.kind === 'online' && (hud.status === 'full' || hud.status === 'down');
  const bars = useBars(), me = hud.me, people = hud.people;
  const press = (act: (on: boolean) => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); touch(e.pointerId, act); },
    onPointerUp: (e: React.PointerEvent) => lift(e.pointerId), onPointerCancel: (e: React.PointerEvent) => lift(e.pointerId),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const kitesLeft = Math.max(0, LIVES + (me?.loots ?? 0) - (me?.lost ?? 0));
  const foe = hud.foe, pench = !!me?.contact && !!foe;
  const frail = !!me && !me.down && me.strain > 0.45; // the kinna will not take much more
  const word: Key | '' = !pench ? '' : frail ? 'kinnaWarn' : me.len < MIN_LEN + 2 && !me.dheel ? 'shortLine' : me.len > MAX_LEN - 3 && me.dheel ? 'lineOut' : me.slide < 2 ? 'penchStill' : me.health >= foe.health ? 'penchWin' : 'penchLose';
  const tip = result || pench || toast?.big ? '' : // the pench panel says what to do, and the sky stays clear for the crossing
    school && lesson < LESSONS.length ? t(LESSONS[lesson]) : me?.contact ? '' : me?.risk ? t('behind') : frail ? t('kinnaWarn') : me && me.rise < 0 ? t('fixing') : me?.rise ? (me.quirk ? t(me.quirk < 0 ? 'crookedLeft' : 'crookedRight') : t('takeoff')) : me && !me.down && me.len < MIN_LEN + 3 ? t('shortLine') : !me || me.down || me.el > 0.62 ? '' : hud.wind.s < 0.5 ? t('calmWind') : hud.wind.s > 1.35 ? t('wildWind') : '';

  return (
    <div className="game">
      <canvas ref={canvas} className="view"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); touch(e.pointerId, e.button === 2 ? dheel : tug); }}
        onPointerUp={(e) => lift(e.pointerId)}
        onPointerCancel={(e) => lift(e.pointerId)}
        onWheel={(e) => { input.current.reel = Math.sign(e.deltaY); }} />

      <div className="hud top">
        <button className="icon" onClick={onExit} aria-label={t('menu')}><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6" /></svg></button>
        {bars === 'tap' && <button className="icon" onClick={() => void goFull()} aria-label={t('full')}><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></button>}
        <div className="plate">
          <b>{terrace.name}{!school && <small>{terrace.city}</small>}</b>
          {!school && <span className="aim"><em>✂&#xFE0E; {me?.cuts ?? 0}{mode.kind === 'festival' && `/${terrace.goal}`}</em><em>◈ {me?.loots ?? 0}{mode.kind === 'festival' && `/${terrace.loots}`}</em></span>}
          {mode.kind === 'festival' && <span className="kitesleft" aria-label={`${t('lives')}: ${kitesLeft}`}>{Array.from({ length: Math.min(8, kitesLeft) }, (_, i) => <i key={i} />)}</span>}
          {!school && mode.kind !== 'free' && <strong className="score">{me?.score ?? 0}</strong>}
        </div>
        {mode.kind === 'challenge' && <div className="time">{Math.ceil(hud.left)}s{mode.rival && <small>{mode.rival.n} {mode.rival.p}</small>}</div>}
      </div>
      <div className="hud notes" aria-live="polite">
        {toast && !toast.big && !result && <div key={toast.id} className="note toast">{toast.rank ? <><b>#{toast.rank}</b>{t('board')} · {t('today')}</> : toast.text}</div>}
        {talkers.length > 0 && !result && <div className="note talks"><Mic />{people.filter((f) => talkers.includes(f.id)).map((f) => f.name).join(', ')}</div>}
        {said && !result && <div key={said.id} className="note said">{said.text}</div>}
      </div>

      {mode.kind === 'online' && !result && (
        <div className={`hud board6 ${save.swap ? 'swap' : ''}`}>
          <button className="icon" aria-expanded={board} aria-label={t('soundboard')} disabled={resting && !board} onClick={() => setBoard(!board)}><svg viewBox="0 0 24 24"><path d="M4 9v6h3l5 4V5L7 9ZM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></svg></button>
          {board && <div>
            {linesOf('taunt', save.lang).slice(0, 6).map((c, n) => <button key={c.file} disabled={resting} onClick={() => press6(n)}>{c[save.lang]}</button>)}
            {people.length > 0 && <p>{t('hideWho')}{people.map((f) => { const off = save.hidden.includes(f.name); return <span key={f.id}>
              <button aria-pressed={off} className={off ? 'off' : ''} onClick={() => hide(f.name, !off)}>{f.name}</button>
              <button onClick={() => { report(f.name); setBoard(false); setToast({ id: Date.now(), big: false, text: t('reported') }); }}>⚑ {t('report')}</button>
            </span>; })}</p>}
            {voice === 'on' && <p><button onClick={() => { callIn.current(false); setBoard(false); }}>{t('voiceLeave')}</button></p>}
          </div>}
        </div>
      )}
      {mode.kind === 'online' && hud.canTalk && !result && !board && (voice === 'on'
        ? <button key="hold" className={`voice ${live ? 'live' : ''} ${save.swap ? 'swap' : ''}`} aria-label={t('voiceHold')} {...press(talk)}><Mic /></button>
        : <button key="join" className={`voice off ${save.swap ? 'swap' : ''}`} disabled={voice === 'joining'} onClick={() => (save.voiced ? callIn.current(true) : setAsking(true))}><Mic />{t(voice === 'joining' ? 'connecting' : 'voice')}</button>)}
      {asking && (
        <div className="overlay" role="dialog" aria-label={t('voiceTitle')}><div className="card voicecard">
          <h2>{t('voiceTitle')}</h2><p>{t('voiceText')}</p>
          <div className="row"><button className="primary" onClick={() => { update({ voiced: true }); setAsking(false); callIn.current(true); }}>{t('voiceJoin')}</button><button onClick={() => setAsking(false)}>{t('voiceNo')}</button></div>
        </div></div>
      )}
      <div className="hud side">
        <div className="wind"><svg viewBox="-12 -12 24 24" style={{ rotate: `${Math.atan2(hud.wind.s, hud.wind.x * 1.4) * -57.3 + 90}deg` }}><path d="M0-9 6 7 0 3.5-6 7Z" /></svg><span><small>{t('wind')}</small>{(hud.wind.s * 5.2).toFixed(1)} m/s</span></div>
        {mode.kind === 'online' && <ol>{hud.top.map((f) => <li key={f.id} className={f.id === me?.id ? 'me' : ''}><small>{f.place}</small><i style={{ background: f.design.a }} /><span>{f.name}</span><b>{f.score}</b></li>)}</ol>}
        {hud.dots.length > 0 && !result && <div className="radar" aria-hidden><svg viewBox="-36 -36 72 72">
          <path d="M0 0-23-26A35 35 0 0 1 23-26Z" fill="#ffffff1c" /><path d="M0-3 2.6 3H-2.6Z" fill="#fafafa" />
          {hud.dots.map((d, i) => <circle key={i} cx={d.x * 30} cy={d.y * 30} r={d.kind === 'foe' ? 4 : 2.8} fill={d.kind === 'loose' ? 'none' : d.c} stroke={d.kind === 'kite' ? '#fffc' : d.kind === 'foe' ? '#f87171' : d.c} strokeWidth={d.kind === 'kite' ? 0.7 : 1.6} />)}
        </svg></div>}
      </div>

      {me && !result && (
        <div className={`hud gauges ${save.swap ? 'swap' : ''} ${frail ? 'frail' : ''}`}>
          <label>{t('line')}<b>{Math.round(me.len)} m</b><i><em style={{ width: `${(Math.max(0, me.len - MIN_LEN) / (MAX_LEN - MIN_LEN)) * 100}%`, background: manjhaById(me.manjhaId).color }} /></i></label>
          <label>{t('tension')}<b>{Math.min(100, Math.round(me.tension * 85))}%</b><i><em style={{ width: `${Math.min(100, me.tension * 85)}%`, background: me.tension > 0.85 ? '#ff5a4f' : '#f3b63f' }} /></i></label>
        </div>
      )}

      {pench && !result && (
        <div className={`hud pench ${word} ${save.swap ? 'swap' : ''}`}>
          <div><span>{t('you')}<i><em style={{ width: `${me.health}%` }} /></i></span><b>PENCH</b><span>{foe.name}<i><em style={{ width: `${foe.health}%` }} /></i></span></div>
          {word && <p>{t(word)}</p>}
        </div>
      )}
      {gain > 0 && !result && <div key={gain} className="hud gain" aria-hidden>+40</div>}
      {me && me.quirk !== 0 && !me.rise && !me.down && !me.contact && !school && !result && <button className="fix" onClick={() => { input.current.land = true; }}>{t('fixIt')}</button>}
      {tip && <div key={tip} className={`hud tip ${school ? 'lesson' : ''}`}>{tip}{school && <span>{LESSONS.map((l, i) => <i key={l} className={i <= lesson ? 'on' : ''} />)}</span>}</div>}
      {toast?.big && !result && !pench && <div key={toast.id} className={`hud moment ${toast.rare ? 'rare' : ''}`}>{toast.text}</div>}

      {!result && (
        <div className={`hud pad ${save.swap ? 'swap' : ''}`}>
          <button className="round dheel" {...press(dheel)}>{t('dheel')}</button>
          <button className="round tug" {...press(tug)}>{t('tug')}</button>
        </div>
      )}

      {mode.kind === 'online' && hud.status !== 'live' && !shut && <div className="overlay pass"><p className="tipbox">{t(hud.ready ? 'offline' : 'connecting')}</p></div>}
      <div className={`curtain ${loading === null || noGl ? 'open' : ''}`} style={{ backgroundImage: `linear-gradient(#0b122233, #0b1222cc), url(/art/far-${terrace.style}.webp), url(/art/sky-${terrace.sky}.webp)` }}>
        <h2>{terrace.name}</h2><p>{terrace.city}</p><i><em style={{ transform: `scaleX(${loading ?? 1})` }} /></i><small>{t('loading')}</small>
      </div>
      {shut && !noGl && (
        <div className="overlay" role="alert"><div className="card result">
          <h2>{t(hud.status === 'full' ? 'full1' : 'down1')}</h2>
          <p>{t(hud.status === 'full' ? 'full2' : 'down2')}</p>
          <div className="row"><button className="primary" onClick={onAlone}>{t('alone')}</button><button onClick={onExit}>{t('menu')}</button></div>
        </div></div>
      )}
      {noGl && <div className="overlay"><p>WebGL is not available in this browser.</p><button onClick={onExit}>{t('menu')}</button></div>}
      <div className="rotate"><svg viewBox="0 0 48 48"><rect x="15" y="6" width="18" height="34" rx="3" /><path d="M39 18a18 18 0 0 1-6 22M9 30A18 18 0 0 1 15 8" /></svg><p>{t('rotate')}</p></div>

      {result && (
        <div className="overlay">
          <div className="card result">
            <h2>{school ? t('tutDone') : mode.kind === 'festival' ? t(result.won ? 'won' : 'lost') : `${t('score')} ${result.score}`}</h2>
            {mode.kind === 'festival' && result.won && <p className="stars" aria-label={`${result.stars}/3`}>{[1, 2, 3].map((n) => <i key={n} className={n <= result.stars ? 'on' : ''}>★</i>)}</p>}
            {!school && <p>✂&#xFE0E; {result.cuts} &nbsp; ◈ {result.loots} &nbsp; +{Math.round((result.cuts * 100 + result.loots * 40) / 5)} {t('coins')}</p>}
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

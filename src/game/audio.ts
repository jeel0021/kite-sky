// Sound. The music and most stings were made for this game (scripts/memes); docs/audio-credits.md lists every file.
// The wind, the reel and the rasp of a pench are made live with WebAudio, so they follow the line.
import { createDirector, type Cue } from './director';
import { CLIPS, EFFECTS, RULES, type Clip, type MemeMode, type Moment } from './memes';
import type { Lang } from './save';

let clicks: AudioContext | undefined;
/** The small sound of a button. It also works in the menu, before the game's own sound has started. */
export function tap(firm: boolean, volume: number) {
  if (!volume || typeof AudioContext === 'undefined') return;
  const c = ctx ?? (clicks ??= new AudioContext()), o = c.createOscillator(), g = c.createGain();
  void c.resume();
  const t = c.currentTime, long = firm ? 0.09 : 0.035;
  o.frequency.setValueAtTime(firm ? 240 : 1100, t); o.frequency.exponentialRampToValueAtTime(firm ? 80 : 520, t + long);
  g.gain.setValueAtTime((firm ? 0.4 : 0.09) * volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + long + 0.01);
}

/** Volumes are 0 to 1. */
export type Levels = { music: number; fx: number; voice: number; mode: MemeMode; lang: Lang };
let ctx: AudioContext | undefined;
let sfx: GainNode, music: GainNode, duck: GainNode, voice: GainNode, drums: GainNode, noiseBuf: AudioBuffer;
let levels: Levels = { music: 0.7, fx: 1, voice: 1, mode: 'normal', lang: 'en' };
type Bed = { gain: GainNode; filter: BiquadFilterNode };
let wind: Bed, reel: Bed, flutter: Bed, rasp: Bed, crowd: Bed;
const beds: AudioBufferSourceNode[] = [];
let tune: AudioBufferSourceNode | undefined, wanted: 'day' | 'night' = 'day', playing = '';
/** Seconds in one round of each tune. The files are a little longer, so the loop never meets the silence an encoder adds at the ends. */
const ROUND = { day: (96 * 60) / 118, night: (64 * 60) / 92 };
const loops = new Map<string, Promise<AudioBuffer>>();

function bed(type: BiquadFilterType, freq: number, q: number, wobble = 0, depth = 0): Bed {
  const src = ctx!.createBufferSource(), filter = ctx!.createBiquadFilter(), gain = ctx!.createGain(), trem = ctx!.createGain();
  src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.8 + Math.random() * 0.4;
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q; gain.gain.value = 0;
  if (wobble) { const o = ctx!.createOscillator(), g = ctx!.createGain(); o.frequency.value = wobble; g.gain.value = depth; trem.gain.value = 1 - depth; o.connect(g).connect(trem.gain); o.start(); }
  src.connect(filter).connect(trem).connect(gain).connect(sfx);
  src.start(0, Math.random());
  beds.push(src);
  return { gain, filter };
}

/** Call this from a tap or a key press: browsers only let sound start there. */
export function initAudio(next: Levels) {
  if (typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    sfx = ctx.createGain(); music = ctx.createGain(); duck = ctx.createGain(); voice = ctx.createGain(); drums = ctx.createGain();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.16;
    music.connect(duck).connect(limit); sfx.connect(limit); voice.connect(limit); drums.connect(voice); limit.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    wind = bed('bandpass', 350, 0.6, 0.23, 0.35);
    reel = bed('bandpass', 1500, 5, 38, 0.5); // teeth of the spinning reel
    flutter = bed('highpass', 1700, 0.7, 21, 0.5); // paper in the wind
    rasp = bed('bandpass', 4600, 4, 13, 0.45); // glass thread on glass thread
    crowd = bed('bandpass', 620, 1.4, 3.1, 0.4); // a town full of people, far away
    // A phone call or another app can stop the sound. The next touch brings it back.
    const wake = () => { if (ctx!.state !== 'running') void ctx!.resume(); };
    for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true });
  }
  void ctx.resume();
  setLevels(next);
}
export function setLevels(next: Levels) {
  levels = next;
  if (!ctx) return;
  sfx.gain.value = next.fx;
  voice.gain.value = next.voice;
  music.gain.value = next.music * 0.42;
  if (next.mode === 'off') stopVoice();
  if (next.music) void startTune();
}
export function setTheme(night: boolean) { wanted = night ? 'night' : 'day'; if (ctx) void startTune(); }
async function startTune() {
  if (!ctx || !levels.music || playing === wanted) return;
  const name = (playing = wanted);
  let load = loops.get(name);
  if (!load) loops.set(name, (load = sound(`/audio/${name}.m4a`)));
  try {
    const buffer = await load;
    if (playing !== name) return;
    tune?.stop();
    tune = ctx.createBufferSource(); tune.buffer = buffer; tune.loop = true; tune.loopStart = 0.1; tune.loopEnd = 0.1 + ROUND[name]; tune.connect(music); tune.start(0, 0.1);
  } catch { loops.delete(name); if (playing === name) playing = ''; }
}
async function sound(url: string, keep?: (bytes: ArrayBuffer) => void) {
  const r = await fetch(url, { priority: 'low' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const bytes = await r.arrayBuffer();
  keep?.(bytes.slice(0));
  return ctx!.decodeAudioData(bytes);
}

// ---- Meme voices ----
const pack = new Map<string, AudioBuffer>(), asked = new Set<string>(), director = createDirector();
/** Voices stay as small as they came, and are unpacked when one is said: all of them unpacked take 25 times the memory. */
const voices = new Map<string, { bytes: ArrayBuffer; long: number }>();
/** Fetch the effects and the voices of one language, four at a time. A file that is missing or broken is simply never used. */
export async function loadMemes(lang: Lang) {
  if (!ctx) return;
  const list = [...EFFECTS.map((f) => `fx/${f}`), ...CLIPS.filter((c) => c[lang]).map((c) => `memes/${c.file}`)].filter((f) => !asked.has(f));
  list.forEach((f) => asked.add(f));
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let f = list.shift(); f; f = list.shift()) { try { let bytes: ArrayBuffer; const buffer = await sound(`/audio/${f}.m4a`, (b) => { bytes = b; }); if (f.startsWith('memes/')) voices.set(f, { bytes: bytes!, long: buffer.duration }); else pack.set(f, buffer); } catch (e) { console.warn('Sound left out:', String(e)); } }
  }));
}

let now: { gain: GainNode; sources: AudioBufferSourceNode[] } | undefined;
function stopVoice() {
  if (!ctx || !now) return;
  const t = ctx.currentTime, old = now;
  now = undefined;
  old.gain.gain.cancelScheduledValues(t); old.gain.gain.setTargetAtTime(0, t, 0.012);
  for (const s of old.sources) s.stop(t + 0.08);
  director.hush();
}
type At = { x: number; y: number; z: number };
/** Where the player's head is and which way it looks. */
export function setEar(at: At, to: At) {
  const l = ctx?.listener;
  if (!l) return;
  if (l.positionX) { l.positionX.value = at.x; l.positionY.value = at.y; l.positionZ.value = at.z; l.forwardX.value = to.x; l.forwardY.value = to.y; l.forwardZ.value = to.z; }
  else { l.setPosition(at.x, at.y, at.z); l.setOrientation(to.x, to.y, to.z, 0, 1, 0); } // older Safari and Firefox
}
/** Something happened. Plays the fitting joke at once, or nothing. `roof` is where a neighbour stands, `only` a soundboard button. */
export function meme(on: Moment, roof?: At, only?: number): Cue | null {
  if (!ctx || ctx.state !== 'running' || !levels.voice) return null;
  const t = ctx.currentTime, cue = director.ask(on, t, levels.mode, levels.lang, (c: Clip) => voices.get(`memes/${c.file}`)?.long ?? 0, only);
  if (!cue) return null;
  if (now) { const old = now; old.gain.gain.cancelScheduledValues(t); old.gain.gain.setTargetAtTime(0, t, 0.012); for (const s of old.sources) s.stop(t + 0.08); }
  const gain = ctx.createGain(), sources: AudioBufferSourceNode[] = [], mine = { gain, sources };
  gain.connect(voice);
  let out: AudioNode = gain;
  if (roof && RULES[on].roof) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 9; p.rolloffFactor = 0.55;
    if (p.positionX) { p.positionX.value = roof.x; p.positionY.value = roof.y; p.positionZ.value = roof.z; } else p.setPosition(roof.x, roof.y, roof.z);
    p.connect(gain); out = p;
  }
  const start = (buffer: AudioBuffer | undefined, at: number, level: number) => {
    if (!buffer) return 0;
    const s = ctx!.createBufferSource(), g = ctx!.createGain();
    s.buffer = buffer; g.gain.value = level; s.connect(g).connect(out); s.start(at); sources.push(s);
    return buffer.duration;
  };
  let at = t;
  for (const f of cue.sting) at += start(pack.get(`fx/${f}`), at, 0.62);
  const said = voices.get(`memes/${cue.clip.file}`), long = said?.long ?? 0, end = Math.max(at, t + cue.wait + long);
  now = mine;
  if (said) ctx.decodeAudioData(said.bytes.slice(0)).then((b) => { if (now === mine) start(b, t + cue.wait, 1); }).catch(() => {});
  // The band plays under the voice and comes back when it is done.
  duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.28, t, 0.03); duck.gain.setTargetAtTime(1, end - 0.05, 0.25);
  dispatchEvent(new CustomEvent('meme', { detail: { on, file: cue.clip.file, sting: cue.sting, rare: cue.rare, cutIn: cue.cutIn, start: t, voice: t + cue.wait, end, late: ctx.baseLatency + (ctx.outputLatency || 0) } }));
  return cue;
}

// ---- The tabla of a long pench ----
const THEKA = ['ge', 'na', 'na', 'ge', 'na', 'na', 'ge', 'na'];
let beat = 0, nextBeat = 0, hushed = false;
/** Every frame. `held` is how long the lines have been locked, `left` the health of the weaker line. Just before it parts, everything stops. */
export function penchDrums(held: number, tension: number, left: number) {
  if (!ctx || levels.mode === 'off' || !pack.has('fx/na')) return;
  const t = ctx.currentTime, quietNow = held > 0 && left < 9;
  if (quietNow !== hushed) {
    hushed = quietNow;
    drums.gain.setTargetAtTime(quietNow ? 0 : 1, t, 0.006);
    if (quietNow) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0, t, 0.02); } else duck.gain.setTargetAtTime(1, t + 0.4, 0.3);
  }
  if (held < 1.2 || quietNow) { beat = 0; nextBeat = 0; return; }
  if (!nextBeat) nextBeat = t;
  const pace = Math.min(1, tension * 0.75 + Math.min(1, held / 9) * 0.35 + (1 - left / 100) * 0.25); // tighter line, faster hands
  while (nextBeat < t + 0.06) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), k = THEKA[beat++ % THEKA.length];
    s.buffer = pack.get(`fx/${k}`)!; g.gain.value = (0.3 + pace * 0.35) * (beat % 4 === 1 ? 1 : 0.7); s.connect(g).connect(drums); s.start(nextBeat);
    nextBeat += 0.3 - pace * 0.2;
  }
}

export type Air = { wind: number; slide: number; tension: number; speed: number; contact: boolean };
/** Called every frame with what the line is doing. */
export function setAir(a: Air) {
  if (!ctx) return;
  const t = ctx.currentTime, to = (p: AudioParam, v: number, s = 0.08) => p.setTargetAtTime(v, t, s);
  to(wind.gain.gain, Math.max(0, a.wind - 0.5) * 0.12, 0.3); to(wind.filter.frequency, 260 + a.wind * 320, 0.3);
  to(reel.gain.gain, Math.min(0.32, a.slide * 0.03)); to(reel.filter.frequency, 700 + a.slide * 130);
  to(flutter.gain.gain, Math.min(0.035, 0.004 + a.speed * 0.002));
  to(rasp.gain.gain, a.contact && !hushed ? 0.16 + Math.min(0.25, a.slide * 0.03) : 0, 0.03); to(rasp.filter.frequency, 3200 + a.tension * 2600);
  to(crowd.gain.gain, 0.03, 1);
}
export function quiet() { if (!ctx) return; penchDrums(0, 0, 100); for (const b of [wind, reel, flutter, rasp, crowd]) b.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); }

function tone(type: OscillatorType, from: number, to: number, at: number, dur: number, vol: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  o.connect(g).connect(sfx); o.start(at); o.stop(at + dur);
}
function noise(freq: number, at: number, dur: number, vol: number, q = 3, end = freq) {
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, at); f.frequency.exponentialRampToValueAtTime(end, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  s.connect(f).connect(g).connect(sfx); s.start(at, Math.random()); s.stop(at + dur);
}
const drum = (t: number, low: boolean, v = 1) => { tone('sine', low ? 130 : 260, low ? 52 : 190, t, low ? 0.28 : 0.1, 0.4 * v); noise(low ? 300 : 1900, t, 0.05, 0.25 * v); };
/** Many people at once: vowels from a few detuned voices, with breath. */
function roar(t: number, dur: number, vol: number) {
  for (let i = 0; i < 9; i++) {
    const o = ctx!.createOscillator(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), base = 150 + Math.random() * 230, d = t + Math.random() * 0.25;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(base, d); o.frequency.linearRampToValueAtTime(base * 1.35, d + dur * 0.3); o.frequency.linearRampToValueAtTime(base * 0.95, d + dur);
    f.type = 'bandpass'; f.Q.value = 3.5; f.frequency.value = 650 + Math.random() * 600;
    g.gain.setValueAtTime(0.0001, d); g.gain.linearRampToValueAtTime(vol * 0.09, d + 0.12); g.gain.exponentialRampToValueAtTime(0.0008, d + dur);
    o.connect(f).connect(g).connect(sfx); o.start(d); o.stop(d + dur);
  }
  noise(1100, t, dur, vol * 0.3, 0.8);
}
const live = (fn: (t: number) => void) => () => { if (ctx && ctx.state === 'running') fn(ctx.currentTime); };
export const play = {
  tug: live((t) => { noise(1300, t, 0.09, 0.35, 2, 600); tone('triangle', 210 + Math.random() * 40, 120, t, 0.07, 0.08); }),
  touch: live((t) => { tone('triangle', 1400, 900, t, 0.09, 0.12); noise(5200, t, 0.08, 0.3); }),
  cut: live((t) => { noise(6200, t, 0.05, 0.9, 1); tone('sawtooth', 1500, 140, t, 0.16, 0.12); noise(2600, t + 0.03, 0.35, 0.3, 1, 700); }),
  cheer: live((t) => { roar(t + 0.1, 2, 1); [0, 0.18, 0.27, 0.45, 0.63, 0.72, 0.9].forEach((d, i) => drum(t + 0.15 + d, i % 3 === 0)); }),
  farCheer: live((t) => roar(t, 1.2, 0.3)),
  loot: live((t) => { [660, 880, 1175].forEach((f, i) => tone('triangle', f, f * 1.01, t + i * 0.08, 0.28, 0.14)); roar(t, 0.9, 0.5); }),
  sad: live((t) => { tone('sine', 380, 130, t, 0.8, 0.2); roar(t + 0.1, 0.9, 0.35); }),
  step: live((t) => [784, 1047].forEach((f, i) => tone('triangle', f, f, t + i * 0.09, 0.22, 0.12))),
};

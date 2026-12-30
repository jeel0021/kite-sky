// Sound. Music is two loops composed for this game (scripts/music). Everything else is made live with WebAudio, so the
// wind, the reel and the rasp of a pench follow the line. Neighbours shout with the device's own Indian voices.
let ctx: AudioContext | undefined;
let sfx: GainNode, music: GainNode, noiseBuf: AudioBuffer, soundOn = true;
type Bed = { gain: GainNode; filter: BiquadFilterNode };
let wind: Bed, reel: Bed, flutter: Bed, rasp: Bed, crowd: Bed;
const beds: AudioBufferSourceNode[] = [];
let tune: AudioBufferSourceNode | undefined, wanted: 'day' | 'night' = 'day', playing = '';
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

export function initAudio(sound: boolean, musicOn: boolean) {
  if (typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    sfx = ctx.createGain(); music = ctx.createGain();
    const limit = ctx.createDynamicsCompressor();
    sfx.connect(limit); music.connect(limit); limit.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    wind = bed('bandpass', 350, 0.6, 0.23, 0.35);
    reel = bed('bandpass', 1500, 5, 38, 0.5); // teeth of the spinning reel
    flutter = bed('highpass', 1700, 0.7, 21, 0.5); // paper in the wind
    rasp = bed('bandpass', 4600, 4, 13, 0.45); // glass thread on glass thread
    crowd = bed('bandpass', 620, 1.4, 3.1, 0.4); // a town full of people, far away
  }
  void ctx.resume();
  setVolumes(sound, musicOn);
}
export function setVolumes(sound: boolean, musicOn: boolean) {
  soundOn = sound;
  if (!ctx) return;
  sfx.gain.value = sound ? 1 : 0;
  music.gain.value = musicOn ? 0.3 : 0;
  if (musicOn) void startTune();
}
export function setTheme(night: boolean) { wanted = night ? 'night' : 'day'; if (ctx) void startTune(); }
async function startTune() {
  if (!ctx || music.gain.value === 0 || playing === wanted) return;
  const name = (playing = wanted);
  let load = loops.get(name);
  if (!load) loops.set(name, (load = fetch(`/audio/${name}.m4a`).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b))));
  try {
    const buffer = await load;
    if (playing !== name) return;
    tune?.stop();
    tune = ctx.createBufferSource(); tune.buffer = buffer; tune.loop = true; tune.connect(music); tune.start();
  } catch { loops.delete(name); if (playing === name) playing = ''; }
}

export type Air = { wind: number; slide: number; tension: number; speed: number; contact: boolean };
/** Called every frame with what the line is doing. */
export function setAir(a: Air) {
  if (!ctx) return;
  const t = ctx.currentTime, to = (p: AudioParam, v: number, s = 0.08) => p.setTargetAtTime(v, t, s);
  to(wind.gain.gain, Math.max(0, a.wind - 0.5) * 0.12, 0.3); to(wind.filter.frequency, 260 + a.wind * 320, 0.3);
  to(reel.gain.gain, Math.min(0.32, a.slide * 0.03)); to(reel.filter.frequency, 700 + a.slide * 130);
  to(flutter.gain.gain, Math.min(0.035, 0.004 + a.speed * 0.002));
  to(rasp.gain.gain, a.contact ? 0.16 + Math.min(0.25, a.slide * 0.03) : 0, 0.03); to(rasp.filter.frequency, 3200 + a.tension * 2600);
  to(crowd.gain.gain, 0.03, 1);
}
export function quiet() { if (ctx) for (const b of [wind, reel, flutter, rasp, crowd]) b.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); }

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

const SHOUTS: Record<string, { win: string[]; lose: string[]; fight: string[]; other: string[] }> = {
  hi: { win: ['वो काटा!', 'काट दिया रे!', 'शाबाश बेटा!'], lose: ['अरे, कट गई!', 'कोई बात नहीं, दूसरी उड़ा!'], fight: ['खींच! खींच!', 'ढील दे, ढील!'], other: ['पकड़ो पकड़ो!', 'लूट लो!'] },
  gu: { win: ['કાપ્યો છે!', 'એ કાપ્યો!', 'જો જો, લપેટ!'], lose: ['અરે, કપાઈ ગયો!', 'બીજો ચગાવ!'], fight: ['ખેંચ! ખેંચ!', 'ઢીલ આપ, ઢીલ!'], other: ['લૂંટો લૂંટો!', 'પકડ પકડ!'] },
};
let lastShout = 0;
/** A neighbour calls out, if this device has a Hindi or Gujarati voice. Silent otherwise. */
export function shout(kind: 'win' | 'lose' | 'fight' | 'other', prefer: 'gu' | 'hi') {
  if (!soundOn || typeof speechSynthesis === 'undefined' || Date.now() - lastShout < 2500) return;
  const voices = speechSynthesis.getVoices(), find = (l: string) => voices.filter((v) => v.lang.toLowerCase().startsWith(l));
  const lang = find(prefer).length ? prefer : 'hi', own = find(lang);
  if (!own.length) return;
  lastShout = Date.now();
  const list = SHOUTS[lang][kind], u = new SpeechSynthesisUtterance(list[Math.floor(Math.random() * list.length)]);
  u.voice = own[Math.floor(Math.random() * own.length)]; u.lang = u.voice.lang;
  u.rate = 1.15 + Math.random() * 0.2; u.pitch = 0.7 + Math.random() * 0.9; u.volume = kind === 'win' ? 0.8 : 0.5;
  speechSynthesis.speak(u);
}

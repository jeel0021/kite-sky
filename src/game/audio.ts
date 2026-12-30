// Every sound is made here with WebAudio: wind, tugs, line saw, cuts and an original looping tune.
type Ctx = AudioContext;
let ctx: Ctx | undefined;
let sfx: GainNode, music: GainNode, windGain: GainNode, windFilter: BiquadFilterNode, noiseBuf: AudioBuffer;
let timer: ReturnType<typeof setInterval> | undefined;
let beat = 0, next = 0;

export function initAudio(soundOn: boolean, musicOn: boolean) {
  if (typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    sfx = ctx.createGain(); music = ctx.createGain();
    sfx.connect(ctx.destination); music.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuf; wind.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(sfx);
    wind.start();
    next = ctx.currentTime;
    timer = setInterval(schedule, 100);
  }
  void ctx.resume();
  setVolumes(soundOn, musicOn);
}
export function setVolumes(soundOn: boolean, musicOn: boolean) {
  if (!ctx) return;
  sfx.gain.value = soundOn ? 1 : 0;
  music.gain.value = musicOn ? 0.55 : 0;
}

function tone(out: AudioNode, type: OscillatorType, from: number, to: number, at: number, dur: number, vol: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + dur);
}
function noise(out: AudioNode, freq: number, at: number, dur: number, vol: number) {
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 3;
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  s.connect(f).connect(g).connect(out);
  s.start(at, Math.random()); s.stop(at + dur);
}

/** Eight-beat dhol pattern under a slow flute line in a five-note scale. Composed for this game. */
const SCALE = [392, 440, 523.25, 587.33, 698.46, 784];
const TUNE = [0, -1, 2, 3, -1, 2, 1, -1, 3, -1, 4, 5, 4, -1, 2, -1, 1, 2, 3, -1, 1, -1, 0, -1, -1, 2, 4, -1, 3, 2, 0, -1];
function schedule() {
  if (!ctx || ctx.state !== 'running') return;
  const len = 60 / 104 / 2;
  if (next < ctx.currentTime) next = ctx.currentTime;
  while (next < ctx.currentTime + 0.25) {
    const b = beat % 8;
    if (b === 0 || b === 3 || b === 4) tone(music, 'sine', 120, 55, next, 0.22, 0.28);
    if (b === 2 || b === 6 || b === 7) noise(music, 1800, next, 0.07, 0.12);
    const n = TUNE[beat % TUNE.length];
    if (n >= 0 && Math.floor(beat / 64) % 2 === 1) tone(music, 'triangle', SCALE[n], SCALE[n] * 1.004, next, len * 1.8, 0.07);
    beat++; next += len;
  }
}

export function setWind(strength: number) {
  if (!ctx) return;
  windGain.gain.setTargetAtTime(Math.max(0, strength - 0.5) * 0.09, ctx.currentTime, 0.3);
  windFilter.frequency.setTargetAtTime(300 + strength * 350, ctx.currentTime, 0.3);
}
export const play = {
  tug: () => ctx && noise(sfx, 900, ctx.currentTime, 0.1, 0.5),
  saw: () => ctx && noise(sfx, 4200 + Math.random() * 1500, ctx.currentTime, 0.05, 0.25),
  cut: () => { if (!ctx) return; noise(sfx, 3000, ctx.currentTime, 0.25, 0.9); tone(sfx, 'square', 900, 120, ctx.currentTime, 0.2, 0.15); },
  cheer: () => { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(sfx, 'sawtooth', f, f * 1.02, t + i * 0.09, 0.25, 0.09)); noise(sfx, 1100, t, 1.1, 0.3); },
  sad: () => ctx && tone(sfx, 'sine', 400, 150, ctx.currentTime, 0.7, 0.2),
};
export function stopMusic() { if (timer) clearInterval(timer); timer = undefined; void ctx?.close(); ctx = undefined; }

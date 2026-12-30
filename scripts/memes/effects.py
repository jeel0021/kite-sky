"""The stings that go with the meme voices.   python effects.py CC0_DIR OUT_DIR
CC0_DIR holds the Freesound recordings listed in docs/audio-credits.md, named by their number (172446.mp3)."""
import sys
from synth import *
src, out = sys.argv[1:]
cc = lambda n, at=0, d=None: read(f'{src}/{n}.mp3', at, d)
fade = lambda x, a=0.003, r=0.06: x * env(len(x), a, r)
norm = lambda x, p=0.8: x / max(1e-9, np.max(np.abs(x))) * p
def save(name, x, lufs=-18, rate='48k'):
    x = x.x if isinstance(x, Mix) else x
    e = np.abs(x).max(1) if x.ndim > 1 else np.abs(x); on = np.where(e > 0.004 * e.max())[0]; x = x[max(0, on[0] - 60):on[-1] + 400]
    if x.ndim > 1 and name not in ('baraat', 'fanfare'): x = x.mean(1)
    write(f'{out}/{name}.m4a', x, rate, lufs=lufs); print(f'{name:10s}{len(x) / SR:5.2f}s')
def attack(x, near):  # start exactly on the hit
    w = int(0.004 * SR); p = np.convolve(np.abs(x), np.ones(w) / w, 'same'); k = np.argmax(p > near * p.max()); return x[max(0, k - 90):]

m = Mix(1.5); m.add(0, norm(fade(attack(cc(172446, 12.0, 1.6), .45)[:int(1.3 * SR)], r=.4))); m.add(0, dhol_low(.9)); save('dhol-1', m)
m = Mix(1.3); m.add(0, norm(attack(cc(536872), .4))); [m.add(.17 * k + .16, dhol_high(.6 + .1 * k)) for k in range(3)]; m.add(.68, norm(cc(536872))); m.add(.68, dhol_high(1)); save('dhol-2', m)
m = Mix(2.2)  # a roll that climbs, then the brass
at, gap = 0, .13
while at < 1.25: k = at / 1.25; m.add(at, dhol_high(.35 + .65 * k, 300 + 170 * k)); m.add(at, dhol_low(.3 + .5 * k, 66 + 30 * k)); at += gap; gap = max(.045, gap * .93)
for n in (62, 66, 69, 74): m.add(1.3, brass(n, .6), 0, .7)
m.add(1.3, dhol_low(1)); m.add(1.3, clap()); save('roll', m)
wah = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/175409.mp3', '-af', 'atempo=1.9', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
save('trombone', fade(np.frombuffer(wah, '<f4').astype(float), r=.15), -20)
m = Mix(2.6); at = 0
for n, d in ((74, .3), (73, .3), (70, .32), (69, 1.3)): m.add(at, shehnai(n, d, None, 1, 4 if d > 1 else 0)); at += d
save('shehnai', m.room(.25, .8), -20)
m = Mix(1.5); m.add(0, norm(fade(cc(728224)))); m.add(.08, pluck(86, .5)); m.add(.16, pluck(93, .7)); save('cash', m)
t = t_(.9); f = 2350 + 170 * np.sign(np.sin(2 * np.pi * 27 * t)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) + .25 * filt(rng.normal(size=len(t)), 'bandpass', [2000, 5000]); x *= ((t < .28) | ((t > .36) & (t < .85))) * 1.0; save('seeti', fade(filt(x, 'lowpass', 6000)), -21)
m = Mix(2.0)  # lub-dub, faster, faster, then nothing, then a breath out
for k, at in enumerate((0, .42, .78, 1.08)): m.add(at, dhol_low(.8 + .06 * k, 46)); m.add(at + .13, dhol_low(.5, 54))
n = int(.4 * SR); m.add(1.55, filt(rng.normal(size=n), 'bandpass', [500, 2400]) * env(n, .05, .3) * .12); save('heart', m)
save('whoosh', whoosh(1.3), -21)
m = Mix(3.2); chirp = norm(fade(cc(822935, 1.6, 1.2), .03, .1), .5); m.add(0, chirp); m.add(1.35, chirp, .3); save('crickets', m, -26)
save('cooker', fade(cc(536520, 7.15, 1.0), .02, .1), -24)
save('horn', fade(attack(cc(563346), .3)[:int(.95 * SR)], r=.08), -22)
save('rickshaw', fade(cc(815104, 4.1, 1.7), .15, .4), -24)
save('clink', fade(attack(cc(560298), .3)[:int(.9 * SR)], r=.2), -24)
def band(m, at, notes, b, low=True):
    for n, d in notes:
        if n: [m.add(at, brass(n + o, d * b * .92, .8 if o else 1), p, .7) for o, p in ((0, -.2), (-5 if n % 12 in (2, 9) else -4, .25), (12, .05))]
        if low and n: m.add(at, tuba(n - 24, d * b * .8), 0, .8)
        at += d * b
    return at
m = Mix(2.5); b = 60 / 150; band(m, 0, [(62, .33), (62, .33), (62, .34), (66, 1), (69, .5), (66, .5), (74, 2)], b); [m.add(k * b, dhol_low(.9)) for k in (0, 1, 2, 3)]; [m.add(3 * b + k * .06, dhol_high(.3 + k * .06)) for k in range(12)]; save('fanfare', m.room(.18, .7), -17, '64k')
m = Mix(5.6); b = 60 / 138  # the whole wedding procession
band(m, 0, [(74, .5), (74, .5), (78, .5), (74, .5), (72, .5), (71, .5), (69, 1), (67, .5), (71, .5), (74, .5), (76, .5), (74, 2), (69, .5), (71, .5), (72, .5), (74, 1.5)], b)
for k in range(24): m.add(k * b / 2, dhol_low(1) if k % 4 in (0, 3) else dhol_high(.9), .1, .7); m.add(k * b / 2, bell(1), -.4)
for k in range(1, 12, 2): m.add(k * b, clap(), .4, .8)
m.add(.3, norm(cc(752709), .5), 0, .8); m.add(2.6, norm(cc(752709), .5), .3, .7); save('baraat', m.room(.15, .6), -16, '64k')
m = Mix(1.7)  # the rare version announces itself: three fat horn blasts from a festival sound truck
for at, d in ((0, .16), (.22, .16), (.44, .9)): [m.add(at, brass(n, d, 1, 1 if d > .5 else 0), p, .8) for n, p in ((57, -.4), (64, .4), (69, 0), (73, .1))]
m.add(.44, dhol_low(1)); save('legend', m.room(.3, .6), -17)
save('na', tabla_na(), -18); save('ge', tabla_ge(), -18)

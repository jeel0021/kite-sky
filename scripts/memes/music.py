"""The two background loops, composed for this game.   python music.py OUT_DIR
day:   a cheeky wedding band on the roof. Tuba and harmonium, dhol, claps, and a shehnai that teases the brass.
night: a garba round in six. Plucked strings, bamboo flute, dholak and sticks."""
import sys
from synth import *
out = sys.argv[1]
def save(name, mix):
    # A little of the start is repeated at the end, so the player can loop inside the file and never meet the encoder's gap.
    x = np.vstack([mix.x, mix.x[:int(0.3 * SR)]]); write(f'{out}/{name}.m4a', x, '80k', lufs=-17); print(name, 'loop seconds', mix.n / SR)

def line(mix, at, beat, text, play, base, pan=0, vol=1):
    """`text`: scale degree, optional '+' or '-' for octave, ':' length in beats. '.' is a rest."""
    prev = None
    for tok in text.split():
        d, _, ln = tok.partition(':'); ln = float(ln or 1)
        if d != '.':
            o = 12 * d.count('+') - 12 * d.count('-'); note = base + o + int(d.strip('+-')); mix.add(at, play(note, ln * beat * 0.94, prev, vol), pan); prev = note
        else: prev = None
        at += ln * beat

def day():
    bpm = 118; b = 60 / bpm; bars = 24; m = Mix(bars * 4 * b, True); D = 62  # D; scale with flat 7, a bright folk mood
    chords = {'I': (0, [0, 4, 7]), 'VII': (-2, [-2, 2, 5]), 'IV': (5, [0, 5, 9]), 'V': (7, [-1, 2, 7])}
    prog = 'I I VII I  I I IV I  IV IV I I  VII VII V V  I I VII I  IV VII I I'.split()
    for i, c in enumerate(prog):
        at = i * 4 * b; root, tri = chords[c]; full = i >= 4; brk = i in (15, 23)
        for k in range(4):  # oom-pah
            if not (brk and k > 1): m.add(at + k * b, tuba(D - 24 + root + (0 if k % 2 == 0 else (7 if root <= 0 else -5)), b * 0.55), 0, 0.85)
            m.add(at + (k + 0.5) * b, harmonium([D + n for n in tri], b * 0.24), -0.35, 0.95)
        for s, v in ((0, 1), (1.5, .75), (2, .9), (3.25, .6), (3.5, .7)): m.add(at + s * b, dhol_low(v), 0.05, 0.62)
        for s, v in ((.5, .7), (.75, .45), (1, .9), (1.75, .5), (2.5, .7), (2.75, .5), (3, 1), (3.75, .5)): m.add(at + s * b, dhol_high(v), 0.18, 0.4)
        if full:
            for k in (1, 3): m.add(at + k * b, clap(), 0.3, 0.55)
        for k in range(16): m.add(at + k * b / 4 + (0.012 if k % 2 else 0), bell(1 if k % 4 == 2 else .5), -0.5, 0.8 if full else 0.45)
        if brk:
            for k in range(8): m.add(at + (2 + k / 4) * b, dhol_high(.5 + k * .07), 0.18, 0.55); m.add(at + (2 + k / 4) * b, dhol_low(.4 + k * .07), 0, 0.45)
    sh = lambda n, d, p, v: shehnai(n, d, p, v); br = lambda n, d, p, v: brass(n, d, v)
    A = '7:.5 7:.5 9:.5 7:.5 5:.5 4:.5 2:1  4:.5 5:.5 4:.5 2:.5 0:1 .:1  10-:.5 0:.5 2:.5 4:.5 5:.5 4:.5 2:.5 10-:.5  0:1.5 2:.5 0:1 .:1'
    A2 = '7:.5 7:.5 9:.5 7:.5 12:1 10:.5 9:.5  7:.5 9:.5 7:.5 5:.5 4:1 .:1  5:.5 5:.5 9:.5 9:.5 12:.5 9:.5 7:.5 5:.5  4:.5 5:.5 2:.5 4:.5 0:1 .:1'
    B = '12:1.5 9:.5 12:1 9:1  5:.5 9:.5 12:.5 14:.5 12:1 .:1  11:.5 12:.5 7:.5 4:.5 7:1.5 .:.5  4:.5 5:.5 7:.5 9:.5 7:1 .:1'
    line(m, 4 * 4 * b, b, A, sh, D + 12, 0.15, 0.8); line(m, 16 * 4 * b, b, A, sh, D + 12, 0.15, 0.85); line(m, 0, b, A, br, D, -0.1, 0.75)
    line(m, 8 * 4 * b, b, B, br, D, -0.15, 0.85)
    line(m, 12 * 4 * b, b, '10:.5 10:.5 .:.5 10:.5 9:.5 7:.5 5:1  2:.5 5:.5 10:.5 9:.5 7:1 .:1  7:.5 11:.5 14:.5 11:.5 7:1 .:1  7:.5 .:.5 7:.5 .:.5 14:1 .:1', sh, D + 12, 0.15, 0.75)
    line(m, 20 * 4 * b, b, '5:.5 5:.5 9:.5 9:.5 12:.5 9:.5 7:.5 5:.5  2:.5 5:.5 10:.5 9:.5 7:.5 5:.5 4:.5 2:.5  0:.5 0:.5 .:.5 7-:.5 0:1 .:1  0:.5 .:.5 7:.5 .:.5 12:1 .:1', sh, D + 12, 0.15, 0.85)
    line(m, 20 * 4 * b, b, '5:2 9:2  10-:2 5:2  0:1 .:1 0:1 .:1  0:.5 .:.5 7-:.5 .:.5 0:1 .:1', br, D, -0.2, 0.7)
    # The brass laughs at the shehnai in the gaps.
    for bar in (5, 7, 11, 17): 
        for k, n in enumerate((7, 5, 2)): m.add((bar * 4 + 3 + k / 3) * b, brass(D - 12 + n, b * 0.28, 0.8), -0.45, 0.8)
    return m.room(0.14, 0.45)

def night():
    bpm = 92; b = 60 / bpm; bars = 32; m = Mix(bars * 2 * b, True); G = 55  # six eighths to a bar, two beats
    prog = [0, 0, -4, -2, 0, 0, 3, -2, 0, -4, 3, -2, -4, -2, 0, 0] * 2; e = b / 3
    minor = {0: [0, 3, 7], -4: [-4, 0, 3], -2: [-2, 2, 5], 3: [-2, 3, 7]}
    for i, r in enumerate(prog):
        at = i * 2 * b; tri = minor[r]; lift = 8 <= i < 16 or i >= 24
        m.add(at, tuba(G - 12 + r, b * 0.9, 0.7), 0, 0.8); m.add(at + b, tuba(G - 12 + r + (7 if r < 3 else 0), b * 0.6, 0.5), 0, 0.8)
        for k, n in enumerate((tri[0], tri[2], tri[1] + 12, tri[2], tri[1] + 12, tri[2])): m.add(at + k * e, pluck(G + 12 + n, 0.7, 0.8 if k % 3 == 0 else 0.5, 0.6), -0.4 + 0.12 * k, 0.6)
        m.add(at, harmonium([G + n for n in tri], b * 1.9, 0.5), 0.3, 0.7)
        for s, v in ((0, 1), (2, .5), (3, .8), (5, .6)): m.add(at + s * e, tabla_ge(v, 86), 0, 0.5)
        for s, v in ((1, .5), (2, .7), (3, .5), (4, .9), (5, .6)): m.add(at + s * e, tabla_na(v, 392), 0.2, 0.34)
        if lift:
            for s in (0, 3): m.add(at + s * e, clap(0.9), 0.35, 0.45)
            for s in (2, 5): m.add(at + s * e, dhol_high(0.8, 1150), -0.35, 0.22)  # dandiya sticks
        for s in range(6): m.add(at + s * e, bell(1 if s % 3 == 0 else .5), 0.5, 0.6)
    fl = lambda n, d, p, v: flute(n, d, p, v); sh = lambda n, d, p, v: shehnai(n, d, p, v); pl = lambda n, d, p, v: pluck(n, max(d, .5), v, 0.8)
    T1 = '7:2 8:1 7:2 5:1  3:3 5:3  3:2 2:1 0:2 2:1  2-:0 2:3 .:3  7:2 8:1 10:2 8:1  7:3 12:3  10:2 8:1 7:2 5:1  5:3 .:3'.replace('2-:0 ', '')
    T2 = '12:2 10:1 12:2 14:1  15:3 12:3  10:2 12:1 10:2 8:1  7:3 5:3  8:2 7:1 5:2 3:1  5:2 3:1 2:2 3:1  0:5 .:1  .:6'
    line(m, 0, e, T1, fl, G + 24, 0.1, 0.8); line(m, 8 * 2 * b, e, T2, sh, G + 12, -0.05, 0.6); line(m, 16 * 2 * b, e, T1, pl, G + 24, -0.1, 0.9); line(m, 16 * 2 * b, e, T1, fl, G + 12, 0.2, 0.55); line(m, 24 * 2 * b, e, T2, fl, G + 24, 0.1, 0.8); line(m, 24 * 2 * b, e, T2, pl, G + 12, -0.2, 0.6)
    return m.room(0.2, 0.8)
save('day', day()); save('night', night())

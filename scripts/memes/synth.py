"""Instruments made from scratch with numpy, shared by music.py and effects.py. Everything returns mono float arrays at SR."""
import numpy as np, subprocess, wave, os
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
rng = np.random.default_rng(14)
t_ = lambda d: np.arange(int(d * SR)) / SR
midi = lambda n: 440 * 2 ** ((n - 69) / 12)
def filt(x, kind, f, order=2):
    f = np.array(f, float) / (SR / 2)
    return sosfilt(butter(order, np.clip(f, 1e-4, 0.99), kind, output='sos'), x)
def env(n, a=0.005, r=0.05, sustain=1.0, d=0.0):
    e = np.ones(n); A, R = min(n, int(a * SR)), min(n, int(r * SR)); D = int(d * SR)
    if A: e[:A] = np.linspace(0, 1, A)
    if D: k = np.arange(n - A); e[A:] = sustain + (1 - sustain) * np.exp(-k / D)
    if R: e[-R:] *= np.linspace(1, 0, R)
    return e
def osc(freq, harmonics):
    """freq: array of Hz per sample; harmonics: [(multiple, level)]"""
    ph = 2 * np.pi * np.cumsum(freq) / SR
    return sum(l * np.sin(ph * m) for m, l in harmonics if np.max(freq) * m < SR * 0.45)
def glide(f0, f1, n, t=0.05):
    k = np.minimum(1, np.arange(n) / (t * SR)); return f0 * (f1 / f0) ** k

def shehnai(note, d, prev=None, vol=1, sad=0):
    n = int(d * SR); f = glide(midi(prev if prev else note - 1), midi(note), n, 0.07 if prev else 0.05)
    t = np.arange(n) / SR; f = f * (1 + 0.012 * np.sin(2 * np.pi * 5.6 * t) * np.minimum(1, t / 0.25)) * 2 ** (-sad * np.maximum(0, t - d * 0.4) / 12)
    x = osc(f, [(m, 1 / m ** 0.55) for m in range(1, 15)])
    x = 0.25 * x + 0.9 * filt(x, 'bandpass', [1100, 2100]) + 0.6 * filt(x, 'bandpass', [2700, 3900])
    return vol * 0.16 * x * env(n, 0.02, 0.05)
def brass(note, d, vol=1, fall=0):
    n = int(d * SR); t = np.arange(n) / SR
    f = midi(note) * (1 + 0.006 * np.sin(2 * np.pi * 5 * t) * (t > 0.15)) * 2 ** (-fall * np.maximum(0, t / d - 0.5) / 6) * (1 - 0.03 * np.exp(-t * 45))
    x = osc(f, [(m, 1 / m ** 0.8) for m in range(1, 13)]) + osc(f * 1.004, [(m, 0.6 / m ** 0.8) for m in range(1, 13)])
    bright = np.exp(-t * 3) * 0.7 + 0.3
    return vol * 0.13 * (filt(x, 'lowpass', 1300) + bright * 0.8 * filt(x, 'bandpass', [1300, 4200])) * env(n, 0.018, 0.05, 0.75, 0.12)
def tuba(note, d, vol=1):
    n = int(d * SR); f = np.full(n, midi(note)); return vol * 0.36 * filt(osc(f, [(m, 1 / m ** 1.1) for m in range(1, 9)]), 'lowpass', 700) * env(n, 0.012, 0.06, 0.45, 0.12)
def harmonium(notes, d, vol=1):
    n = int(d * SR); out = np.zeros(n)
    for k in notes:
        for det in (0.997, 1.003): out += osc(np.full(n, midi(k) * det), [(m, 1 / m) for m in range(1, 11)])
    return vol * 0.05 * filt(out, 'lowpass', 2600) * env(n, 0.012, 0.04)
def pluck(note, d, vol=1, bright=0.5, decay=0.996):
    n, p = int(d * SR), int(round(SR / midi(note))); buf = rng.uniform(-1, 1, p); buf = bright * buf + (1 - bright) * np.convolve(buf, np.ones(5) / 5, 'same')
    out = np.empty(n)
    i = 0
    while i < n:  # one period at a time: fast enough, and the same as the classic plucked string
        m = min(p, n - i); out[i:i + m] = buf[:m]; buf = decay * 0.5 * (buf + np.roll(buf, 1)); i += p
    return vol * 0.35 * out * env(n, 0.001, 0.03)
def flute(note, d, prev=None, vol=1):
    n = int(d * SR); t = np.arange(n) / SR; f = glide(midi(prev or note), midi(note), n, 0.09) * (1 + 0.009 * np.sin(2 * np.pi * 5 * t) * np.minimum(1, t / 0.35))
    breath = filt(rng.normal(size=n), 'bandpass', [900, 4500]) * 0.05
    return vol * 0.26 * (osc(f, [(1, 1), (2, 0.28), (3, 0.1), (4, 0.04)]) + breath) * env(n, 0.05, 0.08)
def dhol_low(vol=1, f=68):
    n = int(0.42 * SR); t = np.arange(n) / SR; fr = f * (1 + 1.1 * np.exp(-t * 32)); return vol * (0.95 * np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 9) + 0.25 * filt(rng.normal(size=n), 'lowpass', 900) * np.exp(-t * 70))
def dhol_high(vol=1, f=330):
    n = int(0.16 * SR); t = np.arange(n) / SR; x = sum(l * np.sin(2 * np.pi * f * m * t) * np.exp(-t * (28 + 9 * m)) for m, l in ((1, .6), (1.6, .5), (2.3, .35), (3.1, .2)))
    return vol * 0.7 * (x + 0.55 * filt(rng.normal(size=n), 'bandpass', [1800, 6500]) * np.exp(-t * 75))
def tabla_na(vol=1, f=392):
    n = int(0.4 * SR); t = np.arange(n) / SR; return vol * 0.5 * (sum(l * np.sin(2 * np.pi * f * m * t) * np.exp(-t * d) for m, l, d in ((1, .35, 9), (2, .8, 8), (3, .5, 12), (4, .25, 18), (5, .15, 24))) + 0.4 * filt(rng.normal(size=n), 'highpass', 2500) * np.exp(-t * 160))
def tabla_ge(vol=1, f=92):
    n = int(0.5 * SR); t = np.arange(n) / SR; fr = f * (1 + 0.55 * np.minimum(1, t / 0.16) * np.exp(-t * 2)); return vol * 0.8 * (np.sin(2 * np.pi * np.cumsum(fr) / SR) + 0.3 * np.sin(4 * np.pi * np.cumsum(fr) / SR)) * np.exp(-t * 7.5) * env(n, 0.002, 0.05)
def clap(vol=1):
    n = int(0.2 * SR); out = np.zeros(n)
    for k in (0, 0.011, 0.024): s = int(k * SR); out[s:] += rng.normal(size=n - s) * np.exp(-np.arange(n - s) / SR * 60)
    return vol * 0.35 * filt(out, 'bandpass', [900, 3200])
def bell(vol=1):
    n = int(0.07 * SR); return vol * 0.16 * filt(rng.normal(size=n), 'highpass', 6500) * np.exp(-np.arange(n) / SR * 60)
def whoosh(d=1.2, vol=1):
    n = int(d * SR); x = rng.normal(size=n); k = np.sin(np.pi * np.arange(n) / n) ** 1.5; return vol * 0.9 * k * (filt(x, 'bandpass', [250, 800]) + 0.7 * np.roll(k, n // 6) * filt(x, 'bandpass', [900, 2600]))

class Mix:
    def __init__(self, d, loop=False): self.n = int(d * SR); self.x = np.zeros((self.n, 2)); self.loop = loop
    def add(self, at, s, pan=0.0, vol=1.0):
        i = int(at * SR); idx = np.arange(i, i + len(s))
        if self.loop: idx %= self.n
        else: keep = idx < self.n; idx, s = idx[keep], s[keep]
        a = (pan + 1) * np.pi / 4; self.x[idx, 0] += s * vol * np.cos(a) * 1.2; self.x[idx, 1] += s * vol * np.sin(a) * 1.2
    def room(self, amount=0.16, size=0.5):
        n = int(size * SR); k = np.exp(-np.arange(n) / SR * 6 / size)
        for c in (0, 1):
            ir = filt(rng.normal(size=n), 'bandpass', [250, 5500]) * k; ir /= np.sqrt(np.sum(ir ** 2)); w = fftconvolve(self.x[:, c], ir)
            if self.loop: w[:n - 1] += w[self.n:]
            self.x[:, c] += amount * w[:self.n]
        return self
def write(path, x, bitrate='64k', lufs=None, peak=0.84):
    """Soft limit, then AAC. `lufs` matches loudness between files."""
    x = np.asarray(x, float); x = x if x.ndim > 1 else x[:, None]
    g = 1.0
    if lufs is not None: g = 10 ** ((lufs - loudness(x)) / 20)
    else: g = peak / max(1e-9, np.max(np.abs(x)))
    y = x * g; k = 0.6; over = np.abs(y) > k; y[over] = np.sign(y[over]) * (k + (peak - k) * np.tanh((np.abs(y[over]) - k) / (peak - k)))
    raw = (np.clip(y, -1, 1) * 32767).astype('<i2'); tmp = path + '.wav'
    with wave.open(tmp, 'wb') as w: w.setnchannels(x.shape[1]); w.setsampwidth(2); w.setframerate(SR); w.writeframes(raw.tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'aac_at', '-b:a', bitrate, '-movflags', '+faststart', '-map_metadata', '-1', path], check=True); os.remove(tmp)
def loudness(x):
    """Loudness of the loud part, K-weighted roughly like LUFS."""
    m = x.mean(1) if x.ndim > 1 else x; m = filt(m, 'highpass', 60) + 0.6 * filt(m, 'highpass', 1500); w = int(0.1 * SR)
    if len(m) < w: m = np.pad(m, (0, w - len(m)))
    p = np.convolve(m ** 2, np.ones(w) / w, 'valid')[::w // 4]; p = p[p > p.max() * 0.05]; return 10 * np.log10(p.mean() + 1e-12)
def read(path, start=0, dur=None):
    a = ['ffmpeg', '-v', 'error', '-ss', str(start)] + (['-t', str(dur)] if dur else []) + ['-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(a, capture_output=True, check=True).stdout, '<f4').astype(float)

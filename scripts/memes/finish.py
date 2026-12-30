"""Picks the best take of every line and makes the file the game ships.   python finish.py WORK_DIR OUT_DIR [file ...]
A speech recogniser listens to each take and the one closest to the script wins; then trim, pitch, loudness, AAC.
With PACE=1 there is no recogniser: the take spoken at the most natural speed wins, and odd ones are reported."""
import csv, glob, json, os, re, subprocess, sys, unicodedata
from difflib import SequenceMatcher
import numpy as np
from synth import SR, write, filt, read, env
from voices import CAST
work, out, *only = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__)); EAR = 'mlx-community/whisper-large-v3-turbo-q4'; PACE = bool(os.environ.get('PACE'))
if not PACE: import mlx_whisper
# Hindi and Gujarati letters sit in the same order in Unicode, so both can be compared as one script, by consonants mostly.
def plain(s):
    s = ''.join(chr(ord(c) - 0x180) if 0x0A80 <= ord(c) < 0x0B00 else c for c in unicodedata.normalize('NFC', s))
    s = re.sub('[^\u0905-\u0939\u093e-\u094c\u0958-\u095fa-z]', '', s.lower()); return s.translate(str.maketrans('ीूऔौैईऊ', 'िुओोेइउ'))
def trim(x):
    w = int(0.01 * SR); p = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); on = np.where(p > 0.045 * p.max())[0]; a, b = max(0, on[0] - int(.012 * SR)), min(len(x), on[-1] + int(.07 * SR)); x = x[a:b]
    # Long pauses inside a line kill the joke: none is longer than 0.16 s.
    p = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); quiet = p < 0.03 * p.max(); keep = np.ones(len(x), bool); run = 0; most = int(.16 * SR)
    for i, q in enumerate(quiet):
        run = run + 1 if q else 0
        if run > most: keep[i] = False
    return x[keep]
def bend(x, semitones, speed):
    f = 2 ** (semitones / 12); r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'asetrate={int(SR * f)},aresample={SR},atempo={speed / f:.4f}', '-f', 'f32le', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').astype(float)
report = {}
for r in csv.DictReader(open(f'{here}/lines.tsv', encoding='utf8'), delimiter='\t', quoting=csv.QUOTE_NONE):
    takes = sorted(glob.glob(f"{work}/{r['file']}.*.wav"))
    if not takes or (only and r['file'] not in only): continue
    best = None
    for t in takes:
        x = trim(read(t)); secs = len(x) / SR
        if PACE: said = ''; match = 1 / (1 + abs(np.log(secs / (.35 + .085 * len(plain(r['say']))))))
        else:
            said = mlx_whisper.transcribe(np.interp(np.arange(0, len(x), SR / 16000), np.arange(len(x)), filt(x, 'lowpass', 7500)).astype('float32'), path_or_hf_repo=EAR, language='gu' if r['lang'] == 'gu' else 'hi', condition_on_previous_text=False, temperature=0.0)['text']
            match = SequenceMatcher(None, plain(r['say']), plain(said)).ratio()
        fair = min(1, 2.7 / max(secs, .1)); score = match * fair ** .7
        if best is None or score > best[0]: best = (score, match, x, said, os.path.basename(t))
    _, _, _, pitch, speed = CAST[r['voice'].strip('*')]; score, match, x, said, name = best
    speed *= min(1.3, max(1, len(x) / SR / speed / 2.45)); x = bend(x, pitch, speed); x = filt(x, 'highpass', 110); x = x + 0.35 * filt(x, 'bandpass', [1800, 5200])
    x *= env(len(x), .004, .03); write(f"{out}/{r['file']}.m4a", x, '48k', lufs=-15); report[r['file']] = dict(match=round(match, 2), secs=round(len(x) / SR, 2), take=name, script=r['say'], heard=said.strip()); print(r['file'], report[r['file']], flush=True)
old = json.load(open(f'{work}/report.json')) if os.path.exists(f'{work}/report.json') else {}
json.dump({**old, **report}, open(f'{work}/report.json', 'w'), ensure_ascii=False, indent=1)

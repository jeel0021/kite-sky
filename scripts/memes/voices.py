"""Speaks every line of lines.tsv with Indic Parler-TTS (AI4Bharat, Apache 2.0) and keeps the best of a few takes.
   python voices.py MODEL_DIR WORK_DIR [file ...]
The five characters are the model's own published voices, moved in pitch. Nobody real is imitated."""
import csv, os, sys
here = os.path.dirname(os.path.abspath(__file__))
# voice: (Hindi speaker, Gujarati speaker, how they talk, pitch change in half tones, speed)
CAST = {
  'm': ('Rohit', 'Yash', 'an excited, loud and very expressive tone, shouting with joy, at a fast pace', 1, 1.08),
  'u': ('Aman', 'Yash', 'a deep, loud, dramatic and very expressive tone, with a lot of energy, at a moderate pace', -2.5, 1.0),
  'f': ('Divya', 'Neha', 'a cheerful, loud, playful and very expressive tone, at a fast pace', 0.5, 1.06),
  'a': ('Rani', 'Neha', 'a loud, annoyed and very expressive tone, calling out to somebody far away, at a moderate pace', -1.5, 1.04),
  'k': ('Divya', 'Neha', 'a very high pitched, loud, excited and very expressive tone, at a fast pace', 4.5, 1.1),
}
TAKES, BATCH, SEED = 2, 4, int(os.environ.get('SEED', 1))
def main():
    model_dir, work, *only = sys.argv[1:]; os.makedirs(work, exist_ok=True)
    import torch, soundfile as sf
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer, StoppingCriteriaList
    dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
    model = ParlerTTSForConditionalGeneration.from_pretrained(model_dir, torch_dtype=torch.bfloat16 if dev == 'mps' else torch.float32).to(dev).eval()
    tok, dtok = AutoTokenizer.from_pretrained(model_dir), AutoTokenizer.from_pretrained('google/flan-t5-large')
    rows = list(csv.DictReader(open(f'{here}/lines.tsv', encoding='utf8'), delimiter='\t', quoting=csv.QUOTE_NONE)); hindi = {r['file']: r['say'] for r in rows if r['lang'] == 'hi'}
    jobs = []
    for i, r in enumerate(rows):
        if only and r['file'] not in only: continue
        if r['lang'] == 'en' and hindi[r['file'][:-3] + '-hi'] == r['say']: continue  # the Hindi recording serves both
        hi, gu, how, _, _ = CAST[r['voice'].strip('*')]; who = gu if r['lang'] == 'gu' else hi
        d = f"{who} speaks in {how}. The recording is of very high quality, very clear and close up, with no background noise."
        for take in range(TAKES):
            path = f"{work}/{r['file']}.{take}.wav"
            if not os.path.exists(path): jobs.append((len(tok(r['say']).input_ids), take, d, r['say'], path))
    # Lines of exactly the same length are spoken together: much faster than one at a time, and padding spoils the voice.
    def tidy(ids, scores, **_):  # the Mac's graphics memory otherwise grows with every sound step
        tidy.n += 1
        if dev == 'mps' and tidy.n % 25 == 0: torch.mps.empty_cache()
        return torch.zeros(len(ids), dtype=torch.bool, device=ids.device)
    tidy.n = 0
    jobs.sort(); rate = model.config.sampling_rate; done = 0
    while jobs:
        part = [j for j in jobs[:BATCH] if j[0] == jobs[0][0]]; jobs = jobs[len(part):]; torch.manual_seed(SEED + done)
        d, p = dtok([j[2] for j in part], return_tensors='pt', padding=True).to(dev), tok([j[3] for j in part], return_tensors='pt', padding=True).to(dev)
        with torch.no_grad(): a = model.generate(input_ids=d.input_ids, attention_mask=d.attention_mask, prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask, do_sample=True, temperature=1.0, max_new_tokens=86 * 5, return_dict_in_generate=True, stopping_criteria=StoppingCriteriaList([tidy]))
        for j, sound, size in zip(part, a.sequences.cpu().float().numpy(), a.audios_length):
            if abs(sound[:int(size)]).max(initial=0) > 0.3: sf.write(j[4], sound[:int(size)], rate)
            else: print('empty', os.path.basename(j[4]), flush=True)
        if dev == 'mps': torch.mps.empty_cache()
        done += len(part); print(f'{done} done, {len(jobs)} left', flush=True)
if __name__ == '__main__': main()

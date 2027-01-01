# Prüft die Aussprache der eingebauten Stimme: jedes Wort wird von mehreren Sprechern in einem Satz gesprochen und von einer Spracherkennung zurückgelesen.
# Aufruf: aussprache-pruefen.py <Stimmenordner> <Whisper-Ordner> <Wortliste> <Teil> <Teile>   Zeile: Wort [Tab Lautschrift …]
import sys, re, glob, numpy as np, sherpa_onnx as so
V, H, L, k, n = sys.argv[1] + '/', sys.argv[2] + '/small-', sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
T = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=so.OfflineTtsSupertonicModelConfig(duration_predictor=V+'duration_predictor.int8.onnx', text_encoder=V+'text_encoder.int8.onnx', vector_estimator=V+'vector_estimator.int8.onnx', vocoder=V+'vocoder.int8.onnx', tts_json=V+'tts.json', unicode_indexer=V+'unicode_indexer.bin', voice_style=V+'voice.bin'), num_threads=4)))
R = so.OfflineRecognizer.from_whisper(encoder=H+'encoder.int8.onnx', decoder=H+'decoder.int8.onnx', tokens=H+'tokens.txt', language='de', num_threads=4)
def hear(t, sid, steps=8):
    g = so.GenerationConfig(); g.sid = sid; g.speed = 1.05; g.num_steps = steps; g.silence_scale = .2; g.extra = {'lang': 'de'}; a = T.generate(t, g); x = np.array(a.samples, dtype=np.float32)
    m = int(len(x) * 16000 / a.sample_rate); y = np.interp(np.arange(m) * a.sample_rate / 16000, np.arange(len(x)), x).astype(np.float32); s = R.create_stream(); s.accept_waveform(16000, y); R.decode_stream(s); return s.result.text.strip()
N = lambda s: re.sub(r'[^a-zäöüéß]', '', s.lower()).replace('ß', 'ss')
rows = [l.rstrip('\n').split('\t') for l in open(L, encoding='utf8') if l.strip()][k::n]
# Zeile „#schritte Wort“: dasselbe Wort mit verschiedenen Rechenschritten vergleichen
def probe(v, steps=8):
    h = []
    for sid in (0, 2, 3, 5, 8):
        t = hear(f'Sie sagte das Wort {v}, ganz leise.', sid, steps); m = re.search(r'Wort(.*?)ganz', t, re.I); h.append((m[1] if m else t).strip(' ,."„“'))
    return h
for r in rows:
    if r[0].startswith('#schritte '):
        w = r[0][10:]
        for st in (4, 6, 8, 12, 16): h = probe(w, st); print('ERG', w, f'@{st}', sum(N(x) == N(w) for x in h), ' | '.join(h), sep='\t', flush=True)
        continue
    for v in r: h = probe(v); print('ERG', r[0], v, sum(N(x) == N(r[0]) for x in h), ' | '.join(h), sep='\t', flush=True)

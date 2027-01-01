// MB You – Sprecher: spielt das Drehbuch (regie.js) als Hörspiel ab.
// Zwei Ensembles mit gleicher Besetzung:
//   'mb'     – fest eingebaute neuronale Stimmen (offline, natives Plugin MBVoice)
//   'studio' – Studio-Sprecher über Gemini TTS (gespielte Emotionen, benötigt den Gemini-Schlüssel)
import { later } from './uhr.js';
import { VOICES, MOODS, voiceById, buildCast, direct, sentences, pronounce, paraKey, clean, castRecord, setLexicon } from './regie.js';
import * as AU from './audio.js';

const Cap = window.Capacitor;
const native = !!Cap?.isNativePlatform?.();
let MV = null; try { MV = native && typeof Cap.registerPlugin === 'function' ? Cap.registerPlugin('MBVoice') : null; } catch (e) { console.warn('MBVoice', e); }

export const SP_DEFAULTS = { engine: 'mb', narrator: 'm5', roles: true, moods: true, expr: 1, rate: 0.94, pause: 1, chapterPause: 900, autoFlip: true, flipSound: true, heat: 'auto', screen: true, autoRegie: true, studioModel: 'gemini-3.8-flash-tts' };
export const STUDIO_MODELS = [['gemini-3.8-flash-tts', 'Beste Qualität'], ['gemini-3.8-flash-lite-tts', 'Sparsam']];
export const hasBuiltin = () => !!MV || !!window.__MB_SYNTH;
export async function preload() { if (MV) { try { return await MV.prepare(); } catch (e) { return { ok: false, error: e.message }; } } return { ok: hasBuiltin() }; }

/* ---------- Eingebaute Stimme ---------- */
const b64buf = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
/* Wärme-Steuerung: 'cool' = kühl & sparsam, 'auto' = regelt selbst nach Gerätetemperatur, 'power' = höchste Güte */
export const HEAT = { cool: { steps: 5, threads: 1, buf: 40, rest: 0.9 }, auto: { steps: 8, threads: 2, buf: 30, rest: 0.25 }, power: { steps: 12, threads: 4, buf: 25, rest: 0 } };
let thermal = 0, slow = 0; export const temperature = () => thermal; // Android: 0 normal … 2 warm, 3 heiß, 4+ kritisch
const rest = (ms) => later(ms);
async function synthMB(text, sid, cfg, p) {
  const H = HEAT[cfg.heat] || HEAT.auto; let steps = Math.max(5, (thermal >= 2 && cfg.heat !== 'power') || thermal >= 3 ? 5 : H.steps - slow);
  if (window.__MB_SYNTH) { const r = await fetch(`${window.__MB_SYNTH}?sid=${sid}&speed=${GEN}&steps=${steps}&t=${encodeURIComponent(text)}`); return decode(await r.arrayBuffer()); }
  if (!MV) throw new Error('Eingebaute Stimme gibt es nur in der Android-App.');
  const r = await MV.synth({ text, sid, speed: GEN, steps, threads: thermal >= 2 && cfg.heat !== 'power' ? 1 : H.threads }); thermal = r.thermal || 0; const au = decode(b64buf(r.wav));
  if (r.ms / 1000 / (au.x.length / au.sr) > 0.75) slow = Math.min(7, slow + 1); // langsames Gerät: weniger Rechenaufwand statt Lücken
  if (H.rest || thermal >= 2) await rest(Math.min(4000, r.ms * (thermal >= 3 ? 2 : thermal >= 2 ? 1 : H.rest)), p); // Prozessor zwischendurch abkühlen lassen
  return au;
}
// Das Modell spricht immer in seinem natürlichen Tempo (langsamer erzeugt es Wortwiederholungen und Stocken);
// das gewünschte Tempo entsteht danach durch Zeitdehnung ohne Tonhöhenänderung (WSOLA).
const GEN = 1.05;
export function stretch({ x, sr }, a) {
  if (Math.abs(a - 1) < 0.015) return { x, sr }; const N = Math.round(sr * 0.036) & ~1, H = N >> 1, R = Math.round(sr * 0.009), n = Math.floor(x.length * a); const y = new Float32Array(n + N); const w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  let prev = 0; for (let i = 0; i < Math.min(H, x.length); i++) y[i] = x[i]; for (let i = 0; i < N && i < x.length; i++) if (i >= H) y[i] = x[i] * w[i];
  for (let o = H; o < n; o += H) { const want = Math.round(o / a), tgt = prev + H; let best = Math.max(0, Math.min(x.length - N - 1, want)), bs = -Infinity; if (best < 0) break;
    for (let d = -R; d <= R; d += 4) { const c = want + d; if (c < 0 || c + N >= x.length || tgt + H >= x.length) continue; let q = 0, e = 1e-6; for (let i = 0; i < H; i += 6) { q += x[c + i] * x[tgt + i]; e += x[c + i] * x[c + i]; } q /= Math.sqrt(e); if (q > bs) { bs = q; best = c; } }
    for (let i = 0; i < N; i++) if (best + i < x.length) y[o + i] += x[best + i] * w[i]; prev = best; }
  return { x: y.subarray(0, n), sr };
}
// WAV (16 Bit, mono) direkt lesen – unabhängig von decodeAudioData
function decode(ab) {
  const d = new DataView(ab); let p = 12, sr = 24000, ch = 1, off = 0, len = 0;
  if (d.byteLength < 44 || d.getUint32(0) !== 0x52494646) throw new Error('Tondaten unlesbar');
  while (p + 8 <= d.byteLength) { const id = d.getUint32(p), n = d.getUint32(p + 4, true); if (id === 0x666d7420) { ch = d.getUint16(p + 10, true); sr = d.getUint32(p + 12, true); } if (id === 0x64617461) { off = p + 8; len = Math.min(n, d.byteLength - off); break; } p += 8 + n + (n & 1); }
  return { x: pcm(d, off, len, ch), sr };
}
function pcm(d, off, len, ch = 1) { const n = Math.floor(len / 2 / ch); const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = d.getInt16(off + i * 2 * ch, true) / 32768; return x; }
// Stille am Rand abschneiden, weich ein-/ausblenden, Lautheit angleichen
export function polish({ x, sr }, inner = true) {
  const w = Math.round(sr * 0.01), nF = Math.floor(x.length / w); const E = new Float32Array(nF); for (let f = 0; f < nF; f++) { let s = 0; for (let k = f * w, e = k + w; k < e; k++) s += x[k] * x[k]; E[f] = Math.sqrt(s / w); }
  let mx = 0; for (const e of E) if (e > mx) mx = e; const th = Math.max(0.004, mx * 0.03); const run = []; let st = -1; for (let f = 0; f <= nF; f++) { const on = f < nF && E[f] > th; if (on && st < 0) st = f; if (!on && st >= 0) { run.push([st, f]); st = -1; } }
  if (!run.length) return { x: new Float32Array(Math.round(sr * 0.05)), sr };
  // Vorlaut (Schmatzer/Atemrest vor dem ersten Wort) und Nachlaut entfernen
  const pk = (r) => { let m = 0; for (let f = r[0]; f < r[1]; f++) if (E[f] > m) m = E[f]; return m; };
  while (run.length > 1 && run[0][1] - run[0][0] < 16 && run[1][0] - run[0][1] >= 5 && (pk(run[0]) < mx * 0.45 || run[1][0] - run[0][1] > 14)) run.shift();
  while (run.length > 1) { const a = run[run.length - 1], b = run[run.length - 2]; if (a[1] - a[0] < 9 && a[0] - b[1] > 16 && pk(a) < mx * 0.25) run.pop(); else break; }
  // Innere Löcher: kurzes Stocken zwischen Wörtern straffen, Satzzeichen-Pausen begrenzen
  const seg = []; let a = Math.max(0, run[0][0] * w - Math.round(sr * 0.025)); for (let i = 0; i < run.length; i++) { const e = run[i][1] * w, nx = run[i + 1]?.[0]; if (nx === undefined) { seg.push([a, Math.min(x.length, e + Math.round(sr * 0.08))]); break; } const g = (nx - run[i][1]) * 0.01; const keep = !inner ? g : g < 0.085 ? g : g < 0.17 ? 0.075 : g < 0.36 ? Math.min(g, 0.2) : 0.32; if (g - keep > 0.012) { const cut = Math.round((g - keep) * sr / 2), mid = e + Math.round(g * sr / 2); seg.push([a, mid - cut]); a = mid + cut; } }
  const F = Math.round(sr * 0.004); let n = 0; seg.forEach((q) => (n += q[1] - q[0])); const y = new Float32Array(n); let o = 0; seg.forEach((q) => { const L = q[1] - q[0]; for (let i = 0; i < L; i++) y[o + i] = x[q[0] + i] * Math.min(1, (i + 1) / F, (L - i) / F); o += L; });
  let s = 0, m = 0, p = 0; for (let i = 0; i < y.length; i++) { const v = Math.abs(y[i]); if (v > 0.012) { s += v * v; m++; } if (v > p) p = v; } const g = Math.min(0.1 / Math.sqrt(s / Math.max(1, m)), 0.92 / (p || 1), 5); for (let i = 0; i < y.length; i++) y[i] *= g; return { x: y, sr };
}

/* ---------- Studio-Sprecher (Gemini TTS) ---------- */
const DB = 'mbyou-voice'; let dbp = null;
const db = () => dbp || (dbp = new Promise((res) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
const dbDo = async (mode, fn) => { const d = await db(); if (!d) return null; return new Promise((res) => { try { const q = fn(d.transaction('a', mode).objectStore('a')); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (e) { res(null); } }); };
export const clearCache = () => dbDo('readwrite', (s) => s.clear());
export async function cacheCount() { return (await dbDo('readonly', (s) => s.count())) || 0; }
class StudioError extends Error { constructor(m, status) { super(m); this.status = status; } }
async function synthStudio(group, cfg, signal) {
  const pace = cfg.rate < 0.9 ? 'slow, unhurried pace' : cfg.rate > 1.08 ? 'brisk pace' : 'calm, natural pace';
  const vs = [...new Set(group.segs.map((s) => s.v))]; const nm = (v) => 'S' + (vs.indexOf(v) + 1);
  const parts = group.segs.map((s) => ({ text: (s.src && pronounce(s.src, false)) || s.say, speechMetadata: { ...(vs.length > 1 ? { speaker: nm(s.v) } : {}), style: s.q ? MOODS[s.mood].style || 'natural conversation' : `${s.mood === 'neutral' ? 'warm audiobook narrator' : MOODS[s.mood].style}, ${pace}` } }));
  const V = (v) => ({ prebuiltVoiceConfig: { voiceName: voiceById(v).gem } });
  const body = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: vs.length > 1 ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: vs.map((v) => ({ speaker: nm(v), voiceConfig: V(v) })) } } : { voiceConfig: V(vs[0]) } } });
  const key = cfg.studioModel + paraKey(body) + body.length; const hit = await dbDo('readonly', (s) => s.get(key)); if (hit) return decodeAny(hit.b, hit.m);
  if (!cfg.key) throw new StudioError('Für den Studio-Sprecher fehlt der Gemini-Schlüssel (Einstellungen › KI-Autor).', 401);
  let last; for (let k = 0; k < 3; k++) {
    let r; try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.studioModel}:generateContent`, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body }); } catch (e) { if (signal?.aborted) throw e; last = new StudioError('Keine Verbindung zum Studio-Sprecher.', 0); }
    if (r?.ok) { const j = await r.json(); const d = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data); const i = d?.inlineData || d?.inline_data; if (i?.data) { const b = b64buf(i.data), m = i.mimeType || i.mime_type || ''; const out = decodeAny(b, m); dbDo('readwrite', (s) => s.put({ b, m }, key)); return out; } last = new StudioError('Studio-Sprecher lieferte keinen Ton.', 0); }
    else if (r) { let m = r.statusText; try { m = (await r.json()).error?.message || m; } catch (e) {} last = new StudioError(m, r.status); if (![429, 500, 502, 503, 504].includes(r.status)) throw last; }
    if (k < 2) await later(1500 * (k + 1)); if (signal?.aborted) throw new DOMException('', 'AbortError');
  } throw last;
}
function decodeAny(b, mime) { const d = new DataView(b); if (d.byteLength > 12 && d.getUint32(0) === 0x52494646) return decode(b); return { x: pcm(d, 0, d.byteLength), sr: +(/rate=(\d+)/.exec(mime)?.[1] || 24000) }; }

/* ---------- Drehbuch → Tonstücke ---------- */
// Pausen (Sekunden): Punkt, Komma-Trennung, Sprecherwechsel, Absatz
const GAP = { stop: 0.3, comma: 0.1, turn: 0.2, para: 0.5 };
/** Liste der Tonstücke eines Kapitels ab Absatz pi: {key, ci, pi, a, b, say, v, mood, q, gap} */
export function script(story, cast, ci, pi, cfg) {
  const out = []; direct(story, cast, ci, cfg).forEach((p, i) => { if (i < pi) return; let first = true;
    p.segs.forEach((s) => { const t = p.text.slice(s.a, s.b); flow(sentences(t)).forEach((c, k) => { const raw = t.slice(c.a, c.b); const say = pronounce(raw); if (!say) return;
      const prev = out[out.length - 1]; const gap = first ? GAP.para : k === 0 ? (prev?.v !== s.v ? (/[,:]["”“»«]?\s*$/.test(p.text.slice(0, s.a + c.a).trim()) || /^["”“»«]?\s*,/.test(raw) ? 0.12 : GAP.turn) : GAP.stop) : prev.end === 'comma' ? GAP.comma : GAP.stop;
      out.push({ key: p.key, ci, pi: i, len: p.text.length, a: s.a + c.a, b: s.a + c.b, say, src: raw, v: s.v, who: s.who, mood: s.mood, q: s.q, end: c.end, gap }); first = false; }); }); });
  return out;
}
// Zusammengehörige Sätze gemeinsam sprechen lassen – das Modell setzt dann eine durchgehende Satzmelodie
function flow(l) { const o = []; for (const c of l) { const p = o[o.length - 1]; if (p && p.end !== 'comma' && c.b - p.a <= 170) { p.b = c.b; p.end = c.end; } else o.push({ ...c }); } return o; }
const blend = (v, e) => 1 + (v - 1) * e;
async function renderMB(it, cfg, p) {
  const m = MOODS[it.mood] || MOODS.neutral, e = cfg.moods ? cfg.expr : 0, V = voiceById(it.v); const pitch = blend(m.pitch, e); const speed = Math.max(0.68, Math.min(1.35, cfg.rate * V.k * blend(m.speed, e)));
  const au = stretch(polish(await synthMB(it.say, V.sid, cfg, p)), (GEN * pitch) / speed); const d = au.x.length / au.sr / pitch; return [{ ...au, it, gain: blend(m.gain, e), pitch, soft: m.soft && e > 0.3, dur: d, marks: [{ it, t: 0, d }] }];
}
// Studio: mehrere Abschnitte mit höchstens zwei Stimmen gemeinsam – so spielen die Sprecher miteinander
function groupStudio(items, from, first) { const max = first ? 260 : 900; const g = []; const vs = new Set(); let n = 0; for (let i = from; i < items.length; i++) { const it = items[i]; if (it.ci !== items[from].ci || it.head !== items[from].head) break; if (g.length && n + it.say.length > max) break; if (!vs.has(it.v) && vs.size >= 2) break; vs.add(it.v); g.push(it); n += it.say.length; } return g; }
async function renderStudio(group, cfg, signal) {
  const segs = []; group.forEach((it) => { const l = segs[segs.length - 1]; if (l && l.v === it.v && l.mood === it.mood && l.pi === it.pi && l.q === it.q) l.say += ' ' + it.say; else segs.push({ ...it }); });
  const raw = await synthStudio({ segs }, cfg, signal); const au = polish(raw, false); const D = au.x.length / au.sr; const tot = group.reduce((a, it) => a + it.say.length + 6, 0); let c = 0; const marks = [];
  group.forEach((it, i) => { const est = (c / tot) * D; marks.push({ it, t: i ? snap(au, est, i ? marks[i - 1].t + 0.15 : 0) : 0 }); c += it.say.length + 6; }); marks.forEach((m, i) => (m.d = (marks[i + 1]?.t ?? D) - m.t));
  return [{ ...au, it: group[0], gain: 1, pitch: 1, dur: D, marks }];
}
// Satzgrenze auf die nächstliegende Sprechpause legen
function snap({ x, sr }, t, min) { const w = Math.round(sr * 0.02), R = 1.4; let best = t, bs = -1, run = 0; for (let i = Math.max(0, Math.round((t - R) * sr)); i + w < Math.min(x.length, (t + R) * sr); i += w) { let s = 0; for (let k = i; k < i + w; k += 4) s += Math.abs(x[k]); if (s / (w / 4) < 0.008) run++; else { if (run > 4) { const at = i / sr; const sc = Math.min(run, 30) / 30 - Math.abs(at - t) / R * 0.8; if (at > min && sc > bs) { bs = sc; best = at; } } run = 0; } } return Math.max(best, min); }

/* ---------- Abspielen ---------- */
let P = null;
export function stop() { const p = P; if (!p) return; P = null; p.ac.abort(); p.timers.forEach(clearTimeout); p.src.forEach((s) => { try { s.stop(); } catch (e) {} }); }
/** cb: onMark(it), onPos(it, frac), onEnd(), onNote(text), onError(err), onWait(bool) */
export function play(story, ci, pi, cfg, cb = {}, from0 = null) {
  stop(); const ctx = AU.initAudio(); const out = AU.voiceOut(); const p = (P = { ac: new AbortController(), timers: new Set(), src: new Set() }); const live = () => P === p;
  cfg = { ...SP_DEFAULTS, ...cfg }; AU.setEco(cfg.heat === 'cool'); const cast = buildCast(story, cfg.narrator); let hold = [], items = [], chap = ci, idx = 0, t = 0, started = false, studioOff = false, waiting = null; const ready = [];
  const more = async () => { while (chap < story.chapters.length) { const c = chap++; const from = c === ci ? pi : 0; const add = []; if (cb.beforeChapter) { await cb.beforeChapter(c, !started); if (!live()) return false; } if (from === 0 && !(c === ci && from0 !== null)) add.push({ head: true, key: `h:${c}`, ci: c, pi: 0, a: 0, b: 1, len: 1, say: pronounce(`Kapitel ${c + 1}.`) + ' ' + pronounce(story.chapters[c].title + '.'), v: cfg.narrator, mood: 'neutral', q: false, gap: c === ci ? 0 : 1.2 });
    let sc = script(story, cast, c, from, cfg); if (c === ci && from0) sc = sc.filter((it) => it.pi > pi || it.b > from0 + 2); cb.onCast && cb.onCast(castRecord(cast));  if (sc[0] && add.length) sc[0].gap = cfg.chapterPause / 1000 / (cfg.pause || 1); add.push(...sc); if (add.length) { items.push(...add); return true; } } return false; };
  const at = (when, fn) => { const h = setTimeout(() => { p.timers.delete(h); if (live()) fn(); }, Math.max(0, (when - ctx.currentTime) * 1000)); p.timers.add(h); };
  const schedule = (r) => { const now = ctx.currentTime; const gap = r.it.gap * cfg.pause; let s0 = started ? t + gap : now + 0.12; if (s0 < now + 0.03) s0 = now + 0.05; started = true;
    const buf = ctx.createBuffer(1, r.x.length, r.sr); buf.copyToChannel(r.x, 0); const n = ctx.createBufferSource(); n.buffer = buf; n.playbackRate.value = r.pitch; const g = ctx.createGain(); g.gain.value = r.gain * (cfg.volume ?? 1);
    if (r.soft) { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 3500; hs.gain.value = 4; n.connect(hp).connect(hs).connect(g); } else n.connect(g);
    g.connect(out); n.start(s0); p.src.add(n); n.onended = () => p.src.delete(n); t = s0 + r.dur; r.marks.forEach((m) => at(s0 + m.t, () => cb.onMark && cb.onMark(m.it, m.d))); };
  const wait = (on) => { if (waiting !== on) { waiting = on; cb.onWait && cb.onWait(on); } };
  (async () => {
    // Zwei Arbeitsgänge: vorausrechnen (bis ~25 s Vorrat) und lückenlos einreihen
    wait(true); await more();
    while (live()) {
      if (idx >= items.length && !(await more())) break; const ahead = t - ctx.currentTime; const studio = cfg.engine === 'studio' && !studioOff; if (started && ahead > (studio ? 45 : (HEAT[cfg.heat] || HEAT.auto).buf)) { await new Promise((r) => { const h = setTimeout(r, 400); p.timers.add(h); }); continue; }
      let rs; try {
        if (studio) { const g = groupStudio(items, idx, !started); if (started && ahead < 0.3) wait(true); rs = await renderStudio(g, cfg, p.ac.signal); idx += g.length; } else { rs = await renderMB(items[idx], cfg, p); idx++; }
      } catch (e) { if (!live()) return; if (studio && hasBuiltin()) { studioOff = true; cb.onNote && cb.onNote(studioHint(e) + ' Es liest die eingebaute Stimme weiter.'); continue; } if (!studio && ++p.err < 3) { idx++; continue; } P = null; cb.onError && cb.onError(new Error(studio ? studioHint(e) : e.message || 'Sprecher nicht verfügbar')); return; }
      if (!live()) return; p.err = 0; if (!started && !studio && hold.length < 2 && idx < items.length) { hold.push(...rs); continue; } wait(false); [...hold, ...rs].forEach(schedule); hold = [];
    }
    if (live() && hold.length) { wait(false); hold.forEach(schedule); }
    if (live()) at(t + 0.2, () => { P = null; cb.onEnd && cb.onEnd(); });
  })(); p.err = 0;
}
function studioHint(e) { if (e.status === 429) return 'Dein Gemini-Kontingent für Sprache ist gerade aufgebraucht.'; if (e.status === 401 || e.status === 403) return 'Gemini-Schlüssel fehlt oder gilt nicht für Sprache.'; if (e.status === 503) return 'Der Studio-Sprecher ist überlastet.'; return `Studio-Sprecher: ${String(e.message || 'Fehler').slice(0, 120)}`; }
/** Einzelne Hörprobe. */
export function sample(text, v, mood, cfg, cb = {}) { const st = { hero: {}, chapters: [{ title: '', paras: [{ text }] }] }; return trySample(st, text, v, mood, { ...SP_DEFAULTS, ...cfg }, cb); }
async function trySample(st, text, v, mood, cfg, cb) { stop(); const ctx = AU.initAudio(); const p = (P = { ac: new AbortController(), timers: new Set(), src: new Set() }); const items = sentences(text).map((c) => ({ say: pronounce(text.slice(c.a, c.b)), src: text.slice(c.a, c.b), v, mood, q: true, gap: GAP.stop, key: 's', pi: 0, ci: 0 }));
  let t = ctx.currentTime + 0.1; const go = (r) => { const b = ctx.createBuffer(1, r.x.length, r.sr); b.copyToChannel(r.x, 0); const n = ctx.createBufferSource(); n.buffer = b; n.playbackRate.value = r.pitch; const g = ctx.createGain(); g.gain.value = r.gain; n.connect(g).connect(AU.voiceOut()); t = Math.max(t, ctx.currentTime + 0.03); n.start(t); t += r.dur + 0.28; p.src.add(n); };
  if (cfg.engine === 'studio') (await renderStudio(items, cfg, p.ac.signal)).forEach((r) => P === p && go(r)); else for (const it of items) { const r = await renderMB(it, cfg, p); if (P !== p) return; r.forEach(go); }
  const h = setTimeout(() => { if (P === p) P = null; cb.onEnd && cb.onEnd(); }, Math.max(0, (t - ctx.currentTime) * 1000)); p.timers.add(h); }
export { VOICES, MOODS, voiceById, buildCast, direct };

/* ---------- Hörbuch-Datei ---------- */
/** Rechnet Kapitel mit denselben Sprechern in eine Tondatei. sink(Int16Array, 44100) nimmt den Ton fortlaufend entgegen. */
export async function renderBook(story, chapters, cfg, sink, { onProgress, beforeChapter, signal } = {}) {
  cfg = { ...SP_DEFAULTS, ...cfg }; const SR = 44100; const cast = buildCast(story, cfg.narrator); const p = { timers: new Set() }; const studio = cfg.engine === 'studio'; const plan = [];
  const check = () => { if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError'); };
  const total = chapters.reduce((a, c) => a + story.chapters[c].paras.reduce((x, q) => x + q.text.length, 0) + 30, 0); let done = 0, secs = 0; const t0 = performance.now();
  const put = async (r) => { const gap = Math.max(0, r.it.gap * cfg.pause); if (gap > 0) await sink(new Int16Array(Math.round(gap * SR)), SR); const oc = new OfflineAudioContext(1, Math.max(1, Math.ceil(r.dur * SR) + 200), SR); const b = oc.createBuffer(1, r.x.length, r.sr); b.copyToChannel(r.x, 0); const n = oc.createBufferSource(); n.buffer = b; n.playbackRate.value = r.pitch; const g = oc.createGain(); g.gain.value = r.gain * 1.1; if (r.soft) { const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; const hs = oc.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 3500; hs.gain.value = 4; n.connect(hp).connect(hs).connect(g); } else n.connect(g); AU.voiceChain(oc, g).connect(oc.destination); n.start(0); const f = (await oc.startRendering()).getChannelData(0); const i = new Int16Array(f.length); for (let k = 0; k < f.length; k++) i[k] = Math.max(-1, Math.min(1, f[k])) * 32767; secs += gap + f.length / SR; await sink(i, SR); };
  for (const c of chapters) { if (beforeChapter) await beforeChapter(c); check(); const items = [{ head: true, key: `h:${c}`, ci: c, pi: 0, a: 0, b: 1, say: pronounce(`Kapitel ${c + 1}.`) + ' ' + pronounce(story.chapters[c].title + '.'), v: cfg.narrator, mood: 'neutral', gap: plan.length ? 1.8 : 0.5 }, ...script(story, cast, c, 0, cfg)]; if (items[1]) items[1].gap = 1; plan.push(c); done += 30;
    for (let i = 0; i < items.length;) { check(); if (thermal >= 3) await rest(15000, p); const g = studio ? groupStudio(items, i, false) : [items[i]]; const rs = studio ? await renderStudio(g, cfg, signal) : await renderMB(items[i], cfg, p); check(); for (const r of rs) await put(r); i += g.length; g.forEach((it) => { if (!it.head) done += it.b - it.a; }); const f = Math.min(1, done / total); onProgress && onProgress(f, { chapter: c, secs, left: ((performance.now() - t0) / 1000) * (1 - f) / Math.max(0.001, f), thermal }); } }
  return { secs, castv: castRecord(cast) };
}
export const aac = { begin: (path) => MV.audioBegin({ path, sampleRate: 44100 }), end: () => MV.audioEnd(), add: (i16) => { const u = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return MV.audioAppend({ data: btoa(s) }); } };
// Vorlesen und Aufgaben teilen sich einen Vordergrunddienst; er endet erst, wenn niemand ihn mehr braucht
const ses = new Map(); let sesN = 0;
export const session = async (on, title = '', key = 'read', x = {}) => {
  if (on) ses.set(key, { title, ...x }); else if (!ses.delete(key)) return; if (!MV) return; const n = ++sesN;
  if (!ses.size) { await later(1500); if (n === sesN) MV.session({ on: false }).catch(() => {}); return; }
  const k = ses.has('read') ? 'read' : [...ses.keys()][0]; const s = ses.get(k); MV.session({ on: true, mode: k === 'read' ? 'read' : 'job', keep: [...ses.keys()].some((x) => x !== 'read'), title: s.title, head: s.head || '', progress: s.progress ?? -1 }).catch(() => {});
};
export const notifyDone = (title, text) => { if (MV) MV.notifyDone({ title, text }).catch(() => {}); };
export const onControl = (fn) => { if (MV) try { MV.addListener('control', fn); } catch (e) {} };
export { setLexicon };

// MB You – Sprecher: spielt das Drehbuch (regie.js) als Hörspiel ab.
// Zwei Ensembles mit gleicher Besetzung:
//   'mb'     – fest eingebaute neuronale Stimmen (offline, natives Plugin MBVoice)
//   'studio' – Studio-Sprecher über Gemini TTS (gespielte Emotionen, benötigt den Gemini-Schlüssel)
import { VOICES, MOODS, voiceById, buildCast, direct, sentences, pronounce, paraKey, clean } from './regie.js';
import * as AU from './audio.js';

const Cap = window.Capacitor;
const native = !!Cap?.isNativePlatform?.();
let MV = null; try { MV = native && typeof Cap.registerPlugin === 'function' ? Cap.registerPlugin('MBVoice') : null; } catch (e) { console.warn('MBVoice', e); }

export const SP_DEFAULTS = { engine: 'mb', narrator: 'm5', roles: true, moods: true, expr: 1, rate: 0.94, pause: 1, chapterPause: 900, autoFlip: true, flipSound: true, studioModel: 'gemini-3.8-flash-tts' };
export const STUDIO_MODELS = [['gemini-3.8-flash-tts', 'Beste Qualität'], ['gemini-3.8-flash-lite-tts', 'Sparsam']];
export const hasBuiltin = () => !!MV || !!window.__MB_SYNTH;
export async function preload() { if (MV) { try { return await MV.prepare(); } catch (e) { return { ok: false, error: e.message }; } } return { ok: hasBuiltin() }; }

/* ---------- Eingebaute Stimme ---------- */
const b64buf = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
let steps = 12;
async function synthMB(text, sid, speed) {
  if (window.__MB_SYNTH) { const r = await fetch(`${window.__MB_SYNTH}?sid=${sid}&speed=${speed}&t=${encodeURIComponent(text)}`); return decode(await r.arrayBuffer()); }
  if (!MV) throw new Error('Eingebaute Stimme gibt es nur in der Android-App.');
  const r = await MV.synth({ text, sid, speed, steps }); const au = decode(b64buf(r.wav));
  // Langsame Geräte: Rechenaufwand senken, bevor Lücken entstehen; schnelle Geräte behalten volle Güte
  const load = r.ms / 1000 / (au.x.length / au.sr); if (load > 0.7 && steps > 5) steps = Math.max(5, Math.floor(steps * 0.6 / load)); return au;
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
export function polish({ x, sr }) {
  const w = Math.round(sr * 0.01); let a = 0, b = x.length; const loud = (i) => { let s = 0; const e = Math.min(x.length, i + w); for (let k = i; k < e; k++) s += x[k] * x[k]; return Math.sqrt(s / w) > 0.006; };
  while (a + w < b && !loud(a)) a += w; while (b - w > a && !loud(b - w)) b -= w;
  a = Math.max(0, a - Math.round(sr * 0.03)); b = Math.min(x.length, b + Math.round(sr * 0.07)); const y = x.slice(a, b); if (!y.length) return { x: new Float32Array(1), sr };
  let s = 0, n = 0, pk = 0; for (let i = 0; i < y.length; i++) { const v = Math.abs(y[i]); if (v > 0.012) { s += v * v; n++; } if (v > pk) pk = v; }
  const g = Math.min(0.1 / Math.sqrt(s / Math.max(1, n)), 0.92 / (pk || 1), 5); const f = Math.min(Math.round(sr * 0.008), y.length >> 1); for (let i = 0; i < y.length; i++) y[i] *= g * Math.min(1, i / f, (y.length - i) / (f * 3)); return { x: y, sr };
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
  const parts = group.segs.map((s) => ({ text: s.say, speechMetadata: { ...(vs.length > 1 ? { speaker: nm(s.v) } : {}), style: s.q ? MOODS[s.mood].style || 'natural conversation' : `${s.mood === 'neutral' ? 'warm audiobook narrator' : MOODS[s.mood].style}, ${pace}` } }));
  const V = (v) => ({ prebuiltVoiceConfig: { voiceName: voiceById(v).gem } });
  const body = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: vs.length > 1 ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: vs.map((v) => ({ speaker: nm(v), voiceConfig: V(v) })) } } : { voiceConfig: V(vs[0]) } } });
  const key = cfg.studioModel + paraKey(body) + body.length; const hit = await dbDo('readonly', (s) => s.get(key)); if (hit) return decodeAny(hit.b, hit.m);
  if (!cfg.key) throw new StudioError('Für den Studio-Sprecher fehlt der Gemini-Schlüssel (Einstellungen › KI-Autor).', 401);
  let last; for (let k = 0; k < 3; k++) {
    let r; try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.studioModel}:generateContent`, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body }); } catch (e) { if (signal?.aborted) throw e; last = new StudioError('Keine Verbindung zum Studio-Sprecher.', 0); }
    if (r?.ok) { const j = await r.json(); const d = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data); const i = d?.inlineData || d?.inline_data; if (i?.data) { const b = b64buf(i.data), m = i.mimeType || i.mime_type || ''; const out = decodeAny(b, m); dbDo('readwrite', (s) => s.put({ b, m }, key)); return out; } last = new StudioError('Studio-Sprecher lieferte keinen Ton.', 0); }
    else if (r) { let m = r.statusText; try { m = (await r.json()).error?.message || m; } catch (e) {} last = new StudioError(m, r.status); if (![429, 500, 502, 503, 504].includes(r.status)) throw last; }
    if (k < 2) await new Promise((res) => setTimeout(res, 1500 * (k + 1))); if (signal?.aborted) throw new DOMException('', 'AbortError');
  } throw last;
}
function decodeAny(b, mime) { const d = new DataView(b); if (d.byteLength > 12 && d.getUint32(0) === 0x52494646) return decode(b); return { x: pcm(d, 0, d.byteLength), sr: +(/rate=(\d+)/.exec(mime)?.[1] || 24000) }; }

/* ---------- Drehbuch → Tonstücke ---------- */
// Pausen (Sekunden): Punkt, Komma-Trennung, Sprecherwechsel, Absatz
const GAP = { stop: 0.3, comma: 0.1, turn: 0.2, para: 0.5 };
/** Liste der Tonstücke eines Kapitels ab Absatz pi: {key, ci, pi, a, b, say, v, mood, q, gap} */
export function script(story, cast, ci, pi, cfg) {
  const out = []; direct(story, cast, ci, cfg).forEach((p, i) => { if (i < pi) return; let first = true;
    p.segs.forEach((s) => { const t = p.text.slice(s.a, s.b); sentences(t).forEach((c, k) => { const raw = t.slice(c.a, c.b); const say = pronounce(raw); if (!say) return;
      const prev = out[out.length - 1]; const gap = first ? GAP.para : k === 0 ? (prev?.v !== s.v ? (/[,:]["”“»«]?\s*$/.test(p.text.slice(0, s.a + c.a).trim()) || /^["”“»«]?\s*,/.test(raw) ? 0.12 : GAP.turn) : GAP.stop) : prev.end === 'comma' ? GAP.comma : GAP.stop;
      out.push({ key: p.key, ci, pi: i, len: p.text.length, a: s.a + c.a, b: s.a + c.b, say, v: s.v, who: s.who, mood: s.mood, q: s.q, end: c.end, gap }); first = false; }); }); });
  return out;
}
const blend = (v, e) => 1 + (v - 1) * e;
async function renderMB(it, cfg) {
  const m = MOODS[it.mood] || MOODS.neutral, e = cfg.moods ? cfg.expr : 0, V = voiceById(it.v); const pitch = blend(m.pitch, e); const speed = (cfg.rate * V.k * blend(m.speed, e)) / pitch;
  const say = m.tag && it.q && e >= 0.7 && it.lead ? `${m.tag} ${it.say}` : it.say;
  const au = polish(await synthMB(say, V.sid, Math.max(0.6, Math.min(1.6, speed)))); return [{ ...au, it, gain: blend(m.gain, e), pitch, soft: m.soft && e > 0.3, dur: au.x.length / au.sr / pitch, marks: [{ it, t: 0, d: au.x.length / au.sr / pitch }] }];
}
// Studio: mehrere Abschnitte mit höchstens zwei Stimmen gemeinsam – so spielen die Sprecher miteinander
function groupStudio(items, from, first) { const max = first ? 260 : 900; const g = []; const vs = new Set(); let n = 0; for (let i = from; i < items.length; i++) { const it = items[i]; if (it.ci !== items[from].ci || it.head !== items[from].head) break; if (g.length && n + it.say.length > max) break; if (!vs.has(it.v) && vs.size >= 2) break; vs.add(it.v); g.push(it); n += it.say.length; } return g; }
async function renderStudio(group, cfg, signal) {
  const segs = []; group.forEach((it) => { const l = segs[segs.length - 1]; if (l && l.v === it.v && l.mood === it.mood && l.pi === it.pi && l.q === it.q) l.say += ' ' + it.say; else segs.push({ ...it }); });
  const raw = await synthStudio({ segs }, cfg, signal); const au = polish(raw); const D = au.x.length / au.sr; const tot = group.reduce((a, it) => a + it.say.length + 6, 0); let c = 0; const marks = [];
  group.forEach((it, i) => { const est = (c / tot) * D; marks.push({ it, t: i ? snap(au, est, i ? marks[i - 1].t + 0.15 : 0) : 0 }); c += it.say.length + 6; }); marks.forEach((m, i) => (m.d = (marks[i + 1]?.t ?? D) - m.t));
  return [{ ...au, it: group[0], gain: 1, pitch: 1, dur: D, marks }];
}
// Satzgrenze auf die nächstliegende Sprechpause legen
function snap({ x, sr }, t, min) { const w = Math.round(sr * 0.02), R = 1.4; let best = t, bs = -1, run = 0; for (let i = Math.max(0, Math.round((t - R) * sr)); i + w < Math.min(x.length, (t + R) * sr); i += w) { let s = 0; for (let k = i; k < i + w; k += 4) s += Math.abs(x[k]); if (s / (w / 4) < 0.008) run++; else { if (run > 4) { const at = i / sr; const sc = Math.min(run, 30) / 30 - Math.abs(at - t) / R * 0.8; if (at > min && sc > bs) { bs = sc; best = at; } } run = 0; } } return Math.max(best, min); }

/* ---------- Abspielen ---------- */
let P = null;
export function stop() { const p = P; if (!p) return; P = null; p.ac.abort(); p.timers.forEach(clearTimeout); p.src.forEach((s) => { try { s.stop(); } catch (e) {} }); }
/** cb: onMark(it), onPos(it, frac), onEnd(), onNote(text), onError(err), onWait(bool) */
export function play(story, ci, pi, cfg, cb = {}) {
  stop(); const ctx = AU.initAudio(); const out = AU.voiceOut(); const p = (P = { ac: new AbortController(), timers: new Set(), src: new Set() }); const live = () => P === p;
  cfg = { ...SP_DEFAULTS, ...cfg }; const cast = buildCast(story, cfg.narrator); let hold = [], items = [], chap = ci, idx = 0, t = 0, started = false, studioOff = false, waiting = null; const ready = [];
  const more = () => { while (chap < story.chapters.length) { const c = chap++; const from = c === ci ? pi : 0; const add = []; if (from === 0) add.push({ head: true, key: `h:${c}`, ci: c, pi: 0, a: 0, b: 1, len: 1, say: pronounce(`Kapitel ${c + 1}.`) + ' ' + pronounce(story.chapters[c].title + '.'), v: cfg.narrator, mood: 'neutral', q: false, gap: c === ci ? 0 : 1.2 });
    const sc = script(story, cast, c, from, cfg); sc.forEach((it, i) => { it.lead = it.q && (!i || sc[i - 1].a > it.a || !sc[i - 1].q || sc[i - 1].key !== it.key); }); if (sc[0] && add.length) sc[0].gap = cfg.chapterPause / 1000 / (cfg.pause || 1); add.push(...sc); if (add.length) { items.push(...add); return true; } } return false; };
  const at = (when, fn) => { const h = setTimeout(() => { p.timers.delete(h); if (live()) fn(); }, Math.max(0, (when - ctx.currentTime) * 1000)); p.timers.add(h); };
  const schedule = (r) => { const now = ctx.currentTime; const gap = r.it.gap * cfg.pause; let s0 = started ? t + gap : now + 0.12; if (s0 < now + 0.03) s0 = now + 0.05; started = true;
    const buf = ctx.createBuffer(1, r.x.length, r.sr); buf.copyToChannel(r.x, 0); const n = ctx.createBufferSource(); n.buffer = buf; n.playbackRate.value = r.pitch; const g = ctx.createGain(); g.gain.value = r.gain * (cfg.volume ?? 1);
    if (r.soft) { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 3500; hs.gain.value = 4; n.connect(hp).connect(hs).connect(g); } else n.connect(g);
    g.connect(out); n.start(s0); p.src.add(n); n.onended = () => p.src.delete(n); t = s0 + r.dur; r.marks.forEach((m) => at(s0 + m.t, () => cb.onMark && cb.onMark(m.it, m.d))); };
  const wait = (on) => { if (waiting !== on) { waiting = on; cb.onWait && cb.onWait(on); } };
  (async () => {
    // Zwei Arbeitsgänge: vorausrechnen (bis ~25 s Vorrat) und lückenlos einreihen
    more(); wait(true);
    while (live()) {
      if (idx >= items.length && !more()) break; const ahead = t - ctx.currentTime; const studio = cfg.engine === 'studio' && !studioOff; if (started && ahead > (studio ? 45 : 25)) { await new Promise((r) => { const h = setTimeout(r, 400); p.timers.add(h); }); continue; }
      let rs; try {
        if (studio) { const g = groupStudio(items, idx, !started); if (started && ahead < 0.3) wait(true); rs = await renderStudio(g, cfg, p.ac.signal); idx += g.length; } else { rs = await renderMB(items[idx], cfg); idx++; }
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
async function trySample(st, text, v, mood, cfg, cb) { stop(); const ctx = AU.initAudio(); const p = (P = { ac: new AbortController(), timers: new Set(), src: new Set() }); const items = sentences(text).map((c) => ({ say: pronounce(text.slice(c.a, c.b)), v, mood, q: true, lead: c.a === 0, gap: GAP.stop, key: 's', pi: 0, ci: 0 }));
  let t = ctx.currentTime + 0.1; const go = (r) => { const b = ctx.createBuffer(1, r.x.length, r.sr); b.copyToChannel(r.x, 0); const n = ctx.createBufferSource(); n.buffer = b; n.playbackRate.value = r.pitch; const g = ctx.createGain(); g.gain.value = r.gain; n.connect(g).connect(AU.voiceOut()); t = Math.max(t, ctx.currentTime + 0.03); n.start(t); t += r.dur + 0.28; p.src.add(n); };
  if (cfg.engine === 'studio') (await renderStudio(items, cfg, p.ac.signal)).forEach((r) => P === p && go(r)); else for (const it of items) { const r = await renderMB(it, cfg); if (P !== p) return; r.forEach(go); }
  const h = setTimeout(() => { if (P === p) P = null; cb.onEnd && cb.onEnd(); }, Math.max(0, (t - ctx.currentTime) * 1000)); p.timers.add(h); }
export { VOICES, MOODS, voiceById, buildCast };

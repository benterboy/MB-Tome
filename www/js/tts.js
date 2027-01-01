// Vorlesen: Android über das native Plugin „MBSpeech“ (alle installierten Engines, z. B. MB Speaker),
// im Browser über die Web Speech API. Lückenlose Warteschlange mit Positions-Ereignissen für exaktes Umblättern.
const Cap = window.Capacitor;
const plugin = (n) => (Cap && typeof Cap.registerPlugin === 'function' ? Cap.registerPlugin(n) : Cap?.Plugins?.[n]);
const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
let MB = null; try { MB = native ? plugin('MBSpeech') : null; } catch (e) { console.warn('MBSpeech', e); }

export const isNative = () => !!MB;

export async function getEngines() {
  if (MB) { try { const r = await MB.getEngines(); return { engines: r.engines, current: r.current, def: r.default }; } catch (e) { return { engines: [], current: null }; } }
  return { engines: [{ name: 'web', label: 'Browser-Sprachausgabe' }], current: 'web' };
}
export async function setEngine(pkg) { if (MB) return MB.setEngine({ engine: pkg }); }

export async function getVoices() {
  if (MB) { try { const r = await MB.getVoices(); return r.voices.sort((a, b) => (b.locale.startsWith('de') - a.locale.startsWith('de')) || (b.quality - a.quality) || a.name.localeCompare(b.name)); } catch (e) { return []; } }
  const load = () => (window.speechSynthesis ? speechSynthesis.getVoices() : []);
  let v = load(); if (!v.length && window.speechSynthesis) { await new Promise((res) => { speechSynthesis.onvoiceschanged = res; setTimeout(res, 1200); }); v = load(); }
  return v.map((x) => ({ name: x.name, locale: x.lang, quality: x.localService ? 400 : 300, network: !x.localService })).sort((a, b) => (b.locale.startsWith('de') - a.locale.startsWith('de')));
}

// Text fürs Sprechen glätten – längentreu (1:1-Ersetzungen), damit Zeichenpositionen für das Umblättern stimmen
export function speakable(t) { return String(t).replace(/\s+/g, ' ').replace(/[—–]/g, ',').replace(/[*_#]/g, ' ').replace(/[„“”»«]/g, '"').trim(); }

const opts = (o = {}) => ({ voice: o.voice || '', rate: o.rate || 1, pitch: o.pitch || 1, volume: o.volume ?? 1, lang: 'de-DE' });

/** Einzelner Text (z. B. Stimme testen). */
export function speak(text, o = {}) {
  text = speakable(text); if (!text) return Promise.resolve();
  if (MB) return MB.speak({ text, ...opts(o) });
  return new Promise((resolve) => { if (!window.speechSynthesis) return resolve(); const u = mkUtter(text, o); u.onend = resolve; u.onerror = resolve; speechSynthesis.speak(u); });
}
function mkUtter(text, o) { const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = o.rate || 1; u.pitch = o.pitch || 1; u.volume = o.volume ?? 1; const v = speechSynthesis.getVoices().find((x) => x.name === o.voice); if (v) u.voice = v; return u; }

/* ---------- Warteschlange ---------- */
const handlers = new Map(); let listening = false; let seq = 0;
function listen() { if (listening || !MB) return; listening = true; MB.addListener('tts', (e) => { const h = handlers.get(e.id); if (!h) return; if (e.type === 'start') h.onStart && h.onStart(); else if (e.type === 'range') h.onRange && h.onRange(e.start, e.end); else if (e.type === 'done' || e.type === 'error' || e.type === 'stop') { handlers.delete(e.id); h.onDone && h.onDone(e.type); } }); }

/** Text in die Sprachwarteschlange (flush=true leert vorher). Ereignisse: onStart, onRange(start), onDone. */
export function enqueue(text, o, h = {}, flush = false) {
  const id = 'u' + ++seq; text = speakable(text);
  if (!text) { setTimeout(() => { h.onStart && h.onStart(); h.onDone && h.onDone('done'); }, 0); return id; }
  if (MB) { listen(); handlers.set(id, h); MB.enqueue({ id, text, flush, ...opts(o) }).catch(() => { handlers.delete(id); h.onDone && h.onDone('error'); }); return id; }
  if (!window.speechSynthesis) { setTimeout(() => h.onDone && h.onDone('error'), 0); return id; }
  if (flush) speechSynthesis.cancel();
  const u = mkUtter(text, o); u.onstart = () => h.onStart && h.onStart(); u.onboundary = (e) => h.onRange && h.onRange(e.charIndex, e.charIndex + (e.charLength || 1));
  u.onend = () => h.onDone && h.onDone('done'); u.onerror = () => h.onDone && h.onDone('error'); speechSynthesis.speak(u); return id;
}
/** Pause in der Warteschlange (Android: echte Stille ohne Lücke im Ablauf). */
export function enqueueSilence(ms, h = {}) {
  const id = 's' + ++seq;
  if (MB) { listen(); handlers.set(id, h); MB.silence({ id, ms: Math.round(ms) }).catch(() => { handlers.delete(id); h.onDone && h.onDone('error'); }); return id; }
  setTimeout(() => { h.onStart && h.onStart(); h.onDone && h.onDone('done'); }, 0); return id;
}
export function stopSpeak() { const hs = [...handlers.values()]; handlers.clear(); if (MB) MB.stop().catch(() => {}); else if (window.speechSynthesis) speechSynthesis.cancel(); hs.forEach((h) => h.onDone && h.onDone('stop')); }

export function openTtsSettings() { if (MB) MB.openSettings().catch(() => {}); }
export function installVoices() { if (MB) MB.installData().catch(() => {}); }
export function keepAwake(on) { if (MB) MB.keepAwake({ on: !!on }).catch(() => {}); else if (navigator.wakeLock) { if (on) navigator.wakeLock.request('screen').then((l) => (keepAwake._l = l)).catch(() => {}); else keepAwake._l?.release?.(); } }

/* ---------- Dateien (Android) ---------- */
// Große Dateien stückweise in den Cache schreiben (kein Absturz durch zu große Übergaben), dann speichern/teilen.
async function toCache(name, base64, onProg) {
  const CH = 786432; const path = 'mbyou_' + Date.now() + '_' + name.replace(/[^\w.\-]+/g, '_');
  let i = 0; do { await MB.writeChunk({ path, data: base64.slice(i, i + CH), append: i > 0 }); i += CH; onProg && onProg(Math.min(1, i / Math.max(1, base64.length))); } while (i < base64.length);
  return path;
}
export async function saveAs(name, base64, mime, onProg) { if (!MB) return null; const path = await toCache(name, base64, onProg); return MB.saveAs({ name, mime, path }); }
export async function shareFile(name, base64, mime, onProg) { if (!MB) return null; const path = await toCache(name, base64, onProg); return MB.shareFile({ path, mime }); }
/** Ohne Nachfrage in den Ordner „MB You“ unter Musik bzw. Downloads speichern (geht auch im Hintergrund). */
export async function saveDirect(name, base64, mime, onProg) { return MB.saveDirect({ name, mime, path: await toCache(name, base64, onProg) }); }
export const saveDirectCached = (path, name, mime, keep) => MB.saveDirect({ path, name, mime, keep });
export const folders = () => MB.folders();
export const pickFolder = (slot) => MB.pickFolder({ slot });
export const resetFolder = (slot) => MB.resetFolder({ slot });
export const openSaved = (uri, mime, share) => MB.openSaved({ uri, mime, share });
export async function saveCached(path, name, mime) { return MB.saveAs({ name, mime, path }); }

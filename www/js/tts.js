// Vorlesen: Unter Android über das native Plugin „MBSpeech“ (alle installierten TTS-Engines, z. B. Google, Samsung, MB Speaker),
// im Browser über die Web Speech API.
const Cap = window.Capacitor;
const plugin = (n) => (Cap && typeof Cap.registerPlugin === 'function' ? Cap.registerPlugin(n) : Cap?.Plugins?.[n]);
const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
let MB = null; try { MB = native ? plugin('MBSpeech') : null; } catch (e) { console.warn('MBSpeech', e); }
let webVoice = null;

export const isNative = () => native;

export async function getEngines() {
  if (MB) { try { const r = await MB.getEngines(); return { engines: r.engines, current: r.current, def: r.default }; } catch (e) { return { engines: [], current: null }; } }
  return { engines: [{ name: 'web', label: 'Browser-Sprachausgabe' }], current: 'web' };
}
export async function setEngine(pkg) { if (MB) return MB.setEngine({ engine: pkg }); }

export async function getVoices() {
  if (MB) { try { const r = await MB.getVoices(); return r.voices.sort((a, b) => (b.locale.startsWith('de') - a.locale.startsWith('de')) || a.name.localeCompare(b.name)); } catch (e) { return []; } }
  const load = () => (window.speechSynthesis ? speechSynthesis.getVoices() : []);
  let v = load(); if (!v.length && window.speechSynthesis) { await new Promise((res) => { speechSynthesis.onvoiceschanged = res; setTimeout(res, 1200); }); v = load(); }
  return v.map((x) => ({ name: x.name, locale: x.lang, quality: x.localService ? 400 : 300, network: !x.localService })).sort((a, b) => (b.locale.startsWith('de') - a.locale.startsWith('de')));
}

export function speak(text, { voice, rate = 1, pitch = 1 } = {}) {
  text = text.replace(/[—–]/g, ', ').replace(/[*_#]/g, '').trim(); if (!text) return Promise.resolve();
  if (MB) return MB.speak({ text, voice: voice || '', rate, pitch, lang: 'de-DE' });
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = rate; u.pitch = pitch;
    const v = speechSynthesis.getVoices().find((x) => x.name === voice); if (v) u.voice = v;
    u.onend = resolve; u.onerror = resolve; speechSynthesis.speak(u);
  });
}
export function stopSpeak() { if (MB) MB.stop().catch(() => {}); else if (window.speechSynthesis) speechSynthesis.cancel(); }
export function openTtsSettings() { if (MB) MB.openSettings().catch(() => {}); }
export function installVoices() { if (MB) MB.installData().catch(() => {}); }

export function keepAwake(on) { if (MB) MB.keepAwake({ on: !!on }).catch(() => {}); else if (navigator.wakeLock) { if (on) navigator.wakeLock.request('screen').then((l) => (keepAwake._l = l)).catch(() => {}); else keepAwake._l?.release?.(); } }

// Android: „Speichern unter“-Dialog (Ordner & Dateiname frei wählbar). Liefert {name} oder {cancelled}.
export async function saveAs(name, base64, mime) { if (!MB) return null; return MB.saveAs({ name, data: base64, mime }); }

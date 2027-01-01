// Wartezeiten, die auch im Hintergrund stimmen: Android bremst normale Zeitgeber einer unsichtbaren Seite auf bis zu eine Minute aus,
// Zeitgeber in einem eigenen Worker nicht.
let W = null, n = 0; const open = new Map();
try {
  W = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' })));
  W.onmessage = (e) => { const f = open.get(e.data); open.delete(e.data); f && f(); }; W.onerror = () => { W = null; open.forEach((f) => f()); open.clear(); };
} catch (e) { W = null; }
/** Wartet ms Millisekunden; mit signal abbrechbar (wirft AbortError). */
export const later = (ms = 0, signal) => new Promise((res, rej) => {
  if (signal?.aborted) return rej(new DOMException('Abgebrochen', 'AbortError')); let id = 0, h = 0;
  const stop = () => { open.delete(id); clearTimeout(h); rej(new DOMException('Abgebrochen', 'AbortError')); }; const ok = () => { signal?.removeEventListener('abort', stop); res(); };
  signal?.addEventListener('abort', stop, { once: true }); if (W) { id = ++n; open.set(id, ok); W.postMessage([id, ms]); } else h = setTimeout(ok, ms);
});

// Ist die App gerade nicht zu sehen? (document.hidden allein reicht nicht: während einer Aufgabe hält die App die Seite absichtlich wach)
let off = false; const Cap = globalThis.Capacitor;
try { if (Cap?.isNativePlatform?.()) (Cap.registerPlugin ? Cap.registerPlugin('App') : Cap.Plugins.App).addListener('appStateChange', (e) => { off = !e.isActive; }); } catch (e) { /* nur Browser */ }
export const unseen = () => off || document.hidden;

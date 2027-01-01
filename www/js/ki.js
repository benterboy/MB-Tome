// KI auf dem Handy (kostenlos, ohne Schlüssel): Verbindung zum nativen Plugin „MBLlm“ – Modell laden, schreiben, abbrechen, abkühlen
import { setLocalAI } from './ai.js';
const Cap = window.Capacitor; let P = window.__MB_LLM || null;
try { if (!P && Cap?.isNativePlatform?.()) P = Cap.registerPlugin ? Cap.registerPlugin('MBLlm') : Cap.Plugins?.MBLlm; } catch (e) { console.warn('MBLlm', e); }
export const KI_MODELS = { 'gemma-4-E2B-it': { name: 'Schnell', size: '2,5 GB', ram: 5.5e9 }, 'gemma-4-E4B-it': { name: 'Besseres Deutsch, langsamer', size: '3,5 GB', ram: 7.3e9 } };
export const kiAvailable = () => !!P;
export const kiStatus = async (model) => (P ? P.status({ model }) : { state: 'web' });
export const kiDownload = (model, mobile) => P.download({ model, mobile });
export const kiRemove = (model) => P.remove({ model });
export const kiRetryFast = () => P.retryFast();
export const kiLast = { rate: 0, how: '' };

const abort = () => new DOMException('Abgebrochen', 'AbortError'); let listening = false, seq = 0; const open = new Map();
const wait = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(abort()); }, { once: true }); });
async function run({ model, system, user, maxTokens, temperature, onText, signal, note }) {
  if (!P) throw new Error('Die KI auf dem Handy gibt es nur in der Android-App.');
  if (signal?.aborted) throw abort();
  if (!listening) { listening = true; await P.addListener('llm', (e) => open.get(e.id)?.(e.text)); }
  // Wird das Handy heiß, macht die KI eine Pause, statt weiter zu heizen
  for (let k = 0; k < 20; k++) { const s = await P.status({ model }); if ((s.thermal || 0) < 3) break; note?.('Das Handy ist warm. Kurze Pause zum Abkühlen …'); await wait(15000, signal); }
  const id = 'k' + ++seq; let first = false; note?.('Die KI auf dem Handy denkt nach …'); open.set(id, (t) => { if (!first) { first = true; note?.(''); } onText && onText(t); });
  const stop = () => P.cancel().catch(() => {}); signal?.addEventListener('abort', stop, { once: true });
  try { const r = await P.generate({ id, model, system, user, maxTokens, temperature }); if (signal?.aborted) throw abort(); note?.(''); kiLast.how = r.how; kiLast.rate = r.ms > r.firstMs ? r.text.length / ((r.ms - r.firstMs) / 1000) : 0; return r.text; }
  catch (e) { if (signal?.aborted) throw abort(); throw e; }
  finally { open.delete(id); signal?.removeEventListener('abort', stop); }
}
setLocalAI(run);

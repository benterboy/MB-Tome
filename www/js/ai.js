// KI-Autor: plant die Geschichte zuerst (Figuren, Kausalkette, Kapitelplan) und schreibt dann jedes Kapitel einzeln,
// mit dem vollständigen Plan und dem wörtlichen Ende des Vorkapitels – für lange, schlüssige, folgerichtige Bücher.
import { GENRES, STYLES } from './genres.js';

export const PROVIDERS = {
  local: { name: 'KI auf dem Handy (kostenlos)', keyHint: '', keyUrl: '', models: ['gemma-4-E4B-it'] },
  gemini: { name: 'Google Gemini', keyHint: 'AIza…', keyUrl: 'aistudio.google.com/apikey', models: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-2.5-flash'] },
  anthropic: { name: 'Anthropic Claude', keyHint: 'sk-ant-…', keyUrl: 'console.anthropic.com', models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'] },
  openai: { name: 'OpenAI ChatGPT', keyHint: 'sk-…', keyUrl: 'platform.openai.com/api-keys', models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1', 'gpt-4o'] },
  custom: { name: 'Eigener Server (OpenAI-kompatibel, z. B. LM Studio, Ollama)', keyHint: 'optional', keyUrl: '', models: [] },
};
export const AI_DEFAULTS = { provider: 'off', keys: {}, models: { local: 'gemma-4-E4B-it', gemini: 'gemini-3.8-flash', anthropic: 'claude-sonnet-5-5', openai: 'gpt-5-mini', custom: '' }, baseUrl: 'http://192.168.0.10:1234/v1' };
export function normalizeAI(c = {}) { // ältere Einstellungen übernehmen
  const n = { ...AI_DEFAULTS, ...c, keys: { ...(c.keys || {}) }, models: { ...AI_DEFAULTS.models, ...(c.models || {}) } };
  if (c.key && !c.keys) n.keys[c.provider === 'openai' ? (/openai\.com/.test(c.baseUrl || '') ? 'openai' : 'custom') : 'anthropic'] = c.key;
  if (c.model && !c.models) n.models.anthropic = c.model;
  if (c.provider === 'openai' && c.baseUrl && !/openai\.com/.test(c.baseUrl)) n.provider = 'custom';
  delete n.key; delete n.model; delete n.oaModel; return n;
}
export const AI_LENGTHS = { short: { chapters: 3, words: 1000 }, medium: { chapters: 5, words: 1800 }, long: { chapters: 8, words: 2800 } };
const keyOf = (cfg) => (cfg.keys || {})[cfg.provider] || '';
const modelOf = (cfg) => (cfg.models || {})[cfg.provider] || PROVIDERS[cfg.provider]?.models[0];
const oaBase = (cfg) => (cfg.provider === 'openai' ? 'https://api.openai.com/v1' : (cfg.baseUrl || '').replace(/\/$/, ''));

// KI auf dem Handy: die Ausführung (natives Plugin) wird von außen gesetzt: fn({ model, system, user, maxTokens, temperature, json, onText, signal }) → Text
let localRun = null; export const setLocalAI = (fn) => { localRun = fn; };
const isLocal = (cfg) => cfg.provider === 'local';
// Texte für das kleine Modell begrenzen (Kontextfenster): gleichmäßig je Kapitel kürzen
const clip = (t, n) => (t.length <= n ? t : t.slice(0, Math.round(n * 0.6)) + ' […] ' + t.slice(-Math.round(n * 0.35)));

export async function listModels(cfg) {
  const key = keyOf(cfg);
  if (cfg.provider === 'gemini') { const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } }); if (!r.ok) throw new Error(await errText(r)); const j = await r.json();
    return (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/(tts|image|embedding|live|audio|transcribe|robotics|computer)/i.test(m.name)).map((m) => m.name.replace('models/', '')); }
  if (cfg.provider === 'anthropic') { const r = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }); if (!r.ok) throw new Error(await errText(r)); return ((await r.json()).data || []).map((m) => m.id); }
  const r = await fetch(oaBase(cfg) + '/models', { headers: key ? { authorization: 'Bearer ' + key } : {} }); if (!r.ok) throw new Error(await errText(r));
  return ((await r.json()).data || []).map((m) => m.id).filter((id) => cfg.provider !== 'openai' || /^(gpt|o\d|chatgpt)/.test(id)).sort();
}
async function errText(r) { let t = ''; try { const j = await r.json(); t = j.error?.message || JSON.stringify(j).slice(0, 200); } catch (e) { t = r.statusText; } const hint = r.status === 401 || r.status === 403 ? ' – API-Schlüssel prüfen.' : r.status === 404 ? ' – Modell nicht gefunden, bitte anderes Modell wählen.' : r.status === 429 ? ' – Kontingent/Limit erreicht, kurz warten.' : ''; return `KI-Fehler ${r.status}: ${t}${hint}`; }

// Kontingent-Meldungen von Google auswerten: Tagesgrenze (Warten zwecklos) oder Minutengrenze (mit genannter Wartezeit)
const spent = new Map(); // Modell → Zeitpunkt, ab dem es wieder versucht wird
/** Nächste Freigabe des Tageskontingents: Mitternacht in Kalifornien, als Uhrzeit hier. */
export function resetTime(now = new Date()) { const h = (d) => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(d); const d = new Date(now); d.setMinutes(0, 0, 0); for (let k = 0; k < 26; k++) { d.setHours(d.getHours() + 1); if (h(d) === 0) break; } return d; }
async function httpError(res, cfg, model) {
  if (res.status !== 429 || cfg.provider !== 'gemini') return new Error(await errText(res));
  let det = [], msg = ''; try { const j = await res.json(); const e = (Array.isArray(j) ? j[0] : j).error || {}; det = e.details || []; msg = e.message || ''; } catch (e) {}
  const v = det.flatMap((d) => d.violations || []); const day = v.some((x) => /PerDay/i.test(x.quotaId || '') || String(x.quotaValue) === '0') || /limit: 0\b|PerDay/i.test(msg); const sec = parseFloat(det.find((d) => d.retryDelay)?.retryDelay || (msg.match(/retry in ([\d.]+)s/i) || [])[1] || 0);
  const e = new Error(day ? `Das kostenlose Tageskontingent für ${model} ist aufgebraucht.` : 'Google lässt gerade nur wenige Anfragen pro Minute zu.'); e.perDay = day; e.wait = Math.min(90, Math.ceil(sec)); e.quota = true; if (day) spent.set(model, Date.now() + 3600e3); return e;
}

/* ---------- Transport mit Streaming ---------- */
async function callOnce(cfg, system, user, maxTokens, onText, signal, json) {
  const key = keyOf(cfg); const model = modelOf(cfg); const P = cfg.provider;
  if (!P || P === 'off') throw new Error('Kein KI-Anbieter gewählt (Einstellungen › KI-Autor).');
  if (P === 'local') { if (!localRun) throw new Error('Die KI auf dem Handy gibt es nur in der Android-App.'); const out = await localRun({ model, system, user, maxTokens, temperature: cfg.temp ?? (json ? 0.4 : 0.7), json, onText, signal, note: cfg._onStatus }); if (!out.trim()) throw new Error('Die KI auf dem Handy hat keinen Text geliefert.'); return out; }
  if (P !== 'custom' && !key) throw new Error(`Bitte API-Schlüssel für ${PROVIDERS[P].name} eintragen (Einstellungen › KI-Autor).`);
  let url, headers, body, pick;
  if (P === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    headers = { 'content-type': 'application/json', 'x-goog-api-key': key };
    body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: Math.min(65536, maxTokens + 8192), temperature: json ? 0.7 : 0.9, ...(json ? { responseMimeType: 'application/json' } : {}) } };
    pick = (j) => { if (j.error) throw new Error('KI-Fehler: ' + j.error.message); const c = j.candidates?.[0]; if (c?.finishReason === 'SAFETY' || j.promptFeedback?.blockReason) throw new Error('Gemini hat den Inhalt aus Sicherheitsgründen blockiert. Bitte Vorgaben anpassen.'); return (c?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join(''); };
  } else if (P === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    body = { model, max_tokens: maxTokens, system, stream: true, messages: [{ role: 'user', content: user }] };
    pick = (j) => { if (j.type === 'error') throw new Error('KI-Fehler: ' + (j.error?.message || '')); return j.type === 'content_block_delta' ? j.delta?.text || '' : ''; };
  } else {
    url = oaBase(cfg) + '/chat/completions';
    headers = { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) };
    body = { model, stream: true, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], ...(P === 'openai' ? { max_completion_tokens: maxTokens + 4000 } : { max_tokens: maxTokens }) };
    pick = (j) => { if (j.error) throw new Error('KI-Fehler: ' + (j.error.message || '')); return j.choices?.[0]?.delta?.content || ''; };
  }
  let res;
  try { res = await fetch(url, { method: 'POST', signal, headers, body: JSON.stringify(body) }); }
  catch (e) { if (signal?.aborted) throw e; throw transient(new Error('Keine Verbindung zum KI-Dienst. Internet prüfen' + (P === 'custom' ? ' und Server-Adresse.' : '.'))); }
  if (!res.ok) { const err = await httpError(res, cfg, model); if ([408, 409, 425, 429, 500, 502, 503, 504, 529].includes(res.status)) transient(err); throw err; }
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '', out = '';
  const handle = (ln) => { if (!ln.startsWith('data:')) return; const d = ln.slice(5).trim(); if (!d || d === '[DONE]') return; let j; try { j = JSON.parse(d); } catch (e) { return; } const t = pick(j); if (t) { out += t; onText && onText(out); } };
  try { for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(handle); } }
  catch (e) { if (signal?.aborted) throw e; if (e.message?.startsWith('KI-Fehler') || e.message?.startsWith('Gemini')) throw e; throw transient(new Error('Verbindung während des Schreibens unterbrochen.')); }
  if (buf) handle(buf);
  if (!out.trim()) throw transient(new Error('Die KI hat keinen Text geliefert.'));
  return out;
}
const transient = (e) => { e.transient = true; return e; };
const FALLBACK = { local: [], gemini: ['gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'], anthropic: ['claude-sonnet-5-5', 'claude-haiku-5-5'], openai: [], custom: [] };
const WAITS = [5, 10, 20, 30, 45, 60, 90];
const sleep = (sec, signal, tick) => new Promise((res, rej) => { let left = sec; tick && tick(left); const iv = setInterval(() => { if (signal?.aborted) { clearInterval(iv); rej(new DOMException('Abgebrochen', 'AbortError')); return; } left--; tick && tick(left); if (left <= 0) { clearInterval(iv); res(); } }, 1000); });
// Robuster Aufruf: automatische Wiederholung bei Überlastung/Netzproblemen, optional Ausweichmodell
async function call(cfg, system, user, maxTokens, onText, signal, json = false) {
  const first = modelOf(cfg); const all = [first, ...(cfg.autoFallback === false ? [] : (FALLBACK[cfg.provider] || []).filter((m) => m !== first))]; const free = all.filter((m) => !(spent.get(m) > Date.now())); const models = free.length ? free : [first];
  const over = () => Object.assign(new Error(`Dein kostenloses Tageskontingent bei Google Gemini ist aufgebraucht. Google gibt es gegen ${resetTime().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr wieder frei.`), { quota: true });
  let mi = 0, tries = 0, lastErr;
  for (let attempt = 0; attempt < 12; attempt++) {
    const c = { ...cfg, models: { ...cfg.models, [cfg.provider]: models[mi] } };
    try { const out = await callOnce(c, system, user, maxTokens, onText, signal, json); if (mi > 0) cfg._onStatus && cfg._onStatus(`Weiter mit Ausweichmodell ${models[mi]}`); return out; }
    catch (e) {
      if (signal?.aborted || !e.transient || cfg.once) throw e; lastErr = e; tries++;
      if (e.perDay) { if (mi >= models.length - 1) throw over(); mi++; tries = 0; cfg._onStatus && cfg._onStatus(`Tageskontingent von ${models[mi - 1]} aufgebraucht – weiter mit ${models[mi]} …`); continue; }
      if (tries >= 3 && mi < models.length - 1) { mi++; tries = 0; cfg._onStatus && cfg._onStatus(`${models[mi - 1]} ist ausgelastet – wechsle zu ${models[mi]} …`); continue; }
      const w = e.wait ? e.wait + 1 : WAITS[Math.min(tries - 1, WAITS.length - 1)];
      await sleep(w, signal, (left) => cfg._onStatus && cfg._onStatus(`${e.message.replace(/^KI-Fehler \d+: /, '').slice(0, 90)} – neuer Versuch in ${left} s (Versuch ${attempt + 2})`));
    }
  }
  throw lastErr;
}
async function callJSON(cfg, system, user, maxTokens, onText, signal) {
  let err; for (let k = 0; k < 3; k++) { const t = await call(cfg, system, user, maxTokens, onText, signal, true); try { return parseJSON(t); } catch (e) { err = e; cfg._onStatus && cfg._onStatus('Antwort unvollständig – wird neu angefordert …'); } }
  throw err;
}
function parseJSON(t) { t = t.replace(/```(json)?/g, ''); const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('Die KI hat kein gültiges Ergebnis geliefert.'); const raw = t.slice(a, b + 1);
  try { return JSON.parse(raw); } catch (e) { return JSON.parse(raw.replace(/,\s*([}\]])/g, '$1').replace(/[\u0000-\u0019]+/g, ' ')); } }
const words = (t) => (t.match(/\S+/g) || []).length;

/* ---------- Prompts ---------- */
const SYSTEM = `Du bist eine preisgekrönte deutschsprachige Romanautorin. Du schreibst lebendige, bildreiche, sprachlich saubere Prosa mit glaubwürdigen Figuren, Dialogen und einem klaren Spannungsbogen.
Oberstes Gebot ist SCHLÜSSIGKEIT:
- Jede Szene folgt ursächlich aus der vorherigen. Keine Sprünge, keine Zufälle aus dem Nichts.
- Figuren werden erst eingeführt, bevor sie handeln. Niemand weiß etwas, das er im Verlauf nicht erfahren hat.
- Orts- und Zeitwechsel werden klar markiert und begründet.
- Die Prämisse der Leserin/des Lesers wird exakt eingehalten (z. B. „wissen nichts voneinander“ bedeutet: sie wissen es wirklich nicht, bis die Handlung sie zusammenführt).
- Szenen werden ausführlich auserzählt (Handlung, Gedanken, Sinneseindrücke, Dialog) statt zusammengefasst.
Bei erotischen Geschichten schreibst du sinnlich und geschmackvoll für Erwachsene, ohne explizite Darstellungen; alle Beteiligten sind erwachsen.`;

function heroText(h) {
  return [`Name: ${h.name}`, `Geschlecht: ${h.gender === 'm' ? 'männlich' : 'weiblich'}`, h.age && `Alter: ${h.age}`, h.job && `Beruf: ${h.job}`, h.place && `Ort: ${h.place}`, h.traits && `Eigenschaften: ${h.traits}`, h.hobby && `Leidenschaft: ${h.hobby}`, h.dream && `Traum: ${h.dream}`, h.companion && `Begleiter: ${h.companion}`, h.keywords && `Stichworte: ${h.keywords}`].filter(Boolean).join('\n');
}
const gNames = (gs) => gs.map((g) => GENRES[g]?.name || g).join(', ');

export async function aiPlan(cfg, input, signal, onText) {
  const L = AI_LENGTHS[input.length] || AI_LENGTHS.medium;
  const user = `Plane einen Roman.
HAUPTFIGUR:
${heroText(input.hero)}
${input.idea ? `\nHANDLUNGSIDEE DER LESERIN/DES LESERS (unbedingt genau umsetzen):\n${input.idea}\n` : ''}${input.cast ? `\nWEITERE FIGUREN:\n${input.cast}\n` : ''}${input.rules?.length ? rulesText(input.rules) + '\n' : ''}
Genres: ${gNames(input.genres)}
Erzählstil: ${STYLES[input.style]?.name} (${STYLES[input.style]?.desc})
Perspektive: ${input.pov === 'ich' ? 'Ich-Erzähler (Hauptfigur)' : 'dritte Person'}
Umfang: genau ${L.chapters} Kapitel, jedes etwa ${L.words} Wörter.
${input.title ? 'Titel: ' + input.title : 'Erfinde einen packenden, kurzen Titel (höchstens 6 Wörter).'}

Erstelle einen lückenlosen Kapitelplan. Für jedes Kapitel beschreibe in ${isLocal(cfg) ? '4–6' : '6–10'} Sätzen konkret: wo und wann es spielt, welche Figuren auftreten (nur bereits eingeführte oder hier neu eingeführte), was genau geschieht, warum es aus dem vorherigen Kapitel folgt und womit das Kapitel endet.
Antworte nur mit JSON:
{"title":"…","subtitle":"…","logline":"1–2 Sätze","setting":"Ort/Zeit","characters":[{"name":"…","gender":"m oder f","role":"…","description":"Alter, Aussehen, Wesen, Ziel, Geheimnis"}],"chapters":[{"title":"…","content":"…"}],"ending":"Wie die Geschichte endet"}`;
  let plan = await callJSON(cfg, SYSTEM, user, 8000, onText, signal);
  if (!Array.isArray(plan.chapters) || plan.chapters.length < L.chapters) { cfg._onStatus && cfg._onStatus('Kapitelplan unvollständig – wird ergänzt …'); const p2 = await callJSON(cfg, SYSTEM, user + `\n\nWICHTIG: Das Feld "chapters" muss GENAU ${L.chapters} Einträge enthalten.`, 9000, onText, signal); if (Array.isArray(p2.chapters) && p2.chapters.length >= (plan.chapters?.length || 0)) plan = p2; }
  if (!Array.isArray(plan.chapters) || !plan.chapters.length) throw new Error('Kapitelplan unvollständig.');
  plan.chapters = plan.chapters.slice(0, L.chapters);
  plan.words = L.words; plan.style = input.style; plan.pov = input.pov; plan.genres = input.genres; plan.hero = input.hero; plan.idea = input.idea || ''; if (input.rules?.length) plan.rules = input.rules;
  return plan;
}

const rulesText = (r) => (r?.length ? `\nFESTE VORGABEN DER LESERIN/DES LESERS (gelten in der ganzen Geschichte, haben Vorrang vor allem anderen):\n${r.map((x) => '- ' + x).join('\n')}` : '');
function planText(plan) {
  return `TITEL: ${plan.title}\nLOGLINE: ${plan.logline || ''}\nSCHAUPLATZ: ${plan.setting || ''}\nFIGUREN:\n${(plan.characters || []).map((c) => `- ${c.name} (${c.role}): ${c.description}`).join('\n')}\nKAPITELPLAN:\n${plan.chapters.map((c, i) => `${i + 1}. ${c.title}: ${c.content}`).join('\n')}\nENDE: ${plan.ending || ''}${rulesText(plan.rules)}`;
}

export async function aiChapter(cfg, plan, i, prevText, signal, onText) {
  const ch = plan.chapters[i]; const target = plan.words || 1800; const tail = (prevText || '').slice(-3000);
  const style = `Stil: ${STYLES[ch.style || plan.style]?.name || 'Klassisch'}. Genres: ${gNames(ch.genres || plan.genres || [])}. Perspektive: ${plan.pov === 'ich' ? 'Ich-Erzähler' : 'dritte Person'}.`;
  const base = `${planText(plan)}\n\n${i > 0 ? `WÖRTLICHES ENDE VON KAPITEL ${i}:\n„…${tail}“\n\n` : ''}Schreibe jetzt KAPITEL ${i + 1} „${ch.title}“ exakt gemäß Plan:\n${ch.content}\n${ch.extra ? '\nZusätzliche Vorgaben: ' + ch.extra + '\n' : ''}\n${style}\nLänge: mindestens ${Math.round(target * 0.9)} und etwa ${target} Wörter. Erzähle die Szenen vollständig aus, mit Dialogen. Wörtliche Rede immer in „…“; mach durch Redebegleitsätze klar, wer spricht und in welcher Stimmung (flüsterte, rief, lachte …). Schließe nahtlos an das vorige Kapitel an.\nFormat: nur der Fließtext, Absätze durch eine Leerzeile getrennt. Keine Überschrift, keine Kapitelnummer, kein Markdown.`;
  if (isLocal(cfg)) return localChapter(cfg, plan, i, tail, style, signal, onText);
  let text = (await call(cfg, SYSTEM, base, Math.min(16000, Math.round(target * 2.4) + 600), onText, signal)).trim();
  for (let k = 0; k < 2 && words(text) < target * 0.8; k++) {
    const more = `${base}\n\nBISHER GESCHRIEBEN VON DIESEM KAPITEL (Ende):\n„…${text.slice(-2500)}“\n\nSetze das Kapitel nahtlos fort (ohne Wiederholung), bis es etwa ${target - words(text)} weitere Wörter umfasst und das geplante Kapitelende erreicht ist.`;
    const add = (await call(cfg, SYSTEM, more, Math.min(12000, Math.round((target - words(text)) * 2.4) + 600), (t) => onText && onText(text + '\n\n' + t), signal)).trim();
    if (!add) break; text += '\n\n' + add;
  }
  return { title: ch.title, genres: ch.genres || plan.genres, paras: text.replace(/\r/g, '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => ({ text: t.replace(/^#+\s*/, ''), sfx: [], img: null })) };
}

// Kleines Modell: das Kapitel Abschnitt für Abschnitt schreiben, jeder Abschnitt bekommt nur seinen Teil des Plans
const LSYS = `Du bist eine erfahrene deutsche Autorin. Du schreibst natürliches, fehlerfreies Deutsch: klare Sätze, gebräuchliche Wörter, richtige Grammatik. Du erfindest keine Wörter, stapelst keine Vergleiche und Adjektive und wiederholst dich nicht. Du erzählst, was geschieht: Handlung und Gespräche stehen im Vordergrund, dazu wenige treffende Einzelheiten.`;
async function localChapter(cfg, plan, i, tail, style, signal, onText) {
  const ch = plan.chapters[i], target = plan.words || 1000; const sent = ch.content.match(/[^.!?]+[.!?]+["“]?|[^.!?]+$/g) || [ch.content]; const n = Math.max(1, Math.min(Math.round(target / 450), 6, Math.max(2, sent.length))); let text = '';
  const people = (plan.characters || []).map((c) => `- ${c.name} (${c.role}): ${clip(String(c.description || ''), 260)}`).join('\n');
  for (let k = 0; k < n; k++) {
    const part = sent.slice(Math.floor(k * sent.length / n), Math.floor((k + 1) * sent.length / n)).join(' ').trim(); const before = (text || tail).slice(-2200);
    const user = `Roman „${plan.title}“. ${plan.logline || ''}\nFIGUREN:\n${people}${rulesText(plan.rules)}\n${i > 0 ? `\nBISHER: ${plan.chapters.slice(0, i).map((c) => clip(c.content, 300)).join(' ')}\n` : ''}${ch.extra ? `\nZUSÄTZLICH: ${ch.extra}\n` : ''}${before ? `\nDIREKT DAVOR STEHT IM BUCH:\n„…${before}“\n` : ''}
Schreibe jetzt ${k === 0 ? `den Anfang von Kapitel ${i + 1} „${ch.title}“` : 'die direkte Fortsetzung'}. Genau das geschieht in diesem Abschnitt, nicht mehr:\n${part || 'Die Szene klingt ruhig aus.'}\n
${style} Etwa ${Math.round(target / n)} Wörter. Erzähle die Szene aus, mit Handlung und Gesprächen. Wörtliche Rede in „…“, und es ist immer klar, wer spricht. Wiederhole nichts von dem, was davor steht.${k < n - 1 ? ' Die Geschichte geht danach weiter, also kein Schlusswort.' : i === plan.chapters.length - 1 ? ` Hier endet das Buch: ${plan.ending || ''}` : ''}\nNur der Erzähltext, Absätze durch eine Leerzeile getrennt, keine Überschrift.`;
    const add = (await call(cfg, LSYS, user, Math.round(target / n * 3.2) + 300, (t) => onText && onText(text + '\n\n' + t), signal)).trim(); text += (text ? '\n\n' : '') + add;
  }
  return { title: ch.title, genres: ch.genres || plan.genres, paras: toParas(text) };
}
const toParas = (text) => text.replace(/\r/g, '').replace(/\*\*?([^*\n]+)\*\*?/g, '$1').split(/\n\s*\n/).map((t) => t.trim().replace(/^#+\s*/, '').replace(/"([^"\n]+)"/g, '„$1“')).filter((t) => t && !/^(-{3,}|\*{3,}|kapitel \d+.{0,60})$/i.test(t)).map((t) => ({ text: t, sfx: [], img: null }));

// Fortsetzung: neue Kapitel planen, die schlüssig an das Bisherige anknüpfen
export async function aiPlanContinuation(cfg, story, opts, signal, onText) {
  const n = { short: 1, medium: 2, long: 3 }[opts.size] || 1;
  const plan = story.plan || pseudoPlan(story);
  const user = `${planText(plan)}\n\nDie Geschichte ist bis Kapitel ${story.chapters.length} geschrieben. Plane ${n} weitere Kapitel, die schlüssig und folgerichtig anschließen.
Neue Vorgaben der Leserin/des Lesers:
- Genres ab jetzt: ${gNames(opts.genres)}
- Stil ab jetzt: ${STYLES[opts.style]?.name}
${opts.text ? '- Was als Nächstes passieren soll: ' + opts.text : ''}
${opts.person ? '- Neue Figur (sauber einführen): ' + opts.person : ''}
${opts.place ? '- Neuer Ort (Weg dorthin begründen): ' + opts.place : ''}
Antworte nur mit JSON: {"characters":[{"name":"…","gender":"m oder f","role":"…","description":"…"}],"chapters":[{"title":"…","content":"6–10 Sätze konkreter Ablauf"}],"ending":"…"}`;
  const j = await callJSON(cfg, SYSTEM, user, 5000, onText, signal);
  const np = { ...plan, characters: [...(plan.characters || []), ...(j.characters || [])], chapters: [...plan.chapters.slice(0, story.chapters.length), ...j.chapters.map((c) => ({ ...c, genres: opts.genres, style: opts.style }))], ending: j.ending || plan.ending, words: plan.words || AI_LENGTHS[story.length]?.words || 1800 };
  return np;
}
export function pseudoPlan(story) {
  return { title: story.title, logline: '', setting: story.hero?.place || '', characters: [{ name: story.hero?.name, role: 'Hauptfigur', description: story.hero?.traits || '' }], chapters: story.chapters.map((c) => ({ title: c.title, content: c.paras.map((p) => p.text).join(' ').slice(0, 600) })), style: story.style, genres: story.genres, pov: story.pov, rules: story.rules, words: AI_LENGTHS[story.length]?.words || 1800 };
}

export async function aiExtras(cfg, story, author) {
  const text = story.chapters.map((c) => c.title + ': ' + c.paras.map((p) => p.text).join(' ').slice(0, 2500)).join('\n').slice(0, 24000);
  const user = `Geschichte „${story.title}“:\n${text}\n\nErstelle: 1) eine Inhaltsangabe (Fließtext, 150–250 Wörter), 2) einen Klappentext für die Buchrückseite (60–100 Wörter, spannend, ohne Spoiler), 3) eine Kurzvita für ${author.name || 'die Autorin/den Autor'} aus diesen Angaben: ${JSON.stringify({ ...author, photo: undefined })} (50–80 Wörter, dritte Person), 4) einen kurzen Untertitel.\nAntworte nur mit JSON: {"summary":"…","blurb":"…","vita":"…","subtitle":"…"}`;
  return callJSON(cfg, SYSTEM, user, 3000);
}
export async function aiTest(cfg) { return call(cfg, 'Antworte knapp auf Deutsch.', 'Antworte nur mit: Verbindung steht.', 50); }

// Hörspiel-Regie: Sprecher und Stimmung für jede wörtliche Rede eines Kapitels
export async function aiRegie(cfg, story, ci, quotes, names, moods, signal) {
  const text = story.chapters[ci].paras.map((p) => p.text).join('\n\n').slice(0, 40000);
  const user = `Du führst Hörspielregie. Kapitel:\n${text}\n\nBekannte Figuren: ${names.join(', ')}\nWörtliche Reden, nummeriert:\n${quotes.map((q, i) => `${i}: ${q.text.slice(0, 90)}`).join('\n')}\n\nBestimme für JEDE Nummer aus dem Zusammenhang, wer spricht (Name wie oben, sonst kurze Bezeichnung wie "Wirtin"), das Geschlecht (m/f) und die Stimmung (genau eine von: ${moods.join(', ')}).\nAntworte nur mit JSON: {"q":[{"i":0,"who":"…","g":"m","m":"neutral"}]}`;
  const j = await callJSON(cfg, 'Du bist eine erfahrene deutsche Hörspielregisseurin. Du antwortest nur mit gültigem JSON.', user, 300 + quotes.length * 45, null, signal);
  return (j.q || []).filter((r) => quotes[r.i]).map((r) => ({ pi: quotes[r.i].pi, a: quotes[r.i].a, who: String(r.who || '').slice(0, 40), g: r.g === 'f' ? 'f' : 'm', m: moods.includes(r.m) ? r.m : 'neutral' }));
}

/* ---------- Nachträgliche Änderung der ganzen Geschichte ---------- */
const REV = `Du bist die Autorin dieses Buches und zugleich eine genaue Lektorin. Die Leserin/der Leser wünscht eine nachträgliche Änderung. Du setzt sie in der GANZEN Geschichte folgerichtig um: nicht nur an der Stelle, an der etwas zuerst vorkommt, sondern überall, wo es Folgen hat (Dialoge, Handlung, Gedanken, Rückblicke, Andeutungen, Auflösung). Was von der Änderung nicht berührt ist, bleibt wortgleich stehen.`;
const numbered = (ch) => ch.paras.map((p, i) => `[${i + 1}] ${p.text}`).join('\n\n');
const wholeText = (story, max) => max ? story.chapters.map((c, i) => `### KAPITEL ${i + 1}: ${c.title}\n${clip(c.paras.map((p) => p.text).join('\n'), Math.floor(max / story.chapters.length))}`).join('\n\n') : story.chapters.map((c, i) => `### KAPITEL ${i + 1}: ${c.title}\n${c.paras.map((p) => p.text).join('\n\n')}`).join('\n\n');

/** Schritt 1: Was bedeutet der Wunsch für das ganze Buch? Liefert angepassten Plan und Anweisungen je Kapitel. */
export async function aiRevisePlan(cfg, story, wish, signal, onText) {
  const plan = story.plan ? { ...story.plan, rules: story.rules } : pseudoPlan(story); const n = plan.chapters.length;
  const user = `${planText(plan)}\n\nDER GESCHRIEBENE TEXT:\n${wholeText(story, isLocal(cfg) ? 22000 : 0)}\n\n${story.blurb ? `KLAPPENTEXT: ${story.blurb}\n` : ''}${story.summary ? `INHALTSANGABE: ${story.summary}\n` : ''}
ÄNDERUNGSWUNSCH DER LESERIN/DES LESERS (genau so umsetzen):
„${wish}“

Überlege, welche Folgen das für die ganze Geschichte hat. Beispiel: Kann ein Gegenstand nicht mehr sprechen, müssen alle seine Sätze weg, niemand antwortet ihm mehr, und was er bisher verraten hat, erfahren die Figuren auf einem anderen, glaubwürdigen Weg, den du festlegst. Lege solche Ersatzlösungen EINMAL fest, damit alle Kapitel zusammenpassen.
Der Plan hat genau ${n} Kapitel, das bleibt so. Nimm den bisherigen Titel, wenn er noch passt.
Antworte nur mit JSON:
{"understood":"ein kurzer Satz: was geändert wird","rules":["kurze, eindeutige Regel, die ab jetzt überall gilt"],"title":"…","subtitle":"…","setting":"…","characters":[{"name":"…","gender":"m oder f","role":"…","description":"…"}],"chapters":[{"n":1,"title":"…","content":"angepasster Inhalt dieses Kapitels","change":"was in diesem Kapitel konkret umzuschreiben ist, leer wenn nichts"}],"ending":"…","blurb":"${story.blurb ? 'angepasster Klappentext' : ''}","summary":"${story.summary ? 'angepasste Inhaltsangabe' : ''}"}`;
  const small = `BUCH „${plan.title}“:\n${wholeText(story, 20000)}\n\nDie Leserin wünscht nachträglich diese Änderung: „${wish}“\n\nFormuliere daraus Regeln für das ganze Buch. Die erste Regel sagt unmissverständlich, was nicht mehr vorkommen darf, mit allem, was dazugehört (Beispiel: „Der Hund lebt nicht mehr bei Anna: Er kommt in keiner Szene vor, niemand ruft oder füttert ihn.“). Die zweite Regel legt EINEN konkreten Ersatz fest, durch den die Figuren alles Wichtige trotzdem erfahren: einen bestimmten Gegenstand oder eine bestimmte Person (Beispiel: „Den Weg zum Schatz erfährt Anna aus einer Karte, die im Hundehalsband steckt.“). Höchstens drei Regeln. Sag danach je Kapitel in ein bis zwei Sätzen, was umzuschreiben ist.\nAntworte nur mit JSON: {"understood":"ein kurzer Satz","rules":["…","…"],"chapters":[{"n":1,"change":"…"}]}`;
  const j = isLocal(cfg) ? await callJSON(cfg, LREV, small, 1500, onText, signal) : await callJSON(cfg, REV, user, 12000, onText, signal);
  if (!Array.isArray(j.chapters) || !j.chapters.length) throw new Error('Die KI hat keinen Änderungsplan geliefert.');
  const by = new Map(j.chapters.map((c, i) => [+c.n || i + 1, c])); const str = (x, d) => (typeof x === 'string' && x.trim() ? x.trim() : d);
  return { understood: str(j.understood, wish), rules: [...(story.rules || []), ...(Array.isArray(j.rules) && j.rules.length ? j.rules.map(String) : [wish])].slice(-12), title: str(j.title, story.title), subtitle: str(j.subtitle, story.subtitle || ''), blurb: str(j.blurb, ''), summary: str(j.summary, ''),
    todo: plan.chapters.map((c, i) => str(by.get(i + 1)?.change, '')),
    plan: { ...plan, setting: str(j.setting, plan.setting), ending: str(j.ending, plan.ending), characters: Array.isArray(j.characters) && j.characters.length ? j.characters : plan.characters, chapters: plan.chapters.map((c, i) => ({ ...c, title: str(by.get(i + 1)?.title, c.title), content: str(by.get(i + 1)?.content, c.content) })) } };
}
/** Antwort „@@ 4-6“ + neuer Text … „@@ ENDE“ lesen. null = unvollständig oder ungültig. */
export function parseEdits(t, count) {
  t = t.replace(/\r/g, '').replace(/^```\w*\s*$/gm, ''); const end = t.search(/^\s*@@\s*ENDE\b/mi); if (end < 0) return null; t = t.slice(0, end);
  const parts = t.split(/^\s*@@\s*(?=\d|KEINE)/mi).slice(1); const out = [];
  for (const x of parts) { if (/^KEINE/i.test(x)) continue; const m = x.match(/^(\d+)(?:\s*[-–]\s*(\d+))?[^\n]*(?:\n([\s\S]*))?$/); if (!m) return null; const from = +m[1], to = +(m[2] || m[1]); if (from < 1 || to < from || to > count) return null;
    out.push({ from: from - 1, to: to - 1, paras: (m[3] || '').split(/\n\s*\n/).map((q) => q.trim().replace(/^\[\d+\]\s*/, '').replace(/^#+\s*/, '')).filter((q) => q && !/^\(?(gelöscht|entfällt|leer)\)?\.?$/i.test(q)) }); }
  out.sort((a, b) => a.from - b.from); for (let i = 1; i < out.length; i++) if (out[i].from <= out[i - 1].to) return null;
  return out;
}
/** Schritt 2: ein Kapitel anpassen – geändert werden nur die betroffenen Absätze. */
export async function aiReviseChapter(cfg, story, job, i, focus, signal, onText) {
  if (isLocal(cfg)) return localRevise(cfg, story, job, i, signal, onText);
  const ch = story.chapters[i], n = ch.paras.length; const prev = story.chapters[i - 1];
  const user = `${planText({ ...job.plan, rules: job.rules })}\n\nÄNDERUNGSWUNSCH: „${job.wish}“\n${prev ? `\nENDE VON KAPITEL ${i} (bereits angepasst):\n„…${prev.paras.map((p) => p.text).join('\n\n').slice(-1500)}“\n` : ''}
KAPITEL ${i + 1} „${ch.title}“, Absätze nummeriert:
${numbered(ch)}

${focus ? `Beim Gegenlesen fiel auf, das ist noch zu beheben: ${focus}` : `Geplante Anpassung hier: ${job.todo[i] || '(nach Plan keine – prüfe trotzdem jeden Absatz)'}`}

Prüfe JEDEN Absatz gegen die festen Vorgaben und den angepassten Plan. Schreibe alle Absätze neu, die widersprechen oder auf etwas Bezug nehmen, das es nun nicht mehr gibt – in Stil, Perspektive und etwa gleicher Länge wie bisher, mit glatten Übergängen zu den Nachbarabsätzen. Nichts zusammenfassen, keine Erklärung der Änderung im Text („der Besen schwieg, denn er konnte nicht sprechen“ nur, wenn es erzählerisch nötig ist). Wörtliche Rede in „…“ mit klarem Sprecher.
Ausgabeformat, nur die geänderten Stellen, nichts anderes:
@@ 4-6
Neuer Text, der die Absätze 4 bis 6 ersetzt. Mehrere Absätze durch Leerzeile trennen.
@@ 9
Neuer Text für Absatz 9 (leer lassen, wenn der Absatz ersatzlos entfällt)
@@ ENDE
Ist in diesem Kapitel nichts zu ändern, antworte nur:
@@ KEINE
@@ ENDE`;
  const size = ch.paras.reduce((a, p) => a + words(p.text), 0); let extra = '';
  for (let k = 0; k < 3; k++) {
    const t = await call(cfg, REV, user + extra, Math.min(20000, Math.round(size * 2.6) + 1500), onText, signal); const e = parseEdits(t, n);
    if (!e) { extra = '\n\nWICHTIG: Halte das Ausgabeformat genau ein und schließe mit der Zeile „@@ ENDE“ ab.'; cfg._onStatus && cfg._onStatus('Antwort unvollständig – wird neu angefordert …'); continue; }
    const was = e.reduce((a, x) => a + ch.paras.slice(x.from, x.to + 1).reduce((b, p) => b + words(p.text), 0), 0), now = e.reduce((a, x) => a + x.paras.reduce((b, p) => b + words(p), 0), 0);
    if (k < 2 && was > 150 && now < was * 0.5) { extra = `\n\nWICHTIG: Deine letzte Fassung war viel zu kurz (${now} statt etwa ${was} Wörter). Schreibe die Stellen vollständig aus.`; continue; }
    if (e.length && !e.some((x) => x.paras.length) && e.reduce((a, x) => a + x.to - x.from + 1, 0) >= n) continue;
    return e;
  }
  throw new Error(`Kapitel ${i + 1} konnte nicht angepasst werden. Bitte noch einmal versuchen.`);
}
// Kleines Modell: erst Absatz für Absatz prüfen (ja/nein), dann nur die betroffenen Stellen neu schreiben und das Ergebnis noch einmal prüfen
const LREV = 'Du bist eine genaue deutsche Lektorin und Kinderbuch- und Romanautorin. Du schreibst klares, fehlerfreies, natürliches Deutsch mit einfachen Sätzen und gebräuchlichen Wörtern.';
async function localFind(cfg, job, paras, signal) {
  const user = `NEUE REGELN FÜR DAS BUCH:\n${job.rules.map((r) => '- ' + r).join('\n')}\n\nABSÄTZE:\n${paras.map((t, k) => `[${k + 1}] ${t}`).join('\n\n')}\n\nPrüfe jeden Absatz einzeln: Verstößt er gegen eine der neuen Regeln, oder bezieht er sich auf etwas, das nach den Regeln gar nicht geschehen sein kann (jemand antwortet darauf, denkt daran zurück, befolgt es oder weiß es daher)?\nAntworte für jeden Absatz mit genau einer Zeile, sonst nichts:\n1: ja oder nein, mit höchstens sechs Wörtern Grund`;
  const t = await call({ ...cfg, temp: 0.1 }, LREV, user, 60 + paras.length * 30, null, signal); const hit = new Set();
  t.split('\n').forEach((l) => { const m = l.match(/^\W*(\d+)\W+\s*(ja|nein)\b/i); if (m && /ja/i.test(m[2]) && +m[1] >= 1 && +m[1] <= paras.length) hit.add(+m[1] - 1); }); return hit;
}
async function localRevise(cfg, story, job, i, signal, onText) {
  const ch = story.chapters[i], T = ch.paras.map((p) => p.text); const hit = new Set();
  for (let a = 0; a < T.length;) { let b = a, w = 0; while (b < T.length && b - a < 6 && (b === a || w + words(T[b]) < 420)) w += words(T[b++]); (await localFind(cfg, job, T.slice(a, b), signal)).forEach((k) => hit.add(a + k)); a = b; }
  const out = []; const list = [...hit].sort((a, b) => a - b);
  for (let k = 0; k < list.length;) {
    let e = k; while (e + 1 < list.length && list[e + 1] === list[e] + 1 && e - k < 3) e++; const from = list[k], to = list[e]; k = e + 1; const old = T.slice(from, to + 1); const before = (out.at(-1)?.to === from - 1 ? out.at(-1).paras.at(-1) : T[from - 1]) || '', after = T[to + 1] || '';
    const size = old.reduce((n, t) => n + words(t), 0); let text = null, still = true;
    const facts = (await call({ ...cfg, temp: 0.1 }, LREV, `Aus einem Buch:\n${before ? before.slice(-300) + '\n' : ''}>>>\n${old.join('\n\n')}\n<<<\n\nNenne in höchstens vier Stichpunkten, was der Leser zwischen >>> und <<< für die weitere Handlung erfährt (Orte, Gegenstände, Ziele, Entscheidungen, Ereignisse). Schreib nur die Tatsache, nicht wer sie gesagt hat. Gibt es nichts Wichtiges, schreibe: nichts`, 160, null, signal)).trim();
    for (let r = 0; r < 3 && still; r++) {
      const user = `Im Buch „${story.title}“ gilt jetzt:\n${job.rules.map((x) => '- ' + x).join('\n')}\n${job.todo[i] ? `Für dieses Kapitel: ${job.todo[i]}\n` : ''}${before ? `\nDAVOR STEHT (bleibt):\n${before.slice(-500)}\n` : ''}\nDIESE STELLE PASST NICHT MEHR:\n${old.join('\n\n')}\n${after ? `\nDANACH STEHT (bleibt):\n${after.slice(0, 400)}\n` : ''}
${/^\W*nichts\W*$/i.test(facts) ? '' : `\nDAS MUSS DER LESER HIER WEITERHIN ERFAHREN:\n${facts}\n`}
Schreibe nur die mittlere Stelle neu, so dass sie zu den Regeln passt. Streiche, was nicht mehr möglich ist. Alles unter „muss der Leser weiterhin erfahren“ kommt ausdrücklich vor, auf dem Weg, den die Regeln nennen. Alles andere, was in der Stelle geschieht (Handlungen, Funde, Entscheidungen, Gefühle), bleibt erhalten und wird wieder erzählt. Behalte Personen, Ort, Zeitform und Erzählweise. Länge: etwa ${size} Wörter. Erkläre die Regel nicht im Text.${r ? ' Achtung: Dein letzter Versuch verstieß noch gegen die Regeln.' : ''}\nGib nur den neuen Text aus, Absätze durch eine Leerzeile getrennt.`;
      const ps = toParas((await call(cfg, LREV, user, Math.round(size * 3) + 300, onText, signal)).trim()).map((p) => p.text.replace(/^\[\d+\]\s*/, '')); if (!ps.length) continue; if (r < 2 && size > 25 && ps.reduce((n, t) => n + words(t), 0) < size * 0.55) { text = text || ps; continue; } text = ps; still = (await localFind(cfg, job, ps, signal)).size > 0;
    }
    if (text) out.push({ from, to, paras: text }); if (still) (job.open = job.open || []).push({ chapter: i + 1, problem: `Bitte die Stelle ab „${(text || old)[0].slice(0, 60)}…“ prüfen.` });
  }
  return out;
}
/** Schritt 3: das fertige Buch gegenlesen. Liefert verbliebene Widersprüche [{chapter, problem}] */
export async function aiReviseCheck(cfg, story, job, signal) {
  if (isLocal(cfg)) return job.open || [];
  const user = `FESTE VORGABEN:\n${job.rules.map((r) => '- ' + r).join('\n')}\nÄNDERUNGSWUNSCH: „${job.wish}“\n\nDAS ANGEPASSTE BUCH:\n${wholeText(story)}\n\nLies das Buch kritisch gegen. Nenne nur echte Fehler: Stellen, die den Vorgaben widersprechen, auf etwas Weggefallenes Bezug nehmen oder durch die Änderung unlogisch wurden. Keine Geschmacksfragen.\nAntworte nur mit JSON: {"problems":[{"chapter":1,"problem":"genaue Stelle mit kurzem Zitat und was falsch ist"}]} – bei einem fehlerfreien Buch {"problems":[]}`;
  const j = await callJSON(cfg, REV, user, 3000, null, signal); return (Array.isArray(j.problems) ? j.problems : []).filter((p) => story.chapters[p.chapter - 1] && p.problem).map((p) => ({ chapter: +p.chapter, problem: String(p.problem) }));
}
/** Änderungen ins Kapitel übernehmen; Grafiken und Effekte bleiben an ihrer Stelle. Liefert Zahl geänderter Absätze. */
export function applyEdits(ch, edits) {
  let n = 0; for (const e of edits.slice().reverse()) {
    const old = ch.paras.slice(e.from, e.to + 1); if (old.length === e.paras.length && old.every((p, k) => p.text === e.paras[k])) continue;
    const img = old.find((p) => p.img)?.img || null; const neu = e.paras.map((text, k) => ({ text, sfx: old[k]?.sfx || [], img: k === 0 ? img : null }));
    if (!neu.length && img && ch.paras[e.to + 1] && !ch.paras[e.to + 1].img) ch.paras[e.to + 1].img = img;
    ch.paras.splice(e.from, old.length, ...neu); n += Math.max(old.length, neu.length);
  }
  if (!ch.paras.length) ch.paras.push({ text: '…', sfx: [], img: null });
  if (n) ch.regie = null; return n;
}
export async function aiTry(cfg, signal, onText) { return (await call(cfg, 'Du schreibst lebendige, fehlerfreie deutsche Prosa.', 'Schreibe den Anfang eines Märchens in vier Sätzen. Nur den Text.', 300, onText, signal)).trim(); }

// KI-Autor: plant die Geschichte zuerst (Figuren, Kausalkette, Kapitelplan) und schreibt dann jedes Kapitel einzeln,
// mit dem vollständigen Plan und dem wörtlichen Ende des Vorkapitels – für lange, schlüssige, folgerichtige Bücher.
import { GENRES, STYLES } from './genres.js';

export const PROVIDERS = {
  gemini: { name: 'Google Gemini', keyHint: 'AIza…', keyUrl: 'aistudio.google.com/apikey', models: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-2.5-flash'] },
  anthropic: { name: 'Anthropic Claude', keyHint: 'sk-ant-…', keyUrl: 'console.anthropic.com', models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'] },
  openai: { name: 'OpenAI ChatGPT', keyHint: 'sk-…', keyUrl: 'platform.openai.com/api-keys', models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1', 'gpt-4o'] },
  custom: { name: 'Eigener Server (OpenAI-kompatibel, z. B. LM Studio, Ollama)', keyHint: 'optional', keyUrl: '', models: [] },
};
export const AI_DEFAULTS = { provider: 'off', keys: {}, models: { gemini: 'gemini-3.8-flash', anthropic: 'claude-sonnet-5-5', openai: 'gpt-5-mini', custom: '' }, baseUrl: 'http://192.168.0.10:1234/v1' };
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

export async function listModels(cfg) {
  const key = keyOf(cfg);
  if (cfg.provider === 'gemini') { const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } }); if (!r.ok) throw new Error(await errText(r)); const j = await r.json();
    return (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/(tts|image|embedding|live|audio|transcribe|robotics|computer)/i.test(m.name)).map((m) => m.name.replace('models/', '')); }
  if (cfg.provider === 'anthropic') { const r = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }); if (!r.ok) throw new Error(await errText(r)); return ((await r.json()).data || []).map((m) => m.id); }
  const r = await fetch(oaBase(cfg) + '/models', { headers: key ? { authorization: 'Bearer ' + key } : {} }); if (!r.ok) throw new Error(await errText(r));
  return ((await r.json()).data || []).map((m) => m.id).filter((id) => cfg.provider !== 'openai' || /^(gpt|o\d|chatgpt)/.test(id)).sort();
}
async function errText(r) { let t = ''; try { const j = await r.json(); t = j.error?.message || JSON.stringify(j).slice(0, 200); } catch (e) { t = r.statusText; } const hint = r.status === 401 || r.status === 403 ? ' – API-Schlüssel prüfen.' : r.status === 404 ? ' – Modell nicht gefunden, bitte anderes Modell wählen.' : r.status === 429 ? ' – Kontingent/Limit erreicht, kurz warten.' : ''; return `KI-Fehler ${r.status}: ${t}${hint}`; }

/* ---------- Transport mit Streaming ---------- */
async function callOnce(cfg, system, user, maxTokens, onText, signal, json) {
  const key = keyOf(cfg); const model = modelOf(cfg); const P = cfg.provider;
  if (!P || P === 'off') throw new Error('Kein KI-Anbieter gewählt (Einstellungen › KI-Autor).');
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
  if (!res.ok) { const err = new Error(await errText(res)); if ([408, 409, 425, 429, 500, 502, 503, 504, 529].includes(res.status)) transient(err); throw err; }
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '', out = '';
  const handle = (ln) => { if (!ln.startsWith('data:')) return; const d = ln.slice(5).trim(); if (!d || d === '[DONE]') return; let j; try { j = JSON.parse(d); } catch (e) { return; } const t = pick(j); if (t) { out += t; onText && onText(out); } };
  try { for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(handle); } }
  catch (e) { if (signal?.aborted) throw e; if (e.message?.startsWith('KI-Fehler') || e.message?.startsWith('Gemini')) throw e; throw transient(new Error('Verbindung während des Schreibens unterbrochen.')); }
  if (buf) handle(buf);
  if (!out.trim()) throw transient(new Error('Die KI hat keinen Text geliefert.'));
  return out;
}
const transient = (e) => { e.transient = true; return e; };
const FALLBACK = { gemini: ['gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'], anthropic: ['claude-sonnet-5-5', 'claude-haiku-5-5'], openai: [], custom: [] };
const WAITS = [5, 10, 20, 30, 45, 60, 90];
const sleep = (sec, signal, tick) => new Promise((res, rej) => { let left = sec; tick && tick(left); const iv = setInterval(() => { if (signal?.aborted) { clearInterval(iv); rej(new DOMException('Abgebrochen', 'AbortError')); return; } left--; tick && tick(left); if (left <= 0) { clearInterval(iv); res(); } }, 1000); });
// Robuster Aufruf: automatische Wiederholung bei Überlastung/Netzproblemen, optional Ausweichmodell
async function call(cfg, system, user, maxTokens, onText, signal, json = false) {
  const first = modelOf(cfg); const models = [first, ...(cfg.autoFallback === false ? [] : (FALLBACK[cfg.provider] || []).filter((m) => m !== first))];
  let mi = 0, tries = 0, lastErr;
  for (let attempt = 0; attempt < 12; attempt++) {
    const c = { ...cfg, models: { ...cfg.models, [cfg.provider]: models[mi] } };
    try { const out = await callOnce(c, system, user, maxTokens, onText, signal, json); if (mi > 0) cfg._onStatus && cfg._onStatus(`Weiter mit Ausweichmodell ${models[mi]}`); return out; }
    catch (e) {
      if (signal?.aborted || !e.transient || cfg.once) throw e; lastErr = e; tries++;
      if (tries >= 3 && mi < models.length - 1) { mi++; tries = 0; cfg._onStatus && cfg._onStatus(`${models[mi - 1]} ist ausgelastet – wechsle zu ${models[mi]} …`); continue; }
      const w = WAITS[Math.min(tries - 1, WAITS.length - 1)];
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
${input.idea ? `\nHANDLUNGSIDEE DER LESERIN/DES LESERS (unbedingt genau umsetzen):\n${input.idea}\n` : ''}${input.cast ? `\nWEITERE FIGUREN:\n${input.cast}\n` : ''}
Genres: ${gNames(input.genres)}
Erzählstil: ${STYLES[input.style]?.name} (${STYLES[input.style]?.desc})
Perspektive: ${input.pov === 'ich' ? 'Ich-Erzähler (Hauptfigur)' : 'dritte Person'}
Umfang: genau ${L.chapters} Kapitel, jedes etwa ${L.words} Wörter.
${input.title ? 'Titel: ' + input.title : 'Erfinde einen packenden, kurzen Titel (höchstens 6 Wörter).'}

Erstelle einen lückenlosen Kapitelplan. Für jedes Kapitel beschreibe in 6–10 Sätzen konkret: wo und wann es spielt, welche Figuren auftreten (nur bereits eingeführte oder hier neu eingeführte), was genau geschieht, warum es aus dem vorherigen Kapitel folgt und womit das Kapitel endet.
Antworte nur mit JSON:
{"title":"…","subtitle":"…","logline":"1–2 Sätze","setting":"Ort/Zeit","characters":[{"name":"…","gender":"m oder f","role":"…","description":"Alter, Aussehen, Wesen, Ziel, Geheimnis"}],"chapters":[{"title":"…","content":"…"}],"ending":"Wie die Geschichte endet"}`;
  let plan = await callJSON(cfg, SYSTEM, user, 8000, onText, signal);
  if (!Array.isArray(plan.chapters) || plan.chapters.length < L.chapters) { cfg._onStatus && cfg._onStatus('Kapitelplan unvollständig – wird ergänzt …'); const p2 = await callJSON(cfg, SYSTEM, user + `\n\nWICHTIG: Das Feld "chapters" muss GENAU ${L.chapters} Einträge enthalten.`, 9000, onText, signal); if (Array.isArray(p2.chapters) && p2.chapters.length >= (plan.chapters?.length || 0)) plan = p2; }
  if (!Array.isArray(plan.chapters) || !plan.chapters.length) throw new Error('Kapitelplan unvollständig.');
  plan.chapters = plan.chapters.slice(0, L.chapters);
  plan.words = L.words; plan.style = input.style; plan.pov = input.pov; plan.genres = input.genres; plan.hero = input.hero; plan.idea = input.idea || '';
  return plan;
}

function planText(plan) {
  return `TITEL: ${plan.title}\nLOGLINE: ${plan.logline || ''}\nSCHAUPLATZ: ${plan.setting || ''}\nFIGUREN:\n${(plan.characters || []).map((c) => `- ${c.name} (${c.role}): ${c.description}`).join('\n')}\nKAPITELPLAN:\n${plan.chapters.map((c, i) => `${i + 1}. ${c.title}: ${c.content}`).join('\n')}\nENDE: ${plan.ending || ''}`;
}

export async function aiChapter(cfg, plan, i, prevText, signal, onText) {
  const ch = plan.chapters[i]; const target = plan.words || 1800; const tail = (prevText || '').slice(-3000);
  const style = `Stil: ${STYLES[ch.style || plan.style]?.name || 'Klassisch'}. Genres: ${gNames(ch.genres || plan.genres || [])}. Perspektive: ${plan.pov === 'ich' ? 'Ich-Erzähler' : 'dritte Person'}.`;
  const base = `${planText(plan)}\n\n${i > 0 ? `WÖRTLICHES ENDE VON KAPITEL ${i}:\n„…${tail}“\n\n` : ''}Schreibe jetzt KAPITEL ${i + 1} „${ch.title}“ exakt gemäß Plan:\n${ch.content}\n${ch.extra ? '\nZusätzliche Vorgaben: ' + ch.extra + '\n' : ''}\n${style}\nLänge: mindestens ${Math.round(target * 0.9)} und etwa ${target} Wörter. Erzähle die Szenen vollständig aus, mit Dialogen. Wörtliche Rede immer in „…“; mach durch Redebegleitsätze klar, wer spricht und in welcher Stimmung (flüsterte, rief, lachte …). Schließe nahtlos an das vorige Kapitel an.\nFormat: nur der Fließtext, Absätze durch eine Leerzeile getrennt. Keine Überschrift, keine Kapitelnummer, kein Markdown.`;
  let text = (await call(cfg, SYSTEM, base, Math.min(16000, Math.round(target * 2.4) + 600), onText, signal)).trim();
  for (let k = 0; k < 2 && words(text) < target * 0.8; k++) {
    const more = `${base}\n\nBISHER GESCHRIEBEN VON DIESEM KAPITEL (Ende):\n„…${text.slice(-2500)}“\n\nSetze das Kapitel nahtlos fort (ohne Wiederholung), bis es etwa ${target - words(text)} weitere Wörter umfasst und das geplante Kapitelende erreicht ist.`;
    const add = (await call(cfg, SYSTEM, more, Math.min(12000, Math.round((target - words(text)) * 2.4) + 600), (t) => onText && onText(text + '\n\n' + t), signal)).trim();
    if (!add) break; text += '\n\n' + add;
  }
  return { title: ch.title, genres: ch.genres || plan.genres, paras: text.replace(/\r/g, '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => ({ text: t.replace(/^#+\s*/, ''), sfx: [], img: null })) };
}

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
  return { title: story.title, logline: '', setting: story.hero?.place || '', characters: [{ name: story.hero?.name, role: 'Hauptfigur', description: story.hero?.traits || '' }], chapters: story.chapters.map((c) => ({ title: c.title, content: c.paras.map((p) => p.text).join(' ').slice(0, 600) })), style: story.style, genres: story.genres, pov: story.pov, words: AI_LENGTHS[story.length]?.words || 1800 };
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

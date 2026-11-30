// KI-Autor: plant die Geschichte zuerst (Figuren, Kausalkette, Kapitelplan) und schreibt dann jedes Kapitel einzeln,
// mit dem vollständigen Plan und dem wörtlichen Ende des Vorkapitels – für lange, schlüssige, folgerichtige Bücher.
import { GENRES, STYLES } from './genres.js';

export const AI_DEFAULTS = { provider: 'off', key: '', model: 'claude-sonnet-5-5', baseUrl: 'https://api.openai.com/v1', oaModel: 'gpt-4o-mini' };
export const AI_LENGTHS = { short: { chapters: 3, words: 1000 }, medium: { chapters: 5, words: 1800 }, long: { chapters: 8, words: 2800 } };

/* ---------- Transport mit Streaming ---------- */
async function call(cfg, system, user, maxTokens, onText, signal) {
  const anth = cfg.provider === 'anthropic';
  const res = await fetch(anth ? 'https://api.anthropic.com/v1/messages' : cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST', signal,
    headers: anth ? { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
      : { 'content-type': 'application/json', ...(cfg.key ? { authorization: 'Bearer ' + cfg.key } : {}) },
    body: JSON.stringify(anth ? { model: cfg.model, max_tokens: maxTokens, system, stream: true, messages: [{ role: 'user', content: user }] }
      : { model: cfg.oaModel, max_tokens: maxTokens, stream: true, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  if (!res.ok) throw new Error(`KI-Fehler ${res.status}: ${(await res.text()).slice(0, 240)}`);
  if (!res.body || !res.body.getReader) { const t = await res.text(); return parseSSE(t, anth, onText); }
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '', out = '', stop = null;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop();
    for (const ln of lines) {
      if (!ln.startsWith('data:')) continue; const d = ln.slice(5).trim(); if (!d || d === '[DONE]') continue;
      let j; try { j = JSON.parse(d); } catch (e) { continue; }
      if (j.type === 'error' || j.error) throw new Error('KI-Fehler: ' + (j.error?.message || 'unbekannt'));
      const t = anth ? (j.type === 'content_block_delta' ? j.delta?.text : '') : j.choices?.[0]?.delta?.content;
      if (anth && j.type === 'message_delta') stop = j.delta?.stop_reason;
      if (t) { out += t; onText && onText(out); }
    }
  }
  return out;
}
function parseSSE(t, anth, onText) { let out = ''; t.split('\n').forEach((ln) => { if (!ln.startsWith('data:')) return; try { const j = JSON.parse(ln.slice(5)); out += (anth ? (j.type === 'content_block_delta' ? j.delta?.text : '') : j.choices?.[0]?.delta?.content) || ''; } catch (e) {} }); onText && onText(out); return out; }
function parseJSON(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0) throw new Error('Die KI hat kein gültiges Ergebnis geliefert.'); return JSON.parse(t.slice(a, b + 1)); }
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
{"title":"…","subtitle":"…","logline":"1–2 Sätze","setting":"Ort/Zeit","characters":[{"name":"…","role":"…","description":"Aussehen, Wesen, Ziel, Geheimnis"}],"chapters":[{"title":"…","content":"…"}],"ending":"Wie die Geschichte endet"}`;
  const plan = parseJSON(await call(cfg, SYSTEM, user, 6000, onText, signal));
  if (!Array.isArray(plan.chapters) || !plan.chapters.length) throw new Error('Kapitelplan unvollständig.');
  plan.words = L.words; plan.style = input.style; plan.pov = input.pov; plan.genres = input.genres; plan.hero = input.hero; plan.idea = input.idea || '';
  return plan;
}

function planText(plan) {
  return `TITEL: ${plan.title}\nLOGLINE: ${plan.logline || ''}\nSCHAUPLATZ: ${plan.setting || ''}\nFIGUREN:\n${(plan.characters || []).map((c) => `- ${c.name} (${c.role}): ${c.description}`).join('\n')}\nKAPITELPLAN:\n${plan.chapters.map((c, i) => `${i + 1}. ${c.title}: ${c.content}`).join('\n')}\nENDE: ${plan.ending || ''}`;
}

export async function aiChapter(cfg, plan, i, prevText, signal, onText) {
  const ch = plan.chapters[i]; const target = plan.words || 1800; const tail = (prevText || '').slice(-3000);
  const style = `Stil: ${STYLES[ch.style || plan.style]?.name || 'Klassisch'}. Genres: ${gNames(ch.genres || plan.genres || [])}. Perspektive: ${plan.pov === 'ich' ? 'Ich-Erzähler' : 'dritte Person'}.`;
  const base = `${planText(plan)}\n\n${i > 0 ? `WÖRTLICHES ENDE VON KAPITEL ${i}:\n„…${tail}“\n\n` : ''}Schreibe jetzt KAPITEL ${i + 1} „${ch.title}“ exakt gemäß Plan:\n${ch.content}\n${ch.extra ? '\nZusätzliche Vorgaben: ' + ch.extra + '\n' : ''}\n${style}\nLänge: mindestens ${Math.round(target * 0.9)} und etwa ${target} Wörter. Erzähle die Szenen vollständig aus, mit Dialogen. Schließe nahtlos an das vorige Kapitel an.\nFormat: nur der Fließtext, Absätze durch eine Leerzeile getrennt. Keine Überschrift, keine Kapitelnummer, kein Markdown.`;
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
Antworte nur mit JSON: {"characters":[{"name":"…","role":"…","description":"…"}],"chapters":[{"title":"…","content":"6–10 Sätze konkreter Ablauf"}],"ending":"…"}`;
  const j = parseJSON(await call(cfg, SYSTEM, user, 4000, onText, signal));
  const np = { ...plan, characters: [...(plan.characters || []), ...(j.characters || [])], chapters: [...plan.chapters.slice(0, story.chapters.length), ...j.chapters.map((c) => ({ ...c, genres: opts.genres, style: opts.style }))], ending: j.ending || plan.ending, words: plan.words || AI_LENGTHS[story.length]?.words || 1800 };
  return np;
}
export function pseudoPlan(story) {
  return { title: story.title, logline: '', setting: story.hero?.place || '', characters: [{ name: story.hero?.name, role: 'Hauptfigur', description: story.hero?.traits || '' }], chapters: story.chapters.map((c) => ({ title: c.title, content: c.paras.map((p) => p.text).join(' ').slice(0, 600) })), style: story.style, genres: story.genres, pov: story.pov, words: AI_LENGTHS[story.length]?.words || 1800 };
}

export async function aiExtras(cfg, story, author) {
  const text = story.chapters.map((c) => c.title + ': ' + c.paras.map((p) => p.text).join(' ').slice(0, 2500)).join('\n').slice(0, 24000);
  const user = `Geschichte „${story.title}“:\n${text}\n\nErstelle: 1) eine Inhaltsangabe (Fließtext, 150–250 Wörter), 2) einen Klappentext für die Buchrückseite (60–100 Wörter, spannend, ohne Spoiler), 3) eine Kurzvita für ${author.name || 'die Autorin/den Autor'} aus diesen Angaben: ${JSON.stringify({ ...author, photo: undefined })} (50–80 Wörter, dritte Person), 4) einen kurzen Untertitel.\nAntworte nur mit JSON: {"summary":"…","blurb":"…","vita":"…","subtitle":"…"}`;
  return parseJSON(await call(cfg, SYSTEM, user, 2500));
}
export async function aiTest(cfg) { return call(cfg, 'Antworte knapp.', 'Sag nur: OK', 20); }

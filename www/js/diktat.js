// Spracheingabe: Mikrofon an jedem Textfeld. Android über das native Plugin „MBSpeech“ (Spracherkennung des Handys),
// im Browser über die Web Speech API. Gesprochenes erscheint sofort im Feld und wird an der Schreibmarke eingefügt.
const Cap = window.Capacitor; const native = !!Cap?.isNativePlatform?.();
let MB = null; try { MB = native ? (Cap.registerPlugin ? Cap.registerPlugin('MBSpeech') : Cap.Plugins?.MBSpeech) : null; } catch (e) { console.warn('Diktat', e); }
const Web = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canDictate = () => !!(MB || Web);
const MIC = '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10a7 7 0 01-14 0M12 17v5"/></svg>';
const SKIP = new Set(['jNum', 'aiU', 'aiK']);
let D = null; let hook = { start() {}, stop() {}, say() {} };

/* ---------- Text aufbereiten ---------- */
const ZAHL = { null: 0, ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 };
/** Gesprochene Satzzeichen: „Komma“, „Fragezeichen“, „neuer Absatz“ … – „Punkt“ nur, wenn kein Artikel davorsteht („der Punkt“). */
export function punctuate(t) {
  return String(t).trim().replace(/\s*\b(?:neuer|nächster) Absatz\b[.,]?\s*/gi, '\n\n').replace(/\s*\bneue Zeile\b[.,]?\s*/gi, '\n')
    .replace(/\s+(?:Komma)\b[.,]?/g, ',').replace(/\s+Fragezeichen\b\.?/g, '?').replace(/\s+Ausrufezeichen\b\.?/g, '!').replace(/\s+Doppelpunkt\b\.?/g, ':')
    .replace(/(^|\s)(\S+)\s+Punkt(?=\s+[A-ZÄÖÜ]|\s*$|\n)/g, (m, a, w) => (/^(der|den|dem|des|ein|einen|einem|kein|keinen|am|zum|im|vom|jeder|jeden|diesen?|dieser|mein|dein|sein|ihr|wunder|erster?|zweiter?)$/i.test(w) ? m : `${a}${w}.`));
}
export function join(before, add, after, multi) {
  if (!add) return before + after;
  const start = !before.trim() || /[.!?:]["“”]?\s*$|\n\s*$/.test(before); if (start && multi) add = add.charAt(0).toUpperCase() + add.slice(1);
  const gapA = before && !/\s$/.test(before) && !/^[,.!?:\n]/.test(add) ? ' ' : ''; const gapB = after && !/^[\s,.!?:]/.test(after) ? ' ' : '';
  return before + gapA + add + gapB + after;
}
export function fieldText(el, raw) {
  if (el.type === 'number') { const n = raw.match(/\d+/); if (n) return n[0]; const w = raw.toLowerCase().split(/\s+/).find((x) => x in ZAHL); return w ? String(ZAHL[w]) : ''; }
  const t = punctuate(raw); return el.tagName === 'TEXTAREA' ? t : t.replace(/\s*\n+\s*/g, ' ').replace(/\.$/, '');
}

/* ---------- Ablauf ---------- */
function put(raw, final) {
  const el = D?.el; if (!el) return; if (!el.isConnected) return stop(true);
  const t = fieldText(el, raw); let v;
  if (el.type === 'number') v = t || D.before; else v = join(D.before, t, D.after, el.tagName === 'TEXTAREA');
  if (final && el.type !== 'number' && t) { D.before = v.slice(0, v.length - D.after.length).replace(/[ ]+$/, ''); D.any = true; } else if (final && t) D.any = true;
  D.self = true; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); if (D) D.self = false;
  if (el.tagName === 'TEXTAREA' && !D?.after) el.scrollTop = el.scrollHeight;
}
function onEvent(e) {
  if (!D) return;
  if (e.type === 'partial') { D.last = e.text; put(e.text, false); }
  else if (e.type === 'final') { D.last = ''; put(e.text, true); }
  else if (e.type === 'level') D.btn.style.setProperty('--lv', Math.max(0, Math.min(1, e.level || 0)).toFixed(2));
  else if (e.type === 'error') { const m = e.msg; finish(); hook.say(m || 'Die Spracherkennung hat nicht geantwortet.', 6000); }
  else if (e.type === 'end') { const any = D.any; finish(); if (!any) hook.say('Ich habe nichts verstanden. Bitte noch einmal versuchen.'); }
}
function finish() { if (!D) return; const d = D; D = null; clearTimeout(d.guard); d.btn.classList.remove('on'); d.btn.setAttribute('aria-label', 'Sprechen statt tippen'); d.el.removeEventListener('input', d.typed); hook.stop(); }
/** Beendet das Diktat; das zuletzt Gesprochene wird noch übernommen. now=true: sofort, ohne abzuwarten. */
export function stop(now) {
  if (!D) return; const d = D; if (d.stopping && !now) return; d.stopping = true;
  try { if (MB) MB.dictateStop().catch(() => {}); else if (d.rec) d.rec.stop(); } catch (e) {}
  if (now) finish(); else d.guard = setTimeout(() => { if (D === d) { if (d.last) put(d.last, true); finish(); } }, 4000);
}
let bound = false;
async function start(el, btn) {
  if (D) { const same = D.el === el; stop(!same); if (same) return; }
  const act = document.activeElement === el && el.type !== 'number'; const a = act ? el.selectionStart : el.value.length, b = act ? el.selectionEnd : el.value.length;
  const d = D = { el, btn, before: el.value.slice(0, a), after: el.value.slice(b), last: '', any: false }; d.typed = () => { if (D === d && !d.self) stop(true); }; el.addEventListener('input', d.typed);
  el.blur(); btn.classList.add('on'); btn.setAttribute('aria-label', 'Spracheingabe beenden'); hook.start();
  try {
    if (MB) { if (!bound) { bound = true; await MB.addListener('dictate', onEvent); } if (D === d) await MB.dictateStart({ lang: 'de-DE' }); }
    else {
      const r = d.rec = new Web(); r.lang = 'de-DE'; r.continuous = true; r.interimResults = true;
      r.onresult = (e) => { if (D !== d) return; let part = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) { part = ''; onEvent({ type: 'final', text: x[0].transcript }); } else part += x[0].transcript; } if (part) onEvent({ type: 'partial', text: part }); };
      r.onerror = (e) => { if (D === d && e.error !== 'no-speech' && e.error !== 'aborted') onEvent({ type: 'error', msg: e.error === 'not-allowed' ? 'Bitte das Mikrofon erlauben.' : 'Die Spracherkennung ist gerade nicht erreichbar.' }); }; r.onend = () => { if (D === d) onEvent({ type: 'end' }); }; r.start();
    }
  } catch (e) { if (D === d) { finish(); hook.say(e.message || 'Die Spracheingabe konnte nicht starten.', 6000); } }
}

/* ---------- Mikrofon an die Felder setzen ---------- */
function dress(root) {
  root.querySelectorAll('input.inp,textarea.inp').forEach((el) => {
    if (el.dataset.mic || SKIP.has(el.id) || !['text', 'number', 'textarea', 'search'].includes(el.type)) return; el.dataset.mic = '1';
    const w = document.createElement('div'); w.className = 'micw' + (el.classList.contains('grow') ? ' grow' : '') + (el.tagName === 'TEXTAREA' ? ' area' : ''); el.replaceWith(w); w.appendChild(el);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'micb'; b.dataset.silent = '1'; b.innerHTML = MIC; b.setAttribute('aria-label', 'Sprechen statt tippen'); w.appendChild(b);
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); start(el, b); };
  });
}
export function initDictation(h) {
  hook = { ...hook, ...h }; if (!canDictate()) return;
  ['#view', '#sheet'].forEach((q) => { const r = document.querySelector(q); new MutationObserver(() => { dress(r); if (D && !D.el.isConnected) stop(true); }).observe(r, { childList: true, subtree: true }); dress(r); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(false); });
}

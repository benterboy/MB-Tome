// Lange Aufgaben (Schreiben, Ändern, Hörbuch, Export): großes Fenster oder kleine Anzeige am Rand, laufen in beiden Fällen weiter –
// auch wenn die App im Hintergrund oder der Bildschirm aus ist (Vordergrunddienst mit Fortschritt in der Benachrichtigung).
import { unseen } from './uhr.js';
let H = { session() {}, notify() {}, small() {} }; const jobs = new Set(); const locks = new Map(); let seq = 0;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const box = () => { let b = document.getElementById('jobs'); if (!b) { b = document.createElement('div'); b.id = 'jobs'; document.body.appendChild(b); } return b; };
export function initJobs(h) { H = { ...H, ...h }; }
export const running = () => [...jobs];
/** Neue Aufgabe. short: Wort für die kleine Anzeige. Liefert die Anzeige samt Abbruchsignal. */
export function startJob(title, short = 'KI schreibt') {
  const ac = new AbortController(); const key = 'job' + ++seq; let f = 0, text = '', last = 0, lastText = '', closed = false, waiting = null;
  const d = document.createElement('div'); d.className = 'loader';
  d.innerHTML = `<div style="max-width:330px;padding:24px"><div class="quill"></div><div class="jT" style="font-size:17px">${esc(title)}</div><p class="jS" style="min-height:2.6em"></p>
    <div style="height:6px;background:rgba(255,255,255,.12);border-radius:3px;margin:10px 0"><i class="jB" style="display:block;height:100%;width:2%;background:linear-gradient(90deg,#e0c27a,#b8913a);border-radius:3px;transition:width .4s"></i></div>
    <p class="jW" style="font-size:12px;font-variant-numeric:tabular-nums"></p><p class="jN" style="font-size:12px;color:#ffcf8a;min-height:1.2em"></p>
    <button class="btn gold block jM">Im Hintergrund weitermachen</button><p style="font-size:11px;opacity:.65">Läuft auch weiter, wenn du die App verlässt oder den Bildschirm ausschaltest. Nur nicht aus der App-Übersicht wegwischen.</p>
    <button class="btn ghost small jX" style="color:#f3dfa6;border-color:rgba(243,223,166,.4)">Abbrechen</button></div>`;
  const q = (c) => d.querySelector(c); const pill = document.createElement('button'); pill.className = 'jobpill'; pill.hidden = true; box().appendChild(pill); document.body.appendChild(d);
  const paint = () => { if (waiting) return; pill.innerHTML = `<i style="--p:${Math.round(f * 100)}"></i><span>${esc(short)} · ${Math.round(f * 100)} %</span>`; pill.setAttribute('aria-label', `${short}, ${Math.round(f * 100)} Prozent. Antippen zum Öffnen`); };
  const tell = (force) => { const now = Date.now(); const t = text || title; if (closed || (!force && now - last < 2500) || (t + Math.round(f * 100)) === lastText) return; last = now; lastText = t + Math.round(f * 100); H.session(true, t, key, { head: short, progress: Math.round(f * 100) }); };
  const ui = {
    signal: ac.signal, small: false, short,
    title: (t) => { q('.jT').textContent = t; }, status: (t) => { q('.jS').textContent = t; text = t; tell(); }, bar: (x) => { f = Math.max(0, Math.min(1, x)); q('.jB').style.width = Math.max(2, f * 100) + '%'; paint(); tell(); }, set: (t) => { const m = /^(\d+) %$/.exec(t); if (m) ui.bar(m[1] / 100); else ui.status(t); },
    words: (t) => { q('.jW').textContent = t; }, note: (t) => { q('.jN').textContent = t || ''; }, abort: () => { ac.abort(); q('.jX').disabled = true; q('.jN').textContent = 'Wird beendet …'; },
    away: () => ui.small || unseen(),
    shrink: () => { ui.small = true; d.hidden = true; pill.hidden = false; paint(); H.small(ui); }, grow: () => { ui.small = false; d.hidden = false; pill.hidden = true; },
    /** Braucht die Aufgabe eine Antwort, wartet sie im Kleinformat, bis der Nutzer sie antippt. */
    attention: (t) => { if (unseen()) H.notify('MB You', t); if (!ui.small) return Promise.resolve(); d.hidden = true; return new Promise((res) => { waiting = res; pill.hidden = false; pill.classList.add('ask'); pill.innerHTML = `<span>${esc(t)}</span>`; }); },
    /** Der Reihe nach: Aufgaben mit gleichem Namen warten aufeinander. */
    turn: async (name) => { const before = locks.get(name); let free; const mine = new Promise((r) => (free = r)); mine.short = short; locks.set(name, mine); ui.free = () => { free(); if (locks.get(name) === mine) locks.delete(name); };
      if (before) { ui.status(`Wartet, bis die andere Aufgabe fertig ist (${before.short}) …`); await Promise.race([before, new Promise((_, rej) => ac.signal.addEventListener('abort', () => { before.then(ui.free); ui.free = null; rej(new DOMException('Abgebrochen', 'AbortError')); }, { once: true }))]); ui.status(''); } },
    close: () => { if (closed) return; closed = true; jobs.delete(ui); d.remove(); pill.remove(); ui.free && ui.free(); H.session(false, '', key); },
  };
  pill.onclick = () => { if (waiting) { const r = waiting; waiting = null; pill.classList.remove('ask'); pill.hidden = true; r(); } else ui.grow(); };
  q('.jM').onclick = ui.shrink; q('.jX').onclick = ui.abort; jobs.add(ui); H.session(true, title, key, { head: short, progress: 0 }); return ui;
}
/** Fertigmeldung am Rand; Antippen führt zum Ergebnis. Im Hintergrund zusätzlich als Benachrichtigung. */
export function doneNote(text, fn, action = 'Ansehen') {
  if (unseen()) H.notify('Fertig', text); const p = document.createElement('div'); p.className = 'jobpill done'; p.innerHTML = `<button class="go"><span>✔ ${esc(text)}</span><b>${esc(action)}</b></button><button class="x" aria-label="Schließen">×</button>`; box().appendChild(p);
  p.querySelector('.go').onclick = () => { p.remove(); fn && fn(); }; p.querySelector('.x').onclick = () => p.remove(); return p;
}

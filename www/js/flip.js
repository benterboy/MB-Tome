// Realistisches Umblättern: Seiten-Eselsohr / Page-Curl auf Canvas.
// Die Seite wird an einer Faltlinie umgeschlagen; die Rückseite zeigt Papier mit durchscheinender Spiegelschrift,
// dazu Schlagschatten, Lichtkante und Wölbungsschatten – per Finger ziehbar oder animiert.

export function createFlipBook(host, { count, getPage, onTurn, onTap, sound, overlay, backColor = '#efe7d6' }) {
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  host.appendChild(cv); const x = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, cur = 0, anim = null, drag = null, busy = false;
  const S = { count };

  function size() { const r = host.getBoundingClientRect(); dpr = Math.min(2.5, window.devicePixelRatio || 1); const nw = Math.max(1, Math.round(r.width * dpr)), nh = Math.max(1, Math.round(r.height * dpr)); if (nw !== W || nh !== H) { W = nw; H = nh; cv.width = W; cv.height = H; } }
  size();

  /* ---------- Geometrie ---------- */
  const clipPoly = (poly, n, m, keepPositive) => { // Sutherland–Hodgman gegen Halbebene dot(p-m,n) (>0 oder <=0)
    const inside = (p) => { const d = (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1]; return keepPositive ? d > 0 : d <= 0; };
    const inter = (a, b) => { const da = (a[0] - m[0]) * n[0] + (a[1] - m[1]) * n[1], db = (b[0] - m[0]) * n[0] + (b[1] - m[1]) * n[1]; const t = da / (da - db); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const ia = inside(a), ib = inside(b); if (ia) out.push(a); if (ia !== ib) out.push(inter(a, b)); } return out;
  };
  const path = (poly) => { x.beginPath(); poly.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
  function constrain(P, C) {
    const sp = [0, C[1]]; let dx = P[0] - sp[0], dy = P[1] - sp[1]; let d = Math.hypot(dx, dy); if (d > W) { P = [sp[0] + dx / d * W, sp[1] + dy / d * W]; }
    const so = [0, H - C[1]]; const R = Math.hypot(W, H); dx = P[0] - so[0]; dy = P[1] - so[1]; d = Math.hypot(dx, dy); if (d > R) P = [so[0] + dx / d * R, so[1] + dy / d * R];
    return P;
  }

  /* ---------- Zeichnen ---------- */
  function drawStatic(i) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); const p = getPage(i); if (p) x.drawImage(p, 0, 0, W, H); overlay && overlay(x, i, W, H); }
  // front = Seite, die umgeschlagen wird; under = Seite darunter; P = Position der gegriffenen Ecke C
  function drawCurl(front, under, P, C) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    const rect = [[0, 0], [W, 0], [W, H], [0, H]];
    const dist = Math.hypot(C[0] - P[0], C[1] - P[1]);
    if (dist < 1) { x.drawImage(front, 0, 0, W, H); return; }
    const n = [(C[0] - P[0]) / dist, (C[1] - P[1]) / dist]; const m = [(C[0] + P[0]) / 2, (C[1] + P[1]) / 2];
    const keep = clipPoly(rect, n, m, false), gone = clipPoly(rect, n, m, true);
    // 1) darunterliegende Seite
    if (under) x.drawImage(under, 0, 0, W, H); else { x.fillStyle = '#1a1410'; x.fillRect(0, 0, W, H); }
    // Schatten der Klappe auf der freigelegten Seite
    if (gone.length > 2) { x.save(); path(gone); x.clip(); const sd = Math.min(W * 0.35, dist * 0.6 + 20); const g = x.createLinearGradient(m[0], m[1], m[0] + n[0] * sd, m[1] + n[1] * sd); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore(); }
    // 2) verbleibender Teil der aktuellen Seite
    if (keep.length > 2) { x.save(); path(keep); x.clip(); x.drawImage(front, 0, 0, W, H);
      const sd = Math.min(W * 0.12, dist * 0.25 + 10); const g = x.createLinearGradient(m[0], m[1], m[0] - n[0] * sd, m[1] - n[1] * sd); g.addColorStop(0, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore(); }
    // 3) umgeschlagene Klappe (Spiegelung von „gone“ an der Faltlinie)
    if (gone.length > 2) {
      const k = 2 * (m[0] * n[0] + m[1] * n[1]);
      const refl = (p) => { const d = 2 * ((p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1]); return [p[0] - d * n[0], p[1] - d * n[1]]; };
      const flap = gone.map(refl);
      x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 28 * dpr; x.shadowOffsetX = -n[0] * 6 * dpr; x.shadowOffsetY = -n[1] * 6 * dpr; path(flap); x.fillStyle = backColor; x.fill(); x.restore();
      x.save(); path(flap); x.clip();
      x.setTransform(1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], k * n[0], k * n[1]);
      x.globalAlpha = 0.13; x.drawImage(front, 0, 0, W, H); x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0);
      // Wölbungslicht: hell an der Falte, dann Schatten, zur Kante wieder heller
      const far = Math.max(...flap.map((p) => -((p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1])));
      const g = x.createLinearGradient(m[0], m[1], m[0] - n[0] * far, m[1] - n[1] * far);
      g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(0.08, 'rgba(255,255,255,.35)'); g.addColorStop(0.35, 'rgba(0,0,0,.06)'); g.addColorStop(0.8, 'rgba(0,0,0,.14)'); g.addColorStop(1, 'rgba(255,255,255,.12)');
      x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore();
      // feine Papierkante
      x.save(); path(flap); x.strokeStyle = 'rgba(120,100,70,.35)'; x.lineWidth = dpr; x.stroke(); x.restore();
    }
  }

  /* ---------- Animation ---------- */
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  function animate(from, to, C, front, under, ms, done) {
    const t0 = performance.now(); busy = true; cancelAnimationFrame(anim);
    const step = (now) => { const t = Math.min(1, (now - t0) / ms); const e = ease(t);
      const P = constrain([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e - Math.sin(Math.PI * e) * H * 0.06 * (C[1] > H / 2 ? 1 : -1)], C);
      drawCurl(front, under, P, C); if (t < 1) anim = requestAnimationFrame(step); else { busy = false; done && done(); } };
    anim = requestAnimationFrame(step);
  }
  function next(ms = 700, silent = false) { if (busy || cur >= S.count - 1) return false; const C = [W, H]; if (!silent) sound && sound();
    animate([W * 0.98, H * 0.98], [-W, H], C, getPage(cur), getPage(cur + 1), ms, () => { cur++; drawStatic(cur); onTurn && onTurn(cur); }); return true; }
  function prev(ms = 700) { if (busy || cur <= 0) return false; const C = [W, H]; sound && sound();
    animate([-W, H], [W * 0.999, H * 0.999], C, getPage(cur - 1), getPage(cur), ms, () => { cur--; drawStatic(cur); onTurn && onTurn(cur); }); return true; }
  function goTo(i, animated = true) { i = Math.max(0, Math.min(S.count - 1, i)); if (i === cur) return; if (animated && Math.abs(i - cur) === 1) return i > cur ? next() : prev(); cur = i; drawStatic(cur); onTurn && onTurn(cur); }

  /* ---------- Finger ---------- */
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
  cv.addEventListener('pointerdown', (e) => { if (busy) return; const p = pt(e); drag = { start: p, t: performance.now(), moved: false, dir: p[0] > W * 0.5 ? 1 : -1, C: [W, p[1] < H * 0.4 ? 0 : H] }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag || busy) return; const p = pt(e); if (!drag.moved && Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) < 12 * dpr) return;
    if (!drag.moved) { drag.moved = true; if ((drag.dir > 0 && cur >= S.count - 1) || (drag.dir < 0 && cur <= 0)) { drag = null; return; } sound && sound(0.5); }
    const P = constrain(drag.dir > 0 ? p : [p[0] * 2 - W, p[1]], drag.C); drag.P = P;
    if (drag.dir > 0) drawCurl(getPage(cur), getPage(cur + 1), P, drag.C); else drawCurl(getPage(cur - 1), getPage(cur), P, drag.C); });
  const up = (e) => { if (!drag) return; const d = drag; drag = null;
    if (!d.moved) { const p = d.start; if (p[0] > W * 0.66) next(); else if (p[0] < W * 0.34) prev(); else onTap && onTap(); return; }
    const fast = performance.now() - d.t < 280; const P = d.P || d.C;
    if (d.dir > 0) { const go = P[0] < W * 0.5 || fast; animate(P, go ? [-W, d.C[1]] : d.C, d.C, getPage(cur), getPage(cur + 1), 380, () => { if (go) { cur++; onTurn && onTurn(cur); } drawStatic(cur); }); }
    else { const go = P[0] > -W * 0.2 || fast; animate(P, go ? d.C : [-W, d.C[1]], d.C, getPage(cur - 1), getPage(cur), 380, () => { if (go) { cur--; onTurn && onTurn(cur); } drawStatic(cur); }); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const ro = new ResizeObserver(() => { const ow = W, oh = H; size(); if (ow !== W || oh !== H) { S.onResize ? S.onResize(W, H) : drawStatic(cur); } }); ro.observe(host);

  drawStatic(cur);
  Object.assign(S, { next, prev, goTo, redraw: () => drawStatic(cur), size: () => [W, H], isBusy: () => busy, destroy: () => { ro.disconnect(); cancelAnimationFrame(anim); cv.remove(); } });
  Object.defineProperty(S, 'current', { get: () => cur, set: (v) => { cur = v; } });
  return S;
}

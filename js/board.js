// Zeichnet das Board mit verbreiterten Ringen, damit Doppel und Triple mit dem Finger gut zu treffen sind.
import { ORDER, segAt } from './bot.js';
import { label } from './engine.js';
const R = [9, 18, 47, 63, 84, 100];
const pt = (r, deg) => { const a = deg * Math.PI / 180; return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`; };
const ring = (r0, r1, i) => { const a = i * 18 - 9, b = a + 18; return `M${pt(r0, a)}L${pt(r1, a)}A${r1} ${r1} 0 0 1 ${pt(r1, b)}L${pt(r0, b)}A${r0} ${r0} 0 0 0 ${pt(r0, a)}Z`; };

export function boardSvg(cls = '') {
  let s = '<circle r="119" class="rim"/>';
  ORDER.forEach((n, i) => {
    const dark = i % 2 === 0;
    for (const [m, a, b] of [['S', 1, 2], ['T', 2, 3], ['S', 3, 4], ['D', 4, 5]])
      s += `<path d="${ring(R[a], R[b], i)}" data-s="${m + n}" class="${m === 'S' ? (dark ? 'k' : 'c') : dark ? 'r' : 'g'}"/>`;
  });
  s += `<circle r="${R[1]}" data-s="S25" class="g"/><circle r="${R[0]}" data-s="D25" class="r"/>`;
  ORDER.forEach((n, i) => { const [x, y] = pt(109.5, i * 18).split(' '); s += `<text x="${x}" y="${y}" dy=".35em">${n}</text>`; });
  return `<svg class="board ${cls}" viewBox="-120 -120 240 240" aria-hidden="true">${s}<g class="darts"></g></svg>`;
}

/** Macht ein Board bedienbar. Aufsetzen zeigt das Feld, Schieben korrigiert, Loslassen zählt. */
export function bindBoard(svg, bubble, onHit) {
  let active = null;
  const locate = e => {
    const b = svg.getBoundingClientRect(), k = 240 / Math.min(b.width, b.height); // Zeichnung sitzt mittig in der Box
    const x = (e.clientX - b.left - b.width / 2) * k, y = (e.clientY - b.top - b.height / 2) * k;
    const r = Math.hypot(x, y), q = r > 100 && r <= 105 ? 99.5 / r : 1; // etwas Toleranz am Doppelring
    return { x, y, id: segAt(x * q, y * q, R) };
  };
  const show = e => {
    const h = locate(e);
    mark(svg, 'aim', h.id === 'M' ? [] : [h.id]);
    bubble.textContent = h.id === 'M' ? 'Daneben' : label(h.id);
    bubble.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -170%)`;
    bubble.hidden = false;
    return h;
  };
  const stop = () => { active = null; bubble.hidden = true; mark(svg, 'aim', []); };
  svg.addEventListener('pointerdown', e => { if (active !== null || e.button) return; active = e.pointerId; try { svg.setPointerCapture(active); } catch { /* egal */ } show(e); });
  svg.addEventListener('pointermove', e => { if (e.pointerId === active) show(e); });
  svg.addEventListener('pointerup', e => { if (e.pointerId !== active) return; const h = locate(e); stop(); onHit(h.id, h); });
  svg.addEventListener('pointercancel', e => { if (e.pointerId === active) stop(); });
}
export function mark(svg, cls, ids) {
  const set = new Set(ids);
  svg.querySelectorAll('[data-s]').forEach(el => el.classList.toggle(cls, set.has(el.dataset.s)));
}
export const pins = (svg, list) => { svg.querySelector('.darts').innerHTML = list.filter(Boolean).map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4"/>`).join(''); };

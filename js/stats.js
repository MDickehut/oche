import { play, parse } from './engine.js';

const cache = new Map();
export function replay(g) {
  const key = g.id + ':' + g.events.length;
  if (!cache.has(key)) cache.set(key, play(g.mode, g.cfg, g.players.length, g.events));
  return cache.get(key);
}

/** X01-Kennzahlen eines Spielers aus einer Liste von Aufnahmen. */
export function x01Stats(visits) {
  const r = { pts: 0, darts: 0, f9p: 0, f9d: 0, tries: 0, hits: 0, high: 0, legs: 0, best: 0, bestVisit: 0, t60: 0, t100: 0, t140: 0, t180: 0 };
  const legs = new Map();
  for (const v of visits) {
    r.pts += v.score; r.darts += v.count;
    const l = legs.get(v.leg) ?? { k: 0, d: 0 };
    if (l.k++ < 3) { r.f9p += v.score; r.f9d += v.count; }
    l.d += v.count; legs.set(v.leg, l);
    // Bei Summeneingabe sind Doppelversuche unbekannt, deshalb zählen sie nicht in die Quote
    if (!v.total) { r.tries += v.tries; if (v.won && v.tries) r.hits++; }
    if (v.won) { r.legs++; r.high = Math.max(r.high, v.from); r.best = r.best ? Math.min(r.best, l.d) : l.d; }
    r.bestVisit = Math.max(r.bestVisit, v.score);
    if (v.score === 180) r.t180++; else if (v.score >= 140) r.t140++; else if (v.score >= 100) r.t100++; else if (v.score >= 60) r.t60++;
  }
  r.avg = r.darts ? r.pts / r.darts * 3 : 0;
  r.first9 = r.f9d ? r.f9p / r.f9d * 3 : 0;
  r.quote = r.tries ? r.hits / r.tries * 100 : null;
  return r;
}

/** Ergebniswert eines Spielers (für Bestwerte im Training). */
export function resultOf(g, i) {
  const s = replay(g), p = s.p[i];
  switch (g.mode) {
    case 'bob27': return Math.max(0, p.pts);
    case 'c121': return p.high;
    case 'finishes': return Math.round(p.ok / g.cfg.tasks.length * 100);
    case 'target': return p.darts ? Math.round(p.pts / p.darts * 300) / 100 : 0;
    case 'cricket': { const v = s.visits.filter(x => x.p === i); return v.length ? v.reduce((a, x) => a + x.score, 0) / v.length : 0; }
    default: return p.pts ?? 0;
  }
}

/** Alles für die Statistikseite. games = beendete Spiele, chronologisch. */
export function playerStats(games, pid) {
  const visits = [], trend = [], heat = {}, doubles = {}, train = {}, modes = {};
  let played = 0, won = 0, legsPlayed = 0, leg0 = 0, darts = 0, cMarks = 0, cRounds = 0;
  const dbl = (n, hit) => { const d = doubles[n] ??= { tries: 0, hits: 0 }; d.tries++; if (hit) d.hits++; };
  for (const g of games) {
    const i = g.players.indexOf(pid);
    if (i < 0) continue;
    const s = replay(g), mine = s.visits.filter(v => v.p === i);
    modes[g.mode] = (modes[g.mode] ?? 0) + 1;
    if (g.players.length > 1) { played++; if (s.winners.length === 1 && s.winners[0] === i) won++; }
    for (const v of mine) {
      darts += v.count;
      for (const id of v.darts) if (id !== 'M') heat[id] = (heat[id] ?? 0) + 1;
      if (g.mode === 'bob27') for (const id of v.darts) dbl(+v.target.slice(1), id === v.target);
      if (g.mode === 'x01' && !v.total) v.tryOn.forEach((n, k) => dbl(n, v.won && k === v.tryOn.length - 1));
    }
    if (g.mode === 'x01') {
      for (const v of mine) visits.push({ ...v, leg: leg0 + v.leg });
      leg0 += s.legNo; legsPlayed += new Set(s.visits.map(v => v.leg)).size;
      trend.push({ at: g.at, value: x01Stats(mine).avg, label: '' + g.cfg.start });
    }
    if (g.mode === 'cricket') { cRounds += mine.length; mine.forEach(v => { cMarks += v.score; }); }
    if (['bob27', 'c121', 'finishes', 'target'].includes(g.mode)) (train[g.mode] ??= []).push({ at: g.at, value: resultOf(g, i) });
  }
  return { x: x01Stats(visits), trend, heat, doubles, train, modes, played, won, legsPlayed, darts, mpr: cRounds ? cMarks / cRounds : null };
}

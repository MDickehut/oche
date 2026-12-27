// Reine Spiellogik: Zustand = Funktion(Modus, Einstellungen, Würfe). Kein DOM, kein Speicher.
// Wurf-Kürzel: "S20" "D20" "T20" "S25" "D25" (Bull) "M" (daneben). Summeneingabe: "=140" bzw. "=40/2" (Finish mit 2 Darts).
import { checkout, canFinishWith } from './checkout.js';

export function parse(id) {
  if (id === 'M') return { id, n: 0, m: 0, v: 0 };
  const m = 'SDT'.indexOf(id[0]) + 1, n = +id.slice(1);
  return { id, n, m, v: n * m };
}
export const label = id => id === 'M' ? '–' : id === 'D25' ? 'Bull' : id === 'S25' ? '25' : id[0] === 'S' ? id.slice(1) : id;
export const IMPOSSIBLE = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);
export const CRICKET = [20, 19, 18, 17, 16, 15, 25];
export const HALVE = [15, 16, 'D', 17, 18, 'T', 19, 20, 25];
const NUMS = Array.from({ length: 20 }, (_, i) => i + 1);
const CLOCK = [...NUMS, 25];
const allOf = n => n === 25 ? ['S25', 'D25'] : ['S' + n, 'D' + n, 'T' + n];

const best = (s, val) => {
  const top = Math.max(...s.p.map(val));
  return s.p.map((_, i) => i).filter(i => val(s.p[i]) === top);
};
const finish = (s, winners) => { s.over = true; s.winners = winners; };
const roundDone = s => s.cur === s.n - 1;

/* ---------- X01 ---------- */
const x01 = {
  init: s => { s.setNo = 0; s.legInSet = 0; s.legNo = 1; s.p = s.p.map(() => ({ legs: 0, sets: 0, rem: s.cfg.start, open: s.cfg.in !== 'double' })); },
  begin: (s, p) => { s.from = p.rem; s.wasOpen = p.open; },
  dart(s, p, d) {
    if (!p.open) { if (d.m === 2) p.open = true; else return 0; }
    const left = 3 - s.visit.length, dbl = s.cfg.out === 'double';
    // Dart auf Doppel: gerader Rest bis 40, Bull (50) nur mit dem letzten Dart oder wenn getroffen
    if (dbl && ((p.rem <= 40 && p.rem % 2 === 0) || (p.rem === 50 && (left === 1 || d.id === 'D25')))) {
      s.tries++; s.tryOn.push(p.rem === 50 ? 25 : p.rem / 2);
    }
    const r = p.rem - d.v;
    if (r === 0 && canFinishWith(d.m, s.cfg.out)) { p.rem = 0; s.won = true; s.end = true; return d.v; }
    if (r <= 0 || (r === 1 && s.cfg.out !== 'single')) { s.bust = true; s.end = true; return 0; }
    p.rem = r;
    return d.v;
  },
  close(s, p, v) {
    v.from = s.from; v.leg = s.legNo; v.tries = s.tries; v.tryOn = s.tryOn;
    if (s.bust) { p.rem = s.from; p.open = s.wasOpen; v.score = 0; v.count = 3; }
    else v.score = s.from - p.rem;
    v.rem = p.rem;
    if (!s.won) return;
    v.won = true; v.legInSet = s.legInSet + 1; v.setNo = s.setNo + 1; p.legs++;
    if (p.legs >= s.cfg.legs) {
      p.sets++;
      if (p.sets >= s.cfg.sets) return finish(s, [s.cur]);
      s.p.forEach(q => { q.legs = 0; }); s.setNo++; s.legInSet = 0; v.set = true;
    } else s.legInSet++;
    s.legNo++;
    s.p.forEach(q => { q.rem = s.cfg.start; q.open = s.cfg.in !== 'double'; });
    s.next = (s.setNo + s.legInSet) % s.n;
  },
  lights(s, p) {
    if (!p.open) return NUMS.map(n => 'D' + n).concat('D25');
    const r = checkout(p.rem, 3 - s.visit.length, s.cfg.out);
    return r ? [r[0]] : [];
  },
};

/* ---------- Cricket ---------- */
const cricket = {
  init: s => { s.p = s.p.map(() => ({ marks: Object.fromEntries(CRICKET.map(n => [n, 0])), pts: 0 })); },
  dart(s, p, d) {
    if (!CRICKET.includes(d.n)) return 0;
    const others = s.p.filter(q => q !== p);
    let eff = 0;
    for (let k = 0; k < d.m; k++) {
      if (p.marks[d.n] < 3) { p.marks[d.n]++; eff++; continue; }
      const open = others.filter(q => q.marks[d.n] < 3);
      if (!open.length || s.cfg.variant === 'plain') continue;
      eff++;
      if (s.cfg.variant === 'cut') open.forEach(q => { q.pts += d.n; }); else p.pts += d.n;
    }
    const closed = CRICKET.every(n => p.marks[n] >= 3);
    const ahead = s.cfg.variant === 'plain' || others.every(q => s.cfg.variant === 'cut' ? p.pts <= q.pts : p.pts >= q.pts);
    if (closed && ahead) { s.won = true; s.end = true; }
    return eff;
  },
  close(s) { if (s.won) finish(s, [s.cur]); },
  lights: (s, p) => CRICKET.filter(n => p.marks[n] < 3 || (s.cfg.variant !== 'plain' && s.p.some(q => q !== p && q.marks[n] < 3))).flatMap(allOf),
};

/* ---------- Rund um die Uhr ---------- */
const clockHit = (ring, t, d) => d.n === t && (ring === 'any' || (ring === 'double' ? d.m === 2 : t === 25 || d.m === 3));
const clock = {
  init: s => { s.p = s.p.map(() => ({ pos: 0, darts: 0 })); },
  dart(s, p, d) {
    p.darts++;
    if (!clockHit(s.cfg.ring, CLOCK[p.pos], d)) return 0;
    p.pos++;
    if (p.pos === CLOCK.length) { s.won = true; s.end = true; }
    return 1;
  },
  close(s) { if (s.won) finish(s, [s.cur]); },
  lights(s, p) { const t = CLOCK[p.pos]; return t ? allOf(t).filter(id => clockHit(s.cfg.ring, t, parse(id))) : []; },
};

/* ---------- Shanghai ---------- */
const shanghai = {
  init: s => { s.p = s.p.map(() => ({ pts: 0 })); },
  dart(s, p, d) {
    if (d.n !== s.round) return 0;
    p.pts += d.v;
    if (new Set([...s.visit, d.id].filter(id => parse(id).n === s.round).map(id => id[0])).size === 3) { s.won = true; s.end = true; }
    return d.v;
  },
  close(s, p, v) {
    if (s.won) { v.shanghai = true; finish(s, [s.cur]); }
    else if (roundDone(s) && s.round >= s.cfg.rounds) finish(s, best(s, q => q.pts));
  },
  lights: s => allOf(s.round),
};

/* ---------- Killer ---------- */
const killer = {
  init: s => { s.p = s.p.map((_, i) => ({ num: s.cfg.numbers[i], lives: s.cfg.lives, killer: false })); },
  dart(s, p, d) {
    const hit = d.n > 0 && (s.cfg.ring === 'any' || d.m === 2);
    const q = hit && s.p.find(x => x.num === d.n && x.lives > 0);
    if (!q) return 0;
    if (q === p && !p.killer) { p.killer = true; return 1; }
    if (!p.killer || (q === p && !s.cfg.own)) return 0;
    q.lives--;
    if (!q.lives) q.out = true;
    if (s.p.filter(x => x.lives > 0).length === 1) { s.won = true; s.end = true; }
    if (!p.lives) s.end = true;
    return q === p ? 0 : 1;
  },
  close(s) { if (s.won) finish(s, [s.p.findIndex(x => x.lives > 0)]); },
  lights(s, p) {
    const ns = p.killer ? s.p.filter(q => q !== p && q.lives > 0).map(q => q.num) : [p.num];
    return ns.flatMap(n => s.cfg.ring === 'any' ? allOf(n) : ['D' + n]);
  },
};

/* ---------- Halve It ---------- */
const halveHit = (t, d) => t === 'D' ? d.m === 2 : t === 'T' ? d.m === 3 : d.n === t;
const halve = {
  init: s => { s.p = s.p.map(() => ({ pts: 40 })); },
  dart(s, p, d) { if (!halveHit(HALVE[s.round - 1], d)) return 0; p.pts += d.v; s.hit = true; return d.v; },
  close(s, p, v) {
    if (!s.hit) { p.pts = Math.ceil(p.pts / 2); v.halved = true; }
    if (roundDone(s) && s.round >= HALVE.length) finish(s, best(s, q => q.pts));
  },
  lights(s) {
    const t = HALVE[s.round - 1];
    return t === 'D' ? NUMS.map(n => 'D' + n).concat('D25') : t === 'T' ? NUMS.map(n => 'T' + n) : t ? allOf(t) : [];
  },
};

/* ---------- Highscore ---------- */
const highscore = {
  init: s => { s.p = s.p.map(() => ({ pts: 0 })); },
  dart(s, p, d) { p.pts += d.v; return d.v; },
  close(s) { if (roundDone(s) && s.round >= s.cfg.rounds) finish(s, best(s, q => q.pts)); },
  lights: () => [],
};

/* ---------- Training ---------- */
const bob27 = {
  init: s => { s.p = s.p.map(() => ({ pts: 27, pos: 0, hits: 0 })); },
  dart(s, p, d) { const t = CLOCK[p.pos]; if (d.n !== t || d.m !== 2) return 0; p.pts += t * 2; p.hits++; s.hit = true; return t * 2; },
  close(s, p, v) {
    const t = CLOCK[p.pos]; v.target = 'D' + t;
    if (!s.hit) { p.pts -= t * 2; v.score = -t * 2; }
    p.pos++;
    if (p.pts <= 0 || p.pos === CLOCK.length) p.out = true;
    if (s.p.every(q => q.out)) finish(s, best(s, q => q.pts));
  },
  lights: (s, p) => p.pos < CLOCK.length ? ['D' + CLOCK[p.pos]] : [],
};

const c121 = {
  init: s => { s.p = s.p.map(() => ({ target: 121, rem: 121, used: 0, tries: 0, ok: 0, high: 0 })); },
  begin: (s, p) => { s.from = p.rem; },
  dart(s, p, d) {
    const r = p.rem - d.v;
    if (r === 0 && d.m === 2) { p.rem = 0; s.won = true; s.end = true; return d.v; }
    if (r <= 1) { s.bust = true; s.end = true; return 0; }
    p.rem = r; return d.v;
  },
  close(s, p, v) {
    p.used += 3;
    if (s.bust) { p.rem = s.from; v.score = 0; }
    if (s.won) { p.ok++; p.high = Math.max(p.high, p.target); v.won = true; v.target = p.target; p.target++; }
    else if (p.used >= 9) p.target = Math.max(121, p.target - 1);
    else return;
    p.tries++; p.used = 0; p.rem = p.target;
    if (p.tries >= s.cfg.rounds) p.out = true;
    if (s.p.every(q => q.out)) finish(s, best(s, q => q.ok * 1000 + q.high));
  },
  lights(s, p) { const r = checkout(p.rem, 3 - s.visit.length); return r ? [r[0]] : []; },
};

const finishes = {
  init: s => { s.p = s.p.map(() => ({ ok: 0, rem: s.cfg.tasks[0] })); },
  begin: (s, p) => { p.rem = s.cfg.tasks[s.round - 1]; },
  dart(s, p, d) {
    const r = p.rem - d.v;
    if (r === 0 && d.m === 2) { p.rem = 0; p.ok++; s.won = true; s.end = true; return d.v; }
    if (r <= 1) { s.bust = true; s.end = true; return 0; }
    p.rem = r; return d.v;
  },
  close(s, p, v) {
    v.target = s.cfg.tasks[s.round - 1];
    if (s.won) v.won = true;
    if (roundDone(s) && s.round >= s.cfg.tasks.length) finish(s, best(s, q => q.ok));
  },
  lights: c121.lights,
};

const target = {
  init: s => { s.p = s.p.map(() => ({ pts: 0, hits: 0, darts: 0 })); },
  dart(s, p, d) { p.darts++; if (d.n !== s.cfg.target) return 0; p.hits++; p.pts += d.m; return d.m; },
  close(s) { if (roundDone(s) && s.round >= s.cfg.rounds) finish(s, best(s, q => q.pts)); },
  lights: s => allOf(s.cfg.target),
};

export const RULES = { x01, cricket, clock, shanghai, killer, halve, highscore, bob27, c121, finishes, target };

/* ---------- Ablauf ---------- */
function startVisit(s) {
  Object.assign(s, { visit: [], score: 0, end: false, won: false, bust: false, hit: false, tries: 0, tryOn: [], next: null });
  RULES[s.mode].begin?.(s, s.p[s.cur]);
}

function closeVisit(s, count) {
  const v = { p: s.cur, round: s.round, darts: s.visit, count, score: s.score, bust: s.bust };
  RULES[s.mode].close(s, s.p[s.cur], v);
  s.visits.push(v);
  if (s.over) return;
  if (s.next != null) { s.cur = s.next; s.round = 1; }
  else {
    do { s.cur++; if (s.cur >= s.n) { s.cur = 0; s.round++; } } while (s.p[s.cur].out);
  }
  startVisit(s);
}

export function create(mode, cfg, n) {
  const s = { mode, cfg, n, cur: 0, round: 1, visits: [], over: false, winners: [], p: Array.from({ length: n }, () => ({})) };
  RULES[mode].init(s);
  startVisit(s);
  return s;
}

export function apply(s, ev) {
  if (s.over) return s;
  if (ev[0] === '=') {
    const [t, n] = ev.slice(1).split('/').map(Number), p = s.p[s.cur];
    const r = p.rem - t;
    if (r === 0) { p.rem = 0; s.won = true; }
    else if (r <= 0 || (r === 1 && s.cfg.out !== 'single')) s.bust = true;
    else p.rem = r;
    s.visit = [];
    closeVisit(s, s.won ? n || 3 : 3);
    s.visits.at(-1).total = true;
    return s;
  }
  const d = parse(ev);
  s.score += RULES[s.mode].dart(s, s.p[s.cur], d);
  s.visit.push(ev);
  if (s.end || s.visit.length === 3) closeVisit(s, s.visit.length);
  return s;
}

export const play = (mode, cfg, n, events) => events.reduce(apply, create(mode, cfg, n));
export const lights = s => s.over ? [] : RULES[s.mode].lights(s, s.p[s.cur]);

/** Prüft eine Summeneingabe; liefert Fehlertext oder null. */
export function checkTotal(s, t) {
  if (t > 180 || IMPOSSIBLE.has(t)) return `${t} ist mit drei Darts nicht möglich`;
  const rem = s.p[s.cur].rem;
  if (t === rem && !checkout(rem, 3, s.cfg.out)) return `${t} ist kein mögliches Finish`;
  return null;
}
/** Kleinste Dartzahl für ein Finish. */
export const minDarts = (rem, out) => [1, 2, 3].find(n => checkout(rem, n, out)) ?? 3;

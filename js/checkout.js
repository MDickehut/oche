// Finish-Wege: kleinste "Kosten" gewinnt. Kosten bilden übliche Vorlieben ab (T20, D20, D16 …).
const DOUBLE_COST = { 20: 3, 16: 3.05, 8: 3.2, 10: 3.2, 12: 3.2, 18: 3.2, 4: 3.4, 14: 3.5, 6: 3.5, 2: 3.7, 1: 4.6, 25: 7 };
const TREBLE_COST = { 20: 3, 19: 3.1, 18: 3.3, 17: 3.35, 16: 3.7, 15: 3.8 };

const DART = 2.2; // jeder zusätzliche Dart kostet

const finalCost = (n, m) => m === 2 ? (DOUBLE_COST[n] ?? 4.2) : m === 3 ? (TREBLE_COST[n] ?? 4.2) : 1 + (20 - Math.min(n, 20)) * 0.01;
const setupCost = (n, m) =>
  n === 25 ? (m === 2 ? 7 : 2.5)
  : m === 1 ? 1 + (20 - n) * 0.002
  : m === 3 ? (TREBLE_COST[n] ?? 4 + (15 - n) * 0.03)
  : 5;

const ALL = [];
for (let n = 1; n <= 20; n++) for (const m of [1, 2, 3]) ALL.push([n, m]);
ALL.push([25, 1], [25, 2]);

export const segId = (n, m) => n === 0 ? 'M' : 'SDT'[m - 1] + n;
export const canFinishWith = (m, out) => out === 'single' || m === 2 || (out === 'master' && m === 3);

const memo = new Map();
function best(rem, darts, out) {
  const key = rem + '|' + darts + '|' + out;
  if (memo.has(key)) return memo.get(key);
  let res = null;
  if (rem > 0 && darts > 0 && rem <= darts * 60) {
    for (const [n, m] of ALL) {
      const v = n * m;
      if (v > rem) continue;
      if (v === rem) {
        if (!canFinishWith(m, out)) continue;
        const cost = DART + finalCost(n, m);
        if (!res || cost < res.cost) res = { cost, route: [segId(n, m)] };
      } else if (darts > 1) {
        const sub = best(rem - v, darts - 1, out);
        if (!sub) continue;
        const cost = DART + setupCost(n, m) + sub.cost;
        if (!res || cost < res.cost - 1e-9) res = { cost, route: [segId(n, m), ...sub.route] };
      }
    }
  }
  memo.set(key, res);
  return res;
}

/** Vorgeschlagener Weg, z. B. checkout(170) → ['T20','T20','D25']; null wenn nicht möglich. */
export function checkout(rem, darts = 3, out = 'double') {
  const route = best(rem, darts, out)?.route;
  if (!route) return null;
  // Der wertvollste Dart zuerst, so wie man es am Board spielt
  const val = id => 'SDT'.indexOf(id[0]) * +id.slice(1) + +id.slice(1);
  return [...route.slice(0, -1).sort((a, b) => val(b) - val(a)), route.at(-1)];
}

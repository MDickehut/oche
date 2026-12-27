// Computergegner: zielt wie ein Mensch und streut normalverteilt auf einem Board mit echten Maßen (mm).
import { checkout } from './checkout.js';
import { parse } from './engine.js';
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const segAt = (x, y, R) => { // R = [Bull, 25, Triple innen/außen, Doppel innen/außen]
  const r = Math.hypot(x, y);
  if (r <= R[0]) return 'D25';
  if (r <= R[1]) return 'S25';
  if (r > R[5]) return 'M';
  const n = ORDER[Math.floor((Math.atan2(x, -y) * 180 / Math.PI + 369) % 360 / 18)];
  return (r > R[4] ? 'D' : r > R[2] && r <= R[3] ? 'T' : 'S') + n;
};
const REAL = [6.35, 15.9, 99.4, 107.4, 162, 170];
export const LEVELS = [
  { name: 'Anfänger', sigma: 45 }, { name: 'Hobby', sigma: 30 }, { name: 'Kneipe', sigma: 23 },
  { name: 'Liga', sigma: 17 }, { name: 'Profi', sigma: 13 }, { name: 'Weltklasse', sigma: 9 },
];
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
export function throwAt(id, sigma) {
  const { n, m } = parse(id);
  const r = n === 25 ? 0 : m === 2 ? 166 : m === 3 ? 103.4 : 134, a = ORDER.indexOf(n) * Math.PI / 10;
  return segAt(r * Math.sin(a) + gauss() * sigma, -r * Math.cos(a) + gauss() * sigma, REAL);
}
export function aim(s) {
  const p = s.p[s.cur], left = 3 - s.visit.length;
  if (!p.open) return 'D20';
  const route = checkout(p.rem, left, s.cfg.out);
  if (route) return route[0];
  if (p.rem <= 60) for (const keep of [32, 40, 24, 36, 16, 20, 8, 12, 4, 2]) if (p.rem - keep >= 1 && p.rem - keep <= 20) return 'S' + (p.rem - keep);
  return p.rem > 62 ? 'T20' : 'S20';
}

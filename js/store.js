// Lokale Datenhaltung in IndexedDB; alles liegt nur auf diesem Gerät.
import { MODES } from './modes.js';
import { play } from './engine.js';
let db;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const os = (name, mode = 'readwrite') => db.transaction(name, mode).objectStore(name);
export const data = { players: [], games: [], current: null, settings: { input: 'board', caller: 'en', sound: true }, last: { cfg: {}, players: [] } };
const KV = ['players', 'current', 'settings', 'last'];

export async function open() {
  const r = indexedDB.open('oche', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('games', { keyPath: 'id' }); };
  db = await req(r);
  for (const k of KV) { const v = await req(os('kv', 'readonly').get(k)); if (v !== undefined) data[k] = k === 'settings' ? { ...data.settings, ...v } : v; }
  data.games = (await req(os('games', 'readonly').getAll())).sort((a, b) => a.at - b.at);
}
let onError = () => {};
export const setErrorHandler = f => { onError = f; };
const guard = p => p.catch(e => { console.error(e); onError(e); });
export const save = key => guard(req(os('kv').put(structuredClone(data[key]), key)));
export function putGame(g) {
  data.games = data.games.filter(x => x.id !== g.id).concat(structuredClone(g));
  return guard(req(os('games').put(structuredClone(g))));
}
export function dropGame(id) { data.games = data.games.filter(x => x.id !== id); return guard(req(os('games').delete(id))); }

export const exportJson = () => JSON.stringify({ app: 'oche', version: 1, players: data.players, games: data.games });

/** Fügt eine Sicherung hinzu, ohne vorhandene Daten zu löschen. Wirft bei ungültigem Inhalt. */
export async function importJson(text) {
  const d = JSON.parse(text);
  if (d.app !== 'oche' || !Array.isArray(d.players) || !Array.isArray(d.games)) throw new Error('Das ist keine Oche-Sicherung.');
  const players = d.players.filter(p => typeof p.id === 'string' && typeof p.name === 'string')
    .map(p => ({ id: p.id, name: p.name.slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#5aa9ff', deleted: !!p.deleted }));
  const games = d.games.filter(g => {
    try { return typeof g.id === 'string' && Number.isFinite(g.at) && MODES[g.mode] && play(g.mode, g.cfg, g.players.length, g.events).over; } catch { return false; }
  });
  const have = new Set(data.players.map(p => p.id));
  data.players.push(...players.filter(p => !have.has(p.id)));
  await save('players');
  const known = new Set(data.games.map(g => g.id)), fresh = games.filter(g => !known.has(g.id));
  for (const g of fresh) await putGame(g);
  data.games.sort((a, b) => a.at - b.at);
  return { games: fresh.length, skipped: d.games.length - games.length };
}

import { data, open, save, putGame, dropGame, exportJson, importJson, setErrorHandler } from './store.js';
import { play, apply, lights, label, checkTotal, minDarts, CRICKET, HALVE } from './engine.js';
import { checkout } from './checkout.js';
import { MODES, defaults, title, subtitle } from './modes.js';
import { LEVELS, aim, throwAt } from './bot.js';
import { boardSvg, bindBoard, mark, pins } from './board.js';
import { playerStats, replay, x01Stats, resultOf } from './stats.js';
import { unlock, thud, call, hush } from './sound.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), dialog = $('#dialog');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (x, d = 1) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const uid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
const COLORS = ['#ff6b5e', '#ffd23f', '#3ddc84', '#5aa9ff', '#ff9a3d', '#b08cff', '#2ed1c9', '#ff7eb6'];
const LEVEL_AVG = [17, 24, 33, 47, 59, 80];
const IOS = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

const ui = { tab: 'play', setup: null, stat: { player: null, days: 0 }, mult: 1, sum: '', pins: [] };
let game = null, st = null, botTimer = 0, flashTimer = 0;

const alive = () => data.players.filter(p => !p.deleted);
const isBot = id => id.startsWith('bot:');
const who = id => isBot(id) ? { name: 'Computer', color: '#cfc6b4', sub: LEVELS[+id.slice(4)].name } : data.players.find(p => p.id === id) ?? { name: 'Unbekannt', color: '#cfc6b4' };

/* ---------- Bausteine ---------- */
const ICONS = {
  play: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".6"/>',
  train: '<path d="M4 20 14.5 9.5M14.5 9.5V5.8L18.300 2l.7 3 3 .7-3.800 3.800z"/><path d="M4 20l1-3M4 20l3-1"/>',
  players: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.300 3.300 0 0 1 0 6.300M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
  stats: '<path d="M3 17l5.500-6 4 3.500L21 5M3 21h18"/>',
  more: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>',
  undo: '<path d="M8 5 3.500 9.500 8 14M4 9.500h10a6 6 0 0 1 0 12h-3"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
};
const icon = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const seg = (act, opts, cur, name) => `<div class="seg" role="group" aria-label="${esc(name)}">${opts.map(([v, t]) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;

function toast(text, action) {
  const t = $('#toast');
  t.innerHTML = esc(text) + (action ? `<button data-act="${action[0]}">${esc(action[1])}</button>` : '');
  t.classList.add('on'); clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), action ? 15000 : 3200);
}
function ask(html) { dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); }
const shut = () => dialog.open && dialog.close();
dialog.addEventListener('click', e => { if (e.target === dialog) shut(); });
dialog.addEventListener('close', () => botNext());

/* ---------- Rahmen ---------- */
const TABS = [['play', 'Spielen'], ['train', 'Training'], ['players', 'Spieler'], ['stats', 'Statistik'], ['more', 'Mehr']];
function render() {
  if (game) return renderGame();
  const page = ui.setup ? setupPage() : { play: playPage, train: trainPage, players: playersPage, stats: statsPage, more: morePage }[ui.tab]();
  app.className = 'shell';
  app.innerHTML = `<nav><b class="logo">Oche</b>${TABS.map(([k, t]) => `<button data-act="tab" data-v="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${t}</span></button>`).join('')}</nav><main class="page p-${ui.setup ? 'setup' : ui.tab}">${page}</main>`;
  if (!ui.setup && ui.tab === 'stats') afterStats();
}

function resumeBar() {
  const g = data.current;
  if (!g) return '';
  return `<div class="resume"><div><b>${esc(title(g.mode, g.cfg))} läuft noch</b><span>${g.players.map(p => esc(who(p).name)).join(' gegen ')}</span></div><button class="btn cream" data-act="resume">Weiterspielen</button></div>`;
}
const installBar = () => IOS && !STANDALONE ? `<button class="install" data-act="howto"><b>Als App installieren</b><span>Erst danach Spieler anlegen: Safari und die App haben getrennte Daten.</span></button>` : '';

function playPage() {
  const start = data.last.cfg.x01?.start ?? 501;
  return `${installBar()}${resumeBar()}<div class="lobby">
    <section class="hero">${boardSvg('art')}
      <button class="hero-main" data-act="setup" data-v="x01" data-start="${start}"><span class="hero-num">${start}</span><span class="hero-sub">${MODES.x01.hint}</span></button>
      <div class="hero-alt">${[301, 501, 701].map(n => `<button data-act="setup" data-v="x01" data-start="${n}" class="${n === start ? 'on' : ''}">${n}</button>`).join('')}</div>
    </section>
    <ul class="modes">${Object.entries(MODES).filter(([k, m]) => m.group === 'play' && k !== 'x01').map(([k, m]) => `<li><button data-act="setup" data-v="${k}"><b>${m.name}</b><span>${m.hint}</span></button></li>`).join('')}</ul></div>`;
}
const UNIT = { bob27: 'Punkte', c121: 'geschafft', finishes: '% getroffen', target: 'Punkte je Aufnahme' };
const fmtResult = (mode, v) => mode === 'target' ? num(v, 2) : '' + v;
function trainPage() {
  const pid = data.last.players.find(id => alive().some(p => p.id === id)) ?? alive()[0]?.id;
  const t = pid ? playerStats(data.games.filter(g => MODES[g.mode].group === 'train'), pid).train : {};
  return `${installBar()}${resumeBar()}<header class="head"><h1>Training</h1><p>Das Zielfeld leuchtet auf dem Board. Triff es.</p></header>
    <ul class="drills">${Object.entries(MODES).filter(([, m]) => m.group === 'train').map(([k, m]) => {
      const best = t[k]?.length ? Math.max(...t[k].map(x => x.value)) : null;
      return `<li><button data-act="setup" data-v="${k}"><span class="skill">${m.skill}</span><b>${m.name}</b><span class="hint">${m.hint}</span>
        <span class="best">${best === null ? 'Noch nicht gespielt' : `<strong>${fmtResult(k, best)}</strong> ${UNIT[k]}<br>Bestwert ${esc(who(pid).name)}`}</span></button></li>`;
    }).join('')}</ul>
    <p class="aside">Allein ein ganzes Leg üben? <button class="link" data-act="setup" data-v="x01" data-bot="2">501 gegen den Computer</button></p>`;
}

/* ---------- Spiel vorbereiten ---------- */
function openSetup(mode, start, bot) {
  const m = MODES[mode], cfg = { ...defaults(mode), ...data.last.cfg[mode] };
  if (start) cfg.start = +start;
  let players = data.last.players.filter(id => isBot(id) ? m.bot : alive().some(p => p.id === id));
  if (!players.length && alive()[0]) players = [alive()[0].id];
  if (m.group === 'train') players = players.slice(0, 1);
  if (bot) players = [...players.filter(id => !isBot(id)).slice(0, 1), 'bot:' + bot];
  ui.setup = { mode, cfg, players: players.slice(0, m.max) };
  render();
}
function setupPage() {
  const { mode, cfg, players } = ui.setup, m = MODES[mode], bot = players.find(isBot), min = m.min ?? 1;
  const ok = players.length >= min && players.some(p => !isBot(p));
  return `<header class="head"><button class="back" data-act="back">‹ Zurück</button><h1>${esc(title(mode, cfg))}</h1><p>${m.hint}</p></header>
  <div class="setup"><section><h2>Wer wirft?</h2>
    <div class="pick">${alive().map(p => { const i = players.indexOf(p.id); return `<button data-act="pick" data-v="${p.id}" aria-pressed="${i >= 0}" style="--c:${p.color}"><i>${i >= 0 ? i + 1 : ''}</i>${esc(p.name)}</button>`; }).join('')}
    <button class="add" data-act="editPlayer" data-pick="1">+ Neuer Spieler</button></div>
    ${m.bot ? `<h2>Computergegner</h2>${seg('bot', [['', 'Keiner'], ...LEVELS.map((l, i) => ['bot:' + i, l.name])], bot ?? '', 'Computergegner')}${bot ? `<p class="note">Wirft im Schnitt etwa ${LEVEL_AVG[+bot.slice(4)]} Punkte pro Aufnahme.</p>` : ''}` : ''}
    ${players.length > 1 ? `<p class="order"><span>${players.map(p => esc(who(p).name)).join(' → ')}</span><button class="link" data-act="shuffle">Reihenfolge auslosen</button></p>` : ''}</section>
  <section class="opts">${m.opts.map(([k, l, vs]) => `<div><h2>${l}</h2>${seg('opt:' + k, vs, cfg[k], l)}${m.notes?.[k] ? `<p class="note">${m.notes[k][cfg[k]]}</p>` : ''}</div>`).join('') || '<p class="note">Hier gibt es nichts einzustellen. Einfach loslegen.</p>'}</section></div>
  <footer class="go"><button class="btn red big" data-act="start" ${ok ? '' : 'disabled'}>${ok ? 'Game on!' : players.some(p => !isBot(p)) ? `Mindestens ${min} Spieler wählen` : 'Spieler wählen'}</button></footer>`;
}
const shuffled = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function newGame(mode, cfg, players) {
  cfg = { ...cfg };
  if (mode === 'killer') cfg.numbers = shuffled(Array.from({ length: 20 }, (_, i) => i + 1)).slice(0, players.length);
  if (mode === 'finishes') {
    const [a, b] = cfg.range.split('-').map(Number), all = [];
    for (let r = a; r <= b; r++) if (checkout(r)) all.push(r);
    cfg.tasks = shuffled(all).slice(0, cfg.count);
  }
  const { numbers, tasks, ...keep } = cfg;
  data.last = { cfg: { ...data.last.cfg, [mode]: keep }, players }; save('last');
  data.current = { id: uid(), at: Date.now(), mode, cfg, players, events: [] }; save('current');
  navigator.storage?.persist?.().catch(() => {});
  enter();
}
function enter() {
  game = data.current; ui.setup = null; ui.pins = []; ui.sum = ''; ui.mult = 1;
  st = play(game.mode, game.cfg, game.players.length, game.events);
  keepAwake(); render(); botNext();
  if (!game.events.length) call([{ clip: 'gameon', de: 'Game on!' }]);
}
function leave() { clearTimeout(botTimer); hush(); game = st = null; wake?.release().catch(() => {}); wake = null; render(); }

let wake = null;
async function keepAwake() { try { if (game && document.visibilityState === 'visible') wake = await navigator.wakeLock?.request('screen'); } catch { /* nicht verfügbar */ } }
document.addEventListener('visibilitychange', keepAwake);

/* ---------- Spielablauf ---------- */
const sumAllowed = () => game.mode === 'x01' && game.cfg.in !== 'double';
const inputMode = () => data.settings.input === 'sum' && !sumAllowed() ? 'pad' : data.settings.input;

function commit(ev, pin) {
  if (!game || st.over) return;
  const before = st.visits.length;
  game.events.push(ev); apply(st, ev);
  thud(ev === 'M');
  if (ev[0] !== '=') ui.pins.push(pin?.id === 'M' ? null : pin);
  ui.mult = 1; ui.sum = '';
  save('current');
  if (st.visits.length > before) { announce(st.visits.at(-1)); ui.pins = []; }
  if (st.over) putGame(game);
  renderGame(); botNext();
}
function undo() {
  if (!game?.events.length) return;
  clearTimeout(botTimer); hush();
  if (st.over) dropGame(game.id);
  do { game.events.pop(); st = play(game.mode, game.cfg, game.players.length, game.events); } while (game.events.length && isBot(game.players[st.cur]));
  ui.pins = []; ui.sum = ''; $('#flash').className = 'flash';
  save('current'); renderGame(); botNext();
}
function botNext() {
  clearTimeout(botTimer);
  if (!game || st.over || dialog.open || !isBot(game.players[st.cur])) return;
  botTimer = setTimeout(() => {
    if (game && !st.over && !dialog.open && isBot(game.players[st.cur])) commit(throwAt(aim(st), LEVELS[+game.players[st.cur].slice(4)].sigma));
  }, st.visit.length ? 750 : 1500);
}
function announce(v) {
  const p = who(game.players[v.p]), m = game.mode;
  let big = '' + v.score, small = p.name; const say = [], numbers = m === 'x01' || m === 'highscore';
  if (v.bust) { big = 'Bust'; if (numbers) say.push({ clip: 'noscore', de: 'Überworfen' }); }
  else if (st.over) { if (m === 'x01') say.push({ clip: 'match', de: `Spiel gewonnen! ${p.name}` }); else if (numbers) say.push({ clip: v.score ? '' + v.score : 'noscore', de: '' + v.score }); }
  else if (v.won) { big = m === 'x01' ? (v.set ? 'Satz' : 'Leg') : 'Finish'; if (m === 'x01') say.push(v.set ? { clip: 'set' + v.setNo, de: `${v.setNo}. Satz, ${p.name}` } : { clip: 'leg' + v.legInSet, de: `${v.legInSet}. Leg, ${p.name}` }); }
  else if (v.halved) big = 'Halbiert';
  else if (numbers) say.push({ clip: v.score ? '' + v.score : 'noscore', de: '' + v.score });
  else if (m === 'cricket') big = v.score ? `${v.score} ${v.score > 1 ? 'Marks' : 'Mark'}` : 'Nichts';
  else if (m === 'clock' || m === 'killer') big = v.score ? `${v.score} Treffer` : 'Nichts';
  else if (m === 'bob27') big = v.score > 0 ? '+' + v.score : ('' + v.score).replace('-', '−');
  else if (m === 'finishes') big = 'Verpasst';
  if (m === 'x01' && !st.over && !v.won) {
    const q = st.p[st.cur], id = game.players[st.cur];
    if (!isBot(id) && q.open && checkout(q.rem, 3, game.cfg.out)) say.push({ clip: 'req' + q.rem, de: `${who(id).name}, ${q.rem} Rest` });
  }
  call(say);
  const f = $('#flash');
  if (st.over || !big) { f.className = 'flash'; return; }
  f.innerHTML = `<b>${esc(big)}</b><span>${esc(small)}</span>`;
  f.style.setProperty('--c', p.color);
  f.className = 'flash'; void f.offsetWidth;
  f.className = 'flash on' + (m === 'x01' && v.score === 180 ? ' max' : '');
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { f.className = 'flash'; }, m === 'x01' && v.score === 180 ? 2300 : 1200);
}

/* ---------- Spielansicht ---------- */
const pips = (n, of) => `<span class="pips">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const goalName = t => t === 'D' ? 'Jedes Doppel' : t === 'T' ? 'Jedes Triple' : t === 25 ? 'Bull' : 'Die ' + t;
/** Große Zahl, Zeile darunter und Ziel je Modus. */
function face(i) {
  const p = st.p[i], c = game.cfg, visits = st.visits.filter(v => v.p === i);
  switch (game.mode) {
    case 'x01': { const a = x01Stats(visits); return { big: p.rem, info: `Ø ${num(a.avg)}`, extra: (c.sets > 1 ? `Sätze ${pips(p.sets, c.sets)} ` : '') + (c.legs > 1 ? `Legs ${pips(p.legs, c.legs)}` : ''), goal: p.open ? '' : 'Doppel zum Start' }; }
    case 'clock': return { big: p.pos >= 21 ? 'Fertig' : p.pos === 20 ? 'Bull' : p.pos + 1, info: `${p.pos} von 21`, goal: { any: 'Ganzes Feld zählt', double: 'Nur Doppel', treble: 'Nur Triple' }[c.ring] };
    case 'shanghai': return { big: p.pts, info: 'Punkte', goal: `Runde ${st.round} von ${c.rounds}: ${goalName(st.round)}` };
    case 'halve': return { big: p.pts, info: 'Punkte', goal: `Ziel ${st.round} von ${HALVE.length}: ${goalName(HALVE[st.round - 1])}` };
    case 'highscore': return { big: p.pts, info: `Runde ${st.round} von ${c.rounds}` };
    case 'killer': return { big: p.num, info: p.out ? 'Ausgeschieden' : p.killer ? 'Killer' : 'Noch kein Killer', extra: `Leben ${pips(p.lives, c.lives)}`, goal: p.killer ? 'Nimm den anderen die Leben' : `${c.ring === 'double' ? 'Triff Doppel ' : 'Triff die '}${p.num}` };
    case 'bob27': return { big: ('' + p.pts).replace('-', '−'), info: `${p.hits} Treffer`, goal: p.pos < 21 ? `Doppel ${p.pos === 20 ? 'Bull' : p.pos + 1}` : '' };
    case 'c121': return { big: p.rem, info: `Ziel ${p.target} · noch ${9 - p.used} Darts`, goal: `Versuch ${Math.min(p.tries + 1, c.rounds)} von ${c.rounds}`, extra: `${p.ok} geschafft` };
    case 'finishes': return { big: i === st.cur ? p.rem : p.ok, info: i === st.cur ? `${p.ok} geschafft` : 'geschafft', goal: `Aufgabe ${st.round} von ${c.tasks.length}` };
    case 'target': return { big: p.pts, info: `${p.darts ? num(p.pts / p.darts * 3, 2) : '0,00'} je Aufnahme`, goal: `${goalName(c.target)} · Aufnahme ${st.round} von ${c.rounds}` };
  }
}
function slots() {
  let route = [];
  if (['x01', 'c121', 'finishes'].includes(game.mode)) { const p = st.p[st.cur]; if (p.open !== false) route = checkout(p.rem, 3 - st.visit.length, game.cfg.out ?? 'double') ?? []; }
  else if (game.mode === 'bob27') route = Array(3).fill(lights(st)[0]);
  return `<div class="slots">${[0, 1, 2].map(k => st.visit[k] ? `<b>${label(st.visit[k])}</b>` : route[k - st.visit.length] ? `<b class="ghost">${label(route[k - st.visit.length])}</b>` : '<b class="empty"></b>').join('')}</div>`;
}
const lastVisit = i => { const v = st.visits.findLast(x => x.p === i); return v ? `<span class="last">${v.bust ? 'Bust' : v.total ? v.score : v.darts.map(label).join(' ')}</span>` : ''; };

function sheets() {
  if (game.mode === 'cricket') {
    const mk = n => `<svg class="mk" viewBox="0 0 24 24">${n > 0 ? '<path d="M5 19 19 5"/>' : ''}${n > 1 ? '<path d="M5 5l14 14"/>' : ''}${n > 2 ? '<circle cx="12" cy="12" r="10"/>' : ''}</svg>`;
    return `<table class="cricket"><thead><tr><th></th>${st.p.map((p, i) => `<th class="${i === st.cur ? 'on' : ''}" style="--c:${who(game.players[i]).color}"><span>${esc(who(game.players[i]).name)}</span><b>${game.cfg.variant === 'plain' ? CRICKET.filter(n => p.marks[n] >= 3).length + '/7' : p.pts}</b></th>`).join('')}</tr></thead>
      <tbody>${CRICKET.map(n => `<tr class="${st.p.every(p => p.marks[n] >= 3) ? 'dead' : ''}"><th>${n === 25 ? 'Bull' : n}</th>${st.p.map((p, i) => `<td class="${i === st.cur ? 'on' : ''}" style="--c:${who(game.players[i]).color}" aria-label="${p.marks[n]} Marks">${mk(p.marks[n])}</td>`).join('')}</tr>`).join('')}</tbody></table>${slots()}`;
  }
  return st.p.map((p, i) => {
    const w = who(game.players[i]), f = face(i), on = i === st.cur;
    return `<article class="sheet ${on ? 'on' : ''} ${on && !st.visit.length ? 'new' : ''} ${p.out ? 'out' : ''}" style="--c:${w.color}"><div class="who"><h2>${esc(w.name)}</h2>${w.sub ? `<small>${w.sub}</small>` : ''}<span class="extra">${f.extra ?? ''}</span></div>
      <div class="big">${f.big}</div><div class="info">${f.info ?? ''}${on ? '' : lastVisit(i)}</div>${on ? `${f.goal ? `<p class="goal">${f.goal}</p>` : ''}${slots()}` : ''}</article>`;
  }).join('');
}

function padHtml() {
  const lit = new Set(lights(st)), pre = ['S', 'D', 'T'][ui.mult - 1], key = n => pre + n;
  return `<div class="pad"><div class="mult">${['Single', 'Doppel', 'Triple'].map((t, i) => `<button data-act="mult" data-v="${i + 1}" aria-pressed="${ui.mult === i + 1}">${t}</button>`).join('')}</div>
    <div class="keys m${ui.mult}">${Array.from({ length: 20 }, (_, i) => i + 1).map(n => `<button data-act="dart" data-v="${key(n)}" class="${lit.size < 62 && lit.has(key(n)) ? 'lit' : ''}">${n}</button>`).join('')}
    <button data-act="dart" data-v="S25" class="wide">25</button><button data-act="dart" data-v="D25" class="wide ${lit.has('D25') && lit.size < 62 ? 'lit' : ''}">Bull</button></div></div>`;
}
function sumHtml() {
  return `<div class="pad sum"><output class="${ui.sum ? '' : 'nil'}">${ui.sum || 'Summe der Aufnahme'}</output><div class="quick">${[26, 41, 45, 60, 81, 85, 95, 100, 121, 140].map(n => `<button data-act="sum" data-v="${n}">${n}</button>`).join('')}</div>
    <div class="keys digits">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="digit" data-v="${n}">${n}</button>`).join('')}<button data-act="digit" data-v="del" aria-label="Löschen">←</button><button data-act="digit" data-v="0">0</button><button data-act="sum" class="ok">OK</button></div></div>`;
}
function renderGame() {
  const im = inputMode(), bot = isBot(game.players[st.cur]) && !st.over;
  if (!$('.game', app)) {
    app.className = '';
    app.innerHTML = `<div class="game"><header><button class="ib" data-act="exit" aria-label="Spiel verlassen">${icon('close')}</button><div class="ttl"></div><button class="btn undo" data-act="undo">${icon('undo')}Zurücknehmen</button></header>
      <section class="sheets"></section><section class="input"><div class="well"><div class="boardbox">${boardSvg()}</div><div class="padbox"></div></div><div class="tools"></div></section><div class="result"></div></div>`;
    bindBoard($('.boardbox .board', app), $('#bubble'), (id, h) => { if (!isBot(game.players[st.cur])) commit(id, h); });
  }
  const g = $('.game', app), board = $('.board', g), lit = lights(st);
  g.style.setProperty('--turn', who(game.players[st.cur]).color);
  g.classList.toggle('bot', bot);
  $('.ttl', g).innerHTML = `<b>${esc(title(game.mode, game.cfg))}</b><span>${esc(subtitle(game.mode, game.cfg))}</span>`;
  $('.undo', g).disabled = !game.events.length;
  $('.sheets', g).className = `sheets n${st.n} ${game.mode === 'cricket' ? 'is-cricket' : ''}`;
  $('.sheets', g).innerHTML = sheets();
  $('.input', g).dataset.mode = im;
  mark(board, 'lit', lit); board.classList.toggle('dim', lit.length > 0); pins(board, ui.pins);
  $('.padbox', g).innerHTML = im === 'pad' ? padHtml() : im === 'sum' ? sumHtml() : '';
  $('.tools', g).innerHTML = seg('input', [['board', 'Board'], ['pad', 'Tasten'], ...(sumAllowed() ? [['sum', 'Summe']] : [])], im, 'Eingabeart') +
    (im === 'sum' ? '<button class="btn" data-act="bust">Überworfen</button>' : `<button class="btn" data-act="miss">Daneben</button><button class="btn" data-act="rest">${st.visit.length ? 'Rest daneben' : 'Alle daneben'}</button>`);
  $('.result', g).innerHTML = st.over ? resultHtml() : '';
}
function resultHtml() {
  const win = st.winners.map(i => who(game.players[i])), solo = st.n === 1, m = game.mode;
  const rows = [];
  if (m === 'x01') {
    const s = st.p.map((_, i) => x01Stats(st.visits.filter(v => v.p === i)));
    const add = (l, f) => rows.push([l, ...s.map(f)]);
    if (game.cfg.sets > 1) rows.push(['Sätze', ...st.p.map(p => p.sets)]);
    add('Legs', x => x.legs); add('Average', x => num(x.avg)); add('First 9', x => num(x.first9));
    add('Doppelquote', x => x.quote === null ? '–' : num(x.quote, 0) + ' %'); add('Höchstes Finish', x => x.high || '–'); add('Bestes Leg', x => x.best ? x.best + ' Darts' : '–'); add('100+ / 140+ / 180', x => `${x.t100} / ${x.t140} / ${x.t180}`);
  } else if (m === 'cricket') { if (game.cfg.variant !== 'plain') rows.push(['Punkte', ...st.p.map(p => p.pts)]); rows.push(['Marks je Runde', ...st.p.map((_, i) => num(resultOf(game, i), 2))]); }
  else if (m === 'clock') rows.push(['Felder', ...st.p.map(p => p.pos + ' / 21')], ['Darts', ...st.p.map(p => p.darts)]);
  else if (m === 'killer') rows.push(['Leben', ...st.p.map(p => p.lives)]);
  else if (m === 'bob27') rows.push(['Punkte', ...st.p.map(p => Math.max(0, p.pts))], ['Treffer', ...st.p.map(p => p.hits)], ['Gekommen bis', ...st.p.map(p => p.pos >= 21 ? 'Bull' : 'D' + p.pos)]);
  else if (m === 'c121') rows.push(['Höchstes Ziel', ...st.p.map(p => p.high || '–')], ['Geschafft', ...st.p.map(p => `${p.ok} / ${p.tries}`)]);
  else if (m === 'finishes') rows.push(['Geschafft', ...st.p.map(p => `${p.ok} / ${game.cfg.tasks.length}`)]);
  else if (m === 'target') rows.push(['Punkte', ...st.p.map(p => p.pts)], ['Je Aufnahme', ...st.p.map((_, i) => num(resultOf(game, i), 2))], ['Trefferquote', ...st.p.map(p => num(p.hits / p.darts * 100, 0) + ' %')]);
  else rows.push(['Punkte', ...st.p.map(p => p.pts)]);
  let head = win.length > 1 ? 'Unentschieden' : win[0].name, sub = win.length > 1 ? win.map(w => w.name).join(' und ') : 'gewinnt';
  if (solo) {
    sub = 'Geschafft';
    if (MODES[m].group === 'train') {
      const old = data.games.filter(g => g.id !== game.id && g.mode === m && g.players.includes(game.players[0])).map(g => resultOf(g, g.players.indexOf(game.players[0])));
      const now = resultOf(game, 0), best = old.length ? Math.max(...old) : null;
      sub = best === null ? 'Erster Eintrag. Das ist ab jetzt zu schlagen.' : now > best ? `Neuer Bestwert! Bisher ${fmtResult(m, best)}` : `Dein Bestwert: ${fmtResult(m, best)}`;
    }
  }
  return `<div class="win" style="--c:${win.length > 1 ? '#f3e7cb' : win[0].color}"><p class="sub">${esc(title(m, game.cfg))}</p><h1>${esc(head)}</h1><p class="sub">${esc(sub)}</p>
    <table>${st.n > 1 ? `<thead><tr><td></td>${game.players.map(p => `<th>${esc(who(p).name)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map(([l, ...c]) => `<tr><th>${l}</th>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="acts"><button class="btn ink big" data-act="again">${solo ? 'Nochmal' : 'Revanche'}</button><button class="btn line big" data-act="done">Fertig</button><button class="btn line big" data-act="undo">Letzten Wurf ändern</button></div></div>`;
}

/* ---------- Spieler ---------- */
function playersPage() {
  return `<header class="head"><h1>Spieler</h1><button class="btn red" data-act="editPlayer">Neuer Spieler</button></header>
  ${alive().length ? `<ul class="people">${alive().map(p => { const s = playerStats(data.games, p.id); return `<li style="--c:${p.color}"><button class="main" data-act="showStats" data-v="${p.id}"><b>${esc(p.name)}</b><span>${s.played ? `${s.won} von ${s.played} Spielen gewonnen` : 'Noch keine Spiele gegen andere'}</span><em>${s.x.darts ? num(s.x.avg) : '–'}<small>Average</small></em></button><button class="edit" data-act="editPlayer" data-v="${p.id}">Bearbeiten</button></li>`; }).join('')}</ul>`
    : '<div class="empty-state"><b>Noch niemand am Board</b><p>Lege dich und deine Mitspieler an. Jede Person bekommt eine Farbe, an der ihr auch von der Wurflinie aus seht, wer dran ist.</p></div>'}`;
}
function playerDialog(id, pick) {
  const used = new Set(alive().map(p => p.color)), p = data.players.find(x => x.id === id) ?? { name: '', color: COLORS.find(c => !used.has(c)) ?? COLORS[alive().length % 8] };
  ask(`<form method="dialog" data-form="player" data-id="${id ?? ''}" data-pick="${pick ?? ''}"><h2>${id ? 'Spieler bearbeiten' : 'Neuer Spieler'}</h2>
    <label class="fld">Name<input name="name" maxlength="16" required autocomplete="off" autocapitalize="words" value="${esc(p.name)}"></label>
    <fieldset class="sw"><legend>Farbe</legend>${COLORS.map((c, i) => `<label style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === p.color ? 'checked' : ''} aria-label="Farbe ${i + 1}"><i></i></label>`).join('')}</fieldset>
    <div class="acts">${id ? `<button type="button" class="btn quiet" data-act="delPlayer" data-v="${id}">Löschen</button>` : ''}<button type="button" class="btn" data-act="shut">Abbrechen</button><button class="btn red">Speichern</button></div></form>`);
  if (!id) $('input', dialog).focus();
}
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.dataset.form !== 'player') return;
  const name = f.elements.name.value.trim(), color = f.elements.color.value;
  if (!name) { e.preventDefault(); return; }
  if (f.dataset.id) Object.assign(data.players.find(p => p.id === f.dataset.id), { name, color });
  else {
    const p = { id: uid(), name, color }; data.players.push(p);
    if (f.dataset.pick && ui.setup) { if (ui.setup.players.length < MODES[ui.setup.mode].max) ui.setup.players.push(p.id); }
  }
  save('players'); render();
});

/* ---------- Statistik ---------- */
const DAYS = [[0, 'Alles'], [30, '30 Tage'], [7, '7 Tage']];
let view = null;
function statsPage() {
  const ps = alive();
  if (!ps.length) return '<header class="head"><h1>Statistik</h1></header><div class="empty-state"><b>Noch nichts zu sehen</b><p>Lege Spieler an und spiele eine Runde. Hier erscheinen Average, Doppelquote und deine Trefferkarte.</p></div>';
  if (!ps.some(p => p.id === ui.stat.player)) ui.stat.player = ps.find(p => data.last.players.includes(p.id))?.id ?? ps[0].id;
  const pid = ui.stat.player, since = ui.stat.days ? Date.now() - ui.stat.days * 864e5 : 0;
  const games = data.games.filter(g => g.at >= since && g.players.includes(pid)), s = playerStats(games, pid), x = s.x;
  view = s;
  const tile = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
  const dbl = Object.entries(s.doubles).map(([n, d]) => ({ n: +n, ...d, q: d.hits / d.tries * 100 })).sort((a, b) => b.tries - a.tries).slice(0, 8);
  return `<header class="head"><h1>Statistik</h1></header><div class="filter"><div class="pick">${ps.map(p => `<button data-act="statPlayer" data-v="${p.id}" aria-pressed="${p.id === pid}" style="--c:${p.color}">${esc(p.name)}</button>`).join('')}</div>${seg('statDays', DAYS, ui.stat.days, 'Zeitraum')}</div>
  ${!games.length ? '<div class="empty-state"><b>Keine Spiele in diesem Zeitraum</b><p>Wähle einen längeren Zeitraum oder wirf ein paar Darts.</p></div>' : `
  <div class="stats"><section class="avg"><h2>Average, X01</h2><div class="heroavg">${x.darts ? num(x.avg) : '–'}</div>
    ${s.trend.length > 1 ? `<figure class="trend">${trendSvg(s.trend)}<figcaption id="trendtip">Average je Spiel. Tippe auf die Kurve für Details.</figcaption></figure>` : '<p class="note">Ab zwei X01-Spielen siehst du hier deinen Verlauf.</p>'}</section>
  <section class="heat"><h2>Trefferkarte</h2>${boardSvg('heatmap')}<p id="heattip" class="note">Je heller, desto öfter getroffen. Tippe auf ein Feld.</p></section>
  <section class="tiles"><dl>${tile('Spiele gewonnen', s.played ? `${s.won} / ${s.played}` : '–')}${tile('Legs gewonnen', s.legsPlayed ? `${x.legs} / ${s.legsPlayed}` : '–')}${tile('First 9', x.darts ? num(x.first9) : '–')}${tile('Doppelquote', x.quote === null ? '–' : num(x.quote, 0) + ' %')}${tile('Höchstes Finish', x.high || '–')}${tile('Bestes Leg', x.best ? x.best + ' Darts' : '–')}${tile('100+', x.t100)}${tile('140+', x.t140)}${tile('180', x.t180)}${tile('Höchste Aufnahme', x.bestVisit || '–')}${tile('Cricket, Marks je Runde', s.mpr === null ? '–' : num(s.mpr, 2))}${tile('Darts geworfen', s.darts.toLocaleString('de-DE'))}</dl></section>
  <section class="dbls"><h2>Deine Doppel</h2>${dbl.length ? `<table>${dbl.map(d => `<tr><th>${d.n === 25 ? 'Bull' : 'D' + d.n}</th><td class="bar"><i style="width:${d.q}%"></i></td><td>${num(d.q, 0)} %</td><td class="mut">${d.hits} von ${d.tries}</td></tr>`).join('')}</table>` : '<p class="note">Kommt, sobald du auf Doppel wirfst.</p>'}</section>
  <section class="trn"><h2>Training</h2>${Object.keys(s.train).length ? `<table><thead><tr><td></td><th>Bestwert</th><th>Zuletzt</th><th>Runden</th></tr></thead>${Object.entries(s.train).map(([k, v]) => `<tr><th>${MODES[k].name}<small>${UNIT[k]}</small></th><td>${fmtResult(k, Math.max(...v.map(t => t.value)))}</td><td>${fmtResult(k, v.at(-1).value)}</td><td>${v.length}</td></tr>`).join('')}</table>` : '<p class="note">Noch kein Training in diesem Zeitraum.</p>'}</section>
  <section class="hist"><h2>Letzte Spiele</h2><ul>${games.slice(-30).reverse().map(g => histRow(g, pid)).join('')}</ul></section></div>`}`;
}
function histRow(g, pid) {
  const s = replay(g), i = g.players.indexOf(pid), solo = g.players.length === 1;
  const res = solo ? 'Solo' : s.winners.length > 1 && s.winners.includes(i) ? 'Remis' : s.winners.includes(i) ? 'Sieg' : 'Niederlage';
  const others = g.players.filter(p => p !== pid).map(p => esc(who(p).name)).join(', ');
  const val = g.mode === 'x01' ? 'Ø ' + num(x01Stats(s.visits.filter(v => v.p === i)).avg) : MODES[g.mode].group === 'train' ? fmtResult(g.mode, resultOf(g, i)) : '';
  return `<li><time>${new Date(g.at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}</time><b>${esc(title(g.mode, g.cfg))}</b><span>${others ? 'gegen ' + others : ''}</span><span>${val}</span><em class="${res === 'Sieg' ? 'w' : ''}">${res}</em><button class="link" data-act="delGame" data-v="${esc(g.id)}">Löschen</button></li>`;
}
const TW = 600, TH = 170, TP = 34;
function trendGeo(t) {
  const vs = t.map(p => p.value), step = Math.max(...vs) - Math.min(...vs) > 40 ? 20 : 10;
  const lo = Math.floor(Math.min(...vs) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...vs) / step) * step);
  return { lo, hi, step, x: i => TP + i / (t.length - 1) * (TW - TP - 12), y: v => TH - 12 - (v - lo) / (hi - lo) * (TH - 24) };
}
function trendSvg(all) {
  const t = all.slice(-40), g = trendGeo(t); let grid = '';
  for (let v = g.lo; v <= g.hi; v += g.step) grid += `<line x1="${TP}" x2="${TW}" y1="${g.y(v)}" y2="${g.y(v)}"/><text x="${TP - 8}" y="${g.y(v)}" dy=".35em">${v}</text>`;
  return `<svg viewBox="0 0 ${TW} ${TH}" role="img" aria-label="Average je Spiel, zuletzt ${num(t.at(-1).value)}"><g class="grid">${grid}</g><path d="M${t.map((p, i) => `${g.x(i).toFixed(1)} ${g.y(p.value).toFixed(1)}`).join('L')}"/><line class="cross" y1="0" y2="${TH}" hidden/><circle class="dot" r="5" cx="${g.x(t.length - 1)}" cy="${g.y(t.at(-1).value)}"/></svg>`;
}
function afterStats() {
  const hm = $('.heatmap');
  if (!hm || !view) return;
  const max = Math.max(1, ...Object.values(view.heat)), total = Object.values(view.heat).reduce((a, b) => a + b, 0);
  hm.querySelectorAll('[data-s]').forEach(el => { const v = view.heat[el.dataset.s] ?? 0; el.style.setProperty('--h', v ? 12 + 88 * Math.sqrt(v / max) + '%' : '0%'); });
  const tip = e => { const id = e.target.dataset?.s; if (!id) return; mark(hm, 'aim', [id]); const v = view.heat[id] ?? 0; $('#heattip').textContent = `${label(id)}: ${v} Treffer${total ? ` (${num(v / total * 100)} %)` : ''}`; };
  hm.addEventListener('pointerdown', tip); hm.addEventListener('pointermove', tip);
  const svg = $('.trend svg');
  if (!svg) return;
  const t = view.trend.slice(-40), g = trendGeo(t);
  const move = e => {
    const b = svg.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * TW;
    const i = Math.max(0, Math.min(t.length - 1, Math.round((px - TP) / (TW - TP - 12) * (t.length - 1)))), c = $('.cross', svg), d = $('.dot', svg);
    c.removeAttribute('hidden'); c.setAttribute('x1', g.x(i)); c.setAttribute('x2', g.x(i)); d.setAttribute('cx', g.x(i)); d.setAttribute('cy', g.y(t[i].value));
    $('#trendtip').textContent = `${new Date(t[i].at).toLocaleDateString('de-DE')}, ${t[i].label}: Average ${num(t[i].value)}`;
  };
  svg.addEventListener('pointerdown', move); svg.addEventListener('pointermove', move);
}

/* ---------- Mehr ---------- */
function morePage() {
  const s = data.settings;
  return `<header class="head"><h1>Mehr</h1></header><div class="more">
  <section><h2>Ansager</h2>${seg('caller', [['en', 'WM-Caller'], ['de', 'Deutsch'], ['off', 'Aus']], s.caller, 'Ansager')}<p class="note">Der WM-Caller ruft auf Englisch wie auf der großen Bühne. Deutsch spricht die Stimme deines iPads.</p>${s.caller === 'off' ? '' : '<div class="acts"><button class="btn" data-act="demo" data-v="180">180 anhören</button><button class="btn" data-act="demo" data-v="match">Matchgewinn anhören</button></div>'}</section>
  <section><h2>Wurfgeräusch</h2>${seg('sound', [['on', 'An'], ['off', 'Aus']], s.sound ? 'on' : 'off', 'Wurfgeräusch')}</section>
  <section><h2>Sicherung</h2><p class="note">Alle Daten liegen nur auf diesem Gerät. Sichere sie ab und zu in „Dateien“, vor allem bevor du die App löschst oder das iPad wechselst.</p><div class="acts"><button class="btn cream" data-act="backup">Sicherung erstellen</button><label class="btn">Sicherung einlesen<input type="file" accept=".json,application/json" id="restore" hidden></label></div></section>
  <section><h2>Installation</h2><p class="note">${STANDALONE ? 'Läuft als installierte App und funktioniert ohne Internet.' : 'Läuft gerade im Browser.'}</p>${STANDALONE ? '' : '<button class="btn" data-act="howto">So installierst du die App</button>'}</section></div>`;
}
async function backup() {
  const name = `oche-sicherung-${new Date().toLocaleDateString('sv-SE')}.json`, file = new File([exportJson()], name, { type: 'application/json' });
  if (IOS && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'restore' || !e.target.files[0]) return;
  try { const r = await importJson(await e.target.files[0].text()); render(); toast(`${r.games} Spiele übernommen${r.skipped ? `, ${r.skipped} unlesbar` : ''}`); }
  catch (err) { toast(err instanceof SyntaxError ? 'Die Datei ist keine gültige Sicherung.' : err.message); }
  e.target.value = '';
});

/* ---------- Aktionen ---------- */
const confirmBox = (h, text, act, v, btn) => ask(`<h2>${h}</h2><p>${text}</p><div class="acts"><button class="btn" data-act="shut">Abbrechen</button><button class="btn red" data-act="${act}" data-v="${esc(v ?? '')}">${btn}</button></div>`);
const human = () => game && !st.over && !isBot(game.players[st.cur]);
function enterSum(t) {
  if (st.visit.length) return toast('Diese Aufnahme ist schon mit einzelnen Darts begonnen.');
  const err = checkTotal(st, t), rem = st.p[st.cur].rem;
  if (err) { ui.sum = ''; renderGame(); return toast(err); }
  if (t !== rem) return commit('=' + t);
  const min = minDarts(rem, game.cfg.out);
  if (min === 3) return commit(`=${t}/3`);
  ask(`<h2>Finish! Mit wie vielen Darts?</h2><div class="acts">${[1, 2, 3].filter(n => n >= min).map(n => `<button class="btn red big" data-act="finishWith" data-v="${n}">${n}</button>`).join('')}</div>`);
}
const actions = {
  tab: v => { ui.tab = v; ui.setup = null; render(); $('main').scrollTop = 0; },
  setup: (v, d) => openSetup(v, d.start, d.bot),
  back: () => { ui.setup = null; render(); },
  pick(v) {
    const s = ui.setup, i = s.players.indexOf(v);
    if (i >= 0) s.players.splice(i, 1);
    else if (s.players.length >= MODES[s.mode].max) return toast(`Hier können höchstens ${MODES[s.mode].max} mitspielen.`);
    else s.players.push(v);
    render();
  },
  bot(v) {
    const s = ui.setup; s.players = s.players.filter(p => !isBot(p));
    if (v) { if (s.players.length >= MODES[s.mode].max) return toast('Es ist kein Platz mehr frei.'); s.players.push(v); }
    render();
  },
  shuffle: () => { ui.setup.players = shuffled(ui.setup.players); render(); },
  start() {
    if (data.current && !play(data.current.mode, data.current.cfg, data.current.players.length, data.current.events).over && data.current.events.length)
      return confirmBox('Laufendes Spiel verwerfen?', 'Es ist noch ein Spiel offen. Wenn du neu startest, geht es verloren.', 'startNow', '', 'Neu starten');
    actions.startNow();
  },
  startNow() { shut(); const s = ui.setup; newGame(s.mode, s.cfg, s.players); },
  resume: () => enter(),
  exit() {
    if (!game.events.length) return actions.discard();
    ask('<h2>Spiel verlassen?</h2><p>Du kannst später genau hier weitermachen.</p><div class="acts"><button class="btn quiet" data-act="discard">Verwerfen</button><button class="btn" data-act="shut">Weiterspielen</button><button class="btn red" data-act="pause">Pausieren</button></div>');
  },
  pause: () => { shut(); leave(); },
  discard: () => { shut(); data.current = null; save('current'); leave(); },
  done: () => { data.current = null; save('current'); leave(); },
  again() { const { mode, cfg, players } = game; newGame(mode, cfg, players.length > 1 ? [...players.slice(1), players[0]] : players); },
  undo,
  dart: v => human() && commit(v),
  miss: () => human() && commit('M'),
  rest() { if (!human()) return; const n = st.visits.length; while (!st.over && st.visits.length === n) commit('M'); },
  bust: () => human() && (st.visit.length ? toast('Diese Aufnahme ist schon mit einzelnen Darts begonnen.') : commit('=' + (st.p[st.cur].rem + 1))),
  mult: v => { ui.mult = ui.mult === +v ? 1 : +v; renderGame(); },
  digit(v) { if (!human()) return; ui.sum = v === 'del' ? ui.sum.slice(0, -1) : (ui.sum + v).replace(/^0(?=\d)/, '').slice(0, 3); renderGame(); },
  sum(v) { if (!human()) return; const t = v ?? ui.sum; if (t === '') return toast('Gib zuerst eine Summe ein.'); enterSum(+t); },
  finishWith: v => { const r = st.p[st.cur].rem; shut(); commit(`=${r}/${v}`); },
  input: v => { data.settings.input = v; save('settings'); ui.sum = ''; renderGame(); },
  editPlayer: (v, d) => playerDialog(v, d.pick),
  delPlayer: v => confirmBox('Spieler löschen?', `${esc(who(v).name)} verschwindet aus der Auswahl. Gespielte Partien bleiben bei den Mitspielern erhalten.`, 'delPlayerNow', v, 'Löschen'),
  delPlayerNow(v) { data.players.find(p => p.id === v).deleted = true; data.last.players = data.last.players.filter(p => p !== v); save('players'); save('last'); shut(); render(); },
  showStats: v => { ui.stat.player = v; ui.tab = 'stats'; render(); },
  statPlayer: v => { ui.stat.player = v; render(); },
  statDays: v => { ui.stat.days = +v; render(); },
  delGame: v => confirmBox('Spiel löschen?', 'Es verschwindet aus den Statistiken aller Beteiligten.', 'delGameNow', v, 'Löschen'),
  delGameNow(v) { dropGame(v); if (data.current?.id === v) { data.current = null; save('current'); } shut(); render(); },
  caller: v => { data.settings.caller = v; save('settings'); render(); hush(); actions.demo('180'); },
  demo: v => call([{ clip: v, de: v === '180' ? 'Hundertachtzig!' : 'Spiel gewonnen!' }]),
  sound: v => { data.settings.sound = v === 'on'; save('settings'); render(); thud(); },
  backup,
  howto: () => ask('<h2>App installieren</h2><ol><li>Öffne diese Seite in <b>Safari</b> auf dem iPad.</li><li>Tippe auf <b>Teilen</b>, das Quadrat mit Pfeil nach oben.</li><li>Wähle <b>Zum Home-Bildschirm</b> und lass „Als Web-App öffnen“ eingeschaltet.</li><li>Starte Oche über das neue Symbol. Ab dann geht es auch ohne Internet.</li></ol><div class="acts"><button class="btn red" data-act="shut">Alles klar</button></div>'),
  update: () => { navigator.serviceWorker.getRegistration().then(r => r?.waiting?.postMessage('update')); },
  shut,
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const [a, key] = b.dataset.act.split(':');
  if (a === 'opt') {
    const o = MODES[ui.setup.mode].opts.find(x => x[0] === key);
    ui.setup.cfg[key] = o[2].find(([v]) => '' + v === b.dataset.v)[0];
    return render();
  }
  actions[a]?.(b.dataset.v, b.dataset);
});
document.addEventListener('pointerdown', unlock);
document.addEventListener('click', unlock);
document.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });

/* ---------- Start ---------- */
setErrorHandler(() => toast('Speichern hat nicht geklappt. Prüfe den freien Speicher.'));
try { await open(); } catch (e) { console.error(e); toast('Der Speicher ist nicht verfügbar. Ergebnisse gehen beim Schließen verloren.'); }
render();
if ('serviceWorker' in navigator && window.isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = () => reg.waiting && navigator.serviceWorker.controller && toast('Eine neue Version ist da.', ['update', 'Jetzt laden']);
    offer();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => w.state === 'installed' && offer()); });
  }).catch(console.error);
}

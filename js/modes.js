// Beschreibung der Modi für die Oberfläche. opts: [Schlüssel, Beschriftung, [[Wert, Text], …], Standard]
const NUMBERS = [[20, '20'], [19, '19'], [18, '18'], [17, '17'], [16, '16'], [15, '15'], [25, 'Bull']];
export const MODES = {
  x01: { name: 'X01', group: 'play', max: 8, bot: true, hint: 'Der Klassiker: von der Startzahl exakt auf null.', opts: [
    ['start', 'Startpunkte', [[101, '101'], [170, '170'], [301, '301'], [501, '501'], [701, '701'], [1001, '1001']], 501],
    ['legs', 'Legs zum Sieg', [1, 2, 3, 4, 5, 7].map(n => [n, '' + n]), 2],
    ['sets', 'Sätze zum Sieg', [1, 2, 3, 5].map(n => [n, '' + n]), 1],
    ['out', 'Beenden mit', [['double', 'Doppel'], ['master', 'Doppel/Triple'], ['single', 'beliebig']], 'double'],
    ['in', 'Beginnen mit', [['straight', 'beliebig'], ['double', 'Doppel']], 'straight']] },
  cricket: { name: 'Cricket', group: 'play', max: 4, hint: '15 bis 20 und Bull je dreimal treffen, dann punkten.', opts: [
    ['variant', 'Variante', [['std', 'Standard'], ['cut', 'Cut-Throat'], ['plain', 'Ohne Punkte']], 'std']],
    notes: { variant: { std: 'Punkte sammelst du auf Zahlen, die du zu hast und andere noch nicht.', cut: 'Punkte gehen an die Gegner. Wer am wenigsten hat, gewinnt.', plain: 'Wer zuerst alles geschlossen hat, gewinnt.' } } },
  clock: { name: 'Rund um die Uhr', group: 'play', max: 8, hint: 'Der Reihe nach 1 bis 20, zum Schluss Bull.', opts: [
    ['ring', 'Was zählt', [['any', 'Ganzes Feld'], ['double', 'Nur Doppel'], ['treble', 'Nur Triple']], 'any']] },
  shanghai: { name: 'Shanghai', group: 'play', max: 8, hint: 'Jede Runde eine Zahl. Single, Doppel und Triple in einer Aufnahme gewinnt sofort.', opts: [
    ['rounds', 'Runden', [[7, '1–7'], [10, '1–10'], [20, '1–20']], 7]] },
  killer: { name: 'Killer', group: 'play', min: 2, max: 8, hint: 'Triff dein Feld, werde Killer und nimm den anderen die Leben.', opts: [
    ['ring', 'Was zählt', [['double', 'Nur Doppel'], ['any', 'Ganzes Feld']], 'double'],
    ['lives', 'Leben', [[3, '3'], [5, '5']], 3],
    ['own', 'Eigenes Feld als Killer', [[true, 'kostet ein Leben'], [false, 'zählt nicht']], true]] },
  halve: { name: 'Halve It', group: 'play', max: 8, hint: 'Neun Ziele. Wer keins trifft, verliert die halben Punkte.', opts: [] },
  highscore: { name: 'Highscore', group: 'play', max: 8, hint: 'Einfach Punkte machen. Die höchste Summe gewinnt.', opts: [
    ['rounds', 'Runden', [[5, '5'], [8, '8'], [10, '10'], [20, '20']], 8]] },
  bob27: { name: 'Bob’s 27', group: 'train', max: 4, hint: 'Alle Doppel der Reihe nach. Treffer bringen Punkte, drei Fehlwürfe kosten welche.', skill: 'Doppel', opts: [] },
  finishes: { name: 'Finish-Trainer', group: 'train', max: 4, hint: 'Zufällige Reste, je drei Darts. Das Board zeigt dir den Weg.', skill: 'Finishen', opts: [
    ['range', 'Bereich', [['2-60', '2–60'], ['61-100', '61–100'], ['101-170', '101–170']], '2-60'],
    ['count', 'Aufgaben', [[5, '5'], [10, '10'], [20, '20']], 10]] },
  c121: { name: '121', group: 'train', max: 4, hint: 'Neun Darts für 121. Geschafft: eins höher. Verpasst: eins runter.', skill: 'Finishen unter Druck', opts: [
    ['rounds', 'Versuche', [[5, '5'], [10, '10'], [20, '20']], 10]] },
  target: { name: 'Zielfeld', group: 'train', max: 4, hint: 'Immer auf dieselbe Zahl. Single 1, Doppel 2, Triple 3 Punkte.', skill: 'Scoring', opts: [
    ['target', 'Feld', NUMBERS, 20],
    ['rounds', 'Aufnahmen', [[5, '5'], [10, '10'], [20, '20'], [33, '33']], 10]] },
};
export const defaults = mode => Object.fromEntries(MODES[mode].opts.map(([k, , , d]) => [k, d]));
export const title = (mode, cfg) => mode === 'x01' ? '' + cfg.start : MODES[mode].name;
export function subtitle(mode, cfg) {
  if (mode === 'x01') return `${{ double: 'Double Out', master: 'Master Out', single: 'Single Out' }[cfg.out]}${cfg.in === 'double' ? ', Double In' : ''} · ${cfg.sets > 1 ? cfg.sets + ' Sätze à ' : ''}${cfg.legs} ${cfg.legs > 1 ? 'Legs' : 'Leg'} zum Sieg`;
  if (mode === 'killer') return `${cfg.ring === 'double' ? 'Nur Doppel' : 'Ganzes Feld'} · ${cfg.lives} Leben`;
  return MODES[mode].opts.map(([k, l, vs]) => { const t = vs.find(v => v[0] === cfg[k])?.[1]; return /^\d/.test(t ?? '') ? `${l} ${t}` : t; }).filter(Boolean).join(' · ');
}

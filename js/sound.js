// Wurfgeräusch (synthetisch) und Ansager. Der WM-Caller nutzt vorproduzierte Clips aus voice/caller.bin,
// weil die eingebaute iPad-Stimme nicht rufen kann. Deutsch läuft über die Gerätestimme.
import { data } from './store.js';
let ctx, bank, loading, playing = [], ticket = 0;
const decoded = new Map();

export function unlock() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // auch bei Stummschaltung hörbar
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume();
    if (data.settings.caller === 'en') loadBank().catch(() => {});
  } catch { /* ohne Ton weiter */ }
}
function loadBank() {
  return loading ??= Promise.all([fetch('voice/caller.json').then(r => r.json()), fetch('voice/caller.bin').then(r => r.arrayBuffer())])
    .then(([index, bin]) => { bank = { index, bin }; }).catch(e => { loading = null; throw e; });
}
async function clip(name) {
  if (!decoded.has(name)) {
    const [at, len] = bank.index[name];
    if (decoded.size > 40) decoded.delete(decoded.keys().next().value);
    decoded.set(name, await ctx.decodeAudioData(bank.bin.slice(at, at + len)));
  }
  return decoded.get(name);
}
export function thud(miss) {
  if (!data.settings.sound || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime, len = miss ? 0.05 : 0.09;
  const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length) ** 3;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = miss ? 2600 : 700; g.gain.value = miss ? 0.25 : 1.1;
  src.connect(f).connect(g).connect(ctx.destination); src.start(t);
}

/** Ansagen einer Aufnahme: [{ clip: '140', de: '140' }, …], werden nacheinander gesprochen. */
export async function call(list) {
  hush();
  const mine = ticket, mode = data.settings.caller;
  if (!list.length || mode === 'off') return;
  if (mode === 'de') {
    if (!window.speechSynthesis) return;
    for (const { de } of list) if (de) { const u = new SpeechSynthesisUtterance(de); u.lang = 'de-DE'; speechSynthesis.speak(u); }
    return;
  }
  if (!ctx) return;
  try {
    await loadBank();
    const bufs = [];
    for (const { clip: name } of list) {
      const id = bank.index[name] ? name : name?.replace(/\d+$/, ''); // z. B. leg14 → leg
      if (id && bank.index[id]) bufs.push(await clip(id));
    }
    if (mine !== ticket || ctx.state !== 'running') return;
    let t = ctx.currentTime + 0.12;
    for (const b of bufs) { const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(t); t += b.duration + 0.12; playing.push(s); }
  } catch (e) { console.warn('Ansage nicht möglich', e); }
}
export function hush() {
  ticket++;
  playing.forEach(s => { try { s.stop(); } catch { /* schon zu Ende */ } });
  playing = [];
  window.speechSynthesis?.cancel();
}

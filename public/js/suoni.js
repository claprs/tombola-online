// Suoni creati al momento: legno, paniere, monete, campanelle. Nessun file audio.
let ctx, uscita, riverbero, attivi = true, bianco;
export function impostaSuoni(v) { attivi = v; }
export function sblocca() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ctx = new A();
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.connect(ctx.destination);
    uscita = ctx.createGain(); uscita.gain.value = .9; uscita.connect(c);
    bianco = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = bianco.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = ctx.sampleRate * .55 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); // stanza piccola
    for (let k = 0; k < 2; k++) { const e = b.getChannelData(k); for (let i = 0; i < n; i++) e[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 7) * .5; }
    const conv = ctx.createConvolver(); conv.buffer = b; riverbero = ctx.createGain(); riverbero.gain.value = .22; riverbero.connect(conv); conv.connect(uscita);
  }
  if (ctx.state !== 'running') ctx.resume();
}
const pronto = () => attivi && ctx && ctx.state === 'running';
function nodo(g, t, dur) { const v = ctx.createGain(); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur); v.connect(uscita); v.connect(riverbero); return v; }
function tono(f, g, t, dur) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(nodo(g, t, dur)); o.start(t); o.stop(t + dur); }
function soffio(f, q, g, t, dur, tipo = 'bandpass') { const s = ctx.createBufferSource(); s.buffer = bianco; const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(nodo(g, t, dur)); s.start(t, Math.random() * .8, dur); }

function tocco(t, forza = 1, grave = 1) { // due legnetti che si urtano
  const f = (780 + Math.random() * 520) * grave;
  tono(f, .13 * forza, t, .05); tono(f * 2.63, .07 * forza, t, .032); tono(f * 4.4, .03 * forza, t, .018);
  soffio(f * 2.1, 1.2, .22 * forza, t, .018);
}
export function legno(forza = 1) { if (!pronto()) return; const t = ctx.currentTime; tocco(t, 1.7 * forza, .55); soffio(260, .8, .4 * forza, t, .05, 'lowpass'); tocco(t + .07, .5 * forza, .6); }
export function rotola() { if (!pronto()) return; let t = ctx.currentTime, d = .035; for (let i = 0; i < 9; i++) { tocco(t, .55 - i * .045, .7); t += d; d *= 1.12; } }
export function paniere(ms = 750) {
  if (!pronto()) return;
  const t = ctx.currentTime, s = ms / 1000;
  for (let i = 0; i < 46; i++) { const u = Math.random() * s; tocco(t + u, (.25 + Math.random() * .55) * (.55 + .45 * Math.abs(Math.sin(u * 13)))); }
  for (let i = 0; i < 5; i++) soffio(2600, .6, .07, t + i * s / 5, .13); // vimini che scricchiola
}
export function moneta(ritardo = 0, forza = 1) {
  if (!pronto()) return;
  let t = ctx.currentTime + ritardo; const f = 3300 + Math.random() * 1500;
  for (const [salto, g] of [[0, 1], [.085, .55], [.14, .3], [.175, .16]]) {
    [1, 1.52, 2.16, 2.91].forEach((k, i) => tono(f * k * (1 + Math.random() * .004), .055 * g * forza / (1 + i * .55), t + salto, .34 / (1 + i * .5)));
    soffio(6500, 1.5, .1 * g * forza, t + salto, .012);
  }
}
export function monete(n = 10, durata = 1.2) { for (let i = 0; i < n; i++) moneta(Math.random() * durata, .75); }
export function fagiolino() { if (!pronto()) return; soffio(900, 2, .22, ctx.currentTime, .025); }
export function festa(grande) {
  if (!pronto()) return;
  const t = ctx.currentTime, note = grande ? [523, 659, 784, 1047, 1319, 1568] : [659, 784, 1047];
  note.forEach((f, i) => { for (const [k, g] of [[1, .1], [2.76, .035], [5.4, .014]]) tono(f * 2 * k, g, t + i * .11, 1.5 / Math.sqrt(k)); });
}

// ---------- voce italiana ----------
let voceAttiva = true, sbloccata = false;
export function impostaVoce(v) { voceAttiva = v; if (!v && window.speechSynthesis) speechSynthesis.cancel(); }
const italiane = () => speechSynthesis.getVoices().filter(v => /^it/i.test(v.lang));
export function voceMancante() { return !window.speechSynthesis || (speechSynthesis.getVoices().length > 0 && !italiane().length); }
export function sbloccaVoce() { if (sbloccata || !window.speechSynthesis) return; sbloccata = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
export function parla(testo) {
  if (!voceAttiva || voceMancante()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(testo), v = italiane();
  u.lang = 'it-IT'; u.rate = 1; u.voice = v.find(x => /natural|google|premium|enhanced/i.test(x.name)) || v[0] || null;
  speechSynthesis.speak(u);
}
if (window.speechSynthesis) speechSynthesis.getVoices();

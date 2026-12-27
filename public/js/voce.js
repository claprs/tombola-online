// Chat a voce tra i giocatori. L'audio va dritto da un telefono all'altro (WebRTC);
// se la rete non lo permette passa dal server. Niente viene registrato.
import { contesto } from './suoni.js';

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const FREQ = 16000, PASSO = 640; // audio di riserva: 16 kHz, pezzetti da 40 ms
let manda, mandaBin, stato = null, mic = null, cattura = null, parlando = false, fineVoce = 0;
const uscite = new Map(), entrate = new Map(), riserva = new Map();

export function prepara(o) { ({ manda, mandaBin } = o); }
export const acceso = () => !!mic;

export async function accendi() {
  mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  avviaCattura(); manda({ t: 'voce', attiva: true }); if (stato) aggiorna(stato);
}
export function spegni(avvisa = true) {
  if (!mic) return;
  mic.getTracks().forEach(t => t.stop()); mic = null; parlando = false;
  if (cattura) { cattura.nodo.disconnect(); cattura.src.disconnect(); cattura = null; }
  uscite.forEach(chiudi); uscite.clear(); if (avvisa) manda({ t: 'voce', attiva: false });
}
export function azzera() { spegni(false); entrate.forEach(chiudi); entrate.clear(); riserva.clear(); stato = null; }
export function ricollega() { if (mic) { uscite.forEach(chiudi); uscite.clear(); manda({ t: 'voce', attiva: true }); } entrate.forEach(chiudi); entrate.clear(); }
function chiudi(c) { clearTimeout(c.timer); try { c.pc.close(); } catch { /* già chiusa */ } if (c.audio) { c.audio.srcObject = null; c.audio.remove(); } }

export function aggiorna(s) { // chi ha il microfono acceso chiama tutti gli altri
  stato = s; const altri = new Map(s.giocatori.filter(g => g.id !== s.io.id && g.connesso && !g.bot).map(g => [g.id, g]));
  for (const [id, c] of uscite) if (!altri.has(id) || altri.get(id).sid !== c.sid) { chiudi(c); uscite.delete(id); }
  for (const [id, c] of entrate) if (!altri.has(id) || !altri.get(id).voce) { chiudi(c); entrate.delete(id); }
  if (mic) for (const g of altri.values()) if (!uscite.has(g.id)) chiama(g);
}
async function chiama(g) {
  const c = { sid: g.sid, k: Math.random().toString(36).slice(2, 9), modo: 'attesa', coda: [] }; uscite.set(g.id, c);
  const inv = d => manda({ t: 'segnale', a: g.id, dati: { r: 'u', k: c.k, ...d } }), ripiega = () => { if (uscite.get(g.id) === c && c.modo !== 'server') { c.modo = 'server'; clearTimeout(c.timer); try { c.pc && c.pc.close(); } catch { /* niente */ } } };
  c.timer = setTimeout(ripiega, 8000);
  try {
    const pc = c.pc = new RTCPeerConnection({ iceServers: ICE }); mic.getAudioTracks().forEach(t => pc.addTrack(t, mic));
    pc.onicecandidate = e => { if (e.candidate) inv({ c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') { clearTimeout(c.timer); c.modo = 'diretto'; } else if (pc.connectionState === 'failed') ripiega(); };
    await pc.setLocalDescription(await pc.createOffer()); inv({ sdp: pc.localDescription.toJSON() });
  } catch { ripiega(); }
}
export async function segnale({ da, dati }) {
  if (!dati || typeof dati !== 'object') return;
  try {
    if (dati.r === 'e') { const c = uscite.get(da); if (!c || c.k !== dati.k) return; if (dati.sdp) { await c.pc.setRemoteDescription(dati.sdp); for (const x of c.coda.splice(0)) await c.pc.addIceCandidate(x); } else if (c.pc.remoteDescription) await c.pc.addIceCandidate(dati.c); else c.coda.push(dati.c); return; }
    let c = entrate.get(da);
    if (dati.sdp) {
      if (c) chiudi(c);
      const pc = new RTCPeerConnection({ iceServers: ICE }); c = { pc, k: dati.k, coda: [], pronto: false }; entrate.set(da, c);
      const inv = d => manda({ t: 'segnale', a: da, dati: { r: 'e', k: dati.k, ...d } });
      pc.onicecandidate = e => { if (e.candidate) inv({ c: e.candidate.toJSON() }); };
      pc.ontrack = e => { const a = c.audio = document.createElement('audio'); a.autoplay = true; a.playsInline = true; a.srcObject = e.streams[0]; document.body.append(a); a.play().catch(() => addEventListener('pointerdown', () => a.play().catch(() => {}), { once: true })); };
      await pc.setRemoteDescription(dati.sdp); c.pronto = true; for (const x of c.coda.splice(0)) await pc.addIceCandidate(x);
      await pc.setLocalDescription(await pc.createAnswer()); inv({ sdp: pc.localDescription.toJSON() });
    } else if (c && c.k === dati.k) { if (c.pronto) await c.pc.addIceCandidate(dati.c); else c.coda.push(dati.c); }
  } catch { /* se non riesce, chi parla passa all'audio di riserva */ }
}

// ---------- microfono: capisce quando si parla e prepara l'audio di riserva ----------
function avviaCattura() {
  const ctx = contesto(); if (!ctx) return;
  const src = ctx.createMediaStreamSource(mic), nodo = ctx.createScriptProcessor(2048, 1, 1), zitto = ctx.createGain(); zitto.gain.value = 0;
  src.connect(nodo); nodo.connect(zitto); zitto.connect(ctx.destination); cattura = { src, nodo };
  const rap = ctx.sampleRate / FREQ; let pos = 0, som = 0, cont = 0, pez = new Uint8Array(PASSO), i = 0;
  nodo.onaudioprocess = e => {
    const d = e.inputBuffer.getChannelData(0); let q = 0; for (let j = 0; j < d.length; j++) q += d[j] * d[j];
    const ora = performance.now(); if (Math.sqrt(q / d.length) > .014) fineVoce = ora + 600;
    const v = ora < fineVoce; if (v !== parlando) { parlando = v; manda({ t: 'parlo', v }); }
    const ids = [...uscite].filter(([, c]) => c.modo === 'server').map(([id]) => id);
    if (!v || !ids.length) { i = 0; return; }
    for (let j = 0; j < d.length; j++) {
      som += d[j]; cont++; pos++;
      if (pos >= rap) { pos -= rap; pez[i++] = mu(som / cont); som = cont = 0; if (i === PASSO) { i = 0; const p = new Uint8Array(1 + ids.length * 2 + PASSO); p[0] = ids.length; ids.forEach((id, h) => { p[1 + h * 2] = id >> 8; p[2 + h * 2] = id & 255; }); p.set(pez, 1 + ids.length * 2); mandaBin(p); } }
    }
  };
}
const mu = x => { const s = x < 0 ? 0 : 128, a = Math.min(1, Math.abs(x)); return s | Math.round(Math.log(1 + 255 * a) / Math.log(256) * 127); };
const TAB = Float32Array.from({ length: 256 }, (_, b) => (b & 128 ? 1 : -1) * (Math.pow(256, (b & 127) / 127) - 1) / 255);
export function audio(buf) { // pezzetto arrivato dal server
  const ctx = contesto(), b = new Uint8Array(buf); if (!ctx || ctx.state !== 'running' || b.length < 3) return;
  const id = b[0] << 8 | b[1], n = b.length - 2, a = ctx.createBuffer(1, n, FREQ), d = a.getChannelData(0); for (let j = 0; j < n; j++) d[j] = TAB[b[j + 2]];
  let t = riserva.get(id) || 0; const o = ctx.currentTime; if (t < o + .02) t = o + .14; if (t > o + 1) return;
  const s = ctx.createBufferSource(); s.buffer = a; s.connect(ctx.destination); s.start(t); riserva.set(id, t + n / FREQ); ricevuti++;
}
let ricevuti = 0;
export const _prova = () => ({ uscite: [...uscite].map(([id, c]) => [id, c.modo]), entrate: [...entrate].map(([id, c]) => [id, c.pc.connectionState, !!c.audio]), parlando, ricevuti });
export function _soloServer() { for (const c of uscite.values()) { c.modo = 'server'; try { c.pc.close(); } catch { /* */ } } }

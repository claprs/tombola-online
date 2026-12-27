'use strict';
// Server della tombola: pagina web + WebSocket. Avvio: npm install && npm start
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Stanza, Errore, TEMPI } = require('./gioco/stanza');
const { Borse } = require('./gioco/borse');

const PORTA = process.env.PORT || 3000;
const VELOCITA = Number(process.env.VELOCITA_PROVA) || 1; // solo per le prove automatiche
const tempi = Object.fromEntries(Object.entries(TEMPI).map(([k, v]) => [k, v / VELOCITA]));

// ---------- file della pagina (letti una volta sola, in memoria) ----------
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};
const file = new Map();
(function carica(dir, base) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { carica(p, base + f.name + '/'); continue; }
    const dati = fs.readFileSync(p);
    const est = path.extname(f.name);
    file.set(base + f.name, {
      dati, tipo: TIPI[est] || 'application/octet-stream',
      gzip: est === '.woff2' ? null : zlib.gzipSync(dati),
      etag: '"' + crypto.createHash('sha1').update(dati).digest('hex').slice(0, 16) + '"',
    });
  }
})(path.join(__dirname, 'public'), '/');

const server = http.createServer((req, res) => {
  const percorso = req.url.split('?')[0];
  if (percorso === '/salute') { res.writeHead(200); return res.end('ok'); }
  const f = file.get(percorso === '/' ? '/index.html' : percorso);
  if (!f) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Pagina non trovata'); }
  const h = { 'Content-Type': f.tipo, ETag: f.etag, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
  if (f.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    return res.end(req.method === 'HEAD' ? undefined : f.gzip);
  }
  res.writeHead(200, h);
  res.end(req.method === 'HEAD' ? undefined : f.dati);
});

// ---------- stanze ----------
if (!process.env.SEGRETO) console.warn('Manca la variabile SEGRETO: i soldi salvati valgono solo finché il server resta acceso.');
const borse = new Borse(process.env.SEGRETO);
const stanze = new Map();
const LETTERE = 'BCDFGHLMNPRSTVZ'; // niente vocali: nessuna parola strana e nessuna lettera confusa

function nuovoCodice() {
  let c;
  do c = Array.from({ length: 4 }, () => LETTERE[crypto.randomInt(LETTERE.length)]).join(''); while (stanze.has(c));
  return c;
}

const manda = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const inviaA = (g, m) => {
  if (!g.ws) return;
  if (m.t === 'stato' && g.borsa.pid) m.tessera = borse.tessera(g.borsa, m.fase === 'attesa' || m.fase === 'partita' ? g.cartelle.length * 20 : 0);
  manda(g.ws, m);
};

function collega(ws, stanza, g) {
  if (g.ws && g.ws !== ws) {
    const vecchio = g.ws;
    vecchio.stanza = vecchio.giocatore = null;
    manda(vecchio, { t: 'sostituito' });
    vecchio.close();
  }
  g.ws = ws;
  ws.stanza = stanza;
  ws.giocatore = g;
  manda(ws, { t: 'benvenuto', codice: stanza.codice, token: g.token, id: g.id });
}

function stacca(ws) {
  const { stanza, giocatore } = ws;
  ws.stanza = ws.giocatore = null;
  if (stanza && giocatore && giocatore.ws === ws) { giocatore.ws = null; return { stanza, giocatore }; }
  return null;
}

const azioni = {
  ping: (ws, m) => manda(ws, { t: 'pong', c: m.c, ora: Date.now() }),
  crea(ws, m) {
    if (ws.stanza) return;
    if (stanze.size >= 500) throw new Errore('Ci sono troppe stanze aperte: riprova tra poco.');
    const s = new Stanza(nuovoCodice(), inviaA, tempi);
    const g = s.entra(m.nome, borse.apri(m.borsa)); // se il nome non va bene la stanza non nasce
    stanze.set(s.codice, s);
    collega(ws, s, g);
    s.diffondi();
  },
  entra(ws, m) {
    if (ws.stanza) return;
    const s = stanze.get(String(m.codice || '').toUpperCase());
    if (!s) throw new Errore('Non trovo nessuna stanza con questo codice.');
    let borsa = borse.apri(m.borsa);
    const prima = s.giocatori.find(x => x.borsa === borsa);
    if (prima && !prima.connesso) { collega(ws, s, prima); return s.rientra(prima); } // era già qui: riprende il suo posto
    if (prima) borsa = borse.nuova();
    const g = s.entra(m.nome, borsa);
    collega(ws, s, g);
    s.controllaTitolare();
    s.diffondi();
  },
  rientra(ws, m) {
    if (ws.stanza) return;
    const s = stanze.get(String(m.codice || '').toUpperCase());
    const g = s && s.trova(m.token);
    if (!g) return manda(ws, { t: 'nonRientrato', esiste: !!s });
    if (g.connesso && !m.forza) return manda(ws, { t: 'giaDentro', nome: g.nome });
    collega(ws, s, g);
    s.rientra(g);
  },
  esci(ws) { const x = stacca(ws); if (x) x.stanza.esci(x.giocatore); manda(ws, { t: 'uscito' }); },
};
const inStanza = {
  compra: (s, g) => s.compra(g),
  avvia: (s, g) => s.avvia(g),
  estrai: (s, g) => s.estrai(g),
  auto: (s, g, m) => s.impostaAuto(g, m.attiva, m.secondi),
  nuovoGiro: (s, g) => s.nuovoGiro(g),
  claude: (s, g, m) => s.metteClaude(g, m.attiva),
  voce: (s, g, m) => s.accendiVoce(g, m.attiva),
  segnale: (s, g, m) => s.segnale(g, m.a, m.dati),
  parlo: (s, g, m) => { if (g.voce) s.evento({ t: 'parla', id: g.id, v: !!m.v }); },
};

// Voce di riserva: se due telefoni non riescono a parlarsi direttamente, l'audio passa da qui (non viene registrato).
// Messaggio: [quanti destinatari][id a 2 byte ...][audio]
function giraAudio(ws, d) {
  const { stanza, giocatore: g } = ws;
  if (!stanza || !g.voce || --ws.gettoniAudio < 0) return;
  const n = d[0], inizio = 1 + n * 2;
  if (n > 20 || d.length <= inizio) return;
  const pacco = Buffer.concat([Buffer.from([g.id >> 8, g.id & 255]), d.subarray(inizio)]);
  for (let i = 0; i < n; i++) {
    const id = d.readUInt16BE(1 + i * 2), x = stanza.giocatori.find(p => p.id === id);
    if (x && x !== g && x.ws && x.ws.readyState === 1 && x.ws.bufferedAmount < 64000) x.ws.send(pacco);
  }
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 24000 });
wss.on('connection', ws => {
  ws.vivo = true;
  ws.gettoni = 200;
  ws.gettoniAudio = 60;
  ws.on('pong', () => { ws.vivo = true; });
  ws.on('error', () => {});
  ws.on('message', (dati, binario) => {
    ws.vivo = true;
    if (binario) return giraAudio(ws, dati);
    if (--ws.gettoni < 0) return; // troppi messaggi in poco tempo
    let m;
    try { m = JSON.parse(dati); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    try {
      if (Object.hasOwn(azioni, m.t)) azioni[m.t](ws, m);
      else if (Object.hasOwn(inStanza, m.t) && ws.stanza) inStanza[m.t](ws.stanza, ws.giocatore, m);
    } catch (e) {
      if (!(e instanceof Errore)) console.error(e);
      manda(ws, { t: 'errore', testo: e instanceof Errore ? e.message : 'Qualcosa non ha funzionato: riprova.' });
    }
  });
  ws.on('close', () => { const x = stacca(ws); if (x) x.stanza.scollega(x.giocatore); });
});

setInterval(() => { for (const ws of wss.clients) { ws.gettoni = Math.min(200, ws.gettoni + 25 * VELOCITA); ws.gettoniAudio = Math.min(60, ws.gettoniAudio + 30); } }, 1000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.vivo) { ws.terminate(); continue; }
    ws.vivo = false;
    ws.ping();
  }
}, 10000);
setInterval(() => {
  for (const [c, s] of stanze) if (s.vuotaDal && Date.now() - s.vuotaDal > 60 * 60000) { s.chiudi(); stanze.delete(c); }
  borse.pulisci(new Set([...stanze.values()].flatMap(s => s.giocatori.map(g => g.borsa))));
}, 60000);

server.listen(PORTA, () => console.log(`Tombola pronta su http://localhost:${PORTA}`));

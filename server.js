'use strict';
// Server della tombola: pagina web + WebSocket. Avvio: npm install && npm start
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Stanza, Errore, TEMPI } = require('./gioco/stanza');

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
const stanze = new Map();
const LETTERE = 'BCDFGHLMNPRSTVZ'; // niente vocali: nessuna parola strana e nessuna lettera confusa

function nuovoCodice() {
  let c;
  do c = Array.from({ length: 4 }, () => LETTERE[crypto.randomInt(LETTERE.length)]).join(''); while (stanze.has(c));
  return c;
}

const manda = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const inviaA = (g, m) => manda(g.ws, m);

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
    const g = s.entra(m.nome); // se il nome non va bene la stanza non nasce
    stanze.set(s.codice, s);
    collega(ws, s, g);
    s.diffondi();
  },
  entra(ws, m) {
    if (ws.stanza) return;
    const s = stanze.get(String(m.codice || '').toUpperCase());
    if (!s) throw new Errore('Non trovo nessuna stanza con questo codice.');
    const g = s.entra(m.nome);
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
};

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
wss.on('connection', ws => {
  ws.vivo = true;
  ws.gettoni = 40;
  ws.on('pong', () => { ws.vivo = true; });
  ws.on('error', () => {});
  ws.on('message', dati => {
    ws.vivo = true;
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

setInterval(() => { for (const ws of wss.clients) ws.gettoni = Math.min(40, ws.gettoni + 10 * VELOCITA); }, 1000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.vivo) { ws.terminate(); continue; }
    ws.vivo = false;
    ws.ping();
  }
}, 10000);
setInterval(() => {
  for (const [c, s] of stanze) if (s.vuotaDal && Date.now() - s.vuotaDal > 60 * 60000) { s.chiudi(); stanze.delete(c); }
}, 60000);

server.listen(PORTA, () => console.log(`Tombola pronta su http://localhost:${PORTA}`));

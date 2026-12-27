'use strict';
// Prove automatiche: npm test
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const WebSocket = require('ws');
const R = require('../gioco/regole');
const { Stanza } = require('../gioco/stanza');

const ok = t => console.log('  ✓ ' + t);
const dormi = ms => new Promise(r => setTimeout(r, ms));

function cartelle() {
  const per = Array(91).fill(0);
  for (let i = 0; i < 50000; i++) {
    const k = R.creaCartella();
    assert(R.cartellaValida(k), 'cartella sbagliata: ' + JSON.stringify(k));
    k.flat().forEach(n => { if (n) per[n]++; });
  }
  assert(per.slice(1).every(n => n > 4000), 'ci sono numeri troppo rari');
  ok('50.000 cartelle: 3x9, 5 per riga, 15 numeri, colonne giuste e in ordine');
}

function esempi() {
  assert.deepStrictEqual(R.dividiMontepremi(1100), [110, 165, 220, 275, 330]);
  assert.strictEqual(500 + 150 * 20, 3500);
  for (let t = 500; t < 6000; t++) assert.strictEqual(R.dividiMontepremi(t).reduce((a, b) => a + b), t);
  ok('esempio del montepremi da 11 € e somma sempre esatta');
}

// Stanza simulata senza rete e con tempi a zero: si fanno molti giri in fretta.
function stanzaVeloce(n) {
  const s = new Stanza('PROV', () => {}, { scossa: 0, scossaLunga: 0, anticipo: 0, mostra: 0, vittoria: 0, attesaTitolare: 0, unSecondo: 0 });
  s.dopo = (_, f) => { f(); return 0; };
  for (let i = 0; i < n; i++) s.entra('G' + i);
  return s;
}
function moltiGiri() {
  let giri = 0, pareggi = 0, riporti = 0, massimo = 0;
  for (let prova = 0; prova < 300; prova++) {
    const n = 2 + prova % 19, s = stanzaVeloce(n), tit = s.giocatori[0];
    let immessi = 500 * n;
    for (let g = 0; g < 6; g++) {
      const riportoPrima = s.riportoIniziale;
      for (const p of s.giocatori) { const q = Math.floor(Math.random() * 7); for (let i = 0; i < q && p.saldo >= 20; i++) s.compra(p); }
      if (!s.vendute()) { assert.throws(() => s.avvia(tit)); s.giocatori.find(p => p.saldo >= 20) && s.compra(s.giocatori.find(p => p.saldo >= 20)); }
      if (!s.vendute()) break;
      assert.strictEqual(s.montepremi, 500 + riportoPrima + 20 * s.vendute());
      s.avvia(tit);
      let premi = 0;
      while (s.fase === 'partita') {
        const prima = s.premioCorrente, u = s.estratti.length;
        s.estrai(tit);
        assert.strictEqual(s.estratti.length, u + 1);
        assert(s.premioCorrente - prima <= 1, 'due premi con un numero solo');
        premi += s.premioCorrente - prima;
      }
      assert.strictEqual(premi, 5);
      assert.strictEqual(new Set(s.estratti).size, s.estratti.length);
      const pagati = s.premi.reduce((a, p) => a + p.quota * p.vincitori.length, 0);
      assert.strictEqual(pagati + s.riporto, s.montepremi, 'i conti non tornano');
      immessi += 500;
      const saldi = s.giocatori.reduce((a, p) => a + p.saldo, 0);
      assert.strictEqual(saldi + s.riporto, immessi + s.regali, 'soldi spariti o comparsi');
      assert(s.giocatori.every(p => p.saldo >= 0 && Number.isInteger(p.saldo)));
      pareggi += s.premi.filter(p => p.vincitori.length > 1).length;
      if (s.riporto) riporti++;
      massimo = Math.max(massimo, ...s.premi.map(p => p.vincitori.length));
      giri++; s.nuovoGiro(tit);
    }
  }
  assert(pareggi > 50 && riporti > 5);
  ok(`${giri} giri da 2 a 20 giocatori: premi + resti = montepremi, sempre (${pareggi} pareggi, fino a ${massimo} vincitori insieme, ${riporti} resti passati al giro dopo)`);
}

function pareggioGuidato() { // tre giocatori con la stessa cartella vincono tutto insieme
  const s = stanzaVeloce(3), [a, b, c] = s.giocatori;
  s.compra(a); s.compra(b); s.compra(c);
  b.cartelle = [a.cartelle[0]]; c.cartelle = [a.cartelle[0]];
  assert.strictEqual(s.montepremi, 560);
  s.avvia(a); while (s.fase === 'partita') s.estrai(a);
  // 56, 84, 112, 140, 168 -> quote 18, 28, 37, 46; resti 2+0+1+2 = 5 alla tombola: 173 -> 57, resto 2
  assert.deepStrictEqual(s.premi.map(p => p.quota), [18, 28, 37, 46, 57]);
  assert.strictEqual(s.riporto, 2);
  s.nuovoGiro(a); assert.strictEqual(s.montepremi, 502);
  ok('pareggio a tre: quote uguali, centesimi avanzati alla tombola e poi al giro dopo');
}

function divieti() {
  const s = stanzaVeloce(2), [a, b] = s.giocatori;
  assert.throws(() => s.avvia(a), /almeno una cartella/);
  for (let i = 0; i < 6; i++) s.compra(a);
  assert.throws(() => s.compra(a), /massimo/);
  assert.throws(() => s.avvia(b), /titolare/);
  b.saldo = 19; assert.throws(() => s.compra(b), /soldi/);
  s.avvia(a); assert.throws(() => s.compra(b), /prima dell/); assert.throws(() => s.estrai(b), /titolare/);
  assert.throws(() => s.nuovoGiro(a), /finito/);
  s.esci(a); assert.strictEqual(s.titolare, b.id);
  assert(s.giocatori.includes(a), 'le cartelle di chi esce restano in gioco');
  const t = stanzaVeloce(20); assert.throws(() => t.entra('Ventuno'), /piena/); assert.throws(() => stanzaVeloce(1).entra('g0'), /altro nome/);
  ok('divieti: 6 cartelle, saldo, solo il titolare, stanza piena, nomi doppi');
}

class Finto {
  constructor(url, nome) { this.url = url; this.nome = nome; this.eventi = []; this.numeri = []; this.errori = []; this.vittorie = []; }
  apri() { return new Promise(r => { this.ws = new WebSocket(this.url); this.ws.on('open', r); this.ws.on('message', d => this.riceve(JSON.parse(d))); }); }
  riceve(m) {
    if (m.t === 'stato') this.stato = m; else if (m.t === 'benvenuto') this.posto = m;
    else if (m.t === 'estrazione') this.numeri.push([m.n, m.mostraAlle]); else if (m.t === 'vittoria') this.vittorie.push(m);
    else if (m.t === 'errore') this.errori.push(m.testo); else this.eventi.push(m);
  }
  di(m) { this.ws.send(JSON.stringify(m)); }
  async finche(f, max = 20000) { const t = Date.now(); while (!f(this)) { if (Date.now() - t > max) throw new Error(this.nome + ': attesa troppo lunga ' + f); await dormi(5); } }
}
function borsellino() {
  const { Borse } = require('../gioco/borse');
  const a = new Borse('chiave'), b = a.apri(); b.saldo = 482;
  const t = a.tessera(b, 40);
  const dopo = new Borse('chiave').apri(t); // server riavviato
  assert.strictEqual(dopo.saldo, 522); assert.strictEqual(dopo.pid, b.pid);
  assert.strictEqual(new Borse('chiave').apri(t.replace('.522.', '.99999.')).saldo, 500, 'tessera falsificata accettata');
  assert.strictEqual(new Borse('altra').apri(t).saldo, 500); assert.strictEqual(a.apri(t), b, 'vale il conto del server');
  const s = stanzaVeloce(0), g = s.entra('Povero', { saldo: 7 }); assert.strictEqual(g.saldo, 500); assert.strictEqual(s.regali, 493);
  ok('soldi salvati: restano dopo un riavvio, le tessere falsificate non valgono, chi è a zero riparte da 5 €');
}

function claudeAlTavolo() {
  const s = stanzaVeloce(1), tit = s.giocatori[0], detti = [];
  s.invia = (g, m) => { if (m.t === 'chiacchiera') detti.push(m.testo); };
  s.metteClaude(tit, true); assert(s.bot.cartelle.length >= 2); assert.throws(() => s.metteClaude(s.bot, false), /titolare/);
  s.avvia(tit); while (s.fase === 'partita') s.estrai(tit);
  assert(detti.length > 4 && detti.every(x => x && !/[{}]|undefined/.test(x)));
  s.esci(tit); assert.notStrictEqual(s.titolare, s.bot.id, 'Claude non fa mai il titolare'); assert(s.vuotaDal > 0);
  ok('Claude al tavolo: compra, gioca, commenta e non diventa mai titolare');
}

async function partitaVera() {
  const porta = 3999, p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: porta, VELOCITA_PROVA: 50 }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => p.stdout.once('data', r));
  try {
    const url = `ws://localhost:${porta}/ws`, G = ['Maria', 'Luca', 'Nonna', 'Pino'].map(n => new Finto(url, n));
    for (const g of G) await g.apri();
    const [maria, luca, nonna, pino] = G;
    maria.di({ t: 'crea', nome: 'Maria' }); await maria.finche(g => g.stato);
    const codice = maria.stato.codice; assert(/^[A-Z]{4}$/.test(codice));
    for (const g of [luca, nonna, pino]) { g.di({ t: 'entra', codice: codice.toLowerCase(), nome: g.nome }); await g.finche(x => x.stato); }
    G.forEach((g, i) => { for (let k = 0; k <= i + 1; k++) g.di({ t: 'compra' }); });
    await maria.finche(g => g.stato.montepremi === 500 + 20 * (2 + 3 + 4 + 5));
    luca.di({ t: 'avvia' }); luca.di({ t: 'estrai' }); await luca.finche(g => g.errori.length === 2);
    maria.di({ t: 'avvia' }); await luca.finche(g => g.stato.fase === 'partita');
    // barare: comprare a partita iniziata, estrarre, inventare vincite
    luca.di({ t: 'compra' }); luca.di({ t: 'vittoria', premio: 'tombola' }); luca.di({ t: 'auto', attiva: true, secondi: 3 }); await luca.finche(g => g.errori.length === 4);
    for (let i = 0; i < 6; i++) { maria.di({ t: 'estrai' }); maria.di({ t: 'estrai' }); await maria.finche(g => g.stato.estratti.length === i + 1); await dormi(170); }
    // Nonna perde la connessione e rientra: stesse cartelle e stessi soldi
    const prima = JSON.stringify(nonna.stato.io.cartelle); nonna.ws.terminate(); await maria.finche(g => g.stato.giocatori[2].connesso === false);
    nonna.stato = null; await nonna.apri(); nonna.di({ t: 'rientra', codice, token: nonna.posto.token }); await nonna.finche(g => g.stato);
    assert.strictEqual(JSON.stringify(nonna.stato.io.cartelle), prima);
    // un token inventato non funziona
    const ladro = new Finto(url, 'Ladro'); await ladro.apri(); ladro.di({ t: 'rientra', codice, token: 'x' }); await ladro.finche(g => g.eventi.some(e => e.t === 'nonRientrato'));
    // esce il titolare: il ruolo passa
    maria.di({ t: 'esci' }); await luca.finche(g => g.stato.titolare === luca.stato.io.id);
    luca.di({ t: 'auto', attiva: true, secondi: 3 }); await luca.finche(g => g.stato.auto.attiva && g.stato.estratti.length > 12);
    luca.di({ t: 'auto', attiva: false, secondi: 3 }); await luca.finche(g => !g.stato.auto.attiva); await dormi(150); const q = luca.stato.estratti.length; await dormi(300); assert.strictEqual(luca.stato.estratti.length, q, 'la pausa non ferma i numeri');
    luca.di({ t: 'auto', attiva: true, secondi: 3 }); await luca.finche(g => g.stato.fase === 'fine', 40000);
    const s = luca.stato, pagati = s.premi.reduce((a, x) => a + x.quota * x.vincitori.length, 0);
    assert.strictEqual(pagati + s.riporto, s.montepremi); assert.strictEqual(luca.vittorie.length, 5);
    assert.deepStrictEqual(luca.vittorie.map(v => v.premio), ['ambo', 'terno', 'quaterna', 'cinquina', 'tombola']);
    assert.deepStrictEqual(luca.numeri, pino.numeri); assert.deepStrictEqual(luca.numeri.map(n => n[0]), s.estratti);
    luca.di({ t: 'nuovoGiro' }); await pino.finche(g => g.stato.fase === 'attesa' && g.stato.giro === 2);
    assert.strictEqual(pino.stato.io.cartelle.length, 0); assert.strictEqual(pino.stato.montepremi, 500 + s.riporto);
    ok(`partita completa sul server vero con 4 giocatori collegati: ${s.estratti.length} numeri, 5 premi, rientro, cambio titolare, pausa, nuovo giro`);
    console.log('    ' + s.premi.map(x => `${x.nome} ${x.valore}c → ${x.vincitori.map(v => v.nome).join(' e ')}`).join(', '));
    G.concat(ladro).forEach(g => g.ws.terminate());
  } finally { p.kill(); }
}

(async () => {
  console.log('Prove della tombola');
  cartelle(); esempi(); moltiGiri(); pareggioGuidato(); divieti(); borsellino(); claudeAlTavolo(); await partitaVera();
  console.log('Tutto a posto.');
  process.exit(0);
})().catch(e => { console.error('ERRORE', e); process.exit(1); });

'use strict';
const { randomInt, randomBytes } = require('crypto');
const R = require('./regole');
const { frase } = require('./claude');

const TEMPI = {
  scossa: 3600,       // suspense: dal comando a quando il numero si scopre
  scossaLunga: 5600,  // di più, se a qualcuno manca un numero per un premio grosso
  anticipo: 700,      // il numero parte dal server solo poco prima di scoprirsi
  mostra: 2200,       // il numero resta grande al centro
  vittoria: 5000,     // durata della schermata di vittoria
  attesaTitolare: 12000, // dopo quanto il ruolo passa se il titolare si scollega
  unSecondo: 1000,
};

class Errore extends Error {}

class Stanza {
  // invia(giocatore, messaggio) manda un messaggio a un giocatore
  constructor(codice, invia, tempi = TEMPI) {
    this.codice = codice;
    this.invia = invia;
    this.tempi = tempi;
    this.giocatori = [];
    this.usciti = new Map();
    this.titolare = null;
    this.giro = 0;
    this.riporto = 0;
    this.prossimoId = 1;
    this.vuotaDal = Date.now();
    this.timer = new Set();
    this.auto = { attiva: false, secondi: 5 };
    this.timerAuto = null;
    this.regali = 0;
    this.preparaGiro();
  }

  dopo(ms, fn) {
    const t = setTimeout(() => { this.timer.delete(t); fn(); }, ms);
    this.timer.add(t);
    return t;
  }

  chiudi() {
    for (const t of this.timer) clearTimeout(t);
    this.timer.clear();
  }

  preparaGiro() {
    this.giro++;
    this.fase = 'attesa';
    this.giocatori = this.giocatori.filter(g => !g.uscito);
    for (const g of this.giocatori) { g.cartelle = []; g.vinto = 0; this.rifornisci(g); }
    this.montepremi = R.BASE_BANCO + this.riporto;
    this.riportoIniziale = this.riporto;
    this.riporto = 0;
    this.pagato = 0;
    this.urna = [];
    this.estratti = [];
    this.premioCorrente = 0;
    this.sbloccoAlle = 0;
    this.inCorso = false;
    this.fermaAuto();
    this.calcolaPremi();
    this.botCompra();
  }

  // chi non può più comprare neanche una cartella riparte da 5,00 €
  rifornisci(g) {
    if (g.saldo >= R.COSTO_CARTELLA) return;
    this.regali += R.SALDO_INIZIALE - g.saldo;
    g.saldo = R.SALDO_INIZIALE;
    g.regalo = true;
  }

  calcolaPremi() {
    const v = R.dividiMontepremi(this.montepremi);
    this.premi = R.PREMI.map((p, i) => ({ nome: p.nome, valore: v[i], vincitori: [], quota: 0 }));
  }

  // ---------- giocatori ----------
  entra(nome, borsa = { saldo: R.SALDO_INIZIALE }) {
    nome = String(nome || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!nome) throw new Errore('Scrivi il tuo nome.');
    if (this.giocatori.length >= R.MAX_GIOCATORI) throw new Errore('La stanza è piena: ci sono già 20 giocatori.');
    if (this.giocatori.some(g => g.nome.toLowerCase() === nome.toLowerCase())) {
      throw new Errore(`C'è già un giocatore che si chiama ${nome}: scegli un altro nome.`);
    }
    const g = {
      id: this.prossimoId++, token: randomBytes(16).toString('hex'), nome,
      borsa, cartelle: [], vinto: 0, connesso: true, scollegatoDal: 0, uscito: false, voce: false, bot: false, sid: 1,
      get saldo() { return this.borsa.saldo; },
      set saldo(v) { this.borsa.saldo = v; },
    };
    this.rifornisci(g);
    this.giocatori.push(g);
    if (!this.titolare) this.titolare = g.id;
    this.vuotaDal = 0;
    return g;
  }

  trova(token) {
    if (typeof token !== 'string' || !token) return null;
    return this.giocatori.find(g => g.token === token) || this.usciti.get(token) || null;
  }

  rientra(g) {
    if (!this.giocatori.includes(g)) {
      if (this.giocatori.length >= R.MAX_GIOCATORI) throw new Errore('La stanza è piena: ci sono già 20 giocatori.');
      if (this.giocatori.some(x => x.nome.toLowerCase() === g.nome.toLowerCase())) g.nome = g.nome.slice(0, 11) + ' ' + g.id;
      this.usciti.delete(g.token);
      this.giocatori.push(g);
    }
    g.uscito = false;
    g.connesso = true;
    g.voce = false;
    g.sid++;
    g.scollegatoDal = 0;
    this.vuotaDal = 0;
    this.controllaTitolare();
    this.programmaAuto();
    this.diffondi();
  }

  scollega(g) {
    if (!g.connesso) return;
    g.connesso = false;
    g.voce = false;
    g.scollegatoDal = Date.now();
    this.dopo(this.tempi.attesaTitolare + 50, () => { if (this.controllaTitolare()) this.diffondi(); });
    this.seVuota();
    this.diffondi();
  }

  esci(g) {
    g.connesso = false;
    g.voce = false;
    g.scollegatoDal = 1;
    if (this.fase === 'attesa' && g.cartelle.length) {
      // prima dell'inizio le cartelle si restituiscono: i conti restano esatti
      const soldi = g.cartelle.length * R.COSTO_CARTELLA;
      g.saldo += soldi;
      this.montepremi -= soldi;
      g.cartelle = [];
      this.calcolaPremi();
    }
    if (this.fase === 'partita' && g.cartelle.length) g.uscito = true; // le sue cartelle restano in gioco
    else this.giocatori = this.giocatori.filter(x => x !== g);
    this.usciti.set(g.token, g);
    this.controllaTitolare();
    this.seVuota();
    this.diffondi();
  }

  seVuota() {
    if (!this.giocatori.some(x => x.connesso && !x.bot)) {
      this.vuotaDal = Date.now();
      this.fermaAuto();
    }
  }

  controllaTitolare() {
    const t = this.giocatori.find(g => g.id === this.titolare);
    if (t && !t.uscito && (t.connesso || Date.now() - t.scollegatoDal < this.tempi.attesaTitolare)) return false;
    const nuovo = this.giocatori.find(g => g.connesso && !g.uscito && !g.bot);
    if (!nuovo) return false;
    this.titolare = nuovo.id;
    this.evento({ t: 'titolare', id: nuovo.id, nome: nuovo.nome });
    return true;
  }

  soloTitolare(g) {
    if (g.id !== this.titolare) throw new Errore('Solo il titolare può farlo.');
  }

  // ---------- azioni ----------
  compra(g) {
    if (this.fase !== 'attesa') throw new Errore('Le cartelle si comprano solo prima dell\'inizio.');
    if (g.cartelle.length >= R.MAX_CARTELLE) throw new Errore('Hai già 6 cartelle: è il massimo.');
    if (g.saldo < R.COSTO_CARTELLA) throw new Errore('Non hai abbastanza soldi per un\'altra cartella.');
    const gia = new Set(this.giocatori.flatMap(x => x.cartelle.map(k => k.flat().join())));
    let k;
    do k = R.creaCartella(); while (gia.has(k.flat().join()));
    g.saldo -= R.COSTO_CARTELLA;
    this.montepremi += R.COSTO_CARTELLA;
    g.cartelle.push(k);
    this.calcolaPremi();
    this.evento({ t: 'acquisto', id: g.id });
    this.diffondi();
  }

  vendute() { return this.giocatori.reduce((s, g) => s + g.cartelle.length, 0); }

  avvia(g) {
    this.soloTitolare(g);
    if (this.fase !== 'attesa') throw new Errore('La partita è già iniziata.');
    if (this.giocatori.length < R.MIN_GIOCATORI) throw new Errore('Servono almeno 2 giocatori.');
    if (!this.vendute()) throw new Errore('Prima bisogna comprare almeno una cartella.');
    this.fase = 'partita';
    this.urna = R.mescola(Array.from({ length: 90 }, (_, i) => i + 1));
    this.senzaPremi = 0;
    this.evento({ t: 'inizio' });
    this.botDice('inizio', {}, 600);
    this.diffondi();
  }

  estrai(g) {
    if (g) this.soloTitolare(g);
    if (this.fase !== 'partita') throw new Errore('La partita non è in corso.');
    if (this.inCorso || Date.now() < this.sbloccoAlle) return; // tocco troppo veloce: si ignora
    clearTimeout(this.timerAuto);
    this.inCorso = true;
    // il numero si sceglie solo adesso, a caso tra quelli rimasti
    const n = this.urna.splice(randomInt(this.urna.length), 1)[0];
    const ora = Date.now();
    const usciti = new Set([...this.estratti, n]);
    const vincite = this.cercaVincite(usciti);
    // dalla quaterna in poi tutti sanno a chi manca un numero solo
    const attesi = this.premioCorrente >= 2 ? this.quasi() : [];
    const durata = attesi.length ? this.tempi.scossaLunga : this.tempi.scossa, mostraAlle = ora + durata;
    this.sbloccoAlle = mostraAlle + this.tempi.mostra - 200 + (vincite.length ? this.tempi.vittoria + 200 : 0);
    this.evento({ t: 'preparazione', mostraAlle, durata, premio: this.premi[this.premioCorrente].nome, attesi: attesi.map(g => ({ id: g.id, nome: g.nome })) });
    if (attesi.length && !randomInt(3)) {
      const io = attesi.find(g => g.bot);
      if (io) this.botDice('manca'); else this.botDice('attenti', { nome: attesi[0].nome });
    }
    this.dopo(durata - this.tempi.anticipo, () => this.evento({ t: 'estrazione', n, mostraAlle }));
    this.dopo(durata, () => {
      this.estratti.push(n);
      if (vincite.length) this.senzaPremi = 0;
      else if (++this.senzaPremi % 6 === 0) this.botDice('chiacchiere', {}, this.tempi.mostra);
      if (!vincite.length) this.inCorso = false;
      this.diffondi();
      this.programmaAuto();
    });
    if (vincite.length) this.dopo(durata + this.tempi.mostra, () => this.paga(vincite));
  }

  quasi() { // giocatori a cui manca un solo numero per il premio in palio
    const u = new Set(this.estratti), serve = R.PREMI[this.premioCorrente].quanti, presi = a => a.filter(n => u.has(n)).length;
    return this.giocatori.filter(g => g.cartelle.some(k => serve === 15 ? presi(k.flat()) === 14 : k.some(r => presi(r) === serve - 1)));
  }

  cercaVincite(usciti) {
    const r = [];
    for (const g of this.giocatori) {
      const cartelle = [];
      for (const k of g.cartelle) {
        const v = R.controlla(k, usciti, this.premioCorrente);
        if (v) cartelle.push({ cartella: k, ...v, indice: g.cartelle.indexOf(k) });
      }
      if (cartelle.length) r.push({ g, cartelle });
    }
    return r;
  }

  paga(vincite) {
    const i = this.premioCorrente;
    const premio = this.premi[i];
    const { quota, resto } = R.dividiTra(premio.valore, vincite.length);
    for (const v of vincite) { v.g.saldo += quota; v.g.vinto += quota; }
    this.pagato += quota * vincite.length;
    premio.vincitori = vincite.map(v => ({ id: v.g.id, nome: v.g.nome }));
    premio.quota = quota;
    const tombola = premio.nome === 'tombola';
    if (tombola) this.riporto = resto;
    else this.premi[4].valore += resto;
    this.premioCorrente++;
    this.inCorso = false;
    if (tombola) this.fermaAuto();
    this.evento({
      t: 'vittoria', premio: premio.nome, quota, durata: this.tempi.vittoria,
      vincitori: vincite.map(v => ({ id: v.g.id, nome: v.g.nome, cartelle: v.cartelle })),
    });
    const bot = vincite.find(v => v.g.bot);
    if (vincite.length > 1) this.botDice('insieme', {}, 2600);
    else this.botDice(bot ? 'vinco' : 'vince', { nome: vincite[0].g.nome, premio: premio.nome }, 2600);
    if (tombola) {
      this.fase = 'finale';
      this.dopo(this.tempi.vittoria, () => { this.fase = 'fine'; this.diffondi(); this.botDice('fine', {}, 1200); });
    }
    this.diffondi();
  }

  nuovoGiro(g) {
    this.soloTitolare(g);
    if (this.fase !== 'fine') throw new Errore('Il giro non è ancora finito.');
    this.preparaGiro();
    this.controllaTitolare();
    this.diffondi();
  }

  // ---------- estrazione automatica ----------
  impostaAuto(g, attiva, secondi) {
    this.soloTitolare(g);
    if ([3, 5, 8].includes(secondi)) this.auto.secondi = secondi;
    this.auto.attiva = !!attiva && this.fase === 'partita';
    this.programmaAuto(true);
    this.diffondi();
  }

  fermaAuto() {
    if (this.auto) this.auto.attiva = false;
    clearTimeout(this.timerAuto);
    this.timer.delete(this.timerAuto);
  }

  programmaAuto(subito) {
    clearTimeout(this.timerAuto);
    this.timer.delete(this.timerAuto);
    if (!this.auto.attiva || this.fase !== 'partita') return;
    // i secondi sono la pausa da quando il numero si scopre alla scossa successiva
    const attesa = subito ? 300 : this.auto.secondi * this.tempi.unSecondo;
    const quando = Math.max(attesa, this.sbloccoAlle - Date.now() + 10);
    this.timerAuto = this.dopo(quando, () => {
      if (!this.auto.attiva || this.fase !== 'partita') return;
      if (this.inCorso || Date.now() < this.sbloccoAlle) return this.programmaAuto(true);
      this.estrai(null);
    });
  }

  // ---------- Claude, il giocatore automatico ----------
  get bot() { return this.giocatori.find(g => g.bot); }

  metteClaude(g, attiva) {
    this.soloTitolare(g);
    if (this.fase !== 'attesa') throw new Errore('Claude si siede o si alza solo prima dell\'inizio.');
    if (attiva && !this.bot) {
      const b = this.entra('Claude');
      b.bot = true;
      this.botDice('arrivo', {}, 500);
      this.botCompra();
    } else if (!attiva && this.bot) return this.esci(this.bot);
    this.diffondi();
  }

  botCompra() {
    const b = this.bot, giro = this.giro;
    if (!b) return;
    const quante = 2 + randomInt(3);
    for (let i = 0; i < quante; i++) {
      this.dopo((1200 + i * 700) * this.tempi.unSecondo / 1000, () => {
        if (this.fase === 'attesa' && this.giro === giro && this.bot === b && b.saldo >= R.COSTO_CARTELLA && b.cartelle.length < quante) this.compra(b);
      });
    }
  }

  botDice(tipo, dati, ritardo = 0) {
    const b = this.bot;
    if (b) this.dopo(ritardo * this.tempi.unSecondo / 1000, () => { if (this.bot === b) this.evento({ t: 'chiacchiera', id: b.id, nome: b.nome, testo: frase(tipo, dati) }); });
  }

  // ---------- chat a voce ----------
  accendiVoce(g, attiva) {
    if (attiva && !g.voce && this.giocatori.filter(x => x.voce).length >= 8) throw new Errore('Ci sono già 8 microfoni accesi: aspetta che qualcuno lo spenga.');
    if (g.voce === !!attiva) return;
    g.voce = !!attiva;
    this.evento({ t: 'microfono', id: g.id, nome: g.nome, attiva: g.voce });
    this.diffondi();
  }

  segnale(g, a, dati) {
    const x = this.giocatori.find(p => p.id === a);
    if (x && x !== g && x.connesso) this.invia(x, { t: 'segnale', da: g.id, dati });
  }

  // ---------- messaggi ----------
  evento(m) { for (const g of this.giocatori) if (g.connesso) this.invia(g, m); }

  statoPer(g) {
    return {
      t: 'stato', codice: this.codice, fase: this.fase, giro: this.giro, titolare: this.titolare,
      io: { id: g.id, nome: g.nome, saldo: g.saldo, cartelle: g.cartelle },
      giocatori: this.giocatori.map(x => ({
        id: x.id, nome: x.nome, saldo: x.saldo, cartelle: x.cartelle.length, connesso: x.connesso, vinto: x.vinto, voce: x.voce, bot: x.bot, sid: x.sid,
      })),
      montepremi: this.montepremi, nelPiatto: this.montepremi - this.pagato,
      riporto: this.riporto, premi: this.premi, premioCorrente: this.premioCorrente,
      estratti: this.estratti, auto: this.auto, sbloccoAlle: this.sbloccoAlle, ora: Date.now(),
    };
  }

  diffondi() {
    for (const g of this.giocatori) {
      if (!g.connesso) continue;
      this.invia(g, this.statoPer(g));
      if (g.regalo) { g.regalo = false; this.invia(g, { t: 'regalo' }); }
    }
  }
}

module.exports = { Stanza, Errore, TEMPI };

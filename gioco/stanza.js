'use strict';
const { randomInt, randomBytes } = require('crypto');
const R = require('./regole');

const TEMPI = {
  scossa: 1000,       // dal comando a quando il numero si vede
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
    for (const g of this.giocatori) { g.cartelle = []; g.vinto = 0; }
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
  }

  calcolaPremi() {
    const v = R.dividiMontepremi(this.montepremi);
    this.premi = R.PREMI.map((p, i) => ({ nome: p.nome, valore: v[i], vincitori: [], quota: 0 }));
  }

  // ---------- giocatori ----------
  entra(nome) {
    nome = String(nome || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!nome) throw new Errore('Scrivi il tuo nome.');
    if (this.giocatori.length >= R.MAX_GIOCATORI) throw new Errore('La stanza è piena: ci sono già 20 giocatori.');
    if (this.giocatori.some(g => g.nome.toLowerCase() === nome.toLowerCase())) {
      throw new Errore(`C'è già un giocatore che si chiama ${nome}: scegli un altro nome.`);
    }
    const g = {
      id: this.prossimoId++, token: randomBytes(16).toString('hex'), nome,
      saldo: R.SALDO_INIZIALE, cartelle: [], vinto: 0, connesso: true, scollegatoDal: 0, uscito: false,
    };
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
    g.scollegatoDal = 0;
    this.vuotaDal = 0;
    this.controllaTitolare();
    this.programmaAuto();
    this.diffondi();
  }

  scollega(g) {
    if (!g.connesso) return;
    g.connesso = false;
    g.scollegatoDal = Date.now();
    this.dopo(this.tempi.attesaTitolare + 50, () => { if (this.controllaTitolare()) this.diffondi(); });
    this.seVuota();
    this.diffondi();
  }

  esci(g) {
    g.connesso = false;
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
    if (!this.giocatori.some(x => x.connesso)) {
      this.vuotaDal = Date.now();
      this.fermaAuto();
    }
  }

  controllaTitolare() {
    const t = this.giocatori.find(g => g.id === this.titolare);
    if (t && !t.uscito && (t.connesso || Date.now() - t.scollegatoDal < this.tempi.attesaTitolare)) return false;
    const nuovo = this.giocatori.find(g => g.connesso && !g.uscito);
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
    this.evento({ t: 'inizio' });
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
    this.sbloccoAlle = ora + this.tempi.scossa + this.tempi.mostra - 200 + (vincite.length ? this.tempi.vittoria + 200 : 0);
    this.evento({ t: 'estrazione', n, mostraAlle: ora + this.tempi.scossa, ora });
    this.dopo(this.tempi.scossa, () => {
      this.estratti.push(n);
      if (!vincite.length) this.inCorso = false;
      this.diffondi();
      this.programmaAuto();
    });
    if (vincite.length) this.dopo(this.tempi.scossa + this.tempi.mostra, () => this.paga(vincite));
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
    if (tombola) {
      this.fase = 'finale';
      this.dopo(this.tempi.vittoria, () => { this.fase = 'fine'; this.diffondi(); });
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
    const attesa = subito ? 300 : this.auto.secondi * this.tempi.unSecondo - this.tempi.scossa;
    const quando = Math.max(attesa, this.sbloccoAlle - Date.now() + 10);
    this.timerAuto = this.dopo(quando, () => {
      if (!this.auto.attiva || this.fase !== 'partita') return;
      if (this.inCorso || Date.now() < this.sbloccoAlle) return this.programmaAuto(true);
      this.estrai(null);
    });
  }

  // ---------- messaggi ----------
  evento(m) { for (const g of this.giocatori) if (g.connesso) this.invia(g, m); }

  statoPer(g) {
    return {
      t: 'stato', codice: this.codice, fase: this.fase, giro: this.giro, titolare: this.titolare,
      io: { id: g.id, nome: g.nome, saldo: g.saldo, cartelle: g.cartelle },
      giocatori: this.giocatori.map(x => ({
        id: x.id, nome: x.nome, saldo: x.saldo, cartelle: x.cartelle.length, connesso: x.connesso, vinto: x.vinto,
      })),
      montepremi: this.montepremi, nelPiatto: this.montepremi - this.pagato,
      riporto: this.riporto, premi: this.premi, premioCorrente: this.premioCorrente,
      estratti: this.estratti, auto: this.auto, sbloccoAlle: this.sbloccoAlle, ora: Date.now(),
    };
  }

  diffondi() { for (const g of this.giocatori) if (g.connesso) this.invia(g, this.statoPer(g)); }
}

module.exports = { Stanza, Errore, TEMPI };

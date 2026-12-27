'use strict';
// Il borsellino: i soldi restano salvati sul dispositivo in una "tessera" firmata dal server.
// Chi prova a cambiare la cifra rompe la firma e la tessera non vale più.
const { createHmac, randomBytes, timingSafeEqual } = require('crypto');
const { SALDO_INIZIALE } = require('./regole');

class Borse {
  constructor(segreto) {
    this.segreto = segreto || randomBytes(32).toString('hex');
    this.aperte = new Map();
  }

  firmaDi(testo) { return createHmac('sha256', this.segreto).update(testo).digest('base64url').slice(0, 32); }

  nuova() {
    const b = { pid: randomBytes(9).toString('base64url'), n: 0, saldo: SALDO_INIZIALE, usata: Date.now(), ultima: -1 };
    this.aperte.set(b.pid, b);
    return b;
  }

  apri(tessera) {
    const p = typeof tessera === 'string' && tessera.length < 120 ? tessera.split('.') : [];
    if (p.length !== 4) return this.nuova();
    const [pid, n, saldo, firma] = p, giusta = this.firmaDi(`${pid}.${n}.${saldo}`);
    if (firma.length !== giusta.length || !timingSafeEqual(Buffer.from(firma), Buffer.from(giusta))) return this.nuova();
    // se il server la conosce già vale il suo conto, non una tessera vecchia
    if (!this.aperte.has(pid)) this.aperte.set(pid, { pid, n: +n, saldo: +saldo, usata: Date.now(), ultima: +saldo });
    return this.aperte.get(pid);
  }

  // inGioco = centesimi spesi in cartelle di un giro non finito: se il server si ferma non vanno persi
  tessera(b, inGioco) {
    const valore = b.saldo + inGioco;
    if (valore !== b.ultima) { b.n++; b.ultima = valore; }
    b.usata = Date.now();
    const t = `${b.pid}.${b.n}.${valore}`;
    return `${t}.${this.firmaDi(t)}`;
  }

  pulisci(inUso) {
    for (const [pid, b] of this.aperte) if (Date.now() - b.usata > 24 * 3600e3 && !inUso.has(b)) this.aperte.delete(pid);
  }
}
module.exports = { Borse };

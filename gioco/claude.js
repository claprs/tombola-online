'use strict';
// Le battute di Claude, il giocatore automatico che si siede al tavolo e parla.
const { randomInt } = require('crypto');
const FRASI = {
  arrivo: ['Eccomi! Fatemi posto, che porto i mandarini.', 'Ci sono anch\'io! Chi ha preso i fagioli?', 'Buonasera a tutti! Stasera si vince.'],
  inizio: ['Si comincia! In bocca al lupo a tutti.', 'Mescola bene, mi raccomando!', 'Silenzio, che comincia!', 'Cartelle pronte, fagioli in mano!'],
  manca: ['Me ne manca uno solo! Non respiro.', 'Uno solo, me ne manca uno solo!', 'Dai che esce il mio, me lo sento!'],
  attenti: ['Attenti a {nome}: ne manca uno solo!', 'Occhio che {nome} è a un passo!', '{nome} mi fa paura: manca un numero solo.'],
  vinco: ['{premio}! {premio}! Non ci credo!', 'Sììì, {premio}! Stasera offro io.', 'Ho fatto {premio}! Che fortuna sfacciata.'],
  vince: ['Bravissimi! Complimenti a {nome}.', 'Eh no, {nome}! Quel premio era mio!', '{nome} oggi ha il cornetto rosso in tasca.', 'Che fortuna, {nome}! Il prossimo però è mio.'],
  insieme: ['Si divide! Così siamo contenti tutti.', 'Pari e patta: un pezzetto per uno!'],
  chiacchiere: ['Ma i miei numeri dove sono finiti?', 'Mescola, mescola!', 'Questo ce l\'aveva mia nonna, giuro.', 'Mi passate un mandarino?', 'Io ho una bella sensazione.', 'A me non esce niente, è una congiura!', 'Chi ha mangiato i fagioli delle cartelle?', 'Piano piano, ci arrivo anch\'io.', 'Il mio esce adesso, state a vedere.', 'Dai che questo giro è quello buono!'],
  fine: ['Bella partita! Un altro giro?', 'Rivincita subito, vi prego!', 'Io non mi alzo finché non rivinco.'],
};
let ultima = '';
function frase(tipo, dati = {}) {
  const f = FRASI[tipo];
  let s;
  do s = f[randomInt(f.length)]; while (s === ultima && f.length > 1);
  ultima = s;
  s = s.replace(/\{(\w+)\}/g, (_, k) => dati[k] || '');
  return s[0].toUpperCase() + s.slice(1);
}
module.exports = { frase };

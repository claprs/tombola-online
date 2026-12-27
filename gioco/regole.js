'use strict';
// Regole della tombola. Tutti gli importi sono in centesimi interi.
const { randomInt } = require('crypto');

const COSTO_CARTELLA = 20;
const SALDO_INIZIALE = 500;
const BASE_BANCO = 500;
const MAX_CARTELLE = 6;
const MIN_GIOCATORI = 2;
const MAX_GIOCATORI = 20;
const PREMI = [
  { nome: 'ambo', quanti: 2, percento: 10 },
  { nome: 'terno', quanti: 3, percento: 15 },
  { nome: 'quaterna', quanti: 4, percento: 20 },
  { nome: 'cinquina', quanti: 5, percento: 25 },
  { nome: 'tombola', quanti: 15, percento: 30 },
];

function mescola(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function numeriColonna(c) {
  const da = c === 0 ? 1 : c * 10;
  const a = c === 0 ? 9 : c === 8 ? 90 : c * 10 + 9;
  const r = [];
  for (let n = da; n <= a; n++) r.push(n);
  return r;
}

// Cartella: 3 righe x 9 colonne, 0 = casella vuota.
function creaCartella() {
  const conta = Array(9).fill(1);
  for (let resta = 6; resta > 0;) {
    const c = randomInt(9);
    if (conta[c] < 3) { conta[c]++; resta--; }
  }
  const liberi = [5, 5, 5];
  const righe = [0, 1, 2].map(() => Array(9).fill(0));
  const colonne = mescola([0, 1, 2, 3, 4, 5, 6, 7, 8]).sort((a, b) => conta[b] - conta[a]);
  for (const c of colonne) {
    // si riempiono prima le righe con più posti liberi: i conti tornano sempre
    const scelte = mescola([0, 1, 2]).sort((a, b) => liberi[b] - liberi[a]).slice(0, conta[c]).sort();
    const numeri = mescola(numeriColonna(c)).slice(0, conta[c]).sort((a, b) => a - b);
    scelte.forEach((r, i) => { righe[r][c] = numeri[i]; liberi[r]--; });
  }
  return righe;
}

function cartellaValida(k) {
  if (!Array.isArray(k) || k.length !== 3) return false;
  const visti = new Set();
  for (const r of k) {
    if (r.length !== 9 || r.filter(Boolean).length !== 5) return false;
    for (const n of r) if (n) { if (visti.has(n)) return false; visti.add(n); }
  }
  for (let c = 0; c < 9; c++) {
    const col = k.map(r => r[c]).filter(Boolean);
    const ok = numeriColonna(c);
    if (!col.length || col.some(n => !ok.includes(n))) return false;
    for (let i = 1; i < col.length; i++) if (col[i] <= col[i - 1]) return false;
  }
  return visti.size === 15;
}

// I primi quattro premi sono arrotondati per difetto; la tombola prende tutto il resto.
function dividiMontepremi(tot) {
  const v = PREMI.map(p => Math.floor(tot * p.percento / 100));
  v[4] = tot - v[0] - v[1] - v[2] - v[3];
  return v;
}

function dividiTra(valore, quanti) {
  const quota = Math.floor(valore / quanti);
  return { quota, resto: valore - quota * quanti };
}

// Restituisce le combinazioni vincenti di una cartella per il premio indicato.
function controlla(cartella, usciti, indicePremio) {
  const p = PREMI[indicePremio];
  if (p.nome === 'tombola') {
    const tutti = cartella.flat().filter(Boolean);
    return tutti.every(n => usciti.has(n)) ? { riga: -1, numeri: tutti } : null;
  }
  for (let r = 0; r < 3; r++) {
    const presi = cartella[r].filter(n => n && usciti.has(n));
    if (presi.length >= p.quanti) return { riga: r, numeri: presi };
  }
  return null;
}

module.exports = {
  COSTO_CARTELLA, SALDO_INIZIALE, BASE_BANCO, MAX_CARTELLE, MIN_GIOCATORI, MAX_GIOCATORI, PREMI,
  mescola, creaCartella, cartellaValida, dividiMontepremi, dividiTra, controlla,
};

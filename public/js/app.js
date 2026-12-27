// Interfaccia e collegamento con il server.
import * as X from './texture.js';
import * as C from './scena.js';
import * as S from './suoni.js';
import * as V from './voce.js';
import { SMORFIA, conArticolo, euro } from './smorfia.js';

const $ = s => document.querySelector(s), body = document.body;
const mem = {
  leggi(k, dove = localStorage) { try { return dove.getItem('tombola-' + k); } catch { return null; } },
  scrivi(k, v, dove = localStorage) { try { v === null ? dove.removeItem('tombola-' + k) : dove.setItem('tombola-' + k, v); } catch { /* memoria non disponibile */ } },
};
let sess; try { sess = window.sessionStorage; } catch { sess = undefined; }
const PREMIO_CON_ART = { ambo: "l'ambo", terno: 'il terno', quaterna: 'la quaterna', cinquina: 'la cinquina', tombola: 'la tombola' };
const maiusc = s => s[0].toUpperCase() + s.slice(1);

let ws, stato = null, scarto = 0, rttMin = 1e9, tentativi = 0, dentro = null, voluto = null, finito = false;
let fraseEvento = null, timerFrase, vista = 'cartelle', chiusoFine = 0, numeroInArrivo = false;

// ---------- collegamento ----------
function collega() {
  clearTimeout(collega.t);
  if (ws && ws.readyState < 2) return;
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  const mio = ws; ws.binaryType = 'arraybuffer';
  ws.onopen = () => { tentativi = 0; rttMin = 1e9; ping(); if (dentro) manda({ t: 'rientra', ...dentro, forza: true }); else if (voluto) manda(voluto); avviso(''); };
  ws.onmessage = e => { if (mio !== ws) return; if (typeof e.data === 'string') riceve(JSON.parse(e.data)); else V.audio(e.data); };
  ws.onclose = () => { if (mio !== ws || finito) return; tentativi++; if (dentro) { fraseEvento = null; frase(); } else if (tentativi > 1) avviso('Il server si sta svegliando: può volerci un minuto…'); collega.t = setTimeout(collega, Math.min(4000, 400 * tentativi)); };
}
const manda = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); else return false; return true; };
const collegato = () => ws && ws.readyState === 1;
function ping() { manda({ t: 'ping', c: performance.now() }); }
setInterval(() => { if (!document.hidden || dentro) ping(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!collegato()) collega(); else ping(); C.sveglia(); schermoAcceso(); } });
addEventListener('online', collega);
async function schermoAcceso() { try { if (dentro) await navigator.wakeLock.request('screen'); } catch { /* non supportato */ } }

function riceve(m) {
  switch (m.t) {
    case 'pong': { const r = performance.now() - m.c; if (r < rttMin) { rttMin = r; scarto = m.ora + r / 2 - Date.now(); } break; }
    case 'benvenuto':
      dentro = { codice: m.codice, token: m.token }; voluto = null;
      mem.scrivi('posto-' + m.codice, m.token); mem.scrivi('posto', JSON.stringify(dentro), sess);
      history.replaceState(null, '', '?stanza=' + m.codice); schermoAcceso();
      V.ricollega();
      if (!mem.leggi('guida')) { mem.scrivi('guida', '1'); guida(0); }
      break;
    case 'nonRientrato': dentro = null; mem.scrivi('posto', null, sess); if (stato || !m.esiste) tornaInizio(m.esiste ? '' : 'Questa stanza non c\'è più: creane una nuova.'); break;
    case 'giaDentro': $('#dentroTesto').textContent = `${m.nome} sta già giocando in un'altra finestra di questo dispositivo.`; $('#dDentro').showModal(); break;
    case 'sostituito': finito = true; dentro = null; stato = null; body.dataset.schermata = 'inizio'; avviso('Hai aperto il gioco in un\'altra finestra: continua lì.'); $('#modulo').querySelectorAll('input,button').forEach(b => { b.disabled = true; }); break;
    case 'uscito': break;
    case 'errore': voluto = null; if (stato) dici(m.testo, 3500); else avviso(m.testo); break;
    case 'stato': nuovoStato(m); break;
    case 'titolare': if (stato) dici(m.id === stato.io.id ? 'Ora il titolare sei tu!' : `Ora il titolare è ${m.nome}`, 3500); break;
    case 'acquisto': if (stato) { C.acquisto(m.id, m.id === stato.io.id); if (m.id === stato.io.id) S.legno(.3); } break;
    case 'inizio': dici('Si comincia! In palio c\'è l\'ambo', 2600); cambiaVista('cartelle'); break;
    case 'preparazione': preparazione(m); break;
    case 'estrazione': estrazione(m); break;
    case 'chiacchiera': fumetto(m); break;
    case 'regalo': dici('Avevi finito i soldi: la nonna ti regala 5,00 €', 5000); S.monete(6, .8); break;
    case 'microfono': if (stato && m.id !== stato.io.id) dici(m.attiva ? `${m.nome} ha acceso il microfono: ora si sente` : `${m.nome} ha spento il microfono`, 3000); if (!m.attiva) segnaParla(m.id, false); break;
    case 'segnale': V.segnale(m); break;
    case 'parla': segnaParla(m.id, m.v); break;
    case 'vittoria': vittoria(m); break;
  }
}

// ---------- eventi della partita ----------
const oraServer = () => Date.now() + scarto;
function preparazione(m) { // paniere, tamburi, pezzetto coperto
  numeroInArrivo = true; clearTimeout(estrazione.t); $('#didascalia').classList.remove('vedi'); comandi();
  const manca = Math.max(0, Math.min(8000, m.mostraAlle - oraServer())), per = PREMIO_CON_ART[m.premio];
  C.prepara(manca, m.attesi.length > 0);
  let t = 'Che numero sarà?';
  if (m.attesi.length) {
    const io = m.attesi.some(g => g.id === stato.io.id), altri = m.attesi.filter(g => g.id !== stato.io.id).map(g => g.nome);
    t = io ? (altri.length ? `Manca un numero per ${per}: a te e ${altri.length > 1 ? `ad altri ${altri.length}` : `a ${altri[0]}`}!` : `Ti manca un numero per ${per}!`) : altri.length > 2 ? `In ${altri.length} aspettano un numero per ${per}!` : `A ${altri.join(' e ')} manca un numero per ${per}!`;
  }
  dici(t, manca + 400);
}
function estrazione(m) {
  C.scopri(m.n, Math.max(0, Math.min(1500, m.mostraAlle - oraServer())), 2050, () => {
    numeroInArrivo = false;
    const s = SMORFIA[m.n]; $('#didascalia b').textContent = m.n; $('#didascalia span').textContent = maiusc(s);
    posaDidascalia(); $('#didascalia').classList.add('vedi');
    estrazione.t = setTimeout(() => $('#didascalia').classList.remove('vedi'), 2150);
    dici(`È uscito ${conArticolo(m.n)}`, 3600);
    S.parla(`${m.n}, ${s}`);
  });
}

// ---------- coprire i numeri: da soli o con il tocco ----------
let manuale = mem.leggi('copri') === 'tocco', toccati = new Set(), giroToccati = '';
function preparaTocchi() { // i fagioli messi a mano si ritrovano anche ricaricando la pagina
  const k = stato.codice + '-' + stato.io.id + '-' + stato.giro; if (k === giroToccati) return; giroToccati = k; toccati = new Set();
  try { const x = JSON.parse(mem.leggi('tocchi', sess)); if (x && x.k === k) toccati = new Set(x.v); } catch { /* niente */ }
  C.impostaMiei(manuale ? toccati : null);
}
function salvaTocchi() { mem.scrivi('tocchi', JSON.stringify({ k: giroToccati, v: [...toccati] }), sess); }
function impostaModo(tocco) {
  if (manuale && !tocco && stato) { toccati.clear(); } else if (!manuale && tocco && stato) stato.io.cartelle.forEach((k, i) => k.flat().forEach(n => { if (n && stato.estratti.includes(n)) toccati.add(i + ':' + n); }));
  manuale = tocco; mem.scrivi('copri', tocco ? 'tocco' : 'auto'); salvaTocchi(); C.impostaMiei(tocco ? toccati : null); segnaModo();
  if (stato) dici(tocco ? 'Quando esce un tuo numero, toccalo sulla cartella' : 'I numeri si coprono da soli', 3500);
}
function segnaModo() { document.querySelectorAll('.modo button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.m === 'tocco') === manuale)); }
function tocco(cosa, i, n) {
  if (cosa !== 'numero') return cambiaVista(cosa);
  if (!manuale || !stato || body.dataset.schermata !== 'partita' || toccati.has(i + ':' + n)) return;
  if (!stato.estratti.includes(n)) { dici(`${maiusc(conArticolo(n))} non è ancora uscito`, 1800); return; }
  C.copri(i, n); salvaTocchi(); if (navigator.vibrate) navigator.vibrate(12);
}

// ---------- chi parla ----------
const parlano = new Set();
function segnaParla(id, v) {
  if (v) parlano.add(id); else parlano.delete(id);
  const nomi = stato ? stato.giocatori.filter(g => parlano.has(g.id)).map(g => g.id === stato.io.id ? 'Tu' : g.nome) : [], p = $('#parlano');
  p.hidden = !nomi.length; p.textContent = nomi.length ? `${nomi.slice(0, 3).join(', ')} ${nomi.length > 1 || nomi[0] === 'Tu' ? (nomi.length > 1 ? 'parlano' : 'parli') : 'parla'}…` : ''; p.style.top = $('#alto').offsetHeight + 8 + 'px';
  S.abbassa([...parlano].some(x => stato && x !== stato.io.id));
}
function fumetto(m) {
  const f = $('#fumetto'); clearTimeout(fumetto.t); f.children[0].textContent = m.nome; f.children[1].textContent = m.testo; f.hidden = false; f.style.bottom = $('#basso').offsetHeight + 10 + 'px';
  fumetto.t = setTimeout(() => { f.hidden = true; }, 2600 + m.testo.length * 45); S.parlaClaude(m.testo);
}
function posaDidascalia() { // subito sotto il pezzetto di legno grande
  const a = $('#alto').offsetHeight, b = $('#basso').offsetHeight, h = innerHeight - a - b, r = Math.min(innerWidth * .3, h * .33, 190);
  $('#didascalia').style.top = a + h / 2 - 26 + r + 12 + 'px';
}
function fraseVittoria(m) {
  const io = m.vincitori.some(v => v.id === stato.io.id), n = m.vincitori.length, q = euro(m.quota);
  if (n === 1) return io ? `Hai fatto ${m.premio} e vinci ${q}!` : `${m.vincitori[0].nome} ha fatto ${m.premio} e vince ${q}`;
  const nomi = m.vincitori.map(v => v.id === stato.io.id ? 'tu' : v.nome).sort((a, b) => (b === 'tu') - (a === 'tu'));
  nomi[0] = maiusc(nomi[0]);
  const lista = nomi.length > 3 ? `${nomi.slice(0, 2).join(', ')} e altri ${nomi.length - 2}` : nomi.slice(0, -1).join(', ') + ' e ' + nomi.at(-1);
  return io ? `${lista} avete fatto ${m.premio}: ${q} a testa` : `${lista} hanno fatto ${m.premio}: ${q} a testa`;
}
function vittoria(m) {
  const f = fraseVittoria(m), io = m.vincitori.some(v => v.id === stato.io.id);
  $('#didascalia').classList.remove('vedi');
  body.classList.add('festeggia'); chiusoFine = Date.now() + m.durata;
  C.vittoria(m, stato.io.id);
  const v = $('#vittoria'); v.children[0].textContent = maiusc(m.premio) + '!'; v.children[1].textContent = m.vincitori.length === 1 ? `${io ? 'Hai vinto' : m.vincitori[0].nome + ' vince'} ${euro(m.quota)}` : `${euro(m.quota)} a testa`;
  const alto = $('#alto').offsetHeight, h = innerHeight - alto - $('#basso').offsetHeight, vert = innerHeight > innerWidth, n = Math.min(3, m.vincitori.length);
  if (vert) { const largo = Math.min(innerWidth * .93, h * .62 / n * 18.4 / 9); v.style.top = Math.min(alto + 18 + 9.6 * n * largo / 18.4, alto + h - 120) + 'px'; } else { const largo = Math.min(innerWidth * [.5, .4, .31][n - 1], h * .5 * 18.4 / 9); v.style.top = alto + h * .44 + 3.9 * largo / 18.4 + 10 + 'px'; }
  setTimeout(() => v.classList.add('vedi'), 350);
  setTimeout(() => { v.classList.remove('vedi'); body.classList.remove('festeggia'); disegna(); }, m.durata - 250);
  dici(f, m.durata); setTimeout(() => S.parla(f.replace(/(\d+),(\d\d) €/, (_, e, c) => `${+e ? e + (e === '1' ? ' euro' : ' euro') : ''}${+e && +c ? ' e ' : ''}${+c ? +c + ' centesimi' : ''}`)), 500);
}

// ---------- frase in alto ----------
function dici(testo, ms) { fraseEvento = testo; clearTimeout(timerFrase); timerFrase = setTimeout(() => { fraseEvento = null; frase(); }, ms); frase(); }
function frase() {
  const f = $('#frase'), t = testoFrase(); if (f.textContent === t) return;
  f.textContent = t; f.classList.remove('nuova'); void f.offsetWidth; f.classList.add('nuova');
}
function testoFrase() {
  if (!stato) return '';
  if (!collegato()) return 'Connessione persa: sto rientrando…';
  if (fraseEvento) return fraseEvento;
  const s = stato, tit = s.titolare === s.io.id, nomeTit = (s.giocatori.find(g => g.id === s.titolare) || {}).nome || 'il titolare';
  const n = s.io.cartelle.length, vendute = s.giocatori.reduce((a, g) => a + g.cartelle, 0);
  if (s.fase === 'attesa') {
    if (!n && s.io.saldo >= 20) return 'Compra le tue cartelle';
    if (tit && s.giocatori.length < 2) return `Invita gli altri con il codice ${s.codice}`;
    if (tit && vendute) return 'Quando siete pronti, inizia la partita';
    if (!n) return 'Hai finito i soldi: questo giro guardi';
    return `Aspetta che ${nomeTit} inizi la partita`;
  }
  if (s.fase === 'partita') {
    if (s.auto.attiva) return manuale && n ? 'Se hai il numero, toccalo sulla cartella' : 'I numeri escono da soli: guarda le tue cartelle';
    if (tit) return manuale && s.estratti.length ? 'Copri i tuoi numeri, poi premi "Estrai"' : 'Premi "Estrai"';
    if (!n) return 'Il giro è già iniziato: giochi al prossimo';
    if (s.premioCorrente > 0 && C.quasi(s).length) return `Ti manca un numero per ${PREMIO_CON_ART[s.premi[s.premioCorrente].nome]}!`;
    return s.estratti.length ? `Aspetta che ${nomeTit} estragga` : 'Aspetta che il titolare estragga';
  }
  return tit ? 'Giro finito: puoi iniziarne uno nuovo' : `Giro finito: aspetta che ${nomeTit} ne inizi uno nuovo`;
}

// ---------- disegno dell'interfaccia ----------
function nuovoStato(m) {
  if (rttMin > 1e8) scarto = m.ora - Date.now();
  const primo = !stato; stato = m; dentro && (dentro.codice = m.codice);
  if (primo) { fraseEvento = null; vista = 'cartelle'; C.pulisci(); }
  if (m.tessera) mem.scrivi('borsa-' + m.io.nome.toLowerCase(), m.tessera);
  preparaTocchi(); V.aggiorna(m); for (const id of [...parlano]) if (!m.giocatori.some(g => g.id === id && g.voce && g.connesso)) segnaParla(id, false);
  disegna(); misura(); C.aggiorna(m); if (primo) { segnaVista(); C.impostaVista('cartelle'); }
}
function disegna() {
  if (!stato) return;
  const s = stato, tit = s.titolare === s.io.id, festa = Date.now() < chiusoFine - 300;
  const sch = s.fase === 'attesa' ? 'attesa' : s.fase === 'fine' && !festa ? 'fine' : 'partita';
  if (sch !== body.dataset.schermata) { body.dataset.schermata = sch; if (sch === 'attesa') { cambiaVista('cartelle'); } }
  body.classList.toggle('titolare', tit);
  $('#mieiSoldi').textContent = euro(s.io.saldo);
  if ($('#montepremi').textContent !== euro(s.montepremi)) { $('#montepremi').textContent = euro(s.montepremi); }
  const p = s.premi[s.premioCorrente];
  $('#palioNome').textContent = p ? `In palio: ${p.nome}` : 'Premi finiti'; $('#palioValore').textContent = p ? euro(p.valore) : '–';
  $('#codice').textContent = s.codice;
  const claude = s.giocatori.some(g => g.bot); $('#bClaude').textContent = claude ? '− Claude' : '+ Claude'; $('#bClaude').hidden = !tit; $('#mClaude').hidden = !tit || s.fase !== 'attesa'; $('#mClaude').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'si') === claude));
  const n = s.io.cartelle.length;
  $('#quante').textContent = n >= 6 ? 'Ne hai 6: è il massimo' : s.io.saldo < 20 ? 'Soldi finiti' : `0,20 € · ne hai ${n}/6`;
  $('#bCompra').disabled = n >= 6 || s.io.saldo < 20;
  $('#bAvvia').disabled = s.giocatori.length < 2 || !s.giocatori.some(g => g.cartelle);
  const nt = s.giocatori.find(g => g.id === s.titolare); $('#chiTitolare').textContent = nt ? `★ Titolare: ${nt.nome}` : '';
  const u = s.estratti.slice(-5).reverse(), box = $('#ultimi');
  if (box.dataset.k !== u.join()) { box.dataset.k = u.join(); box.replaceChildren(...u.map(n => { const c = X.tela(112, 112); X.disegnaPezzo(c.getContext('2d'), 56, 56, 55, n); c.setAttribute('role', 'img'); c.setAttribute('aria-label', n); return c; })); }
  comandi(); elenco(); $('#fine').hidden = sch !== 'fine';
  if (sch === 'fine') classifica(tit, nt);
  frase();
}
let timerSblocco;
function comandi() {
  if (!stato) return;
  const s = stato, b = $('#bEstrai'), attesa = s.sbloccoAlle - oraServer(), a = s.auto;
  b.textContent = a.attiva ? 'Pausa' : 'Estrai';
  b.disabled = !a.attiva && (attesa > 0 || numeroInArrivo || s.fase !== 'partita');
  clearTimeout(timerSblocco); if (attesa > 0) timerSblocco = setTimeout(comandi, attesa + 30);
  $('#auto').querySelectorAll('button').forEach(x => { const v = a.attiva && +x.dataset.s === a.secondi; x.classList.toggle('acceso', v); x.setAttribute('aria-pressed', v); });
}
function voce(g, tag, extra) {
  const li = document.createElement('li'), sp = document.createElement('span'), b = document.createElement('b'), sm = document.createElement('small');
  sp.textContent = g.nome + (g.id === stato.io.id ? ' (tu)' : ''); sm.textContent = extra; b.textContent = euro(g.saldo);
  if (g.id === stato.io.id) li.className = 'io'; if (!g.connesso) li.classList.add('assente');
  if (tag) { const i = document.createElement('i'); i.textContent = tag; li.append(i); } li.append(sp, sm, b); return li;
}
function elenco() { $('#elenco').replaceChildren(...stato.giocatori.map(g => voce(g, '', [g.id === stato.titolare && 'titolare', g.bot && 'automatico', g.voce && 'microfono acceso', !g.connesso && 'scollegato', g.cartelle === 1 ? '1 cartella' : g.cartelle + ' cartelle'].filter(Boolean).join(' · ')))); }
function classifica(tit, nt) {
  const o = [...stato.giocatori].sort((a, b) => b.saldo - a.saldo); let pos = 0, prec = -1;
  $('#classifica').replaceChildren(...o.map((g, i) => { if (g.saldo !== prec) { pos = i + 1; prec = g.saldo; } return voce(g, pos + '°', g.vinto ? `+${euro(g.vinto)}` : ''); }));
  $('#bNuovo').hidden = !tit;
  $('#fineTesto').textContent = 'Ecco quanto ha ciascuno adesso' + (stato.riporto ? `. ${euro(stato.riporto)} avanzati passano al prossimo giro` : '');
  $('#fineAttesa').textContent = tit ? '' : `Aspetta che ${nt ? nt.nome : 'il titolare'} inizi un nuovo giro.`;
}
function misura() {
  const w = innerWidth, h = innerHeight, comp = Math.min(w, h) < 560 || w / h < 1;
  body.classList.toggle('ampio', !comp); body.classList.toggle('basso-schermo', comp && w >= h);
  const dentroG = body.dataset.schermata !== 'inizio';
  C.ridimensiona({ alto: dentroG ? $('#alto').offsetHeight : 0, basso: dentroG ? $('#basso').offsetHeight : 0 });
}
addEventListener('resize', misura);
new ResizeObserver(misura).observe($('#alto')); new ResizeObserver(misura).observe($('#basso'));

function segnaVista() { $('#viste').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === vista)); }
function cambiaVista(v) { if (v === 'giocatori') { $('#dGiocatori').showModal(); return; } vista = v; segnaVista(); C.impostaVista(v); }

function avviso(t) { const a = $('#avviso'); a.textContent = t; a.hidden = !t; }
function tornaInizio(t) {
  V.azzera(); segnaMic(); parlano.clear(); $('#parlano').hidden = true; $('#fumetto').hidden = true; S.basta();
  stato = null; dentro = null; giroToccati = ''; body.dataset.schermata = 'inizio'; body.classList.remove('titolare'); $('#fine').hidden = true;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  history.replaceState(null, '', location.pathname); $('#zonaCrea').hidden = false; $('#cod').value = ''; avviso(t || ''); mostraDemo(); mostraTasca();
}
function mostraTasca() { // quanti soldi ha già chi torna a giocare
  const t = (mem.leggi('borsa-' + $('#nome').value.trim().toLowerCase()) || '').split('.');
  $('#tasca').textContent = t.length === 4 ? `Bentornato! In tasca hai ${euro(+t[2])} (soldi finti, salvati su questo dispositivo).` : 'Soldi finti, solo per gioco: si parte con 5,00 € e restano salvati su questo dispositivo.';
}

// ---------- comandi ----------
function entraIn(m) {
  const nome = $('#nome').value.trim();
  if (!nome) { avviso('Prima scrivi il tuo nome.'); $('#nome').focus(); return; }
  if (m.t === 'entra' && m.codice.length !== 4) { avviso('Il codice ha 4 lettere: chiedilo a chi ha creato la stanza.'); $('#cod').focus(); return; }
  mem.scrivi('nome', nome); avviso(''); const r = { ...m, nome, borsa: mem.leggi('borsa-' + nome.toLowerCase()) || undefined };
  if (!manda(r)) { voluto = r; avviso('Mi collego al server…'); collega(); }
}
$('#bCrea').onclick = () => entraIn({ t: 'crea' });
$('#modulo').onsubmit = e => { e.preventDefault(); if (!$('#cod').value.trim() && !$('#zonaCrea').hidden && document.activeElement === $('#nome')) return $('#nome').blur(); entraIn({ t: 'entra', codice: $('#cod').value.trim().toUpperCase() }); };
$('#bCompra').onclick = () => manda({ t: 'compra' });
$('#bAvvia').onclick = () => manda({ t: 'avvia' });
$('#bEstrai').onclick = () => { if (stato.auto.attiva) manda({ t: 'auto', attiva: false, secondi: stato.auto.secondi }); else { $('#bEstrai').disabled = true; manda({ t: 'estrai' }); setTimeout(comandi, 1500); } };
$('#auto').onclick = e => { const s = +e.target.dataset.s; if (s) manda({ t: 'auto', attiva: !(stato.auto.attiva && stato.auto.secondi === s), secondi: s }); };
$('#bNuovo').onclick = () => manda({ t: 'nuovoGiro' });
$('#viste').onclick = e => { if (e.target.dataset.v) cambiaVista(e.target.dataset.v); };
$('#bInvita').onclick = async () => {
  const url = location.origin + location.pathname + '?stanza=' + stato.codice, text = `Gioca a tombola con noi! Codice della stanza: ${stato.codice}`;
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: 'Tombola', text, url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); dici('Link copiato: mandalo agli altri', 3500); } catch { prompt('Copia questo link e mandalo agli altri:', url); }
};
function chiediUscita() { $('#esciTesto').textContent = stato.fase === 'partita' ? 'Le tue cartelle restano in gioco fino alla fine del giro.' : 'Se rientri da questo dispositivo ritrovi i tuoi soldi.'; $('#dEsci').returnValue = ''; $('#dEsci').showModal(); }
$('#dEsci').onclose = () => { if ($('#dEsci').returnValue === 'si') { manda({ t: 'esci' }); mem.scrivi('posto', null, sess); tornaInizio(); } };
$('#dDentro').onclose = e => { const c = $('#cod').value.toUpperCase(); if (e.target.returnValue === 'si') manda({ t: 'rientra', codice: c, token: mem.leggi('posto-' + c), forza: true }); };
const ICO = { };
Object.assign(ICO, { mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>', micNo: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M4 4l16 16"/></svg>', menu: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>' });
let voceOn = mem.leggi('voce') !== 'no', suoniOn = mem.leggi('suoni') !== 'no';
function segnaVoce() { S.impostaVoce(voceOn); S.impostaSuoni(suoniOn); for (const [id, v] of [['#mVoce', voceOn], ['#mSuoni', suoniOn]]) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'si') === v)); }
$('#mVoce').onclick = e => { if (!e.target.dataset.v) return; voceOn = e.target.dataset.v === 'si'; mem.scrivi('voce', voceOn ? 'si' : 'no'); segnaVoce(); if (voceOn && S.voceMancante()) dici('Questo dispositivo non ha una voce italiana', 3000); };
$('#mSuoni').onclick = e => { if (!e.target.dataset.v) return; suoniOn = e.target.dataset.v === 'si'; mem.scrivi('suoni', suoniOn ? 'si' : 'no'); segnaVoce(); S.legno(1); };
document.querySelectorAll('.modo').forEach(x => { x.onclick = e => { if (e.target.dataset.m) impostaModo(e.target.dataset.m === 'tocco'); }; });
$('#bClaude').onclick = () => manda({ t: 'claude', attiva: !stato.giocatori.some(g => g.bot) });
$('#mClaude').onclick = e => { if (e.target.dataset.v) manda({ t: 'claude', attiva: e.target.dataset.v === 'si' }); };
$('#bMenu').innerHTML = ICO.menu; $('#bMenu').onclick = () => { $('#dMenu').returnValue = ''; $('#dMenu').showModal(); };
$('#dMenu').onclose = () => { if ($('#dMenu').returnValue === 'esci') chiediUscita(); };
function segnaMic() { const b = $('#bMic'), v = V.acceso(); b.innerHTML = v ? ICO.mic : ICO.micNo; b.classList.toggle('acceso', v); b.setAttribute('aria-label', v ? 'Spegni il microfono' : 'Accendi il microfono'); }
let micInCorso = false;
$('#bMic').onclick = async () => {
  if (micInCorso) return; micInCorso = true;
  try {
    if (V.acceso()) { V.spegni(); dici('Microfono spento', 2000); } else { await V.accendi(); if (!stato) V.spegni(false); else dici('Microfono acceso: gli altri ti sentono', 3000); }
  } catch { dici('Per parlare devi permettere l\'uso del microfono', 4000); }
  micInCorso = false; segnaMic();
};
V.prepara({ manda, mandaBin: b => { if (collegato() && ws.bufferedAmount < 40000) ws.send(b); } });
segnaMic(); segnaVoce(); segnaModo(); $('#nome').addEventListener('input', () => mostraTasca());
$('#bGuida').onclick = () => guida(0);
addEventListener('pointerdown', () => { S.sblocca(); S.sbloccaVoce(); }, true); addEventListener('keydown', () => { S.sblocca(); S.sbloccaVoce(); }, true);

// ---------- guida in 4 passaggi, con disegni ----------
const ESEMPIO = [[3, 0, 21, 0, 45, 0, 62, 77, 0], [0, 14, 0, 33, 0, 58, 0, 79, 90], [8, 0, 27, 0, 49, 0, 66, 0, 85]];
const PASSI = [
  ['Compra le cartelle', 'Ogni cartella costa 0,20 € (soldi finti). Puoi averne fino a 6. Quello che spendete finisce nel montepremi.'],
  ['Esce un numero', 'Il titolare preme "Estrai". Il numero esce coperto, poi si gira: tutti lo vedono nello stesso momento.'],
  ['Copri i numeri', 'Se hai quel numero, un fagiolo lo copre. Se preferisci, puoi toccarlo tu. Riga illuminata: manca un numero solo!'],
  ['Vinci i premi', 'Sulla stessa riga: 2 numeri ambo, 3 terno, 4 quaterna, 5 cinquina. Tutta la cartella: tombola! Le vincite le controlla il gioco.'],
];
function guida(i) {
  const d = $('#dGuida'), x = $('#disegno').getContext('2d'); d.dataset.i = i; if (!d.open) d.showModal();
  d.querySelector('h2').textContent = PASSI[i][0]; d.querySelector('p').textContent = PASSI[i][1];
  $('#punti').innerHTML = PASSI.map((_, k) => `<i class="${k === i ? 'qui' : ''}"></i>`).join(''); $('#gInd').disabled = i === 0; $('#gAv').textContent = i === 3 ? 'Capito!' : 'Avanti';
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(X.panno(256).col, 'repeat'); x.fillRect(0, 0, 640, 400);
  const v = x.createRadialGradient(320, 170, 80, 320, 200, 420); v.addColorStop(0, 'rgba(255,200,120,.22)'); v.addColorStop(1, 'rgba(20,0,0,.6)'); x.fillStyle = v; x.fillRect(0, 0, 640, 400);
  const om = (b, y) => { x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = b; x.shadowOffsetY = y; }, no = () => { x.shadowColor = 'transparent'; };
  const stampa = (c, px, py, w, r = 0) => { x.save(); x.translate(px, py); x.rotate(r); om(16, 9); x.drawImage(c, -w / 2, -c.height / c.width * w / 2, w, c.height / c.width * w); x.restore(); no(); };
  const cartella = (o, t = 0) => { const c = X.tela(1000, 397); X.disegnaCartella(c.getContext('2d'), 1000, ESEMPIO, t, o); return c; };
  const moneta = (px, py, r, val) => { const c = X.tela(256, 256); X.disegnaMoneta(c.getContext('2d'), 128, 128, 127, val); stampa(c, px, py, r * 2); };
  const pezzo = (px, py, r, n) => { const c = X.tela(400, 400); X.disegnaPezzo(c.getContext('2d'), 200, 200, 199, n); stampa(c, px, py, r * 2, -.08); };
  const fagiolo = (px, py, r) => { x.save(); x.translate(px, py); x.rotate(r); om(5, 4); const g = x.createRadialGradient(-6, -8, 2, 0, 0, 24); g.addColorStop(0, '#f0d3b4'); g.addColorStop(1, '#a9744f'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 21, 13, 0, 0, 7); x.fill(); no(); x.fillStyle = 'rgba(120,20,32,.75)'; for (const [a, b, l] of [[-9, 3, 5], [3, -5, 7], [9, 4, 4], [-3, 7, 4], [-13, -3, 3]]) { x.beginPath(); x.ellipse(a, b, l, 2.2, .3, 0, 7); x.fill(); } x.restore(); };
  const cella = (r, c, w, ox, oy) => { const u = w / 18.4, K = X.CARTELLA; return [ox + (K.mx + (c + .5) * K.cw) * u, oy + (K.my + (r + .5) * K.ch) * u]; };
  if (i === 0) { stampa(cartella({}, 1), 360, 135, 500, .05); stampa(cartella({}, 0), 330, 250, 520, -.03); moneta(105, 325, 62, 20); }
  if (i === 1) { pezzo(320, 170, 135, 77); x.fillStyle = '#fff3d3'; om(8, 3); x.font = `900 44px ${X.FONT}`; x.textAlign = 'center'; x.fillText('Le gambe delle donne', 320, 368); no(); }
  if (i === 2) { const w = 600, ox = 20, oy = 80; stampa(cartella({}, 0), 320, oy + w * .1984, w); const u = w / 18.4, y0 = oy + (.45 + 6.4 / 3) * u; x.save(); x.shadowColor = '#ffc21a'; x.shadowBlur = 24; x.strokeStyle = '#ffb400'; x.lineWidth = 9; x.strokeRect(ox + 6, y0, w - 12, 6.4 / 3 * u); x.restore(); x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#ffdc5a'; x.fillRect(ox + 6, y0, w - 12, 6.4 / 3 * u); x.restore(); for (const [r, c, a] of [[1, 1, .3], [1, 3, -.2], [1, 5, .4], [1, 7, 3]]) { const [px, py] = cella(r, c, w, ox, oy); fagiolo(px + 3, py + 22, a); } [14, 33, 58, 79].forEach((n, k) => pezzo(185 + k * 92, 350, 40, n)); }
  if (i === 3) { stampa(cartella({ evidenzia: new Set([14, 33, 58, 79, 90]) }), 320, 135, 590, -.02); [[60, 325, 46, 200], [148, 345, 41, 100], [585, 328, 43, 50], [500, 348, 39, 20]].forEach(a => moneta(...a)); x.fillStyle = '#ffd560'; om(8, 4); x.font = `900 50px ${X.FONT}`; x.textAlign = 'center'; x.fillText('Cinquina!', 325, 322); no(); }
}
$('#gAv').onclick = () => { const i = +$('#dGuida').dataset.i; i === 3 ? $('#dGuida').close() : guida(i + 1); };
$('#gInd').onclick = () => guida(Math.max(0, +$('#dGuida').dataset.i - 1));

// ---------- avvio ----------
function mostraDemo() {
  C.pulisci();
  const K2 = [[0, 12, 25, 0, 41, 0, 63, 0, 88], [5, 0, 0, 37, 46, 54, 0, 71, 0], [9, 18, 0, 39, 0, 59, 0, 74, 0]];
  C.aggiorna({ fase: 'attesa', io: { id: 0, saldo: 500, cartelle: [ESEMPIO, K2] }, giocatori: ['Nonna Rosa', 'Zio Pino', 'Maria', 'Luca'].map((nome, i) => ({ id: i + 1, nome, saldo: [620, 480, 550, 410][i], connesso: true })), titolare: 1, nelPiatto: 1100, montepremi: 1100, premioCorrente: 0, estratti: [14, 45, 77, 33, 5, 71, 88, 62, 27], premi: [110, 165, 220, 275, 330].map((valore, i) => ({ nome: ['ambo', 'terno', 'quaterna', 'cinquina', 'tombola'][i], valore, vincitori: [] })) }, true);
  C.aggiornaVista(true);
}
(async () => {
  const urla = (c, n) => `url(${c.toDataURL('image/' + (n || 'png'), .9)})`, st = document.documentElement.style;
  st.setProperty('--carta', urla(X.carta([239, 225, 194], 2), 'jpeg')); st.setProperty('--foglio', urla(X.carta([247, 240, 222], 6), 'jpeg'));
  const l = X.tela(256, 128), lx = l.getContext('2d'), g = X.caso(2); lx.fillStyle = '#f2e6d8'; lx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 90; i++) { const y = g() * 128, a = 2 + g() * 5; lx.strokeStyle = `rgba(90,50,20,${.05 + g() * .16})`; lx.lineWidth = .5 + g() * 1.6; lx.beginPath(); for (let x = 0; x <= 256; x += 16) lx.lineTo(x, y + Math.sin(x / 256 * Math.PI * 2 + i) * a); lx.stroke(); }
  st.setProperty('--legno', urla(l, 'jpeg'));
  try { await Promise.race([Promise.all(['900 20px Besley', '700 20px Besley', '500 20px Besley', '700 20px Caveat'].map(f => document.fonts.load(f, 'Aa0€'))), new Promise(r => setTimeout(r, 4000))]); } catch { /* si usano i caratteri di sistema */ }
  X.disegnaMoneta($('#monetina').getContext('2d'), 48, 48, 47, 20);
  if (!C.avviaScena($('#scena'), tocco)) { avviso('Questo browser non riesce a mostrare il tavolo in 3D: prova con Chrome, Safari o Edge aggiornati.'); return; }
  misura(); mostraDemo();
  $('#nome').value = mem.leggi('nome') || ''; mostraTasca();
  const c = (new URLSearchParams(location.search).get('stanza') || '').toUpperCase().slice(0, 4);
  let mio = null; try { mio = JSON.parse(mem.leggi('posto', sess)); } catch { /* niente */ }
  if (c) { $('#cod').value = c; $('#zonaCrea').hidden = true; }
  if (mio && (!c || mio.codice === c)) dentro = mio; // stessa finestra ricaricata: si rientra subito
  else if (c && mem.leggi('posto-' + c)) voluto = { t: 'rientra', codice: c, token: mem.leggi('posto-' + c) };
  collega();
  if (location.search.includes('qualita')) window._tombola = { stato: () => stato, C, V }; // solo per le prove
})();

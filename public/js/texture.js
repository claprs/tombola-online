// Tutte le superfici del gioco sono disegnate qui, pixel per pixel, senza immagini esterne.
const TAU = Math.PI * 2;
export const FONT = 'Besley, Rockwell, Georgia, serif';
export const MANO = 'Caveat, "Segoe Print", "Bradley Hand", cursive';

export function caso(seme) { // generatore casuale ripetibile
  let a = seme >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const GR = new Float32Array(65536);
{ const r = caso(7); for (let i = 0; i < 65536; i++) GR[i] = r(); }
export function rumore(x, y, px = 256, py = 256) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = GR[y0 * 256 + x0], b = GR[y0 * 256 + x1], c = GR[y1 * 256 + x0], d = GR[y1 * 256 + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function tela(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function pixel(w, h, fn) {
  const c = tela(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, o = [0, 0, 0];
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) { fn(k, j, o); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  return c;
}

// Assi di noce con anelli, venature sottili, nodi e fughe. Restituisce colore e rilievo.
export function legnoTavolo(n) {
  const r = caso(21), assi = 4, info = [];
  for (let i = 0; i < assi; i++) info.push({ o: r() * 90, t: .82 + r() * .34, kx: r(), ky: .25 + r() * .5, s: r() * 200 });
  const rilievo = tela(n, n), rx = rilievo.getContext('2d'), rim = rx.createImageData(n, n);
  const col = pixel(n, n, (x, y, o) => {
    const v = y / n * assi, a = Math.min(assi - 1, v | 0), fv = v - a, p = info[a], u = x / n;
    let dx = Math.abs(u - p.kx); if (dx > .5) dx = 1 - dx;
    const nodo = Math.exp(-(dx * dx * 260 + (fv - p.ky) ** 2 * 70));
    const onda = rumore(u * 4, fv * 2 + p.o, 4) * 1.5 + rumore(u * 12, fv * 5 + p.o, 12) * .35;
    const anelli = .5 + .5 * Math.sin((fv * 7 + onda * 1.9 + nodo * 4.2) * TAU);
    const fibra = rumore(u * 24, fv * 210 + p.s, 24);
    const poro = rumore(u * 64, fv * 330 + p.s, 64);
    let l = .42 + anelli * .26 + fibra * .26 - (poro > .8 ? .1 : 0) - nodo * .32 + (rumore(u * 3, fv + p.o, 3) - .5) * .22;
    const fuga = Math.min(fv, 1 - fv) * n / assi;
    const f = fuga < 2.2 ? .25 : fuga < 5 ? .8 : 1;
    l *= p.t * f;
    o[0] = 22 + l * 118; o[1] = 10 + l * 64; o[2] = 4 + l * 32;
    const g = Math.max(0, Math.min(255, (f * .55 + fibra * .28 + anelli * .1 - (poro > .8 ? .12 : 0)) * 255)), i = (y * n + x) * 4;
    rim.data[i] = rim.data[i + 1] = rim.data[i + 2] = g; rim.data[i + 3] = 255;
  });
  rx.putImageData(rim, 0, 0);
  return { col, rilievo };
}

// Panno rosso: trama di fili incrociati (piastrella ripetibile).
export function panno(n) {
  const fili = 48, rilievo = tela(n, n), rx = rilievo.getContext('2d'), rim = rx.createImageData(n, n);
  const col = pixel(n, n, (x, y, o) => {
    const u = x / n * fili, v = y / n * fili, iu = u | 0, iv = v | 0, sopra = (iu + iv) & 1;
    const a = Math.sin((u - iu) * Math.PI), b = Math.sin((v - iv) * Math.PI);
    const h = sopra ? a * (.55 + .45 * b) : b * (.55 + .45 * a);
    const t = GR[(sopra ? iu : iv + 100) * 7 % 65536];
    const m = rumore(x / n * 6, y / n * 6, 6, 6), pelo = rumore(x / n * 128, y / n * 128, 128, 128);
    const l = .5 + h * .42 + (t - .5) * .22 + (m - .5) * .16 + (pelo - .5) * .2;
    o[0] = 40 + l * 142; o[1] = 4 + l * 17; o[2] = 8 + l * 20;
    const i = (y * n + x) * 4; rim.data[i] = rim.data[i + 1] = rim.data[i + 2] = (h * .8 + pelo * .2) * 255; rim.data[i + 3] = 255;
  });
  rx.putImageData(rim, 0, 0);
  return { col, rilievo };
}

// Bordo dorato ricamato del panno.
export function gallone() {
  const c = tela(256, 64), x = c.getContext('2d');
  x.fillStyle = '#7c1015'; x.fillRect(0, 0, 256, 64);
  for (const y of [7, 57]) for (let i = 0; i < 256; i += 8) { x.strokeStyle = i % 16 ? '#e2b85a' : '#b9862f'; x.lineWidth = 5; x.beginPath(); x.moveTo(i, y + 4); x.lineTo(i + 8, y - 4); x.stroke(); }
  for (let i = 0; i < 4; i++) {
    x.save(); x.translate(32 + i * 64, 32); x.strokeStyle = '#ecc874'; x.lineWidth = 2.6; x.lineCap = 'round';
    for (let k = 0; k < 6; k++) { x.rotate(TAU / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 15); x.moveTo(-4, 13); x.lineTo(0, 8); x.lineTo(4, 13); x.stroke(); }
    x.restore();
  }
  return c;
}

const carte = new Map();
export function carta(tono = [243, 232, 206], seme = 1, n = 256) { // fibra di cartoncino, ripetibile
  const k = tono.join() + seme;
  if (!carte.has(k)) {
    carte.set(k, pixel(n, n, (x, y, o) => {
      const m = (rumore(x / n * 5 + seme * 9, y / n * 5, 256, 5) - .5) * 14 + (rumore(x / n * 90, y / n * 90, 90, 90) - .5) * 13 + (rumore(x / n * 20, y / n * 128, 20, 128) - .5) * 9;
      o[0] = tono[0] + m; o[1] = tono[1] + m * 1.05; o[2] = tono[2] + m * 1.25;
    }));
  }
  return carte.get(k);
}
function riempi(x, img, w, h) { x.fillStyle = x.createPattern(img, 'repeat'); x.fillRect(0, 0, w, h); }

function consuma(x, w, h, seme, forza = 1) { // bordi strofinati, angoli stanchi, piccole macchie
  const r = caso(seme * 77 + 5);
  x.save();
  for (let i = 0; i < 260 * forza; i++) {
    const lato = r() * 4 | 0, t = r(), p = r() ** 3 * h * .03;
    const px = lato < 2 ? t * w : lato === 2 ? p : w - p, py = lato === 0 ? p : lato === 1 ? h - p : t * h;
    x.fillStyle = r() < .55 ? `rgba(255,250,236,${.25 + r() * .5})` : `rgba(96,66,34,${r() * .3})`;
    x.beginPath(); x.ellipse(px, py, h * (.003 + r() * .009), h * (.0015 + r() * .0035), lato < 2 ? 0 : Math.PI / 2, 0, TAU); x.fill();
  }
  for (const [a, b] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const g = x.createRadialGradient(a, b, 0, a, b, h * (.09 + r() * .07));
    g.addColorStop(0, 'rgba(110,76,40,.55)'); g.addColorStop(1, 'rgba(110,76,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(120,80,30,.07)'); g.addColorStop(.5, 'rgba(120,80,30,0)'); g.addColorStop(1, 'rgba(120,80,30,.1)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.restore();
}

export const TINTE = [
  { s: '#1f5c3d', c: '#5f9a78' }, { s: '#8f1d22', c: '#c96a5f' }, { s: '#1d4777', c: '#6d95bd' },
  { s: '#8a5a12', c: '#d3a24a' }, { s: '#5a2a66', c: '#a07bab' }, { s: '#1c5f66', c: '#67a3a6' },
];
export const CARTELLA = { L: 18.4, A: 7.3, mx: .5, my: .45, cw: 17.4 / 9, ch: 6.4 / 3 }; // misure in "centimetri"

export function disegnaCartella(x, w, celle, tinta = 0, { evidenzia = null, usciti = null } = {}) {
  const u = w / CARTELLA.L, h = CARTELLA.A * u, T = TINTE[tinta % 6], { mx, my, cw, ch } = CARTELLA;
  riempi(x, carta(), w, h);
  x.fillStyle = T.s; x.fillRect(.16 * u, .16 * u, w - .32 * u, h - .32 * u);
  x.save(); x.globalAlpha = .16; riempi(x, carta([255, 255, 255], 3), w, h); x.restore();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
    const X = (mx + c * cw) * u, Y = (my + r * ch) * u, W = cw * u, H = ch * u, n = celle[r][c], g = .045 * u;
    x.save();
    x.beginPath(); x.rect(X + g, Y + g, W - 2 * g, H - 2 * g); x.clip();
    if (n) {
      x.translate(X, Y); riempi(x, carta([250, 242, 221], 2), W, H);
      if (evidenzia && evidenzia.has(n)) {
        x.fillStyle = '#ffcf33'; x.fillRect(0, 0, W, H);
        x.strokeStyle = '#c3161c'; x.lineWidth = .16 * u; x.beginPath(); x.ellipse(W / 2, H / 2, W * .43, H * .43, -.2, 0, TAU); x.stroke();
      } else if (usciti && usciti.has(n)) { x.fillStyle = 'rgba(214,160,60,.35)'; x.fillRect(0, 0, W, H); }
      x.fillStyle = '#0b0806'; x.font = `900 ${1.5 * u}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(n, W / 2, H * .53, W * .92);
    } else {
      x.fillStyle = T.c; x.fillRect(X, Y, W, H);
      x.strokeStyle = 'rgba(255,248,225,.5)'; x.lineWidth = .05 * u;
      const cx = X + W / 2, cy = Y + H / 2;
      for (const k of [.78, .5]) { x.beginPath(); x.moveTo(cx, cy - H * k / 2); x.lineTo(cx + W * k / 2, cy); x.lineTo(cx, cy + H * k / 2); x.lineTo(cx - W * k / 2, cy); x.closePath(); x.stroke(); }
      x.fillStyle = 'rgba(255,248,225,.6)'; x.beginPath(); x.arc(cx, cy, .13 * u, 0, TAU); x.fill();
    }
    x.restore();
  }
  consuma(x, w, h, celle[0].join('') % 997 + tinta + 1);
}

// Pezzetto di legno: faccia tonda con il numero inciso e dipinto.
export function disegnaPezzo(x, cx, cy, r, n, rilievo) {
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip();
  if (rilievo) { x.fillStyle = '#b4b4b4'; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); } else {
    const q = caso(n * 13 + 3), g = x.createLinearGradient(cx - r, cy, cx + r, cy), t = q() * 14;
    g.addColorStop(0, `rgb(${224 - t},${184 - t},${128 - t})`); g.addColorStop(.5, `rgb(${240 - t},${205 - t},${150 - t})`); g.addColorStop(1, `rgb(${214 - t},${172 - t},${115 - t})`);
    x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    const ox = cx + (q() - .5) * r * 3, oy = cy + r * (1.2 + q() * 2);
    x.lineWidth = r * .022;
    for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(122,74,28,${.1 + q() * .26})`; x.beginPath(); x.ellipse(ox, oy, r * (.2 + i * .13 + q() * .05), r * (.3 + i * .12), .2, 0, TAU); x.stroke(); }
    const b = x.createRadialGradient(cx, cy, r * .72, cx, cy, r);
    b.addColorStop(0, 'rgba(90,50,16,0)'); b.addColorStop(1, 'rgba(80,42,12,.5)'); x.fillStyle = b; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  }
  x.strokeStyle = rilievo ? '#3c3c3c' : '#7d0a10'; x.lineWidth = r * .065; x.beginPath(); x.arc(cx, cy, r * .84, 0, TAU); x.stroke();
  x.font = `900 ${r * (n > 9 ? 1.08 : 1.25)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const ty = cy + r * .05;
  if (!rilievo) { x.fillStyle = 'rgba(255,238,200,.85)'; x.fillText(n, cx + r * .028, ty + r * .032, r * 1.5); }
  x.fillStyle = rilievo ? '#1e1e1e' : '#7d0a10'; x.fillText(n, cx, ty, r * 1.5);
  if (n === 6 || n === 9 || n === 66 || n === 89 || n === 68 || n === 86 || n === 90) x.fillRect(cx - r * .3, cy + r * .54, r * .6, r * .07); // tratto per non confondere 6 e 9
  x.restore();
}
export function disegnaDietro(x, cx, cy, r) { // il dorso del pezzetto, prima che si scopra
  const q = caso(5); x.fillStyle = '#d9ab6c'; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); x.lineWidth = r * .022;
  for (let i = 0; i < 50; i++) { x.strokeStyle = `rgba(110,64,22,${.12 + q() * .26})`; x.beginPath(); x.ellipse(cx + r * .5, cy - r * 1.6, r * (.2 + i * .13), r * (.3 + i * .12), -.2, 0, TAU); x.stroke(); }
  x.strokeStyle = '#7d0a10'; x.lineWidth = r * .065; x.beginPath(); x.arc(cx, cy, r * .84, 0, TAU); x.stroke();
  x.font = `900 ${r * 1.3}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(255,238,200,.85)'; x.fillText('?', cx + r * .028, cy + r * .08); x.fillStyle = '#7d0a10'; x.fillText('?', cx, cy + r * .05);
}
export function atlantePezzi(lato, rilievo) { // 10 x 9 facce
  const c = tela(lato * 10, lato * 9), x = c.getContext('2d');
  x.fillStyle = rilievo ? '#b4b4b4' : '#dcb47c'; x.fillRect(0, 0, c.width, c.height);
  for (let n = 1; n <= 90; n++) disegnaPezzo(x, ((n - 1) % 10 + .5) * lato, (((n - 1) / 10 | 0) + .5) * lato, lato * .495, n, rilievo);
  return c;
}
export function legnoChiaro() {
  return pixel(128, 64, (x, y, o) => { const f = rumore(x / 128 * 40, y / 64 * 4, 40, 4), g = rumore(x / 128 * 8, y / 64 * 20, 8, 20), l = .7 + f * .2 + g * .16; o[0] = 205 * l; o[1] = 156 * l; o[2] = 98 * l; });
}

// Monete: disegno originale, con valore grande e corona di puntini.
export const MONETE = {
  1: { r: .82, m: 'rame' }, 2: { r: .94, m: 'rame' }, 5: { r: 1.06, m: 'rame' },
  10: { r: .99, m: 'oro' }, 20: { r: 1.11, m: 'oro' }, 50: { r: 1.21, m: 'oro' },
  100: { r: 1.16, m: 'argento', anello: 'oro' }, 200: { r: 1.29, m: 'oro', anello: 'argento' },
};
const METALLO = { rame: ['#d98a5c', '#a4552e', '#5a2a12'], oro: ['#f2cf6d', '#c8952c', '#6b4708'], argento: ['#eceae4', '#b3b1ab', '#4b4a48'] };
export function disegnaMoneta(x, cx, cy, r, v, rilievo) {
  const M = MONETE[v], A = METALLO[M.anello || M.m], B = METALLO[M.m], interno = M.anello ? .7 : .86;
  const tondo = (k, s) => { x.fillStyle = s; x.beginPath(); x.arc(cx, cy, r * k, 0, TAU); x.fill(); };
  const met = (c) => { if (rilievo) return '#808080'; const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, c[0]); g.addColorStop(.55, c[1]); g.addColorStop(1, c[0]); return g; };
  x.save();
  tondo(1, rilievo ? '#ffffff' : A[0]); tondo(.94, met(A));
  if (M.anello) { tondo(interno + .02, rilievo ? '#303030' : A[2]); tondo(interno, met(B)); }
  x.fillStyle = rilievo ? '#e8e8e8' : (M.anello ? A[2] : B[2]);
  const punti = 12, rp = M.anello ? .82 : .86;
  for (let i = 0; i < punti; i++) { const a = i / punti * TAU; x.beginPath(); x.arc(cx + Math.cos(a) * r * rp, cy + Math.sin(a) * r * rp, r * .035, 0, TAU); x.fill(); }
  x.fillStyle = rilievo ? '#ffffff' : B[2]; x.textAlign = 'center'; x.textBaseline = 'middle';
  const cifra = v >= 100 ? v / 100 : v, sotto = v >= 100 ? 'EURO' : 'CENT';
  const dim = M.anello ? .98 : (v > 9 ? .98 : 1.08);
  x.font = `900 ${r * dim}px ${FONT}`; x.fillText(cifra, cx, cy - r * .12, r * 1.3);
  x.font = `900 ${r * (M.anello ? .27 : .31)}px ${FONT}`; x.fillText(sotto, cx, cy + r * (M.anello ? .43 : .5));
  x.restore();
}

// Tabellone da 90: sei riquadri da quindici come il cartellone vero.
export const TAB = { L: 21.6, A: 19.4, mx: .7, my: .6, c: 1.97, gx: .5, gy: .25 };
export function cellaTabellone(n) { // centro della casella, rispetto al centro del tabellone
  const c = (n - 1) % 10, r = (n - 1) / 10 | 0;
  return [TAB.mx + (c + .5) * TAB.c + (c > 4 ? TAB.gx : 0) - TAB.L / 2, TAB.my + (r + .5) * TAB.c + (r / 3 | 0) * TAB.gy - TAB.A / 2];
}
export function tabellone(w) {
  const u = w / TAB.L, h = TAB.A * u, c = tela(w, Math.round(h)), x = c.getContext('2d');
  riempi(x, carta([232, 212, 170], 4), w, h);
  x.fillStyle = '#17452f'; x.fillRect(.2 * u, .2 * u, w - .4 * u, h - .4 * u);
  x.save(); x.globalAlpha = .12; riempi(x, carta([255, 255, 255], 3), w, h); x.restore();
  for (let n = 1; n <= 90; n++) {
    const [px, py] = cellaTabellone(n), X = (px + TAB.L / 2) * u, Y = (py + TAB.A / 2) * u, s = TAB.c * u * .955;
    x.save(); x.translate(X - s / 2, Y - s / 2); riempi(x, carta([226, 210, 174], 5), s, s); x.restore();
    x.strokeStyle = 'rgba(80,50,20,.35)'; x.lineWidth = .04 * u; x.beginPath(); x.arc(X, Y, s * .44, 0, TAU); x.stroke();
    x.fillStyle = '#6e5a3c'; x.font = `700 ${.98 * u}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, X, Y + .05 * u);
  }
  consuma(x, w, h, 9);
  return c;
}

// Alone dorato per la riga (o la cartella) a cui manca un solo numero.
export function alone(w, h, bordo) {
  const c = tela(w, h), x = c.getContext('2d'), m = bordo * 1.6;
  x.shadowColor = '#ffc21a'; x.shadowBlur = bordo * 1.5; x.strokeStyle = '#ffb400'; x.lineWidth = bordo; x.lineJoin = 'round';
  for (let i = 0; i < 2; i++) x.strokeRect(m, m, w - 2 * m, h - 2 * m);
  return c;
}
export function macchia() { // ombra morbida di contatto
  const c = tela(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 63);
  g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.55, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
}
export function fagiolo() { // borlotto: crema con screziature
  const r = caso(3), c = tela(128, 128), x = c.getContext('2d');
  x.fillStyle = '#d9b592'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(${105 + r() * 40},${18 + r() * 20},${28 + r() * 16},${.45 + r() * .5})`; x.save(); x.translate(r() * 128, r() * 128); x.rotate(r() * .8 - .4); x.beginPath(); x.ellipse(0, 0, 1 + r() * 9, .8 + r() * 3.2, 0, 0, TAU); x.fill(); x.restore(); }
  return c;
}
export function buccia(rilievo) { // scorza di agrume con i pori
  return pixel(128, 128, (x, y, o) => {
    const p = rumore(x / 128 * 26, y / 128 * 26, 26, 26), q = rumore(x / 128 * 6, y / 128 * 6, 6, 6), l = p < .3 ? .72 + p : 1;
    if (rilievo) o[0] = o[1] = o[2] = l * 220; else { o[0] = 240 * l; o[1] = (112 + q * 34) * l; o[2] = 14 * l; }
  });
}
export function vimini() {
  return pixel(64, 64, (x, y, o) => { const f = rumore(x / 64 * 4, y / 64 * 24, 4, 24), l = .72 + f * .42; o[0] = o[1] = o[2] = Math.min(255, 235 * l); });
}

// ---------- foglietti scritti a mano ----------
function foglio(w, h, titolo, u) {
  const c = tela(w, h), x = c.getContext('2d');
  riempi(x, carta([247, 241, 224], 6), w, h);
  x.strokeStyle = 'rgba(70,110,160,.28)'; x.lineWidth = Math.max(1, .03 * u);
  for (let y = 2.35 * u; y < h - .3 * u; y += 1.25 * u) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
  consuma(x, w, h, titolo.length, .6);
  x.fillStyle = '#9c1620'; x.font = `700 ${1.5 * u}px ${MANO}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(titolo, w / 2, 1.5 * u);
  return { c, x };
}
function adatta(x, s, max) { if (x.measureText(s).width <= max) return s; while (s.length > 1 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }

export function foglioPremi(L, A, res, premi, corrente, euro) {
  const u = res, w = L * u, { c, x } = foglio(w, A * u, 'Premi', u);
  premi.forEach((p, i) => {
    const y = (3.1 + i * 1.72) * u, vinto = p.vincitori.length > 0;
    if (i === corrente) { x.fillStyle = 'rgba(255,205,40,.75)'; x.fillRect(.25 * u, y - 1.1 * u, w - .5 * u, 1.62 * u); }
    x.fillStyle = vinto ? '#77706a' : '#1b2745'; x.font = `700 ${1.36 * u}px ${MANO}`;
    x.textAlign = 'left'; const nome = p.nome[0].toUpperCase() + p.nome.slice(1); x.fillText(nome, .5 * u, y - (vinto ? .28 : 0) * u);
    x.textAlign = 'right'; const v = euro(p.valore); x.fillText(v, w - .45 * u, y - (vinto ? .28 : 0) * u);
    if (vinto) {
      x.strokeStyle = '#b01c24'; x.lineWidth = .11 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(.35 * u, y - .55 * u); x.quadraticCurveTo(w / 2, y - .82 * u, w - .35 * u, y - .62 * u); x.stroke();
      x.fillStyle = '#0f5a34'; x.font = `700 ${.98 * u}px ${MANO}`; x.textAlign = 'left';
      x.fillText(adatta(x, '→ ' + p.vincitori.map(g => g.nome).join(', '), w - 1.2 * u), .8 * u, y + .47 * u);
    }
  });
  return c;
}
export function foglioGiocatori(L, A, res, lista, titolare, io, euro) {
  const u = res, w = L * u, { c, x } = foglio(w, A * u, 'Giocatori', u);
  const max = Math.floor((A - 1.9) / 1.25), righe = lista.length > max ? max - 1 : lista.length;
  for (let i = 0; i < righe; i++) {
    const g = lista[i], y = (3.35 - .1 + i * 1.25) * u;
    x.globalAlpha = g.connesso ? 1 : .45;
    x.fillStyle = g.id === io ? '#9c1620' : '#1b2745'; x.font = `700 ${1.16 * u}px ${MANO}`; x.textAlign = 'right';
    const s = euro(g.saldo), ws = x.measureText(s).width; x.fillText(s, w - .35 * u, y);
    x.textAlign = 'left'; const st = g.id === titolare ? '★' : '';
    if (st) { x.fillStyle = '#c48a12'; stella(x, .72 * u, y - .36 * u, .44 * u); x.fillStyle = g.id === io ? '#9c1620' : '#1b2745'; }
    x.fillText(adatta(x, g.nome, w - ws - 2 * u), 1.3 * u, y);
  }
  x.globalAlpha = 1;
  if (righe < lista.length) { x.fillStyle = '#555'; x.font = `700 ${1.05 * u}px ${MANO}`; x.textAlign = 'center'; x.fillText(`e altri ${lista.length - righe}`, w / 2, (3.25 + righe * 1.25) * u); }
  return c;
}
export function stella(x, cx, cy, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); }

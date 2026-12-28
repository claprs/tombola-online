// Il tavolo di Natale in 3D: legno, panno, paniere, cartelle, monete.
import * as T from '../vendor/three.min.js';
import * as X from './texture.js';
import * as S from './suoni.js';
import { euro } from './smorfia.js';

const TAU = Math.PI * 2, { CARTELLA: K, TAB, MONETE } = X;
const V = (x, y, z) => new T.Vector3(x, y, z);
const morbido = t => t * t * (3 - 2 * t), esci = t => 1 - (1 - t) ** 3;
let R, scena, cam, luce, cielo, qualita = 2, bloccata = false;
let W = 1, H = 1, ins = { alto: 0, basso: 0 }, verticale = false, compatto = false;
let vista = 'cartelle', scorri = 0, limiti = [0, 0], stato = null, demo = true;
const voglio = { x: 0, z: 0, d: 60, p: 1.05 }, ora = { x: 0, z: 0, d: 60, p: 1.05 };
const anim = new Set();
let sporco = true, inMoto = false, primo = 0;
const M = {}, O = {}, G = {};
let L; // disposizione corrente degli oggetti

// ---------- animazioni ----------
function muovi(durata, passo, { ritardo = 0, curva = morbido, fine } = {}) {
  const a = { t0: performance.now() + ritardo, durata, passo, curva, fine };
  a.ferma = (completa) => { if (!anim.delete(a)) return; if (completa) { passo(1); fine && fine(); } };
  anim.add(a); sveglia(); return a;
}
export function sveglia() { sporco = true; if (!inMoto) { inMoto = true; primo = 0; requestAnimationFrame(giro); } }
let tPrec = 0; const misure = [];
function giro(t) {
  if (!R) return;
  const dt = primo ? Math.min(400, t - tPrec) : 16;
  if (primo && !document.hidden) misura(t - tPrec);
  primo = 1; tPrec = t;
  const adesso = performance.now();
  for (const a of [...anim]) {
    if (adesso < a.t0) continue;
    const k = Math.min(1, (adesso - a.t0) / a.durata);
    a.passo(a.curva(k), k);
    if (k >= 1 && anim.delete(a)) a.fine && a.fine();
  }
  let fermo = true;
  const f = 1 - Math.exp(-dt / 170);
  for (const k of ['x', 'z', 'd', 'p']) { const e = voglio[k] - ora[k]; if (Math.abs(e) > .004) { ora[k] += e * f; fermo = false; } else ora[k] = voglio[k]; }
  posaCamera();
  sporco = false;
  R.render(scena, cam);
  if (!fermo || anim.size || sporco) requestAnimationFrame(giro); else inMoto = false;
}
function misura(ms) { // se il dispositivo è lento si tolgono ombre ed effetti, un gradino alla volta
  if (bloccata || qualita === 0) return;
  if (ms > 250) return; // finestra coperta o ferma: non è lentezza del dispositivo
  misure.push(ms);
  if (misure.length < 24) return;
  const m = misure.sort((a, b) => a - b)[12]; misure.length = 0;
  if (m > 36) impostaQualita(qualita - 1);
}
function impostaQualita(q) {
  qualita = q;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, [1.25, 1.6, 2][q]));
  R.shadowMap.enabled = q > 0; luce.castShadow = q > 0;
  luce.shadow.mapSize.setScalar(q > 1 ? 2048 : 1024);
  if (luce.shadow.map) { luce.shadow.map.dispose(); luce.shadow.map = null; }
  scena.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  M.macchia.opacity = q > 0 ? .5 : .95;
  R.setSize(W, H, false); sveglia();
}
export const qualitaOra = () => qualita;

// ---------- strumenti ----------
function tex(c, { srgb = true, rip = 0, ripY = rip } = {}) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (rip) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rip, ripY); }
  t.anisotropy = 8; return t;
}
const std = o => new T.MeshStandardMaterial({ roughness: .7, ...o });
function mesh(g, m, ombra = true, riceve = true) { const o = new T.Mesh(g, m); o.castShadow = ombra; o.receiveShadow = riceve; return o; }
function unisci(gg) { // unisce più geometrie in una
  let n = 0, k = 0; for (const g of gg) { n += g.attributes.position.count; k += g.index.count; }
  const r = new T.BufferGeometry(), idx = new Uint32Array(k); let a = 0, b = 0;
  const A = {}; for (const [s, d] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (gg[0].attributes[s]) A[s] = [new Float32Array(n * d), d];
  for (const g of gg) { for (const s in A) A[s][0].set(g.attributes[s].array, a * A[s][1]); const i = g.index.array; for (let j = 0; j < i.length; j++) idx[b + j] = i[j] + a; a += g.attributes.position.count; b += i.length; }
  for (const s in A) r.setAttribute(s, new T.BufferAttribute(...A[s])); r.setIndex(new T.BufferAttribute(idx, 1)); return r;
}
function tinta(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; }
function pianta(g, w, h) { // coordinate della texture viste dall'alto
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / w + .5; uv[i * 2 + 1] = .5 - p.getZ(i) / h; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
}
function lastra(w, h, sp, seme, forza = 1) { // cartoncino spesso, con contorno un po' irregolare
  const r = X.caso(seme), s = new T.Shape(), pt = [];
  const ang = [[w / 2, h / 2, 0], [-w / 2, h / 2, 1], [-w / 2, -h / 2, 2], [w / 2, -h / 2, 3]];
  ang.forEach(([x, y, q], i) => {
    const ra = (.18 + r() * .3) * forza, cx = x - Math.sign(x) * ra, cy = y - Math.sign(y) * ra;
    for (let k = 0; k <= 5; k++) { const a = (q + k / 5) * Math.PI / 2; pt.push([cx + Math.cos(a) * ra, cy + Math.sin(a) * ra]); }
    const [nx, ny] = ang[(i + 1) % 4], n = 14;
    for (let k = 1; k < n; k++) { const t = .05 + .9 * k / n, j = (r() - .5) * .05 * forza; pt.push([x + (nx - x) * t + (nx === x ? j : 0), y + (ny - y) * t + (ny === y ? j : 0)]); }
  });
  pt.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: sp - .06, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelOffset: -.03, bevelSegments: 1, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, .03, 0); return pianta(g, w, h);
}
const mat4 = new T.Matrix4(), q4 = new T.Quaternion(), eu = new T.Euler();
const matrice = (x, y, z, rx, ry, rz, s = 1, sy = s) => mat4.compose(V(x, y, z), q4.setFromEuler(eu.set(rx, ry, rz)), V(s, sy, s));
function ombraSotto(w, h, x = 0, z = 0) { const o = new T.Mesh(G.piano, M.macchia); o.scale.set(w, 1, h); o.position.set(x, .012, z); o.renderOrder = 1; return o; }

// ---------- costruzione ----------
function materiali(alta) {
  const n = alta ? 1024 : 512, w = X.legnoTavolo(n), p = X.panno(alta ? 512 : 256);
  M.tavolo = std({ map: tex(w.col, { rip: 1 }), bumpMap: tex(w.rilievo, { srgb: false, rip: 1 }), bumpScale: 2.2, roughness: .42, envMapIntensity: .55 });
  M.panno = std({ map: tex(p.col, { rip: 1 }), bumpMap: tex(p.rilievo, { srgb: false, rip: 1 }), bumpScale: 1.6, roughness: .96, envMapIntensity: .25 });
  M.gallone = std({ map: tex(X.gallone(), { rip: 1 }), roughness: .55, metalness: .15 });
  M.cartone = std({ color: 0xb79a6d, roughness: .95 });
  M.pezzo = std({ map: tex(X.legnoChiaro(), { rip: 1 }), roughness: .55 });
  const la = alta ? 160 : 128;
  M.facce = std({ map: tex(X.atlantePezzi(la)), bumpMap: tex(X.atlantePezzi(la, true), { srgb: false }), bumpScale: 1.4, roughness: .5 });
  M.facce.onBeforeCompile = s => { // ogni copia mostra il suo numero
    s.vertexShader = 'attribute vec2 posto;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = uv*vec2(.1,1./9.)+posto;\n#ifdef USE_BUMPMAP\n vBumpMapUv = vMapUv;\n#endif\n');
  };
  M.vimini = std({ vertexColors: true, map: tex(X.vimini(), { rip: 26, ripY: 1 }), roughness: .72 });
  M.dentro = std({ color: 0x3a2210, side: T.DoubleSide, roughness: 1 });
  M.piatto = new T.MeshPhysicalMaterial({ color: 0xf4efe4, roughness: .22, clearcoat: .7, clearcoatRoughness: .15 });
  M.filo = std({ color: 0xc9983a, metalness: .85, roughness: .3 });
  M.fagiolo = std({ map: tex(X.fagiolo()), roughness: .28 });
  M.buccia = std({ map: tex(X.buccia()), bumpMap: tex(X.buccia(true), { srgb: false }), bumpScale: 1, roughness: .45, side: T.DoubleSide });
  M.mandarino = std({ map: tex(X.buccia(), { rip: 3 }), bumpMap: tex(X.buccia(true), { srgb: false, rip: 3 }), bumpScale: 1.5, roughness: .42 });
  M.verde = std({ color: 0x1f5a2c, roughness: .6, side: T.DoubleSide }); M.ago = std({ color: 0x24502a, roughness: .75 });
  M.ramo = std({ color: 0x4b2f18, roughness: .9 }); M.bacca = std({ color: 0xb01018, roughness: .18 });
  M.noce = std({ color: 0xa87440, roughness: .75, bumpMap: tex(X.buccia(true), { srgb: false, rip: 2 }), bumpScale: 5 });
  M.macchia = new T.MeshBasicMaterial({ map: tex(X.macchia(), { srgb: false }), transparent: true, depthWrite: false, opacity: .5, polygonOffset: true, polygonOffsetFactor: -1 });
  M.moneta = {};
  for (const v in MONETE) {
    const n = 256, a = X.tela(n, n), b = X.tela(n, n);
    X.disegnaMoneta(a.getContext('2d'), n / 2, n / 2, n / 2, +v); X.disegnaMoneta(b.getContext('2d'), n / 2, n / 2, n / 2, +v, true);
    M.moneta[v] = std({ map: tex(a), bumpMap: tex(b, { srgb: false }), bumpScale: 2.4, metalness: .72, roughness: .3, envMapIntensity: 1.5 });
  }
  M.alone = [new T.MeshBasicMaterial({ map: tex(X.alone(900, 130, 14)), transparent: true, depthWrite: false, toneMapped: false }), new T.MeshBasicMaterial({ map: tex(X.alone(920, 365, 20)), transparent: true, depthWrite: false, toneMapped: false })];
  M.evidenziatore = new T.MeshBasicMaterial({ color: 0xffdc5a, blending: T.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false });
}

function ambiente() { // stanza calda: lampadario sopra, lucine dell'albero, finestra fredda
  const s = new T.Scene(), box = new T.Mesh(new T.BoxGeometry(40, 24, 40), new T.MeshBasicMaterial({ color: 0x3a2415, side: T.BackSide })); s.add(box);
  const l = (c, i, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  l(0xffd9a0, 16, 9, 9, -4, 11, -3); l(0xffc27a, 5, 7, 4, 14, 8, -12); l(0x9db8e0, 2.2, 8, 9, 18, 4, 8);
  const r = X.caso(5); for (let i = 0; i < 40; i++) l([0xff5030, 0xffc040, 0x50e070, 0x5090ff][i % 4], 7, .7, .7, -18 + r() * 9, r() * 14 - 2, 16 - r() * 30);
  const p = new T.PMREMGenerator(R), t = p.fromScene(s, .03).texture; p.dispose(); return t;
}

function creaPaniere() {
  const g = new T.Group(), alt = 5.6, raggio = h => { const t = h / alt; return 2.9 + 1.25 * Math.sin(Math.min(1, t * 1.25) * Math.PI * .62) - .35 * Math.max(0, t - .72) * 3; };
  class Curva extends T.Curve { constructor(f) { super(); this.f = f; } getPoint(t, o = V()) { return this.f(t, o); } }
  const pezzi = [], N = 28, righe = qualita > 1 ? 17 : 13, r = X.caso(11), passo = (alt - .3) / righe;
  for (let i = 0; i < righe; i++) {
    const y = .2 + i * passo, R0 = raggio(y);
    const c = new Curva((t, o) => { const a = t * TAU, k = R0 + .15 * Math.cos(a * N / 2 + i * Math.PI); return o.set(Math.cos(a) * k, y + .05 * Math.sin(a * 5 + i), Math.sin(a) * k); });
    const s = new T.TubeGeometry(c, 112, passo * .56, 5, true), l = .75 + r() * .4;
    pezzi.push(tinta(s, new T.Color(.62 * l, .36 * l, .15 * l)));
  }
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, c = new Curva((t, o) => { const y = t * alt, k = raggio(y); return o.set(Math.cos(a) * k, y, Math.sin(a) * k); });
    pezzi.push(tinta(new T.TubeGeometry(c, 8, .12, 5), new T.Color(.36, .19, .07)));
  }
  for (let j = 0; j < 3; j++) { // treccia del bordo
    const c = new Curva((t, o) => { const a = t * TAU, f = a * 15 + j * TAU / 3, k = raggio(alt) + .22 * Math.cos(f); return o.set(Math.cos(a) * k, alt + .22 * Math.sin(f), Math.sin(a) * k); });
    pezzi.push(tinta(new T.TubeGeometry(c, 190, .19, 5, true), new T.Color(.68, .42, .19).multiplyScalar(.9 + j * .08)));
  }
  g.add(mesh(unisci(pezzi), M.vimini));
  const prof = []; for (let i = 0; i <= 8; i++) prof.push(new T.Vector2(raggio(i / 8 * alt) - .22, i / 8 * alt)); prof.unshift(new T.Vector2(0, .05));
  g.add(mesh(new T.LatheGeometry(prof, 32), M.dentro, false));
  const quanti = 44, dentro = creaPezzi(quanti); O.dentro = dentro; O.dentroPos = [];
  for (let i = 0; i < quanti; i++) {
    const strato = i < 16 ? 0 : i < 32 ? 1 : 2, rr = Math.sqrt(r()) * (3.1 - strato * .5), a = r() * TAU;
    const p = [Math.cos(a) * rr, 3.5 + strato * .55 + r() * .3, Math.sin(a) * rr, (r() - .5) * .9, (r() - .5) * 1.2, (r() - .5) * .9, 1 + (r() * 90 | 0)];
    O.dentroPos.push(p); dentro.metti(i, p[6], matrice(...p.slice(0, 6), 1));
  }
  dentro.quanti(quanti); g.add(dentro.gruppo); return g;
}

function creaPezzi(max) { // pezzetti di legno tutti in due sole chiamate di disegno
  const c = new T.InstancedMesh(G.corpo, M.pezzo, max), f = new T.InstancedMesh(G.faccia.clone(), M.facce, max), posto = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  f.geometry.setAttribute('posto', posto); c.castShadow = c.receiveShadow = f.receiveShadow = true; c.frustumCulled = f.frustumCulled = false; c.count = f.count = 0;
  const gruppo = new T.Group(); gruppo.add(c, f);
  return { gruppo, metti(i, n, m) { c.setMatrixAt(i, m); f.setMatrixAt(i, m); posto.setXY(i, ((n - 1) % 10) / 10, 1 - (((n - 1) / 10 | 0) + 1) / 9); c.instanceMatrix.needsUpdate = f.instanceMatrix.needsUpdate = posto.needsUpdate = true; }, quanti(n) { c.count = f.count = n; } };
}

function geometrie() {
  G.piano = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  G.corpo = new T.LatheGeometry([[0, 0], [.84, 0], [.9, .07], [.9, .4], [.84, .48], [.8, .5], [0, .5]].map(p => new T.Vector2(...p)), 28);
  G.faccia = new T.CircleGeometry(.82, 28).rotateX(-Math.PI / 2).translate(0, .507, 0);
  G.moneta = {};
  for (const v in MONETE) { const r = MONETE[v].r * 1.12, h = .2; G.moneta[v] = pianta(new T.LatheGeometry([[0, 0], [r * .96, 0], [r, .03], [r, h - .03], [r * .97, h], [0, h]].map(p => new T.Vector2(...p)), 36), r * 2, r * 2); }
  const f = new T.SphereGeometry(1, 18, 12), p = f.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const inc = z < 0 ? 1 - .35 * Math.exp(-x * x * 5) : 1; z = z * inc * .4 + .16 * x * x; p.setXYZ(i, x * .64, y * .32 + .3, z); }
  f.computeVertexNormals(); G.fagiolo = f;
  const b = new T.SphereGeometry(1, 20, 10), q = b.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), k = .66 * (1 + .16 * Math.sin(a * 3 + 1) + .1 * Math.sin(a * 5)), d = x * x + z * z; q.setXYZ(i, x * k, y * .055 + .08 + .22 * d * (.6 + .4 * Math.sin(a * 2)), z * k * .82); }
  b.computeVertexNormals(); G.buccia = b;
}

function creaDecori() { // mandarini, noci, abete: un angolo di Natale
  const d = [], r = X.caso(8);
  for (let i = 0; i < 3; i++) {
    const g = new T.Group(), s = mesh(new T.SphereGeometry(1.75, 28, 20), M.mandarino); s.scale.y = .84; s.position.y = 1.45; g.add(s, ombraSotto(5, 5));
    const foglia = new T.SphereGeometry(1, 12, 6); foglia.scale(1.05, .05, .42); foglia.translate(1, 0, 0); const f = mesh(foglia, M.verde); f.position.y = 2.9; f.rotation.set(.1, r() * 6, .22); g.add(f);
    const st = mesh(new T.CylinderGeometry(.07, .11, .4, 6), M.ramo); st.position.y = 3; g.add(st); d.push(g);
  }
  for (let i = 0; i < 4; i++) { const g = new T.Group(), n = new T.SphereGeometry(1, 22, 16), p = n.attributes.position; for (let j = 0; j < p.count; j++) { const v = V().fromBufferAttribute(p, j), k = 1 + (X.rumore(v.x * 3 + 9, v.y * 3 + v.z * 3 + 20) - .5) * .16 + (Math.abs(v.z) < .09 ? .06 : 0); p.setXYZ(j, v.x * k * 1.15, v.y * k * .92 + .9, v.z * k); } n.computeVertexNormals(); g.add(mesh(n, M.noce), ombraSotto(3, 3)); g.rotation.y = r() * 6; d.push(g); }
  for (let i = 0; i < 3; i++) {
    const g = new T.Group(), n = 420, ago = new T.InstancedMesh(new T.ConeGeometry(.055, 1.15, 4).translate(0, .57, 0), M.ago, n); ago.castShadow = true; ago.frustumCulled = false;
    const rami = [[0, 0, 0, 9], [2.4, 0, .75, 4.4], [3.4, 0, -.8, 4.2], [5.4, 0, .7, 3]]; let j = 0;
    for (const [x, z, a, l] of rami) { const c = mesh(new T.CylinderGeometry(.07, .15, l, 6).rotateZ(Math.PI / 2).translate(l / 2, 0, 0), M.ramo); c.position.set(x, .35, z); c.rotation.y = -a; g.add(c);
      const m = Math.floor(n * l / 20.6); for (let k = 0; k < m && j < n; k++, j++) { const t = r() * l, b = (r() - .5) * 2.6; matrice(x + Math.cos(a) * t, .35, z + Math.sin(a) * t, 0, 0, 0, 1); const v = V(Math.cos(a) * .8 - Math.sin(a) * Math.sin(b), Math.cos(b) * .6 + .12, Math.sin(a) * .8 + Math.cos(a) * Math.sin(b)).normalize(); q4.setFromUnitVectors(V(0, 1, 0), v); ago.setMatrixAt(j, mat4.compose(V(x + Math.cos(a) * t, .35, z + Math.sin(a) * t), q4, V(1, .8 + r() * .5, 1))); } }
    ago.count = j; g.add(ago);
    for (let k = 0; k < 4; k++) { const b = mesh(new T.SphereGeometry(.42, 14, 10), M.bacca); b.position.set(1 + r() * 2, .7 + r() * .4, (r() - .5) * 1.6); g.add(b); }
    g.add(ombraSotto(10, 5, 4, 0)); d.push(g);
  }
  return d;
}

export function avviaScena(canvas, alTocco) {
  const par = new URLSearchParams(location.search), mobile = matchMedia('(pointer:coarse)').matches;
  try { R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { return false; }
  qualita = mobile ? ((navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 3 ? 0 : 1) : 2;
  if (par.has('qualita')) { qualita = +par.get('qualita'); bloccata = true; }
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.type = T.PCFShadowMap;
  scena = new T.Scene(); scena.background = new T.Color(0x140a05);
  cam = new T.PerspectiveCamera(30, 1, 1, 600);
  geometrie(); materiali(qualita > 0);
  scena.environment = ambiente(); scena.environmentIntensity = .42;
  luce = new T.SpotLight(0xffd6a0, 3.6, 0, .6, .95, 0); luce.shadow.bias = -.0006; luce.shadow.normalBias = .06; luce.shadow.radius = 5; scena.add(luce, luce.target);
  cielo = new T.HemisphereLight(0xffe8cc, 0x5a2a18, .55); scena.add(cielo);

  O.tavolo = mesh(G.piano, M.tavolo, false); O.tavolo.scale.set(240, 1, 240); O.tavolo.position.y = -.3; scena.add(O.tavolo);
  M.tavolo.map.repeat.set(4, 4); M.tavolo.bumpMap.repeat.set(4, 4);
  O.panno = new T.Group(); scena.add(O.panno);

  O.paniere = creaPaniere(); O.basePaniere = new T.Group(); O.basePaniere.add(O.paniere, ombraSotto(13, 13)); scena.add(O.basePaniere);
  O.piatto = new T.Group();
  const pr = [[0, .18], [2.9, .18], [3.3, .3], [4.1, .78], [4.55, .92], [4.62, .86], [4.15, .62], [3.3, .1], [2.7, 0], [0, 0]].reverse().map(p => new T.Vector2(...p));
  const filo = r => { const t = mesh(new T.TorusGeometry(r, .055, 6, 72).rotateX(Math.PI / 2), M.filo, false); t.position.y = .9; return t; };
  const f2 = filo(3.42); f2.position.y = .38; O.piatto.add(mesh(new T.LatheGeometry(pr, 64), M.piatto), filo(4.5), f2, ombraSotto(12, 12)); scena.add(O.piatto);
  O.moneteMie = new T.Group(); O.monetePiatto = new T.Group(); scena.add(O.moneteMie, O.monetePiatto);

  O.tab = new T.Group(); O.tab.add(mesh(lastra(TAB.L, TAB.A, .4, 5), [std({ map: tex(X.tabellone(qualita > 0 ? 1500 : 1080)), roughness: .95, envMapIntensity: .35 }), M.cartone]), ombraSotto(TAB.L * 1.12, TAB.A * 1.12));
  O.pezzi = creaPezzi(90); O.tab.add(O.pezzi.gruppo);
  O.anello = mesh(new T.TorusGeometry(1.0, .1, 10, 40).rotateX(Math.PI / 2), M.filo); O.anello.visible = false; O.tab.add(O.anello); scena.add(O.tab);

  O.premi = foglioMesh(9.7, 10.6, 31); O.lista = foglioMesh(9.7, 10.6, 47); scena.add(O.premi, O.lista);
  O.cartelle = []; O.fagioli = new T.InstancedMesh(G.fagiolo, M.fagiolo, 90); O.bucce = new T.InstancedMesh(G.buccia, M.buccia, 90);
  for (const o of [O.fagioli, O.bucce]) { o.count = 0; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scena.add(o); }

  O.grande = new T.Group(); G.cg = X.tela(512, 512); G.cgr = X.tela(512, 512); G.tg = tex(G.cg); G.tgr = tex(G.cgr, { srgb: false });
  const facciaG = new T.Mesh(new T.CircleGeometry(.82, 64).rotateX(-Math.PI / 2).translate(0, .508, 0), std({ map: G.tg, bumpMap: G.tgr, bumpScale: 5, roughness: .45 }));
  O.grande.add(mesh(new T.LatheGeometry(G.corpo.parameters.points, 64), M.pezzo), facciaG); G.cd = X.tela(512, 512); X.disegnaDietro(G.cd.getContext('2d'), 256, 256, 256); O.grande.add(new T.Mesh(new T.CircleGeometry(.8, 64).rotateX(Math.PI / 2).rotateY(Math.PI).translate(0, -.006, 0), std({ map: tex(G.cd), roughness: .5 }))); O.grande.visible = false; scena.add(O.grande);
  O.decori = creaDecori(); O.decori.forEach(d => scena.add(d));
  O.trofei = new T.Group(); scena.add(O.trofei);

  impostaQualita(qualita);
  puntatore(canvas, alTocco);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', sveglia);
  return true;
}
function foglioMesh(l, a, seme) {
  const g = new T.Group(); g.userData = { l, a, chiave: '' };
  const geo = new T.PlaneGeometry(l, a, 10, 10).rotateX(-Math.PI / 2), p = geo.attributes.position; // carta un po' arricciata
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / l * 2, z = p.getZ(i) / a * 2; p.setY(i, .2 + .28 * Math.max(0, x * z * (seme % 2 ? 1 : -1)) ** 3 + .1 * (x * x) ** 4); }
  geo.computeVertexNormals();
  const m = mesh(geo, std({ roughness: .95, side: T.DoubleSide })); g.add(m, ombraSotto(l * 1.12, a * 1.12)); g.userData.m = m; g.rotation.y = seme % 2 ? .02 : -.03; return g;
}
function scriviFoglio(o, chiave, disegna) { if (o.userData.chiave === chiave) return; o.userData.chiave = chiave; const m = o.userData.m.material; if (m.map) m.map.dispose(); m.map = tex(disegna()); m.needsUpdate = true; sveglia(); }

// ---------- disposizione ----------
function disponi() {
  verticale = W / H < 1; compatto = Math.min(W, H) < 560 || verticale;
  L = verticale ? {
    panno: [20.9, 118, 0, -2], premi: [-5.05, -21], lista: [5.05, -21], paniere: [-4.9, -9.4], piatto: [5.2, -9.3], mie: [-9.2, -2.3, 14], tab: [0, -40],
    decori: [[8.3, -2.1, .8], [40, 0, 1], [40, 0, 1], [9.2, -14.6, .6], [-9.3, -14.9, .6], [40, 0, 1], [40, 0, 1], [40, 0, 1], [40, 0, 1], [40, 0, 1]],
  } : {
    panno: [68, 42.5, 0, -6.6], premi: [-13.6, -19.2], lista: [-24.6, -19.2], paniere: [-.9, -19.4], piatto: [10.2, -19.2], mie: [16.6, -19, 13], tab: [-20.2, .6],
    decori: [[-36, -22, 1.05], [37.5, 7, 1.05], [40.5, 3.6, .95], [35.5, 3.2, .95], [-36.6, 9.8, .95], [-38.6, 7, .95], [38, 11, .9], [35.5, -25, 1.2, 1.9], [-44, 12, 1.15, -.9], [-45, -15, 1.1, .3]],
  };
  const [pw, ph, px, pz] = L.panno, k = pw + 'x' + ph;
  if (O.panno.userData.k !== k) {
    O.panno.clear(); O.panno.userData.k = k;
    const g = new T.PlaneGeometry(pw, ph, Math.min(90, pw * 1.4 | 0), Math.min(140, ph * 1.4 | 0)).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), b = Math.max(0, 1 - Math.min(pw / 2 - Math.abs(x), ph / 2 - Math.abs(z)) / 2.5); p.setY(i, (X.rumore(x * .35 + 50, z * .35 + 90) - .5) * .1 + b * (X.rumore(x * .5 + 9, z * .5 + 9) - .35) * .5); p.setX(i, x + b * (X.rumore(z * .3, 4) - .5) * .35); }
    g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 7, p.getZ(i) / 7);
    O.panno.add(mesh(g, M.panno));
    const s = 1.15, bordo = (l, rot, x, z) => { const n = Math.round(l * 1.2), b = new T.PlaneGeometry(l, s, n, 1).rotateX(-Math.PI / 2), u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * l / 4.6); const m = mesh(b, M.gallone, false); m.rotation.y = rot; m.position.set(x, .3, z); O.panno.add(m); };
    if (!verticale) { bordo(pw - .8, 0, 0, ph / 2 - 1); bordo(pw - .8, 0, 0, -ph / 2 + 1); bordo(ph - 2.6, Math.PI / 2, pw / 2 - 1, 0); bordo(ph - 2.6, Math.PI / 2, -pw / 2 + 1, 0); }
    const om = new T.Mesh(G.piano, M.macchia); om.scale.set(pw * 1.13, 1, ph * 1.13); om.position.y = -.27; O.panno.add(om);
  }
  O.panno.position.set(px, 0, pz);
  const metti = (o, [x, z]) => o.position.set(x, .12, z);
  metti(O.premi, L.premi); metti(O.lista, L.lista); metti(O.basePaniere, L.paniere); metti(O.piatto, L.piatto); metti(O.monetePiatto, L.piatto); metti(O.moneteMie, L.mie); metti(O.tab, L.tab);
  O.decori.forEach((d, i) => { const [x, z, s, r] = L.decori[i]; const fuori = Math.abs(x) > L.panno[0] / 2; d.position.set(x, fuori ? -.3 : .05, z); d.scale.setScalar(s); if (r !== undefined) d.rotation.y = r; d.visible = Math.abs(x) !== 40; });
}
function postoCartelle(n) { // posizione e scala di ogni cartella
  if (verticale) return Array.from({ length: n }, (_, i) => ({ x: 0, z: 1 + 3.65 + i * 7.75, s: 1 }));
  const bw = 38.6, bh = 20.6, cx = 11.9, cz = .6; let m = null;
  for (let c = 1; c <= 2; c++) { const r = Math.ceil(n / c), s = Math.min(1.62, (bw - (c - 1) * .6) / c / K.L, (bh - (r - 1) * .5) / r / K.A); if (!m || s > m.s + .02) m = { c, r, s }; }
  const { c, r, s } = m, w = K.L * s + .6, h = K.A * s + .5;
  return Array.from({ length: n }, (_, i) => { const ri = i / c | 0, inR = ri === r - 1 ? n - ri * c : c; return { x: cx + ((i % c) - (inR - 1) / 2) * w, z: cz + (ri - (r - 1) / 2) * h, s }; });
}

// ---------- camera ----------
const proiettato = V();
function posaCamera(c = ora) { cam.position.set(c.x, Math.sin(c.p) * c.d, c.z + Math.cos(c.p) * c.d); cam.lookAt(c.x, 0, c.z); cam.updateMatrixWorld();
  if (c === ora) { const k = c.d * .3; luce.position.set(c.x - k * .42, k * 2.1, c.z - k * .62); luce.target.position.set(c.x, 0, c.z); const raggio = c.d * .5 * Math.max(.62, Math.min(1.12, W / H * .62)); luce.angle = Math.atan(raggio / (k * 2.1)); luce.shadow.camera.near = k * .6; luce.shadow.camera.far = k * 4; seguiCamera(); } }
function inquadra(r, p, soloLarghezza) { // trova la camera che fa stare il rettangolo r nello spazio libero dello schermo
  const c = { x: (r[0] + r[1]) / 2, z: (r[2] + r[3]) / 2, d: 70, p }, tan = Math.tan(cam.fov * Math.PI / 360);
  const lib = { x0: 6, x1: W - 6, y0: ins.alto + 4, y1: H - ins.basso - 4 }; let u;
  for (let i = 0; i < 16; i++) {
    posaCamera(c); let a = 1e9, b = -1e9, e = 1e9, f = -1e9;
    for (const x of [r[0], r[1]]) for (const z of [r[2], r[3]]) { proiettato.set(x, 0, z).project(cam); const X1 = (proiettato.x + 1) / 2 * W, Y1 = (1 - proiettato.y) / 2 * H; a = Math.min(a, X1); b = Math.max(b, X1); e = Math.min(e, Y1); f = Math.max(f, Y1); }
    const sx = (b - a) / (lib.x1 - lib.x0), sy = (f - e) / (lib.y1 - lib.y0);
    c.d *= soloLarghezza ? sx : Math.max(sx, sy); u = 2 * c.d * tan / H;
    c.x += ((a + b) / 2 - (lib.x0 + lib.x1) / 2) * u; c.z += ((e + f) / 2 - (lib.y0 + lib.y1) / 2) * u / Math.sin(p);
  }
  c.fondo = (lib.y1 - lib.y0) * u / Math.sin(p) * .97; posaCamera(ora); return c;
}
export function aggiornaVista(subito) {
  if (!R || !L) return;
  let c; const n = O.cartelle.length, P = verticale ? 1.13 : 1.02;
  if (demo) c = verticale ? inquadra([-10.4, 10.4, -15, 9], .95) : inquadra([-14, 34, -25, 11], .86);
  else if (vista === 'tabellone' && compatto) c = inquadra([L.tab[0] - 11, L.tab[0] + 11, L.tab[1] - 9.9, L.tab[1] + 9.9], 1.25);
  else if (vista === 'premi' && compatto) c = verticale ? inquadra([-10.3, 10.3, -26.6, -4.5], 1.2) : inquadra([-30, 23, -25, -13], 1.15);
  else if (vista === 'vittoria' && compatto) { if (verticale) { c = inquadra([-10.4, 10.4, -14, -1], P, true); c = inquadra([-10.4, 10.4, -.5 - c.fondo, -.5], P, true); } else c = inquadra([-30, 30, -25, -8], 1.1); }
  else if (verticale) {
    const zf = n ? 1 + n * 7.75 : 0, base = inquadra([-10.4, 10.4, zf - 14, zf], P, true), D = base.fondo, cima = stato && stato.fase === 'attesa' ? -27 : -15;
    let zA = Math.max(cima, Math.min(n && stato.fase !== 'attesa' ? .6 : 99, zf - D));
    if (zf - cima < D) zA = (cima + zf - D) / 2; // ci sta tutto: si centra
    limiti = [Math.min(0, cima - zA), Math.max(0, zf - D - zA)]; scorri = Math.max(limiti[0], Math.min(limiti[1], scorri));
    c = inquadra([-10.4, 10.4, zA + scorri, zA + scorri + D], P, true);
  } else if (compatto) c = inquadra([-8, 31.6, -10, 11], 1.2);
  else c = inquadra([-32, 32, -25.2, 11.6], P);
  Object.assign(voglio, { x: c.x, z: c.z, d: c.d, p: c.p }); if (subito) Object.assign(ora, voglio);
  sveglia();
}
export function impostaVista(v) { if (v !== vista) { vista = v; scorri = 0; } aggiornaVista(); }
export function ridimensiona(inserti) {
  if (!R) return;
  const w = innerWidth, h = innerHeight, primaV = verticale, cambia = w !== W || h !== H;
  Object.assign(ins, inserti);
  if (cambia || !L) { W = w; H = h; R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); disponi(); if (stato) { sistemaCartelle(); segnalini(false); soldi(); } }
  aggiornaVista(cambia || primaV !== verticale);
}
function puntatore(c, alTocco) {
  let y0 = null, mosso = 0;
  c.addEventListener('pointerdown', e => { y0 = e.clientY; mosso = 0; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => { if (y0 === null) return; const dy = e.clientY - y0; y0 = e.clientY; mosso += Math.abs(dy); scorrimento(-dy); });
  c.addEventListener('pointerup', e => { y0 = null; if (mosso < 6 && !demo) { const v = V((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2, .5).unproject(cam).sub(cam.position).normalize(), k = -cam.position.y / v.y, x = cam.position.x + v.x * k, z = cam.position.z + v.z * k; if (Math.abs(x - L.lista[0]) < 5 && Math.abs(z - L.lista[1]) < 5.4) return alTocco('giocatori');
      for (const [i, p] of postoCartelle(O.cartelle.length || 1).entries()) { if (!O.cartelle[i]) break; const c = Math.floor(((x - p.x) / p.s + K.L / 2 - K.mx) / K.cw), r = Math.floor(((z - p.z) / p.s + K.A / 2 - K.my) / K.ch); if (c >= 0 && c < 9 && r >= 0 && r < 3) { const n = stato.io.cartelle[i][r][c]; if (n) alTocco('numero', i, n); return; } } } });
  c.addEventListener('pointercancel', () => { y0 = null; });
  c.addEventListener('wheel', e => scorrimento(e.deltaY), { passive: true });
}
function scorrimento(dy) {
  if (!verticale || demo || vista !== 'cartelle') return;
  scorri += dy * 2 * ora.d * Math.tan(cam.fov * Math.PI / 360) / H / Math.sin(ora.p); aggiornaVista(); ora.z = voglio.z;
}

// ---------- monete ----------
function spezza(c, spicci) { // centesimi -> monete; tiene da parte qualche moneta da 20 per pagare le cartelle
  const r = []; if (spicci) while (r.length < 5 && c >= 20 && (c - 20) >= 0) { r.push(20); c -= 20; }
  for (const v of [200, 100, 50, 20, 10, 5, 2, 1]) while (c >= v) { r.push(v); c -= v; }
  return r.sort((a, b) => b - a);
}
function nuovaMoneta(v) { return mesh(G.moneta[v], M.moneta[v]); }
const conti = { mio: -1, piatto: -1 };
function postiMie(mm, largo) { // pile ordinate per valore
  const gruppi = []; for (const v of mm) { const g = gruppi.at(-1); if (g && g.v === v && g.n < 5) g.n++; else gruppi.push({ v, n: 1 }); }
  const passo = Math.min(2.95, largo / Math.max(1, gruppi.length)), r = X.caso(4), out = [], righe = verticale ? 1 : 2, perRiga = Math.ceil(gruppi.length / righe);
  gruppi.forEach((g, i) => { const ri = verticale ? 0 : Math.floor(i / perRiga), pp = verticale ? passo : Math.min(3.4, largo / perRiga); for (let k = 0; k < g.n; k++) out.push([1.4 + (verticale ? i : i % perRiga) * pp + (r() - .5) * .22 + k * .1, k * .2, (verticale ? 0 : -1.8 + ri * 3.6) + (r() - .5) * .3 - k * .16, (r() - .5) * .7]); });
  return out;
}
function postiPiatto(n) { const r = X.caso(6), out = [], str = [9, 7, 6, 5]; let i = 0, y = .19; while (out.length < n) { const m = str[Math.min(3, i)], rag = [2.45, 2.0, 1.6, 1.3][Math.min(3, i)]; for (let k = 0; k < m && out.length < n; k++) { const a = k / (m - 1) * TAU + i * .7, q = k === m - 1 ? 0 : rag; out.push([Math.cos(a) * q + (r() - .5) * .3, y + k * .012, Math.sin(a) * q + (r() - .5) * .3, (r() - .5) * 1.1]); } y += .215; i++; } return out; }
function mucchio(g, mm, posti) { g.clear(); mm.forEach((v, i) => { const m = nuovaMoneta(v), [x, y, z, r] = posti[i]; m.position.set(x, y, z); m.rotation.y = r; g.add(m); }); sveglia(); }
function mettiMie(c) { conti.mio = c; const m = spezza(c, true); mucchio(O.moneteMie, m, postiMie(m, L.mie[2])); }
function mettiPiatto(c) { conti.piatto = c; const m = spezza(c); mucchio(O.monetePiatto, m, postiPiatto(m.length)); }
let voli = 0;
function soldi() { if (!stato || voli) return; mettiMie(stato.io.saldo); mettiPiatto(stato.nelPiatto); }
function vola(v, da, a, { ritardo = 0, durata = 620, alto = 3, giri = 1, fine }) {
  const m = nuovaMoneta(v); m.visible = false; scena.add(m); voli++;
  const r0 = Math.random() * TAU;
  muovi(durata, (k, t) => { m.visible = true; m.position.lerpVectors(da, a, k); m.position.y += Math.sin(t * Math.PI) * alto; m.rotation.set(Math.sin(t * Math.PI) * giri * 1.2, r0 * (1 - t), Math.sin(t * Math.PI * 2) * giri * .5); },
    { ritardo, fine: () => { scena.remove(m); voli--; fine && fine(); if (!voli) soldi(); sveglia(); } });
}
const centroPiatto = () => V(L.piatto[0], .5, L.piatto[1]), mieMonete = () => V(L.mie[0] + 3, .4, L.mie[1]);
function postoAltri(id) { const a = (id * 2.4) % 3.1, d = verticale ? 17 : 42; return V(L.piatto[0] * .5 - Math.cos(a) * d, .5, L.piatto[1] - 4 - Math.sin(a) * d * .5); }
export function acquisto(id, mio) {
  if (!R || !stato) return;
  const da = mio ? mieMonete() : postoAltri(id);
  if (mio) mettiMie(Math.max(0, stato.io.saldo - (stato.io.saldo === conti.mio ? 20 : 0)));
  vola(20, da, centroPiatto(), { durata: 700, alto: 1.6, giri: .35, fine: () => S.moneta(0, 1) });
}

// ---------- cartelle ----------
function sistemaCartelle() {
  const kk = stato.io.cartelle, chiave = kk.map(k => k.join()).join('|');
  if (O.chiaveK !== chiave) {
    const prima = O.cartelle.length, crescono = O.chiaveK !== undefined && chiave.startsWith(O.chiaveK) && kk.length === prima + 1;
    if (!crescono) { O.cartelle.forEach(c => { scena.remove(c); c.children[0].material[0].map.dispose(); }); O.cartelle = []; }
    for (let i = O.cartelle.length; i < kk.length; i++) { const c = faiCartella(kk[i], i, qualita > 0 ? 1150 : 900); c.userData.nuova = crescono; O.cartelle.push(c); scena.add(c); }
    O.chiaveK = chiave;
  }
  postoCartelle(kk.length || 1).forEach((p, i) => {
    const c = O.cartelle[i]; if (!c) return; const r = ((i * 37) % 7 - 3) * .0035;
    if (c.userData.volo) { c.userData.volo.ferma(false); c.userData.volo = null; } // la disposizione è cambiata mentre arrivava
    c.rotation.y = r; c.scale.setScalar(p.s);
    if (c.userData.nuova) { c.userData.nuova = false; const z0 = p.z + 30; c.position.set(p.x, 3, z0); c.userData.volo = muovi(620, t => c.position.set(p.x, .1 + (1 - t) * 3, z0 + (p.z - z0) * t), { curva: esci, ritardo: 200 }); setTimeout(() => S.legno(.4), 620); } else c.position.set(p.x, .1, p.z);
  });
}
function faiCartella(celle, i, ris, opz) {
  const c = X.tela(ris, Math.round(ris * K.A / K.L)); X.disegnaCartella(c.getContext('2d'), ris, celle, i, opz);
  const g = new T.Group(); g.add(mesh(lastra(K.L, K.A, .24, 40 + i), [std({ map: tex(c), roughness: .95, envMapIntensity: .35 }), M.cartone])); 
  const o = ombraSotto(K.L * 1.09, K.A * 1.16); o.position.y = -.07; g.add(o);
  g.userData.aloni = [];
  if (!opz) for (let r = 0; r < 4; r++) { const a = new T.Mesh(G.piano, M.alone[r === 3 ? 1 : 0].clone()); if (r < 3) { a.scale.set(K.L + .1, 1, K.ch + .55); a.position.set(0, .27 + r * .004, K.my + (r + .5) * K.ch - K.A / 2); } else { a.scale.set(K.L + .9, 1, K.A + .9); a.position.y = .27; } a.visible = false; a.renderOrder = 3; const ev = new T.Mesh(G.piano, M.evidenziatore); ev.renderOrder = 2; ev.scale.set(.955, 1, .8); ev.position.y = -.004; a.add(ev); g.add(a); g.userData.aloni.push(a); }
  return g;
}
const segni = new Map();
let miei = null; // null = si coprono da soli, altrimenti l'insieme dei numeri toccati
export function impostaMiei(m) { miei = m; if (stato && !demo) { segnalini(false); illumina(); } }
export function copri(i, n) { miei.add(i + ':' + n); segnalini(true, true); illumina(); }
function coperto(i, n, usciti) { return usciti.has(n) && (demo || !miei || miei.has(i + ':' + n)); }
function segnalini(conAnimazione, subito) {
  const usciti = new Set(stato.estratti), tieni = new Set(); let nuovi = 0;
  stato.io.cartelle.forEach((k, i) => k.forEach((riga, r) => riga.forEach((n, c) => {
    if (!n || !coperto(i, n, usciti)) return; const ch = i + ':' + n; tieni.add(ch);
    if (!segni.has(ch)) { const q = X.caso(n * 31 + i * 7), s = { i, r, c, buccia: q() < .3, rot: (q() - .5) * .9 + (q() < .5 ? Math.PI : 0), dx: (q() - .5) * .42, dz: .58 + q() * .14, h: 0 }; segni.set(ch, s);
      if (conAnimazione) { s.h = 6; const d = subito ? 0 : 500 + nuovi++ * 90; muovi(380, t => { s.h = 6 * (1 - t); disegnaSegni(); }, { ritardo: d, curva: t => t * t, fine: S.fagiolino }); } }
  })));
  for (const ch of segni.keys()) if (!tieni.has(ch)) segni.delete(ch);
  disegnaSegni();
}
function disegnaSegni() {
  const posti = postoCartelle(stato.io.cartelle.length || 1); let a = 0, b = 0;
  for (const s of segni.values()) { const p = posti[s.i]; if (!p) continue; const x = p.x + (K.mx + (s.c + .5) * K.cw - K.L / 2 + s.dx) * p.s, z = p.z + (K.my + (s.r + .5) * K.ch - K.A / 2 + s.dz) * p.s, m = matrice(x, .32 + s.h, z, s.h * .5, s.rot, 0, p.s * (s.buccia ? .84 : .94)); if (s.buccia) O.bucce.setMatrixAt(b++, m); else O.fagioli.setMatrixAt(a++, m); }
  O.fagioli.count = a; O.bucce.count = b; O.fagioli.instanceMatrix.needsUpdate = O.bucce.instanceMatrix.needsUpdate = true; sveglia();
}
export function quasi(s) { // righe (o cartelle) a cui manca un solo numero per il premio in palio
  const out = []; if (s.fase !== 'partita') return out;
  const u = new Set(s.estratti), serve = [2, 3, 4, 5, 15][s.premioCorrente];
  s.io.cartelle.forEach((k, i) => { if (serve === 15) { if (k.flat().filter(n => n && coperto(i, n, u)).length === 14) out.push([i, 3]); } else k.forEach((r, j) => { if (r.filter(n => n && coperto(i, n, u)).length === serve - 1) out.push([i, j]); }); });
  return out;
}
let respiro;
function illumina() {
  const q = new Set(quasi(stato).map(a => a.join())), accesi = []; let nuovo = false;
  O.cartelle.forEach((c, i) => c.userData.aloni.forEach((a, r) => { const v = q.has(i + ',' + r); if (v && !a.visible) nuovo = true; a.visible = v; a.material.opacity = 1; if (v) accesi.push(a); }));
  if (nuovo) { respiro && respiro.ferma(); respiro = muovi(2400, (_, t) => { const o = .62 + .38 * Math.cos(t * TAU * 3); accesi.forEach(a => { a.material.opacity = o; }); }); }
}

// ---------- tabellone ----------
function aggiornaTabellone() {
  const e = stato.estratti; e.forEach((n, i) => { if (inVolo === n) { O.pezzi.metti(i, n, matrice(0, -50, 0, 0, 0, 0)); return; } const [x, z] = X.cellaTabellone(n); O.pezzi.metti(i, n, matrice(x, .4, z, 0, ((n * 7) % 9 - 4) * .025, 0, 1)); });
  O.pezzi.quanti(e.length); const u = e.at(-1); O.anello.visible = !!u && inVolo !== u; if (u) { const [x, z] = X.cellaTabellone(u); O.anello.position.set(x, .62, z); }
  sveglia();
}

export function aggiorna(s, prova = false) {
  if (!R) return;
  const vecchio = stato; stato = s; demo = prova;
  if (!L) disponi();
  sistemaCartelle();
  segnalini(!!vecchio && !prova && s.estratti.length === vecchio.estratti.length + 1);
  aggiornaTabellone(); illumina();
  if (!voli && (conti.mio !== s.io.saldo || conti.piatto !== s.nelPiatto)) soldi();
  const f = O.premi.userData, res = qualita > 0 ? 64 : 46;
  scriviFoglio(O.premi, JSON.stringify([s.premi, s.premioCorrente, s.fase]), () => X.foglioPremi(f.l, f.a, res, s.premi, s.fase === 'partita' ? s.premioCorrente : -1, euro));
  scriviFoglio(O.lista, JSON.stringify([s.giocatori, s.titolare]), () => X.foglioGiocatori(f.l, f.a, res, s.giocatori, s.titolare, s.io.id, euro));
  aggiornaVista(!vecchio);
}

// ---------- estrazione ----------
let inVolo = 0, volo = [];
function versoCamera(o, dist, x, y, scala, incl = 0) { // posizione fissa davanti agli occhi, in pixel dal centro
  const u = 2 * dist * Math.tan(cam.fov * Math.PI / 360) / H, d = V(0, 0, -1).applyQuaternion(cam.quaternion), r = V(1, 0, 0).applyQuaternion(cam.quaternion), s = V(0, 1, 0).applyQuaternion(cam.quaternion);
  o.p = cam.position.clone().addScaledVector(d, dist).addScaledVector(r, x * u).addScaledVector(s, -y * u); o.s = scala * u;
  o.q = cam.quaternion.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2 - incl, 0, 0))); return o;
}
const centroY = () => (ins.alto + H - ins.basso) / 2 - H / 2;
let tieniGrande = null;
function seguiCamera() { if (tieniGrande) tieniGrande(); for (const t of O.trofei ? O.trofei.children : []) t.userData.segui(); }

export function scuoti(ms) {
  if (!R || !L) return;
  O.dentroPos.forEach((p, i) => { p.f = Math.random() * 6; });
  muovi(ms, (_, t) => {
    const f = Math.sin(t * Math.PI), a = t * ms / 1000;
    O.paniere.rotation.set(Math.sin(a * 31) * .13 * f, Math.sin(a * 23) * .25 * f, Math.cos(a * 27) * .15 * f); O.paniere.position.set(Math.sin(a * 29) * .4 * f, Math.abs(Math.sin(a * 17)) * .7 * f, Math.cos(a * 25) * .3 * f);
    O.dentroPos.forEach((p, i) => O.dentro.metti(i, p[6], matrice(p[0] * (1 - .1 * f), p[1] + Math.abs(Math.sin(a * 19 + p.f)) * .9 * f, p[2] * (1 - .1 * f), p[3] + Math.sin(a * 14 + p.f) * f, p[4] + a * 3 * f, p[5], 1)));
  }, { curva: t => t });
}
// Il numero esce dal paniere coperto, resta in bilico davanti a tutti, poi si gira.
const T1 = {}, grandeY = () => centroY() - 26, distG = () => ora.d * .4, raggioG = () => Math.min(W * .3, (H - ins.alto - ins.basso) * .33, 190) / .9;
const posa = (p, q, s) => { const g = O.grande; g.visible = true; g.position.copy(p); g.quaternion.copy(q); g.scale.setScalar(s); };
const giroQ = new T.Quaternion(), asseY = V(0, 1, 0), mezzo = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0));
function davanti(angolo, scala = 1, dx = 0, dy = 0, rulla = 0) { // angolo: 0 = numero, PI = dorso
  versoCamera(T1, distG(), dx, grandeY() + dy, raggioG() * scala);
  T1.q = cam.quaternion.clone().multiply(giroQ.setFromAxisAngle(asseY, angolo)); if (rulla) T1.q.multiply(giroQ.setFromAxisAngle(V(0, 0, 1), rulla));
  T1.q.multiply(mezzo); return T1;
}
let tesa = false;
function luci(k) { luce.intensity = 3.6 * k; scena.environmentIntensity = .42 * (.35 + .65 * k); }
function ferma() { volo.forEach(a => a.ferma(false)); volo = []; tieniGrande = null; tesa = false; if (R) { O.grande.visible = false; luci(1); } if (inVolo) { inVolo = 0; if (stato) aggiornaTabellone(); } }

export function prepara(ms, cuore) {
  ferma(); S.rullo(ms, cuore); if (!R || !L || ms < 900) return;
  const scossa = ms * .4, tr = 520, su = scossa + tr;
  scuoti(scossa + 200); S.paniere(scossa);
  volo.push(muovi(ms - 60, (_, t) => luci(1 - .5 * Math.min(1, t * 2.2)), { curva: t => t }));
  const [bx, bz] = L.paniere; let da = V(bx, 5.2, bz), terra = V(bx + 1.2, .95, bz + 6.2), fine = V(bx + 5.4, .95, bz + 7);
  proiettato.copy(da).project(cam); if (proiettato.y > 1.05 || Math.abs(proiettato.x) > 1.05) { const z = ora.z - ora.d * .36; da = V(ora.x - 3, 9, z); terra = V(ora.x - 2, .95, z + 6); fine = V(ora.x + 2, .95, z + 7); }
  const P = V(), Q = new T.Quaternion(), rot = new T.Quaternion(), pA = V(), qA = new T.Quaternion();
  volo.push(muovi(tr, (_, t) => { // cade mostrando solo il dorso
    if (t < .45) { const k = t / .45; P.lerpVectors(da, terra, k); P.y += Math.sin(k * Math.PI) * 3.2; Q.setFromEuler(eu.set(-Math.PI / 2 - (1 - k) * 1.2, (1 - k) * 2, 0)); } else { const k = (t - .45) / .55; P.lerpVectors(terra, fine, k); Q.setFromEuler(eu.set(-Math.PI / 2, 0, 0)).multiply(rot.setFromAxisAngle(asseY, k * 4.6)); }
    posa(P, Q, 1);
  }, { ritardo: scossa, curva: t => t, fine: () => S.rotola() }));
  const t0 = performance.now();
  volo.push(muovi(360, t => { if (!pA.lengthSq()) { pA.copy(O.grande.position); qA.copy(O.grande.quaternion); } davanti(Math.PI); posa(P.lerpVectors(pA, T1.p, t), Q.slerpQuaternions(qA, T1.q, t), 1 + (T1.s - 1) * t); }, { ritardo: su, curva: esci, fine: () => {
    tesa = true; tieniGrande = () => { // trema e accenna a girarsi, sempre di più
      const t = performance.now() - t0, k = Math.min(1, Math.max(0, (t - su - 360) / Math.max(1, ms - su - 360))), a = t / 1000;
      davanti(Math.PI + Math.sin(a * 2.6) * (.12 + .34 * k), .86 + .14 * k, Math.sin(a * 47) * 2.2 * k * k, Math.cos(a * 41) * 2.2 * k * k, Math.sin(a * 33) * .03 * k); posa(T1.p, T1.q, T1.s);
    };
  } }));
  volo.push(muovi(Math.max(0, ms - su) + 900, () => {}, { ritardo: su, curva: t => t })); // tiene viva l'animazione
}
export function scopri(n, ms, msTieni, quandoGrande) {
  if (!R || !L) { setTimeout(() => { S.svela(); quandoGrande(); }, Math.max(0, ms)); return; }
  for (const [c, r] of [[G.cg, false], [G.cgr, true]]) { const x = c.getContext('2d'); x.clearRect(0, 0, 512, 512); X.disegnaPezzo(x, 256, 256, 254, n, r); } G.tg.needsUpdate = G.tgr.needsUpdate = true;
  inVolo = n; ms = Math.max(0, ms); const g = O.grande, P = V(), Q = new T.Quaternion(), inizio = Math.max(0, ms - 170); let da = null;
  volo.push(muovi(380, (_, t) => { // si gira
    if (!da) { da = tesa ? Math.PI : Math.PI * .9; tieniGrande = null; } const k = esci(t);
    luci(.5 + .5 * k + .25 * Math.sin(t * Math.PI)); davanti(da * (1 - k), 1 + .16 * Math.sin(t * Math.PI)); posa(T1.p, T1.q, T1.s);
  }, { ritardo: inizio, curva: t => t, fine: () => { luci(1); tieniGrande = () => { davanti(0); posa(T1.p, T1.q, T1.s); }; } }));
  setTimeout(() => { if (inVolo === n) { S.svela(); quandoGrande(); } }, ms);
  const pB = V(), qB = new T.Quaternion(), qF = new T.Quaternion(); let sB = 0;
  volo.push(muovi(420, t => {
    if (!sB) { tieniGrande = null; pB.copy(g.position); qB.copy(g.quaternion); sB = g.scale.x; }
    const [x, z] = X.cellaTabellone(n); let a = V(L.tab[0] + x, .5, L.tab[1] + z); if (compatto && vista !== 'tabellone') a = V(ora.x, 6, ora.z - ora.d * .55);
    posa(P.lerpVectors(pB, a, t), Q.slerpQuaternions(qB, qF, t), sB + (1 - sB) * t);
  }, { ritardo: ms + msTieni, fine: () => { g.visible = false; inVolo = 0; tesa = false; if (stato) aggiornaTabellone(); S.legno(.6); } }));
}

// ---------- vittoria ----------
export function vittoria(ev, mioId) {
  if (!R || !L) return;
  ferma(); O.trofei.clear();
  const ord = [...ev.vincitori].sort((a, b) => (b.id === mioId) - (a.id === mioId)), mostra = ord.slice(0, 3), n = mostra.length, prima = vista;
  mostra.forEach((v, i) => {
    const k = v.cartelle[0], g = faiCartella(k.cartella, k.indice, 1000, { evidenzia: new Set(k.numeri) }); g.remove(g.children[1]);
    const m = g.children[0].material[0]; m.emissive = new T.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = .3;
    const c = X.tela(640, 128), x = c.getContext('2d'); x.drawImage(X.carta([250, 244, 226], 6), 0, 0, 640, 256); x.fillStyle = '#9c1620'; x.font = `700 92px ${X.MANO}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(v.nome, 320, 62, 600);
    const et = mesh(new T.PlaneGeometry(7.5, 1.5).rotateX(-Math.PI / 2), std({ map: tex(c), emissive: 0xffffff, emissiveMap: tex(c), emissiveIntensity: .3 })); et.position.set(-4.4, .3, -K.A / 2 - .45); et.rotation.y = .03; g.add(et);
    let e = 0; const o = {};
    g.userData.segui = () => {
      const largo = verticale ? Math.min(W * .93, (H - ins.alto - ins.basso) * .62 / n * K.L / 9) : Math.min(W * [.5, .4, .31][n - 1], (H - ins.alto - ins.basso) * .5 * K.L / 9), px = largo / K.L;
      const passo = 9.6 * px, yy = verticale ? ins.alto + 16 + 5.6 * px + i * passo - H / 2 : centroY() - (H - ins.alto - ins.basso) * .06, xx = verticale ? 0 : (i - (n - 1) / 2) * (largo + 26);
      versoCamera(o, ora.d * .42, xx, yy + (1 - e) * H * .7, px, .1); g.position.copy(o.p); g.quaternion.copy(o.q); g.scale.setScalar(o.s); g.visible = e > 0;
    };
    O.trofei.add(g); muovi(520, t => { e = t; }, { ritardo: i * 140, curva: esci }); muovi(380, t => { e = 1 - t; }, { ritardo: ev.durata - 420, fine: () => { O.trofei.remove(g); m.map.dispose(); } });
  });
  if (compatto) { impostaVista('vittoria'); setTimeout(() => { if (vista === 'vittoria') impostaVista(prima === 'vittoria' ? 'cartelle' : prima); }, ev.durata - 300); }
  muovi(ev.durata, (_, t) => { const k = Math.min(1, t * 10, (1 - t) * 10); luce.intensity = 3.6 * (1 - .38 * k); scena.environmentIntensity = .42 * (1 - .3 * k); }, { curva: t => t });
  // monete dal piatto a chi ha vinto
  const tutte = ev.vincitori.flatMap(v => spezza(ev.quota).map(m => [m, v.id])).slice(0, 40), vin = ev.vincitori.some(v => v.id === mioId);
  tutte.forEach(([m, id], i) => { const a = id === mioId ? mieMonete().add(V(Math.random() * 6 - 2, 0, Math.random() * 2 - 1)) : postoAltri(id); vola(m, centroPiatto().add(V(Math.random() * 3 - 1.5, .2, Math.random() * 3 - 1.5)), a, { ritardo: 750 + i * 110, durata: 850, alto: 6, giri: 2.5, fine: () => S.moneta(0, id === mioId ? 1.1 : .7) }); });
  S.festa(ev.premio === 'tombola'); setTimeout(() => S.monete(vin ? 14 : 8, 1.4), 900);
}
export function pulisci() { ferma(); O.trofei && O.trofei.clear(); O.chiaveK = undefined; segni.clear(); }
export function _prova() { return { ora, voglio, W, H, n: R.info.render, anim: anim.size, qualita }; }
export function _punto(i, r, c) { const p = postoCartelle(O.cartelle.length)[i]; proiettato.set(p.x + (K.mx + (c + .5) * K.cw - K.L / 2) * p.s, .3, p.z + (K.my + (r + .5) * K.ch - K.A / 2) * p.s).project(cam); return [(proiettato.x + 1) / 2 * W, (1 - proiettato.y) / 2 * H]; }

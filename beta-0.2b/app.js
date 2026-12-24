// Carrete beta 0.2b: estante, cámara con revelado automático y galería. GPL-2.0.
{
const $ = id => document.getElementById(id);
const film = k => FILMS.find(f => f.k === k) || FILMS[0];
const nombre = f => f.b + ' ' + f.n;
const espera = ms => new Promise(r => setTimeout(r, ms));
let notaT;
const nota = t => { $('nota').textContent = t; $('nota').classList.add('si'); clearTimeout(notaT); notaT = setTimeout(() => $('nota').classList.remove('si'), 3200); };

// ---------- guardado en el teléfono (IndexedDB; en memoria si el navegador no lo permite)
const Caja = (() => {
  const mem = new Map(); let persistente = true;
  const db = new Promise(ok => { try {
    const r = indexedDB.open('carrete-0.2b', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('c');
    r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => { persistente = false; ok(null); };
  } catch { persistente = false; ok(null); } });
  const op = async (modo, f) => { const d = await db; if (!d) return null; return new Promise((ok, mal) => { const t = d.transaction('c', modo), q = f(t.objectStore('c')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => mal(t.error || new Error('Sin espacio')); }); };
  return {
    async lee(k) { if (mem.has(k)) return mem.get(k); return (await op('readonly', s => s.get(k))) ?? undefined; },
    async pon(k, v) { if (!(await db)) { mem.set(k, v); return; } await op('readwrite', s => s.put(v, k)); },
    async borra(k) { mem.delete(k); await op('readwrite', s => s.delete(k)); },
    listo: () => db.then(() => persistente)
  };
})();
// Las fotos se guardan como bytes: Safari los conserva mejor que los Blob
const ponFoto = async (k, blob) => Caja.pon(k, await blob.arrayBuffer());
const leeFoto = async k => { const b = await Caja.lee(k); return b && new Blob([b], { type: 'image/jpeg' }); };

let E = { sel: 'portra400', repisa: 'neg', favs: [], rec: [], rollos: [], exp: 36, disp: 'foto', visor: 'clasico', tam: 'L', fecha: 'no', lab: 'auto' };
let cola = Promise.resolve();
const guarda = () => (cola = cola.then(() => Caja.pon('estado', JSON.parse(JSON.stringify(E)))).catch(() => nota('No queda espacio para guardar. Elimina algún rollo.')));
const actual = () => E.rollos.find(r => r.e === 'abierto');
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- imágenes
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const suelta = c => { if (c && c.tagName === 'CANVAS') c.width = c.height = 0; }; // Safari limita la memoria de los canvas
function abre(blob) {
  return new Promise((ok, mal) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 4000); }; i.onerror = () => { URL.revokeObjectURL(u); mal(new Error('formato')); }; i.src = u; });
}
function copia(src, sw, sh, max) {
  const e = Math.min(1, max / Math.max(sw, sh), Math.sqrt(16e6 / (sw * sh))), c = lienzo(Math.max(1, Math.round(sw * e)), Math.max(1, Math.round(sh * e))), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
}
const jpeg = (c, q = .94) => new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('memoria')), 'image/jpeg', q));
async function original(f, max) { const b = await leeFoto(f.id); if (!b) throw new Error('Falta la foto original'); const i = await abre(b); return copia(i, i.naturalWidth, i.naturalHeight, max); }
const clave = c => E.lab === 'auto' ? Motor.medir(c) : 0;
const TAM = { S: 1080, M: 2048, L: 4096 };

// siete segmentos, para el visor y la fecha
const SEG = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111, '-': 64, S: 109, E: 121, ' ': 0 };
function segmentos(x, t, px, py, h, col) {
  const w = h * .54, g = h * .11, sk = .1; x.fillStyle = col; x.save(); x.translate(px, py); x.transform(1, 0, -sk, 1, h * sk, 0); let X = 0;
  const H = (a, b) => { x.beginPath(); x.moveTo(a + g * .6, b); x.lineTo(a + g, b - g / 2); x.lineTo(a + w - g, b - g / 2); x.lineTo(a + w - g * .6, b); x.lineTo(a + w - g, b + g / 2); x.lineTo(a + g, b + g / 2); x.fill(); };
  const V = (a, b) => { const l = h / 2; x.beginPath(); x.moveTo(a, b + g * .6); x.lineTo(a + g / 2, b + g); x.lineTo(a + g / 2, b + l - g); x.lineTo(a, b + l - g * .6); x.lineTo(a - g / 2, b + l - g); x.lineTo(a - g / 2, b + g); x.fill(); };
  for (const c of String(t)) {
    if (c === '.') { x.fillRect(X - g * 1.2, h - g / 2, g, g); continue; }
    if (c === "'") { x.fillRect(X, 0, g, h * .28); X += g * 2.4; continue; }
    const m = SEG[c] ?? 0;
    if (m & 1) H(X, 0); if (m & 2) V(X + w, 0); if (m & 4) V(X + w, h / 2); if (m & 8) H(X, h); if (m & 16) V(X, h / 2); if (m & 32) V(X, 0); if (m & 64) H(X, h / 2);
    X += c === ' ' ? w * .7 : w + h * .24;
  }
  x.restore(); return X;
}
function fecha(c, t, mono) {
  const x = c.getContext('2d'), d = new Date(t), p = n => String(n).padStart(2, '0'), s = `'${p(d.getFullYear() % 100)} ${p(d.getMonth() + 1)} ${p(d.getDate())}`;
  const h = Math.max(c.width, c.height) * .021, an = segmentos(x, s, -9999, 0, h, '#000');
  x.save(); x.shadowColor = mono ? 'rgba(255,255,255,.7)' : 'rgba(255,70,10,.9)'; x.shadowBlur = h * .35;
  segmentos(x, s, c.width - an - h * 1.6, c.height - h * 2.6, h, mono ? '#f6f4f0' : '#ff9a3c'); x.restore();
}
const semilla = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 9973 + 1; };
const peliculaDe = (r, f) => film(f.film || r.film);
async function hazCopia(r, f, max) {
  const o = await original(f, max), p = peliculaDe(r, f);
  // sin esperas entre revelar y copiar: el visor usa el mismo lienzo
  const t = await Motor.tabla(), g = Motor.revelarCon(t, o, o.width, o.height, p, f.aj, clave(o), semilla(f.id));
  const c = lienzo(o.width, o.height); c.getContext('2d').drawImage(g, 0, 0); suelta(o);
  if (E.fecha === 'si') fecha(c, f.t, p.m); return c;
}
async function hazMini(r, f) { const c = await hazCopia(r, f, 480), b = await jpeg(c, .85); await ponFoto('t' + f.id, b); if (minis.has(f.id)) URL.revokeObjectURL(minis.get(f.id)); minis.delete(f.id); suelta(c); }
const minis = new Map();
async function mini(f) { if (!minis.has(f.id)) { const b = await leeFoto('t' + f.id); if (!b) return ''; if (minis.has(f.id)) return minis.get(f.id); minis.set(f.id, URL.createObjectURL(b)); } return minis.get(f.id); }

// ---------- ventanas
function hoja(titulo, cuerpo, botones) {
  return new Promise(ok => {
    const d = $('hoja'); d.innerHTML = `<h2>${titulo}</h2>${cuerpo}<div class="bot"></div>`;
    const fin = v => { d.onclose = null; d.close(); ok(v); };
    for (const [t, v, claro] of botones) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (claro ? ' claro' : ''); b.textContent = t; b.onclick = () => fin(v); d.lastChild.append(b); }
    d.onclose = () => ok(null); if (!d.open) d.showModal();
  });
}

// ---------- navegación
let vista = 'estante';
function ir(v) {
  if (vista === 'camara' && v !== 'camara') apaga();
  vista = v; document.body.dataset.v = v;
  for (const s of document.querySelectorAll('main>section')) s.hidden = s.id !== v;
  for (const b of document.querySelectorAll('nav button')) b.toggleAttribute('aria-current', b.dataset.ir === v);
  document.querySelector('meta[name=theme-color]').content = v === 'camara' ? '#0b0a0a' : '#ffffff';
  if (v === 'camara') pintaCamara(); if (v === 'galeria') pintaGaleria(); if (v === 'ajustes') pintaAjustes(); if (v === 'estante') centra(false);
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => ir(b.dataset.ir);

// ---------- estante
const REPISAS = [['fav', 'Favoritas'], ['rec', 'Recientes'], ['neg', 'Negativo color'], ['slide', 'Diapositiva'], ['bw', 'Blanco y negro'], ['cine', 'Cine']];
let fotoPortada = null, clavePortada = 0, verOriginal = false, turno = 0;
const enRepisa = () => E.repisa === 'fav' ? E.favs.map(film) : E.repisa === 'rec' ? E.rec.map(film) : FILMS.filter(f => f.g === E.repisa);
$('repisas').innerHTML = REPISAS.map(([k, t]) => `<button type="button" role="tab" data-k="${k}">${t}</button>`).join('');
for (const b of $('repisas').children) b.onclick = () => { E.repisa = b.dataset.k; const l = enRepisa(); if (l.length && !l.some(f => f.k === E.sel)) E.sel = l[0].k; pintaRiel(); pintaFicha(); guarda(); };

function pintaRiel() {
  for (const b of $('repisas').children) { const s = b.dataset.k === E.repisa; b.setAttribute('aria-selected', s); if (s) $('repisas').scrollTo({ left: b.offsetLeft - 60, behavior: 'smooth' }); }
  const l = enRepisa();
  $('riel').innerHTML = l.length ? l.map(f => `<button class="lata" type="button" data-k="${f.k}" aria-label="${nombre(f)}"><i></i><b></b><span><small>${f.b}</small><strong>${f.n}</strong><em>${f.iso}</em><u>${f.sw.map(c => `<s style="background:${c}"></s>`).join('')}</u></span><b></b></button>`).join('')
    : `<p>${E.repisa === 'fav' ? 'Marca una película con la estrella y aparecerá aquí.' : 'Aquí aparecen los últimos rollos que cargues.'}</p>`;
  for (const b of $('riel').querySelectorAll('.lata')) b.onclick = () => b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  centra(false);
}
function centra(suave = true) { const b = $('riel').querySelector(`[data-k="${E.sel}"]`); if (b) $('riel').scrollTo({ left: b.offsetLeft - ($('riel').clientWidth - b.offsetWidth) / 2, behavior: suave ? 'smooth' : 'instant' }); marca(); }
const marca = () => { for (const b of $('riel').children) b.toggleAttribute('aria-current', b.dataset.k === E.sel); };
let rielT;
$('riel').addEventListener('scroll', () => {
  if (vista !== 'estante') return;
  const m = $('riel').scrollLeft + $('riel').clientWidth / 2; let mejor = null, d = 1e9;
  for (const b of $('riel').querySelectorAll('.lata')) { const x = Math.abs(b.offsetLeft + b.offsetWidth / 2 - m); if (x < d) { d = x; mejor = b; } }
  if (mejor && mejor.dataset.k !== E.sel) { E.sel = mejor.dataset.k; marca(); pintaFicha(); clearTimeout(rielT); rielT = setTimeout(guarda, 500); }
}, { passive: true });
function mueve(n) { const l = enRepisa(), i = l.findIndex(f => f.k === E.sel) + n; if (l[i]) $('riel').querySelector(`[data-k="${l[i].k}"]`).scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
$('antes').onclick = () => mueve(-1); $('despues').onclick = () => mueve(1);
$('riel').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); mueve(e.key === 'ArrowLeft' ? -1 : 1); } };

function pintaFicha() {
  const f = film(E.sel); $('fNombre').textContent = nombre(f); $('fDatos').textContent = `ISO ${f.iso} · ${f.p} · ${f.d}`;
  $('fav').setAttribute('aria-pressed', E.favs.includes(f.k)); pintaPortada();
}
async function pintaPortada() {
  if (!fotoPortada) return; const n = ++turno, f = film(E.sel), c = $('portada');
  try {
    const t = await Motor.tabla(f); if (n !== turno) return;
    if (c.width !== fotoPortada.width || c.height !== fotoPortada.height) { c.width = fotoPortada.width; c.height = fotoPortada.height; }
    const x = c.getContext('2d');
    x.drawImage(verOriginal ? fotoPortada : Motor.revelarCon(t, fotoPortada, c.width, c.height, f, {}, E.lab === 'auto' ? clavePortada : 0), 0, 0);
  } catch { nota('No se pudo cargar la película. Revisa la conexión.'); }
}
const mantener = (b, f) => { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); f(true); }; b.onpointerup = b.onpointercancel = () => f(false); b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.key === ' ' && !e.repeat) f(true); }; b.onkeyup = e => { if (e.key === ' ') f(false); }; };
mantener($('comparar'), v => { verOriginal = v; pintaPortada(); });
$('fav').onclick = () => { E.favs = E.favs.includes(E.sel) ? E.favs.filter(k => k !== E.sel) : [E.sel, ...E.favs]; guarda(); pintaFicha(); if (E.repisa === 'fav') pintaRiel(); };
$('probar').onchange = async e => { const a = e.target.files[0]; e.target.value = ''; if (!a) return; try { const i = await abre(a); suelta(fotoPortada); fotoPortada = copia(i, i.naturalWidth, i.naturalHeight, 1620); clavePortada = Motor.medir(fotoPortada); pintaPortada(); } catch { nota('No se pudo abrir esa imagen. Prueba con JPEG o HEIC.'); } };

$('cargar').onclick = async () => {
  const f = film(E.sel), a = actual();
  if (a && a.u) { const v = await hoja('Ya hay un rollo en la cámara', `<p>${nombre(film(a.film))}, ${a.u} de ${a.n} fotos. Si cargas otro, este se da por terminado. Sus fotos siguen en la galería.</p>`, [['Terminar y cargar', 1], ['Cancelar', 0, 1]]); if (!v) return; a.e = 'cerrado'; }
  else if (a) E.rollos = E.rollos.filter(r => r !== a);
  E.rollos.unshift({ id: id(), film: f.k, n: E.exp, u: 0, f: [], e: 'abierto', t: Date.now() });
  E.rec = [f.k, ...E.rec.filter(k => k !== f.k)].slice(0, 12); guarda(); ir('camara');
};

// importa archivos y devuelve los fotogramas
async function importa(archivos, max = 999) {
  const l = [...archivos].slice(0, max), r = []; let mal = 0;
  for (const [i, a] of l.entries()) {
    if (l.length > 1) nota(`Cargando ${i + 1} de ${l.length}`);
    try { const im = await abre(a), c = copia(im, im.naturalWidth, im.naturalHeight, 4096), f = { id: id(), t: a.lastModified || Date.now(), o: Date.now() + i / 1000, w: c.width, h: c.height }; await ponFoto(f.id, await jpeg(c, .95)); suelta(c); r.push(f); }
    catch { mal++; }
  }
  if (mal) nota(mal === 1 ? 'No se pudo abrir una imagen.' : `No se pudieron abrir ${mal} imágenes.`);
  return r;
}
$('directo').onchange = async e => {
  const a = [...e.target.files]; e.target.value = ''; if (!a.length) return; const f = await importa(a, 72); if (!f.length) return;
  f.forEach((x, i) => x.n = i + 1);
  const r = { id: id(), film: E.sel, n: f.length, u: f.length, f, e: 'cerrado', t: Date.now() }; E.rollos.unshift(r); guarda(); filtro = r.id; ir('galeria'); f.forEach(x => revela(r, x));
};

// ---------- cámara
let lleno = null, flujo = null, lado = 'environment', bucle = 0, claveViva = 0, cuadro = 0, zoom = 1, ocupado = false, captura = null, sinFoto = false;
const video = $('video');
function pintaCamara() {
  const r = actual(), listo = r && r.e === 'abierto', av = $('aviso'); av.replaceChildren();
  const pon = (t, p, ...bs) => { const h = document.createElement('h1'), q = document.createElement('p'); h.textContent = t; q.textContent = p; av.append(h, q); for (const [n, f, c] of bs) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (c ? ' claro' : ''); b.textContent = n; b.onclick = f; av.append(b); } };
  const ult = E.rollos.find(x => x.id === lleno);
  if (!r && ult) pon('Rollo terminado', 'Sus fotos ya están en la galería.', ['Cargar otro igual', () => { E.sel = ult.film; $('cargar').click(); }], ['Elegir otra película', () => ir('estante'), 1]);
  else if (!r) pon('No hay rollo en la cámara', 'Elige una película en el estante para empezar a disparar.', ['Ir al estante', () => ir('estante')]);
  else if (!flujo) pon(nombre(film(r.film)), r.u ? `Quedan ${r.n - r.u} fotos.` : `Rollo de ${r.n} fotos, listo para disparar.`, ['Encender la cámara', enciende]);
  $('disparo').disabled = $('girar').disabled = !(listo && flujo); $('fin').disabled = !(r && r.u); pintaUltima();
  for (const i of ['nativa', 'fototeca']) { $(i).disabled = !listo; document.querySelector(`label[for=${i}]`).style.opacity = listo ? 1 : .4; }
  $('vivo').style.visibility = flujo && listo ? 'visible' : 'hidden'; $('barra').style.visibility = r ? 'visible' : 'hidden'; pintaBarra();
}
// ---------- modo fotografía: el visor sigue en video, pero el disparador le pide a la cámara una foto real
const enFoto = () => E.disp === 'foto' && !sinFoto && 'ImageCapture' in window;
async function preparaFoto(pista) {
  const c = { ic: new ImageCapture(pista), medidas: null };
  try {
    const m = await conTope(c.ic.getPhotoCapabilities(), 1500), w = m.imageWidth?.max, h = m.imageHeight?.max;
    // hasta 12 MP: es lo que la app revela sin quedarse sin memoria
    if (w && h) { const e = Math.min(1, 4032 / Math.max(w, h)); c.medidas = { imageWidth: Math.round(w * e), imageHeight: Math.round(h * e) }; }
  } catch { }
  return c;
}
function conTope(p, ms) { let t; return Promise.race([p, new Promise((_, mal) => t = setTimeout(() => mal(new Error('tiempo')), ms))]).finally(() => clearTimeout(t)); }
// Devuelve la foto como { c: lienzo, m: 'foto' }, o null si no se pudo
async function tomaFoto() {
  const fin = Date.now() + 3500;
  for (const s of captura.medidas ? [captura.medidas, undefined] : [undefined]) {
    try {
      const b = await conTope(s ? captura.ic.takePhoto(s) : captura.ic.takePhoto(), Math.max(1, fin - Date.now())), i = await abre(b);
      return copia(i, i.naturalWidth, i.naturalHeight, 4096);
    } catch (e) { if (e?.message === 'tiempo') return null; }
  }
  return null;
}
// Tras una foto, Safari a veces deja el visor congelado: si no avanza, se vuelve a encender
async function vigilaVisor() {
  const f = flujo, t = video.currentTime; await espera(1500);
  if (flujo === f && f && vista === 'camara' && (video.currentTime === t || f.getVideoTracks()[0].readyState !== 'live')) { apaga(); await enciende(); }
}
async function enciende() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw { name: 'NotFoundError' };
    flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: enFoto() ? { facingMode: lado, width: { ideal: 1920 }, height: { ideal: 1440 } } : { facingMode: lado, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    captura = enFoto() ? await preparaFoto(flujo.getVideoTracks()[0]) : null;
    if (vista !== 'camara' || !flujo) return apaga();
    video.srcObject = flujo; await video.play(); await Motor.tabla(film(actual().film));
    zoom = 1; lentes(); pintaCamara(); cuadro = 0; cancelAnimationFrame(bucle); vivo();
  } catch (e) {
    apaga(); pintaCamara();
    await hoja('El visor en vivo no está disponible', `<p>${window.claude?.use ? 'Dentro de Claude, el visor en vivo depende del permiso de cámara y puede no funcionar en la app del teléfono.' : e?.name === 'NotAllowedError' ? 'El navegador no dio permiso para usar la cámara. Puedes activarlo en los ajustes de Safari para este sitio.' : 'Este navegador no ofrece acceso directo a la cámara.'}</p><p>Mientras tanto, usa “Cámara del iPhone”: abre la cámara normal y la foto entra al rollo.</p>`, [['Entendido', 1]]);
  }
}
function apaga() { cancelAnimationFrame(bucle); flujo?.getTracks().forEach(t => t.stop()); flujo = captura = null; video.srcObject = null; $('lentes').replaceChildren(); }
function lentes() {
  const t = flujo.getVideoTracks()[0], c = t.getCapabilities?.() || {}; $('lentes').replaceChildren(); if (!c.zoom || c.zoom.max <= c.zoom.min) return;
  for (const z of [.5, 1, 2, 3, 5]) if (z >= c.zoom.min && z <= c.zoom.max) { const b = document.createElement('button'); b.type = 'button'; b.textContent = String(z).replace('.', ',') + '×'; b.setAttribute('aria-pressed', z === zoom); b.onclick = () => t.applyConstraints({ advanced: [{ zoom: z }] }).then(() => { zoom = z; lentes(); }).catch(() => { }); $('lentes').append(b); }
}
async function vivo() {
  const r = actual(); if (!flujo || !r || vista !== 'camara') return;
  if (video.videoWidth) {
    const w0 = video.videoWidth, h0 = video.videoHeight, e = Math.min(1, 960 / Math.max(w0, h0)), w = Math.round(w0 * e), h = Math.round(h0 * e), c = $('vivo'), f = film(r.film);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (cuadro % 12 === 0) { const k = Motor.medir(video); claveViva = cuadro ? claveViva * .7 + k * .3 : k; pintaBarra(); }
    const t = await Motor.tabla(f), x = c.getContext('2d');
    x.drawImage(Motor.revelarCon(t, video, w, h, f, { ev: +$('evCam').value }, E.lab === 'auto' ? claveViva : 0, cuadro % 97 + 1), 0, 0);
    if (E.visor === 'telemetro') marcoTelemetro(x, w, h);
    cuadro++;
  }
  bucle = requestAnimationFrame(vivo);
}
function marcoTelemetro(x, w, h) {
  const m = Math.min(w, h) * .07, l = Math.min(w, h) * .13; x.strokeStyle = 'rgba(255,250,235,.9)'; x.lineWidth = 4; x.beginPath();
  for (const [a, b, s, t] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { x.moveTo(a + s * l, b); x.lineTo(a, b); x.lineTo(a, b + t * l); }
  x.stroke(); x.fillStyle = 'rgba(255,225,150,.28)'; x.fillRect(w / 2 - l * .55, h / 2 - l * .36, l * 1.1, l * .72);
}
function pintaBarra() {
  const c = $('barra'), x = c.getContext('2d'), r = actual(); x.clearRect(0, 0, 1200, 150); if (!r) return;
  const f = film(r.film), rojo = '#ff3b28', q = r.n - r.u;
  if (E.visor === 'clasico') {
    segmentos(x, f.iso, 40, 38, 60, rojo); segmentos(x, r.u ? String(r.u).padStart(2, '0') : 'S', 1060, 38, 60, rojo);
    x.fillStyle = x.strokeStyle = '#a9a29b'; x.font = '500 26px Archivo,sans-serif'; x.fillText('ISO', 42, 138); x.textAlign = 'right'; x.fillText('Foto', 1160, 138); x.textAlign = 'center';
    x.lineWidth = 3; x.beginPath(); for (let i = -6; i <= 6; i++) { const X = 600 + i * 42, L = i % 3 ? 14 : 28; x.moveTo(X, 84 - L); x.lineTo(X, 84); } x.stroke();
    x.fillText('−2', 348, 138); x.fillText('0', 600, 138); x.fillText('+2', 852, 138); x.textAlign = 'left';
    if (flujo) { const v = Math.max(-2.2, Math.min(2.2, -claveViva + +$('evCam').value)); x.strokeStyle = rojo; x.lineWidth = 7; x.beginPath(); x.moveTo(600 + v * 126, 36); x.lineTo(600 + v * 126, 98); x.stroke(); }
  } else { x.fillStyle = '#f4f1ed'; x.font = '600 34px Archivo,sans-serif'; x.fillText(nombre(f), 40, 88); x.textAlign = 'right'; x.fillText(q === 1 ? 'Queda 1' : `Quedan ${q}`, 1160, 88); x.textAlign = 'left'; }
}
$('evCam').oninput = () => { const v = +$('evCam').value; $('evCamO').textContent = Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ','); pintaBarra(); };
$('girar').onclick = () => { lado = lado === 'environment' ? 'user' : 'environment'; apaga(); enciende(); };
async function agrega(fs) {
  const r = actual(); if (!r || !fs.length) return;
  fs.forEach(f => f.n = ++r.u); r.f.push(...fs); fs.forEach(f => revela(r, f));
  if (r.u >= r.n) { r.e = 'cerrado'; lleno = r.id; apaga(); nota('Rollo terminado.'); }
  guarda(); pintaCamara();
}
function pintaUltima() {
  let m = null; for (const r of E.rollos) for (const f of r.f) if (!m || f.o > m.o) m = f;
  const b = $('ultima'); b.hidden = !m; if (!m || b.dataset.id === m.id && b.firstChild) return;
  mini(m).then(u => { if (!u) return; const i = new Image(); i.alt = ''; i.src = u; b.dataset.id = m.id; b.replaceChildren(i); });
}
$('ultima').onclick = () => { const l = lista('todas'); if (l.length) { filtro = 'todas'; ir('galeria'); abreFoto(l[0].f.id); } };
$('disparo').onclick = async () => {
  if (ocupado || !flujo) return; ocupado = true; $('disparo').classList.add('tomando');
  const fl = $('flash'); fl.classList.remove('si'); void fl.offsetWidth; fl.classList.add('si');
  let c = null;
  try {
    const t = Date.now(), ev = +$('evCam').value; let m = 'video', falla = false;
    c = copia(video, video.videoWidth, video.videoHeight, 4096); // el respaldo se toma en el instante del disparo
    if (captura) {
      const p = await tomaFoto();
      if (p && p.width * p.height >= c.width * c.height) { suelta(c); c = p; m = 'foto'; } else { suelta(p); falla = true; }
    }
    const f = { id: id(), t, o: t, m, w: c.width, h: c.height, aj: { ev } };
    await ponFoto(f.id, await jpeg(c, .95)); await agrega([f]);
    if (falla) {
      // no insiste: el resto de la sesión usa video 4K
      sinFoto = true; nota('La cámara no entregó la fotografía. Se guardó el cuadro de video y el visor sigue en modo video.');
      if (flujo) { apaga(); await enciende(); }
    } else if (m === 'foto') vigilaVisor();
  } catch { nota('No se pudo guardar la foto.'); } finally { suelta(c); ocupado = false; $('disparo').classList.remove('tomando'); }
};
for (const i of ['nativa', 'fototeca']) $(i).onchange = async e => {
  const a = [...e.target.files], r = actual(); e.target.value = ''; if (!a.length || !r) return; const q = r.n - r.u; if (a.length > q) nota(`Solo quedan ${q} fotos en el rollo.`);
  const fs = await importa(a, q); const ev = +$('evCam').value; if (i === 'nativa' && ev) fs.forEach(f => f.aj = { ev }); await agrega(fs); if (vista === 'camara' && fs.length) nota(fs.length === 1 ? 'Foto agregada al rollo.' : `${fs.length} fotos agregadas al rollo.`);
};
$('fin').onclick = async () => { const r = actual(); if (await hoja('¿Terminar el rollo?', `<p>Lleva ${r.u} de ${r.n} fotos. Después podrás cargar otra película.</p>`, [['Terminar', 1], ['Seguir disparando', 0, 1]])) { r.e = 'cerrado'; lleno = r.id; apaga(); guarda(); pintaCamara(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden && flujo) { apaga(); pintaCamara(); } });

// ---------- revelado automático: una foto a la vez, en segundo plano
const dia = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
const enCurso = new Set(), fallo = new Set(); let turnoRev = Promise.resolve();
function revela(r, f) {
  if (enCurso.has(f.id)) return; enCurso.add(f.id); fallo.delete(f.id);
  turnoRev = turnoRev.then(async () => {
    if (!r.f.includes(f)) return;
    try { await hazMini(r, f); } catch { fallo.add(f.id); }
  }).finally(() => { enCurso.delete(f.id); refresca(f, true); });
}
function refresca(f, nueva) {
  if (vista === 'camara') pintaUltima();
  const c = document.querySelector(`.foto[data-id="${f.id}"]`); if (c) { const x = buscaFoto(f.id); if (x) llenaCelda(c, x.r, x.f, nueva); }
}
const buscaFoto = i => { for (const r of E.rollos) { const f = r.f.find(x => x.id === i); if (f) return { r, f }; } return null; };

// ---------- galería
let filtro = 'todas';
const lista = q => E.rollos.filter(r => q === 'todas' || r.id === q).flatMap(r => r.f.map(f => ({ r, f }))).sort((a, b) => b.f.o - a.f.o);
const numero = (r, f) => String(f.n || r.f.indexOf(f) + 1).padStart(2, '0');
function marcaDe(r, f) { const p = peliculaDe(r, f); return `<span class="marca"><u>${p.sw.map(c => `<s style="background:${c}"></s>`).join('')}</u><b>${p.n}</b><em>${numero(r, f)}</em></span>`; }
function llenaCelda(b, r, f, nueva) {
  b.setAttribute('aria-label', `Foto ${numero(r, f)}, ${nombre(peliculaDe(r, f))}`); b.innerHTML = marcaDe(r, f);
  const avisa = t => { const s = document.createElement('span'); s.className = 'proceso'; s.textContent = t; b.prepend(s); };
  if (enCurso.has(f.id)) return avisa('Revelando');
  mini(f).then(u => { if (!u) return avisa(fallo.has(f.id) ? 'No se pudo revelar. Toca para reintentar.' : 'Sin revelar'); const i = new Image(); i.alt = ''; if (nueva) i.className = 'nueva'; i.src = u; b.querySelector('img,.proceso')?.remove(); b.prepend(i); });
}
const vigia = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { vigia.unobserve(e.target); const x = buscaFoto(e.target.dataset.id); if (x) llenaCelda(e.target, x.r, x.f); } }, { rootMargin: '400px' });
function pintaGaleria() {
  const rs = E.rollos.filter(r => r.f.length); if (filtro !== 'todas' && !rs.some(r => r.id === filtro)) filtro = 'todas';
  const l = lista(filtro), g = $('fotos'), fl = $('filtros'); fl.hidden = !rs.length; fl.replaceChildren();
  for (const [k, t] of [['todas', `Todas ${lista('todas').length}`], ...rs.map(r => [r.id, `${film(r.film).n} ${r.f.length}`])]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', k === filtro); b.onclick = () => { filtro = k; const x = fl.scrollLeft; pintaGaleria(); fl.scrollLeft = x; }; fl.append(b); }
  pintaRollo(rs.find(r => r.id === filtro)); vigia.disconnect(); g.replaceChildren();
  if (!l.length) { g.innerHTML = '<div class="vacio"><p>Aquí aparecerán tus fotos ya reveladas, apenas las dispares. También puedes revelar fotos que ya tengas en el iPhone.</p><button class="btn" type="button">Elegir una película</button></div>'; g.querySelector('button').onclick = () => ir('estante'); return; }
  for (const { r, f } of l) { const b = document.createElement('button'); b.type = 'button'; b.className = 'foto'; b.dataset.id = f.id; b.innerHTML = marcaDe(r, f); b.onclick = () => { if (enCurso.has(f.id)) return; if (fallo.has(f.id)) { revela(r, f); llenaCelda(b, r, f); return; } abreFoto(f.id); }; g.append(b); vigia.observe(b); }
}
function pintaRollo(r) {
  const c = $('rolloInfo'); c.replaceChildren(); if (!r) return;
  const p = document.createElement('p'); p.textContent = `${nombre(film(r.film))}. ${r.e === 'abierto' ? `En la cámara, ${r.u} de ${r.n} fotos.` : `Rollo del ${dia(r.t)}.`}`;
  const d = document.createElement('div'); d.className = 'bot';
  for (const [t, fn] of [['Compartir rollo', () => exporta(r, r.f)], ['Hoja de contacto', () => exportaHoja(r)], ['Cambiar película', () => otra(r)], ['Eliminar rollo', () => borraRollo(r)]]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn claro'; b.textContent = t; b.onclick = fn; d.append(b); }
  c.append(p, d);
}
async function otra(r) {
  const p = hoja('Cambiar la película del rollo', `<p>Se vuelven a revelar todas sus fotos. Los originales no cambian, así que puedes volver atrás.</p><select id="otraP" aria-label="Película" style="width:100%;height:48px;font:inherit;border-radius:10px;border:1.5px solid #16120f;background:#fff;color:#16120f;padding:0 10px">${REPISAS.slice(2).map(([g, t]) => `<optgroup label="${t}">${FILMS.filter(f => f.g === g).map(f => `<option value="${f.k}"${f.k === r.film ? ' selected' : ''}>${nombre(f)}</option>`).join('')}</optgroup>`).join('')}</select>`, [['Revelar', 1], ['Cancelar', 0, 1]]);
  const s = $('otraP'); if (await p) { r.film = s.value; r.f.forEach(f => { delete f.film; revela(r, f); }); guarda(); pintaGaleria(); }
}
function tira(r, fs) { fs.forEach(f => { Caja.borra(f.id); Caja.borra('t' + f.id); }); r.f = r.f.filter(f => !fs.includes(f)); if (!r.f.length && r.e !== 'abierto') E.rollos = E.rollos.filter(x => x !== r); guarda(); }
async function borraRollo(r) {
  if (!await hoja('¿Eliminar este rollo?', `<p>Se borran sus ${r.f.length} fotos de Carrete. Las que ya guardaste en Fotos no cambian. No se puede deshacer.</p>`, [['Eliminar', 1], ['Cancelar', 0, 1]])) return;
  r.e = 'cerrado'; tira(r, [...r.f]); filtro = 'todas'; pintaGaleria();
}

// ---------- guardar y compartir
let descargas = null; if (window.claude?.use) window.claude.use('downloads').then(d => descargas = d).catch(() => { });
async function entrega(archivos) {
  if (window.claude?.use) {
    if (!descargas) throw new Error('sin');
    for (const a of archivos) await descargas.save({ filename: a.name, data: a }); return;
  }
  if (navigator.canShare?.({ files: archivos })) return navigator.share({ files: archivos });
  for (const a of archivos) { const l = document.createElement('a'); l.href = URL.createObjectURL(a); l.download = a.name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); await espera(300); }
}
// Primero se preparan los archivos y después se pide un toque: iOS solo comparte justo después de tocar
async function ofrece(archivos) {
  const u = URL.createObjectURL(archivos[0]), varios = archivos.length > 1, tocaUna = window.claude?.use && varios;
  let i = 0;
  while (true) {
    const v = await hoja(varios ? `${archivos.length} copias listas` : 'Copia lista', `<img src="${u}" alt="Copia revelada"><p>${window.claude?.use ? 'También puedes mantener el dedo sobre la imagen y elegir “Guardar en Fotos”.' : 'En el menú que se abre, elige “Guardar imagen” para dejarla en Fotos.'}</p>`, [[tocaUna ? `Guardar ${i + 1} de ${archivos.length}` : 'Guardar o compartir', 1], ['Cerrar', 0, 1]]);
    if (!v) break;
    try { await entrega(tocaUna ? [archivos[i]] : archivos); if (tocaUna && ++i < archivos.length) continue; break; }
    catch (e) { if (e?.name === 'AbortError' || e?.code === 'declined') continue; nota(varios ? 'Aquí no se pueden guardar juntas. Abre cada copia y guárdala por separado.' : 'No se pudo guardar. Mantén el dedo sobre la imagen para guardarla.'); }
  }
  URL.revokeObjectURL(u);
}
async function exporta(r, fs) {
  const d = $('hoja'), arch = []; let cancel = false; d.innerHTML = `<h2>Preparando ${fs.length === 1 ? 'la copia' : fs.length + ' copias'}</h2><progress max="${fs.length}" value="0"></progress>`; d.onclose = () => cancel = true; if (!d.open) d.showModal(); await espera(50);
  try {
    for (const [i, f] of fs.entries()) { if (cancel) return; const c = await hazCopia(r, f, Math.min(TAM[E.tam], Motor.maxLado)), b = await jpeg(c, .94); suelta(c); arch.push(new File([b], `${peliculaDe(r, f).k}-${numero(r, f)}.jpg`, { type: 'image/jpeg' })); const p = d.querySelector('progress'); if (p) p.value = i + 1; await espera(20); }
  } catch { d.onclose = null; d.close(); return nota('No alcanzó la memoria. Elige un tamaño menor en Ajustes.'); }
  if (!cancel) await ofrece(arch);
}
async function exportaHoja(r) {
  const col = 6, w = 300, h = 200, g = 16, fi = Math.ceil(r.f.length / col), c = lienzo(col * (w + g) + g, fi * (h + 52) + 100), x = c.getContext('2d');
  await document.fonts?.ready; x.fillStyle = '#0d0c0b'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#f0b06a'; x.font = '600 32px Archivo,sans-serif'; x.fillText(`${nombre(film(r.film))}   ${dia(r.t)}`, g, 58);
  x.font = '500 20px Archivo,sans-serif';
  for (const [i, f] of r.f.entries()) { const b = await leeFoto('t' + f.id); if (!b) continue; const im = await abre(b), X = g + i % col * (w + g), Y = 90 + Math.floor(i / col) * (h + 52), e = Math.min(w / im.naturalWidth, h / im.naturalHeight), a = im.naturalWidth * e, z = im.naturalHeight * e; x.drawImage(im, X + (w - a) / 2, Y + (h - z) / 2, a, z); x.fillText(numero(r, f), X, Y + h + 26); }
  const b = await jpeg(c, .92); suelta(c); ofrece([new File([b], `hoja-${film(r.film).k}.jpg`, { type: 'image/jpeg' })]);
}

// ---------- foto a pantalla completa
let V = null;
const DESL = [['ev', 'Exposición', -2, 2, .1, 0], ['cal', 'Calidez', -1, 1, .05, 0], ['tin', 'Tinte', -1, 1, .05, 0], ['grano', 'Grano', 0, 2, .05, 1], ['halo', 'Halo extra', 0, 1, .05, 0], ['mezcla', 'Intensidad', 0, 1, .05, 1]];
$('vAjustes').innerHTML = DESL.map(([k, t, a, b, s]) => `<div><label for="a_${k}">${t}</label><input id="a_${k}" type="range" min="${a}" max="${b}" step="${s}"><output id="o_${k}"></output></div>`).join('');
for (const [k, , , , , d] of DESL) { $('a_' + k).oninput = e => { if (!V) return; V.f.aj = { ...Motor.NEUTRO, ...V.f.aj, [k]: +e.target.value }; cambio(); valores(); }; $('a_' + k).ondblclick = e => { e.target.value = d; e.target.oninput(e); }; }
function valores() { const a = { ...Motor.NEUTRO, ...V.f.aj }; for (const [k, , min] of DESL) { $('a_' + k).value = a[k]; const v = a[k]; $('o_' + k).textContent = k === 'ev' ? (Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ',')) : (min < 0 && v > 0 ? '+' : v < 0 ? '−' : '') + Math.round(Math.abs(v) * 100); } }
function titulo() { const p = peliculaDe(V.r, V.f); $('vTitulo').textContent = nombre(p); const f = V.f; $('vDatos').textContent = `Foto ${numero(V.r, f)}, ${dia(f.t)}` + (f.w ? `, ${(f.w * f.h / 1e6).toFixed(1).replace('.', ',')} MP` : '') + (f.m ? ` (${f.m})` : ''); }
function cambio() { V.sucia = true; pinta(); prepara(); }

async function abreFoto(i) {
  cierraFoto(); const x = buscaFoto(i); if (!x) return; const l = lista(filtro), n = l.findIndex(y => y.f.id === i);
  const v = V = { ...x, l, n, o: null, k: 0, orig: false, edita: false, sucia: false, turno: 0, archivo: null };
  $('ver').hidden = false; $('vPanel').hidden = $('vOrig').hidden = true; $('vEditar').setAttribute('aria-pressed', false); encuadra();
  titulo(); valores(); $('vAnt').disabled = n <= 0; $('vSig').disabled = n >= l.length - 1; boton(false);
  // la miniatura aparece al instante; después llega la foto completa
  mini(v.f).then(u => { if (!u) return; const im = new Image(); im.onload = () => { if (V === v && !v.o) dibuja(im, im.naturalWidth, im.naturalHeight); }; im.src = u; });
  try { const o = await original(v.f, 1600); if (V !== v) return suelta(o); v.k = Motor.medir(o); v.o = o; pinta(); prepara(); } catch { if (V === v) nota('No se encontró la foto original.'); }
}
function dibuja(c, w, h) { const l = $('vLienzo'); if (l.width !== w || l.height !== h) { l.width = w; l.height = h; } l.getContext('2d').drawImage(c, 0, 0, w, h); }
let pend = false;
function pinta() { if (pend) return; pend = true; requestAnimationFrame(async () => { pend = false; const v = V; if (!v?.o) return; const f = peliculaDe(v.r, v.f);
  try { const t = await Motor.tabla(); if (v !== V || !v.o) return; dibuja(v.orig ? v.o : Motor.revelarCon(t, v.o, v.o.width, v.o.height, f, v.f.aj, E.lab === 'auto' ? v.k : 0, semilla(v.f.id)), v.o.width, v.o.height); if (E.fecha === 'si' && !v.orig) fecha($('vLienzo'), v.f.t, f.m); } catch { nota('No se pudieron cargar las películas.'); } }); }

// Deja listo el archivo en tamaño completo antes del toque: iOS solo comparte justo después de tocar
const boton = listo => { $('vCompartir').disabled = !listo; $('vCompartir').textContent = listo ? 'Compartir' : 'Preparando'; };
async function prepara() {
  const v = V, n = ++v.turno; v.archivo = null; boton(false); await espera(v.edita ? 450 : 80); const vale = () => V === v && n === v.turno; if (!vale()) return;
  try {
    const c = await hazCopia(v.r, v.f, Motor.maxLado); if (!vale()) return suelta(c);
    if (!v.edita && !v.orig) dibuja(c, c.width, c.height);
    const e = Math.max(c.width, c.height) > TAM[E.tam] ? copia(c, c.width, c.height, TAM[E.tam]) : c, b = await jpeg(e, .94); if (e !== c) suelta(e); suelta(c); if (!vale()) return;
    v.archivo = new File([b], `carrete-${peliculaDe(v.r, v.f).k}-${numero(v.r, v.f)}.jpg`, { type: 'image/jpeg' }); boton(true);
  } catch { if (vale()) { $('vCompartir').textContent = 'Compartir'; nota('No alcanzó la memoria. Elige un tamaño menor en Ajustes.'); } }
}
$('vCompartir').onclick = async () => { if (!V?.archivo) return; try { await entrega([V.archivo]); } catch (e) { if (e?.name !== 'AbortError' && e?.code !== 'declined') ofrece([V.archivo]); } };

function cierraFoto() { const v = V; if (!v) return; V = null; suelta(v.o); v.o = null; if (v.sucia) { guarda(); revela(v.r, v.f); } }
$('vCerrar').onclick = () => { cierraFoto(); $('ver').hidden = true; $('vLienzo').width = $('vLienzo').height = 1; pintaGaleria(); };
const pasa = n => { const x = V?.l[V.n + n]; if (x) abreFoto(x.f.id); };
$('vAnt').onclick = () => pasa(-1); $('vSig').onclick = () => pasa(1);
mantener($('vOrig'), v => { if (V) { V.orig = v; pinta(); } });
$('vEditar').onclick = () => { if (!V?.o) return; V.edita = !V.edita; $('vEditar').setAttribute('aria-pressed', V.edita); $('vEditar').textContent = V.edita ? 'Listo' : 'Editar'; $('vPanel').hidden = $('vOrig').hidden = !V.edita; encuadra(); if (V.edita) { pinta(); tiraPeliculas(); } else prepara(); };
$('vBorrar').onclick = async () => { const v = V; if (!v || !await hoja('¿Eliminar esta foto?', '<p>Se borra de Carrete. Si ya la guardaste en Fotos, esa copia no cambia.</p>', [['Eliminar', 1], ['Cancelar', 0, 1]]) || V !== v) return; v.sucia = false; const sig = v.l[v.n + 1] || v.l[v.n - 1]; cierraFoto(); tira(v.r, [v.f]); if (sig) abreFoto(sig.f.id); else $('vCerrar').onclick(); };
async function tiraPeliculas() {
  const v = V, t = $('vTira'), sel = peliculaDe(v.r, v.f).k; t.replaceChildren(); const s = copia(v.o, v.o.width, v.o.height, 252), a = Math.max(168 / s.width, 112 / s.height), tb = await Motor.tabla();
  for (const f of [...new Set([sel, ...E.favs, ...FILMS.map(f => f.k)])].map(film)) {
    if (V !== v) return; const b = document.createElement('button'), m = lienzo(168, 112); b.type = 'button'; b.append(m, nombre(f)); b.toggleAttribute('aria-current', f.k === sel);
    b.onclick = () => { if (V !== v) return; if (f.k === v.r.film) delete v.f.film; else v.f.film = f.k; for (const z of t.children) z.toggleAttribute('aria-current', z === b); titulo(); cambio(); }; t.append(b);
    m.getContext('2d').drawImage(Motor.revelarCon(tb, s, s.width, s.height, f, {}, E.lab === 'auto' ? v.k : 0, 1, true), (168 - s.width * a) / 2, (112 - s.height * a) / 2, s.width * a, s.height * a); await espera(0);
  }
}

// gestos: pellizcar o tocar dos veces para acercar, arrastrar, y deslizar para cambiar de foto
const M = { z: 1, x: 0, y: 0 }, dedos = new Map(); let gesto = null, toque = 0;
function encuadra(z = 1, x = 0, y = 0) { const m = $('vMarco'); M.z = Math.max(1, Math.min(8, z)); M.x = Math.min(0, Math.max(m.clientWidth * (1 - M.z), x)); M.y = Math.min(0, Math.max(m.clientHeight * (1 - M.z), y)); $('vLienzo').style.transform = `translate(${M.x}px,${M.y}px) scale(${M.z})`; }
const centro = () => { const p = [...dedos.values()], r = $('vMarco').getBoundingClientRect(), a = p[0], b = p[1] || a; return { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
const marco = $('vMarco'), empieza = () => { gesto = dedos.size ? { ...centro(), m: { ...M }, n: dedos.size } : null; };
let desde = null;
marco.onpointerdown = e => { if (e.target.tagName === 'BUTTON') return; marco.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); desde = dedos.size === 1 ? { x: e.clientX, y: e.clientY } : null; empieza(); };
marco.onpointermove = e => { if (!dedos.has(e.pointerId) || !gesto) return; dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); const c = centro(), k = gesto.n > 1 ? c.d / Math.max(1, gesto.d) : 1, z = Math.max(1, Math.min(8, gesto.m.z * k)), q = z / gesto.m.z; encuadra(z, c.x - (gesto.x - gesto.m.x) * q, c.y - (gesto.y - gesto.m.y) * q); };
marco.onpointerup = marco.onpointercancel = e => {
  if (!dedos.delete(e.pointerId)) return; const dx = desde ? e.clientX - desde.x : 0, dy = desde ? e.clientY - desde.y : 0;
  if (e.type === 'pointerup' && desde && !dedos.size) {
    if (Math.hypot(dx, dy) < 10) { const t = Date.now(); if (t - toque < 320) { const r = marco.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; M.z > 1 ? encuadra() : encuadra(3, -x * 2, -y * 2); toque = 0; } else toque = t; }
    else if (M.z === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) pasa(dx < 0 ? 1 : -1);
  }
  empieza();
};
document.addEventListener('keydown', e => { if (!V || $('hoja').open || e.target.type === 'range') return; if (e.key === 'Escape') $('vCerrar').click(); if (e.key === 'ArrowLeft') pasa(-1); if (e.key === 'ArrowRight') pasa(1); });

// ---------- ajustes
const SEGS = [['sExp', 'exp', [[12, '12'], [24, '24'], [36, '36']]], ['sDisp', 'disp', [['foto', 'Fotografía'], ['video', 'Video']]], ['sVisor', 'visor', [['clasico', 'Clásico'], ['telemetro', 'Telémetro'], ['limpio', 'Limpio']]], ['sTam', 'tam', [['S', '1080 px'], ['M', '2048 px'], ['L', 'Máximo']]], ['sFecha', 'fecha', [['no', 'No'], ['si', 'Sí']]], ['sLab', 'lab', [['auto', 'Automática'], ['no', 'Desactivada']]]];
async function pintaAjustes() {
  for (const [i, k, ops] of SEGS) { $(i).innerHTML = ops.map(([v, t]) => `<button type="button" aria-pressed="${E[k] === v}">${t}</button>`).join(''); [...$(i).children].forEach((b, n) => b.onclick = () => { E[k] = ops[n][0]; guarda(); pintaAjustes(); if (k === 'lab') pintaPortada(); if (k === 'disp') sinFoto = false; }); }
  const p = await Caja.listo(), e = p && await navigator.storage?.estimate?.().catch(() => null);
  $('espacio').textContent = p ? `Tus fotos se guardan solo en este dispositivo${e?.usage ? ` y ocupan ${Math.round(e.usage / 1e6)} MB` : ''}. Guarda en Fotos las copias que quieras conservar.` : 'Aquí no se pueden conservar los rollos: se pierden al cerrar. Guarda tus copias antes de salir.';
}

// ---------- inicio
(async () => {
  if (!Motor.ok) { document.querySelector('main').innerHTML = '<section style="padding:32px 20px"><h1>Este navegador no sirve para revelar</h1><p>Carrete necesita WebGL 2. Usa Safari en iOS 15 o posterior.</p></section>'; return; }
  try { const g = await Caja.lee('estado'); if (g) E = { ...E, ...g }; } catch { }
  navigator.storage?.persist?.().catch(() => { });
  pintaRiel(); pintaFicha(); ir('estante');
  // si la app se cerró a medio revelar, termina lo pendiente
  for (const r of E.rollos) for (const f of r.f) Caja.lee('t' + f.id).then(b => { if (!b) revela(r, f); });
  try { const r = await fetch('muestra.jpg'), i = await abre(await r.blob()); if (!fotoPortada) { fotoPortada = copia(i, i.naturalWidth, i.naturalHeight, 1620); clavePortada = Motor.medir(fotoPortada); pintaPortada(); } } catch { nota('No se pudo cargar la foto de muestra.'); }
  if (!window.claude?.use && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
Motor.canvas?.addEventListener('webglcontextlost', () => location.reload());
new ResizeObserver(() => { if (vista === 'estante') centra(false); }).observe($('riel'));
}

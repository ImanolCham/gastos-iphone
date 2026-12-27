// gastos-cuestionario.js — rellena el Excel vacío con lo contestado en el panel (panel-formulario-cuestionario), para quien empieza de cero.
// Solo escribe en casillas fijas y ninguna mueve filas: hacerlo dos veces deja lo mismo. Por qué cada cosa va donde va, en
// docs/superpowers/specs/2026-12-26-cuestionario-inicial-design.md.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const botes = importModule("gastos-botes");
const perfilMod = importModule("gastos-perfil");
const { sumas, losNombres } = importModule("panel-formulario-cuestionario");

const noVale = (mensaje) => Object.assign(new Error(mensaje), { noVale: true });
const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");

// ---- Cómo es el Excel vacío. Presupuesto y las hojas de año tienen las mismas filas hasta la 24; de ahí en adelante se buscan por su rótulo.
const [EMPEZAR, PRESUPUESTO] = ["Empezar", "Presupuesto"];
const ROTULOS = [, , "INGRESOS", "GASTO SPOTIFY", "GASTO NETFLIX", "GASTOS OCIO MEDIA", "GASTOS GASOLINA", "GASTOS ICLOUD", "GASTO GIMNASIO", "GASTO COCHE Y TRANSPORTE", "GASTO SEGUROS", "GASTO COMIDA", "GASTO ALQUILER",
  "OTRO GASTO FIJO", "GASTO IA", "GASTOS WIFI", "GASTO COSAS DEL HOGAR", "GASTOS ELEC Y AGUA", "GASTOS VIAJES", "GASTO FUTURO VIAJE", "GASTO MOVIL", "GASTOS ROPA", "GASTOS CUIDADO PERSONAL", "GASTOS PELUQUERÍA/PELO", "GASTOS EXTRA"];
const FILAS = { ingresos: 2, ocio: 5, gasolina: 6, transporte: 9, comida: 11, alquiler: 12, internet: 15, casa: 16, luz: 17, viajes: 19, movil: 20, ropa: 21, cuidado: 22, peluqueria: 23, extras: 24, invierte: 43 };
const [GASTADO_VIAJES, INVERTIDO, AHORRO] = [18, 43, 55];
const FIJOS = { spotify: 3, netflix: 4, icloud: 7, gimnasio: 8, seguros: 10, ia: 14 };
const OTRO = 13; // donde se suma lo que no tenga fila propia
const LIBRES = [OTRO, 14, 10, 8, 7, 4, 3]; // las que cambian de nombre, por orden, si no se usan
const CIFRAS = "C"; // la columna de Presupuesto con los números: las de los otros años la copian
const AL_EMPEZAR = { 5: /^TU NOMBRE/, 6: /^DINERO/, 7: /^FONDO DE INVERSION/, 8: /^INVERSION 2/, 9: /^INVERSION 3/, 10: /^INVERSION 4/, 11: /^BOTE/, 12: /^BOTE/ };
const MAS_ABAJO = { total: /^TOTAL GASTO$/, liquido: /^LIQUIDO/, invertido: /^DINERO INVERTIDO/, otras: /^APORTACIONES A OTRAS INVERSIONES/ };
const RANGOS = { [EMPEZAR]: "A1:C12", [PRESUPUESTO]: "A1:D55" };
const RANGO_ANIO = "A1:W60"; // hasta la N, los meses; más allá, rótulos sueltos

const norma = lib.normalizarEtiqueta;
const L = (c) => lib.letraColumna(c + 1); // c: 0 es la A
const celda = (hoja, f, c) => (hoja.formulas[f - 1] || [])[c]; // f desde 1
const valor = (hoja, f, c) => Number((hoja.valores[f - 1] || [])[c]) || 0;
const rotulo = (hoja, f) => norma(celda(hoja, f, 0));
const vacia = (v) => v === "" || v === null || v === undefined;

// ---- Los nombres que cambia cada uno: { campo: { nombre, antes } }, como en gastos-lib. El de siempre sigue sumando en las fórmulas.
const CAMPO_DE = { ...Object.fromEntries(Object.keys(lib.CAMPOS).map((c) => [FILAS[c], c])), [GASTADO_VIAJES]: "viajes" }; // fila → campo
const RESUMEN = "T2:BZ18"; // en Movimientos: la casilla de los nombres y lo gastado cada mes por categoría (de la fila 7 a la 18)
const LIMITES = { 46: ["ocio"], 47: ["ropa"], 48: ["comida"], 49: ["casa"], 50: ["gasolina", "transporte"], 51: ["extras"], 52: ["cuidado", "peluqueria"], 53: ["alquiler", "internet", "luz", "movil"] };
const EN_LIMITES = { casa: "Hogar", gasolina: "Coche", transporte: "transporte", peluqueria: "peluquería", alquiler: "alquiler", internet: "wifi", luz: "luz y agua", movil: "móvil" };
const [VIAJES, MOVIL] = ["viajes", "movil"];
const nombreDe = (campo, nombres) => lib.suNombre(campo, nombres) || losNombres({}).nombre(campo);
const deBoteDe = lib.boteDe;
const rotuloCon = (f, nombres) => (CAMPO_DE[f] ? lib.rotuloDe(CAMPO_DE[f], nombres, Number(f) === GASTADO_VIAJES) : ROTULOS[f]);
// Los que puede tener esa fila si se cortó a medias o si se repite: el de siempre, el de ahora y los de antes.
const rotulosDe = (f, nombres) => [undefined, null, ...((nombres[CAMPO_DE[f]] || {}).antes || [])].map((n) => norma(rotuloCon(f, n === undefined ? {} : n === null ? nombres : { [CAMPO_DE[f]]: { nombre: n } })));

// Los de ahora, sin olvidar los que ya hubo.
function nombresCon(respuestas, habia = {}) {
  const { puestos } = losNombres(respuestas);
  const r = {};
  for (const campo of Object.keys(lib.CAMPOS)) {
    const { nombre: suyo = null, antes = [] } = habia[campo] || {};
    const nombre = puestos[campo] || null;
    const deAntes = [...new Set([...antes, suyo])].filter((n) => n && n !== nombre);
    if (nombre || deAntes.length) r[campo] = { nombre, antes: deAntes };
  }
  // Uno que fue de otra categoría seguiría sumando en las dos.
  for (const [campo, { nombre }] of Object.entries(r)) {
    if (nombre && Object.entries(r).some(([otro, { antes }]) => otro !== campo && lib.CAMPOS[otro].categoria && antes.some((n) => norma(n) === norma(nombre)))) throw noVale(`«${nombre}» ya se ha llamado así otra cosa en tu Excel. Pon otro nombre.`);
  }
  return r;
}

// El resumen de Movimientos con esos nombres: cada suma de una categoría suma también las otras formas de llamarla. Null es no tocar.
function resumenCon({ formulas }, nombres) {
  const hasta = Math.max(1, ...formulas.map((f) => f.reduce((n, v, i) => (vacia(v) ? n : i), 0)));
  const nuevas = formulas.map((f) => f.slice(0, hasta + 1).map(() => null));
  nuevas[0][0] = JSON.stringify(nombres);
  for (const [campo, { categoria }] of Object.entries(lib.CAMPOS)) {
    if (!categoria || !nombres[campo]) continue;
    const suma = new RegExp(`SUMIFS\\([^()]*"${categoria}"[^()]*\\)`);
    const fila = formulas.findIndex((f) => suma.test(String(f[1])));
    if (fila < 0) throw noVale(`En la hoja «${lib.hojaMovimientos()}» no encuentro lo gastado en «${categoria}». No he tocado nada.`);
    for (let c = 1; c <= hasta; c++) {
      const era = nuevas[fila][c] || String(formulas[fila][c]);
      const [suya] = era.match(suma) || [];
      if (!suya) continue;
      const faltan = lib.categoriasDe(campo, nombres).filter((x) => !era.toUpperCase().includes(`"${x.toUpperCase()}"`));
      if (faltan.length) nuevas[fila][c] = era + faltan.map((x) => `+${suya.replace(`"${categoria}"`, () => `"${x}"`)}`).join("");
    }
    nuevas[fila][0] = campo === "casa" ? `Limpieza + ${lib.categoriaDe(campo, nombres)}` : lib.categoriaDe(campo, nombres);
  }
  return { rango: `T2:${L(19 + hasta)}18`, formulas: nuevas };
}

// ---- Las cosas de todos los meses, cada una a su fila
const corto = (t) => norma(t).replace(/^GASTOS? /, "");
const limpio = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 30);
// Los nombres que buscan los scripts o las hojas: una fila más que se llame igual los confundiría.
const ocupado = (nombre, nombres) => ROTULOS.concat(ROTULOS.map((_, f) => rotuloCon(f, nombres)), "GASTO COCHE", "GASTO BONO TRANSPORTE", "GASTOS DEL HOGAR", ...Object.values(lib.FILAS_RESUMEN), botes.FILA).some((r) => corto(r) === corto(nombre));

// Las filas libres que ya usan los botes del iPhone («GASTO OTROS BOTES»): esas no se tocan.
const deLosBotes = ({ hojas, anios }) => LIBRES.filter((f) => Object.values(anios).some((h) => rotulo(hojas[h], f) === norma(botes.FILA)));

// { fila: { rotulo, cosas } }. Lo que no cabe se suma en OTRO, o en otra si esa la usan los botes. cogidas: lo de deLosBotes.
function repartirFijos(fijos, cogidas, nombres) {
  const van = {};
  const poner = (f, r, cosas) => { van[f] = { rotulo: r, cosas: (van[f] ? van[f].cosas : []).concat(cosas) }; };
  const suyos = [];
  for (const x of fijos) {
    const deSiempre = FIJOS[x.id];
    const suya = (deSiempre && [corto(ROTULOS[deSiempre]), ""].includes(corto(limpio(x.nombre))) && deSiempre) || LIBRES.find((n) => corto(ROTULOS[n]) === corto(limpio(x.nombre)));
    const f = !cogidas.includes(suya) && suya;
    const nombre = limpio(x.nombre) || corto(ROTULOS[suya || deSiempre]);
    const igual = suyos.find((o) => corto(o.nombre) === corto(nombre));
    if (f) poner(f, ROTULOS[f], [x]);
    else if (igual) igual.cosas.push(x);
    else suyos.push({ nombre, cosas: [x] });
  }
  const libres = LIBRES.filter((f) => !van[f] && !cogidas.includes(f));
  // La de alguien con fila propia, solo si no queda otra.
  const resto = LIBRES.find((f) => !cogidas.includes(f) && (f === OTRO || !van[f])) || LIBRES.find((f) => !cogidas.includes(f));
  const filas = suyos.length > libres.length ? libres.filter((f) => f !== resto) : libres;
  suyos.forEach(({ nombre, cosas }, i) => (filas[i] ? poner(filas[i], `GASTO ${ocupado(nombre, nombres) ? "FIJO " : ""}${nombre.toUpperCase()}`, cosas) : poner(resto, ROTULOS[OTRO], cosas)));
  return van;
}
// Lo anual se deja dividido a la vista («=300/12»): se ve de dónde sale y, al repetirlo, se reconoce.
const laCuenta = (x) => `${lib.redondear(lib.parseNumero(x.importe))}${x.anual ? "/12" : ""}`;
const laCifra = (cosas) => (cosas.length === 1 && !cosas[0].anual ? Number(laCuenta(cosas[0])) : `=${cosas.map(laCuenta).join("+")}`);

// ---- Cuándo
const mesesHasta = (mes) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1; // un número por mes, seguidos
const fecha = (cuando) => cuando.split(/\D/).map(Number);
const enDia = (cuando) => { const [a, m, d] = fecha(cuando); return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`; };
const serial = (cuando) => { const [a, m, d, h = 0, i = 0, s = 0] = fecha(cuando); return lib.serialExcel(new Date(a, m - 1, d, h, i, s)); };

// Las hojas y casillas que hacen falta, comprobadas por su rótulo. Si algo no es como en el Excel vacío, un error y no se escribe nada.
// este: el mes de «cuando»; enero: el primero de la cadena del dinero (su «Liquido estimado» es lo que diga Empezar); empieza: el primero que cuenta.
function situar({ hojas, anios, pagos, nombres = {} }, cuando) {
  const comprobar = (hoja, f, bien) => { if (!hojas[hoja] || !bien(rotulo(hojas[hoja], f))) throw noVale(`Tu Excel no es como el que se da para empezar: algo ha cambiado en «${hoja}», fila ${f}. No he tocado nada.`); };
  for (const [f, re] of Object.entries(AL_EMPEZAR)) comprobar(EMPEZAR, Number(f), (r) => re.test(r));
  for (const hoja of [PRESUPUESTO, ...Object.values(anios)]) ROTULOS.forEach((r, f) => { if (!LIBRES.includes(f)) comprobar(hoja, f, (x) => rotulosDe(f, nombres).includes(x)); });
  comprobar(PRESUPUESTO, INVERTIDO, (r) => MAS_ABAJO.invertido.test(r));
  comprobar(PRESUPUESTO, AHORRO, (r) => /^AHORRO OBJETIVO/.test(r));
  const filas = {};
  for (const hoja of Object.values(anios)) {
    filas[hoja] = Object.fromEntries(Object.entries(MAS_ABAJO).map(([k, re]) => [k, hojas[hoja].formulas.findIndex((x) => re.test(norma(x[0]))) + 1]));
    if (!filas[hoja].total || !filas[hoja].invertido) comprobar(hoja, 25, () => false);
  }
  const suyos = Object.keys(anios).map(Number).sort();
  const primero = suyos.find((a) => /^=\+?Empezar!\$?B\$?6$/.test(celda(hojas[anios[a]], filas[anios[a]].liquido, 1)));
  if (!primero) comprobar(anios[suyos[0]], 36, () => false);
  const hay = (k) => { const h = hojas[anios[Math.floor(k / 12)]]; return !!h && !vacia(celda(h, FILAS.ingresos, (k % 12) + 1)); };
  const este = mesesHasta(cuando);
  if (!hay(este)) throw noVale(`Tu Excel va de diciembre de ${primero - 1} a diciembre de ${suyos[suyos.length - 1]}, y hoy es ${enDia(cuando)}. Mira si la fecha del iPhone está bien.`);
  let conCuentas = suyos[0] * 12;
  while (!hay(conCuentas)) conCuentas++;
  const conPagos = pagos.filter((p) => !lib.filaVacia(p) && typeof p.fecha === "number" && p.categoria !== lib.RECHAZADO).map((p) => mesesHasta(lib.mesDeSerial(p.fecha)));
  return { filas, este, enero: primero * 12, empieza: Math.max(conCuentas, Math.min(este, ...conPagos)) };
}

// Sumandos de una fórmula, con lo que valen: así se escriben y se comprueban con la misma cuenta.
class Cuenta {
  constructor() { this.trozos = []; this.valor = 0; }
  mas(texto, v = Number(texto)) { return this.poner("+", texto, v); }
  menos(texto, v = Number(texto)) { return this.poner("-", texto, v); }
  poner(signo, texto, v) { if (v || typeof texto !== "number") { this.trozos.push(signo + texto); this.valor += signo === "+" ? v : -v; } return this; }
  get formula() { return !this.trozos.length ? 0 : this.trozos.length === 1 && isFinite(this.trozos[0]) ? Number(this.trozos[0]) : `=${this.trozos.join("").replace(/^\+/, "")}`; }
}

// Lo que hace falta de los meses: sus casillas y los pagos de este hasta el momento de contestar.
function mirarMeses(leido, cuando) {
  const { hojas, anios, pagos } = leido;
  const donde = situar(leido, cuando);
  const en = (hoja, f, c) => [`'${hoja.replace(/'/g, "''")}'!${L(c)}${f}`, valor(hojas[hoja], f, c)];
  // cual: un campo de FILAS, un número de fila o algo de MAS_ABAJO. Lo que esa hoja no tenga, 0.
  const fila = (hoja, cual) => (cual in MAS_ABAJO ? donde.filas[hoja][cual] : FILAS[cual] || cual);
  const suya = (hoja, cual, c) => { const f = fila(hoja, cual); return f ? en(hoja, f, c) : [0, 0]; };
  const casilla = (k, cual) => suya(anios[Math.floor(k / 12)], cual, (k % 12) + 1);
  // En la cadena del dinero, lo de cada enero sale de la última columna de la hoja del año anterior.
  const enCadena = (k, cual) => (k % 12 || k === donde.enero ? casilla(k, cual) : suya(anios[k / 12 - 1], cual, 13));
  const [a, m, d, h = 0, i = 0, s = 0] = fecha(cuando);
  const esDe = (p, c) => lib.mismoTexto(String(p.categoria || ""), c); // como SUMIFS
  const deEste = pagos.filter((p) => typeof p.fecha === "number" && mesesHasta(lib.mesDeSerial(p.fecha)) === donde.este);
  // Lo apuntado este mes hasta ese momento, como fórmula: lo que falte por llegar o se corrija después también entra.
  // Las que empiezan por «<>» se cumplen todas; de las demás, una sola.
  const apuntado = (...categorias) => [`SUMIFS(tblMov[Mi parte €],tblMov[Fecha],">="&DATE(${a},${m},1),tblMov[Fecha],"<="&DATE(${a},${m},${d})+TIME(${h},${i},${s})${categorias.map((c) => `,tblMov[Categoría],"${c}"`).join("")})`,
    deEste.filter((p) => p.fecha <= serial(cuando) && categorias.every((c) => (c.startsWith("<>") ? !esDe(p, c.slice(2)) : esDe(p, c)))).reduce((n, p) => n + (Number(p.miParte) || 0), 0)];
  const viajes = lib.categoriasDe(VIAJES, leido.nombres || {});
  // Lo que hay en los botes que crea el iPhone, si ya hay alguno. Lo apartado este mes no: el gasto del mes ya lo resta.
  const lineas = leido.lineas || [];
  const contado = lineas.length && hojas[anios[Math.floor(donde.este / 12)]].formulas.some((x) => norma(x[0]) === botes.FILA);
  const enBotes = lib.redondear(lineas.filter((x) => !(contado && x.que === "Apartar" && x.dia.slice(0, 7) === cuando.slice(0, 7))).reduce((n, x) => n + x.importe, 0));
  const seguidos = (desde) => { const r = []; for (let k = Math.max(donde.empieza, desde); k < donde.este; k++) r.push(k); return r; }; // los que cuentan antes de este
  return { ...donde, casilla, enCadena, apuntado, deEste, seguidos, enBotes, viajes, noGastan: [...viajes, lib.RECHAZADO, lib.INGRESO_EXTRA] };
}

// Lo que ya hay en un bote (sin lo de este mes) → lo que tiene que haber al empezar el Excel, que le suma lo de los meses que cuentan.
function alPrincipio(M, hay, campo) {
  const c = new Cuenta().mas(hay);
  const deViajes = campo === VIAJES;
  if (deViajes) for (const x of M.viajes) c.mas(...M.apuntado(x));
  if (M.este < M.enero) { c.mas(...M.casilla(M.este, campo)); if (deViajes) c.menos(...M.casilla(M.este, GASTADO_VIAJES)); }
  for (const k of M.seguidos(M.enero)) { c.menos(...M.casilla(k, campo)); if (deViajes) c.mas(...M.casilla(k, GASTADO_VIAJES)); }
  return c;
}

// El dinero de partida. El «Liquido estimado» de este mes es el dinero a día 1 con lo de ese mes ya invertido: aquí se deshace lo que ha pasado
// desde entonces, y luego lo que la hoja sumará y restará hasta llegar a este mes.
function dineroDePartida(M, s, { hecho, sinDinero, dePresupuesto, van }) {
  const { cuanto } = s;
  const c = new Cuenta();
  if (!sinDinero) {
    c.mas(cuanto.dinero).menos(s.botes).menos(M.enBotes);
    if (hecho.includes("ingresos")) c.menos(dePresupuesto(FILAS.ingresos), cuanto.ingresos);
    for (const id of ["alquiler", "luz", "internet"]) if (hecho.includes(id) && cuanto[id]) c.mas(dePresupuesto(FILAS[id]), cuanto[id]);
    for (const [f, { cosas }] of Object.entries(van)) {
      const pagadas = cosas.filter((x) => hecho.includes(x.id));
      if (pagadas.length === cosas.length) c.mas(dePresupuesto(f), pagadas.reduce((n, x) => n + cuanto[`f.${x.id}`], 0));
      else for (const x of pagadas) c.mas(laCuenta(x), cuanto[`f.${x.id}`]);
    }
    c.mas(...M.apuntado(...M.noGastan.map((x) => `<>${x}`))).menos(...M.apuntado(lib.INGRESO_EXTRA));
  }
  const invertido = hecho.includes("invierte");
  const alDiaUno = c.valor; // lo que tiene que decir la hoja, menos lo de invertir este mes si aún no se ha hecho
  if (M.este < M.enero) {
    c.mas(...M.casilla(M.este, "ingresos")).menos(...M.casilla(M.este, "total")).menos(...M.casilla(M.enero, "invertido"));
    if (!invertido) c.menos(...M.casilla(M.este, "invertido"));
  } else {
    for (const k of M.seguidos(M.enero)) c.menos(...M.casilla(k, "ingresos")).mas(...M.casilla(k, "total"));
    for (const k of M.seguidos(M.enero + 1)) c.mas(...M.enCadena(k, "invertido")).mas(...M.enCadena(k, "otras"));
    if (M.este === M.enero) { if (!invertido) c.menos(...M.casilla(M.este, "invertido")); } else {
      if (invertido) c.mas(...M.enCadena(M.este, "invertido"));
      c.mas(lib.redondear(M.enCadena(M.este, "otras")[1])); // lo que ya haya puesto a mano en otras inversiones está invertido
    }
  }
  return { formula: c.formula, alDiaUno, invertido };
}

// leido: lo de leer(). respuestas: tal como se han escrito. cuando: el momento del dinero de hoy, «2027-03-14T10:30:00».
// escrituras: [{ hoja, rango, formulas } | { hoja, vaciar }], por orden; null es no tocar.
function planear(leido, respuestas, cuando) {
  const nombres = nombresCon(respuestas, leido.nombres);
  leido = { ...leido, nombres }; // lleva también los de antes: vale para lo que hay y para lo que va a haber
  const { hojas, anios } = leido;
  const s = sumas(respuestas);
  const malo = Object.values(s.mal)[0];
  if (malo) throw noVale(malo);
  const nombre = limpio(respuestas.nombre).replace(/^[=+\-@'\s]+/, ""); // lo que empieza así, Excel lo toma por una fórmula
  if (!nombre) throw noVale("Pon tu nombre.");
  const M = mirarMeses(leido, cuando);
  const { cuanto } = s;
  const cogidas = deLosBotes(leido);
  const van = repartirFijos(respuestas.fijos || [], cogidas, nombres);
  const P = hojas[PRESUPUESTO];
  const anio = Math.floor(M.este / 12);
  const suya = P.formulas[0].indexOf(anio); // la columna de este año
  if (suya < 1) throw noVale(`En «${PRESUPUESTO}» no encuentro el año ${anio}. No he tocado nada.`);
  const comoSe = (f) => (van[f] ? van[f].rotulo : rotuloCon(f, nombres));
  const escrituras = [];
  // Lo primero, que las sumas los conozcan: así ningún pago deja de contar aunque se corte aquí.
  if (leido.resumen && Object.keys(nombres).length) escrituras.push({ hoja: lib.hojaMovimientos(), ...resumenCon(leido.resumen, nombres) });

  const p = Array.from({ length: AHORRO - 1 }, () => [null, null, null, null]);
  const ponerCifra = (f, v) => {
    p[f - 2]["ABCD".indexOf(CIFRAS)] = v;
    if (L(suya) !== CIFRAS && celda(P, f, suya) !== `=${CIFRAS}${f}`) p[f - 2][suya] = `=${CIFRAS}${f}`;
  };
  for (const [campo, f] of Object.entries(FILAS)) ponerCifra(f, cuanto[campo]);
  for (const f of LIBRES.filter((x) => !cogidas.includes(x))) {
    ponerCifra(f, van[f] ? laCifra(van[f].cosas) : 0);
    if (rotulo(P, f) !== norma(comoSe(f))) p[f - 2][0] = comoSe(f);
  }
  for (const [f, campo] of Object.entries(CAMPO_DE)) if (nombres[campo] && rotulo(P, f) !== norma(comoSe(f))) p[f - 2][0] = comoSe(f);
  for (const [f, campos] of Object.entries(LIMITES)) {
    if (!campos.some((c) => nombres[c])) continue;
    const texto = campos.map((c) => lib.suNombre(c, nombres) || EN_LIMITES[c] || nombreDe(c, {}));
    p[f - 2][0] = campos.length < 3 ? texto.join(" y ") : `Gastos fijos (${texto.join(", ")})`;
  }
  p[AHORRO - 2][1] = s.objetivo;
  escrituras.push({ hoja: PRESUPUESTO, rango: `A2:D${AHORRO}`, formulas: p });
  if (nombres[VIAJES] || nombres[MOVIL]) {
    escrituras.push({ hoja: PRESUPUESTO, rango: "E18:E20", formulas: [["Sin presupuesto: lo que pagas en esto sale del bote y no cuenta en el gasto del mes."], ...[VIAJES, MOVIL].map((c) => [`Lo que apartas cada mes: ${nombreDe(c, nombres)}.`])] });
    if (leido.botes) escrituras.push({ hoja: leido.botes.hoja, rango: "A2:A3", formulas: [VIAJES, MOVIL].map((c) => [deBoteDe(c, nombres)]) });
  }

  const [arriba, abajo] = [Math.min(...LIBRES), Object.keys(nombres).length ? FILAS.extras : Math.max(...LIBRES)];
  for (const hoja of Object.values(anios)) {
    const formulas = [];
    for (let f = arriba; f <= abajo; f++) formulas.push([(LIBRES.includes(f) || nombres[CAMPO_DE[f]]) && !cogidas.includes(f) && rotulo(hojas[hoja], f) !== norma(comoSe(f)) ? comoSe(f) : null]);
    if (formulas.some(([x]) => x !== null)) escrituras.push({ hoja, rango: `A${arriba}:A${abajo}`, formulas });
    if (!nombres[VIAJES] && !nombres[MOVIL]) continue;
    const [suMovil, suViajes] = [MOVIL, VIAJES].map((c) => lib.suNombre(c, nombres));
    for (const [ref, re, texto] of [["W11", /^AHORRO\+INVERSION SIN /, `AHORRO+INVERSION SIN ${(suMovil || "movil").toUpperCase()} NI ${(suViajes || "vacaciones").toUpperCase()}`], ["Q47", /^SIN .* Y /, `SIN ${(suMovil || "móvil").toUpperCase()} Y ${(suViajes || "viajes").toUpperCase()}`]]) {
      const [f, c] = [Number(ref.slice(1)), ref.charCodeAt(0) - 65];
      if (re.test(norma(celda(hojas[hoja], f, c)))) escrituras.push({ hoja, rango: ref, formulas: [[texto]] });
    }
  }
  // Los meses de antes de empezar, en blanco. La última columna es el enero del año siguiente.
  for (const [a, hoja] of Object.entries(anios)) {
    const cuantos = Math.min(13, M.empieza - Number(a) * 12);
    if (cuantos < 1) continue;
    for (const [f0, f1] of [[FILAS.ingresos, M.filas[hoja].total], [M.filas[hoja].invertido, M.filas[hoja].invertido]]) {
      if (hojas[hoja].formulas.slice(f0 - 1, f1).some((x) => x.slice(1, cuantos + 1).some((v) => !vacia(v)))) escrituras.push({ hoja, vaciar: `B${f0}:${L(cuantos)}${f1}` });
    }
  }

  const sinDinero = !String(respuestas.dinero || "").trim();
  const dinero = dineroDePartida(M, s, { hecho: respuestas.hecho || [], sinDinero, van, dePresupuesto: (f) => `${PRESUPUESTO}!$${L(suya)}$${f}` });
  const deBote = (hay) => `Lo calculó tu iPhone el ${enDia(cuando)}: ese día había ${euros(hay)}.`;
  escrituras.push({ hoja: EMPEZAR, rango: "A5:C12", formulas: [
    [null, nombre, null],
    ["Dinero de partida", dinero.formula, sinDinero ? "Falta el dinero que tenías. Puedes repetir las preguntas en el iPhone durante el primer mes." : `Lo calculó tu iPhone el ${enDia(cuando)}, con ${euros(cuanto.dinero)} en tus cuentas. No lo cambies: de aquí sale el dinero de cada mes.`],
    ["Fondo de inversión al empezar", M.este < M.enero && cuanto.invierte ? `=${M.casilla(M.este, "invertido")[0]}` : 0, null],
    ["Inversión 2 al empezar", 0, null], ["Inversión 3 al empezar", 0, null], ["Inversión 4 al empezar", 0, null],
    [`${deBoteDe(VIAJES, nombres)} al empezar`, alPrincipio(M, cuanto.viajesHay, "viajes").formula, deBote(cuanto.viajesHay)],
    [`${deBoteDe(MOVIL, nombres)} al empezar`, alPrincipio(M, cuanto.movilHay, "movil").formula, deBote(cuanto.movilHay)]] });
  return { escrituras, nombre, nombres, partida: dinero.alDiaUno };
}

// ---- Después de escribirlo
// Qué no sale como tiene que salir, en palabras, o null si todo cuadra. leido: el Excel ya relleno. Los pagos que hayan llegado mientras cuentan igual.
function loQueNoCuadra(leido, respuestas, cuando) {
  const s = sumas(respuestas);
  const M = mirarMeses(leido, cuando);
  const suma = (si) => M.deEste.filter((p) => si(p.categoria)).reduce((n, p) => n + (Number(p.miParte) || 0), 0);
  const suya = leido.hojas[leido.anios[Math.floor(M.este / 12)]];
  const otros = suya.formulas.findIndex((x) => norma(x[0]) === botes.FILA) + 1; // los que crea el iPhone
  const { alDiaUno, invertido } = dineroDePartida(M, s, { hecho: respuestas.hecho || [], sinDinero: !String(respuestas.dinero || "").trim(), van: repartirFijos(respuestas.fijos || [], deLosBotes(leido), leido.nombres || {}), dePresupuesto: String });
  const [ingresos, gasto] = ["ingresos", "total"].map((x) => M.casilla(M.este, x)[1]);
  const partida = alDiaUno - (invertido ? 0 : M.casilla(M.este, "invertido")[1]);
  const mes = lib.nombreMes(cuando.slice(0, 7)).toLowerCase();
  const fijo = s.casa + s.fijos + s.apartas + (otros ? M.casilla(M.este, otros)[1] : 0);
  const delDia = suma((c) => ![...M.noGastan, lib.SIN_CATEGORIA].some((x) => lib.mismoTexto(x, String(c || ""))));
  const aunNo = Math.abs(fijo + s.dia - gasto) < 0.05; // el día 1, el reloj de Excel puede ir unas horas por detrás: enseña lo previsto
  const cifras = [[`los ingresos de ${mes}`, s.cuanto.ingresos + suma((c) => c === lib.INGRESO_EXTRA), ingresos],
    [`el gasto de ${mes}`, aunNo ? gasto : fijo + delDia, gasto],
    ["el dinero", M.este < M.enero ? partida + ingresos - gasto - M.casilla(M.enero, "invertido")[1] : partida, M.casilla(Math.max(M.este, M.enero), "liquido")[1]]];
  const mal = cifras.find(([, bien, sale]) => !(Math.abs(bien - sale) < 0.05));
  return mal ? `${mal[0]} debería ser ${euros(mal[1])} y sale ${euros(mal[2])}`.replace(/^los (.*) debería ser (.*) y sale /, "los $1 deberían ser $2 y salen ") : null;
}

// Si nadie ha puesto aún el presupuesto.
const sinTocar = (P) => [...Object.values(FILAS), ...LIBRES].every((f) => !valor(P, f, "ABCD".indexOf(CIFRAS)));

// Lo que dice el Excel, como respuestas, para repetirlo durante el primer mes: todo menos el dinero de hoy.
function respuestasDe(leido, cuando) {
  const [E, P] = [EMPEZAR, PRESUPUESTO].map((h) => leido.hojas[h]);
  const c = "ABCD".indexOf(CIFRAS);
  const texto = (n) => (lib.redondear(n) ? String(lib.redondear(n)).replace(".", ",") : "");
  if (sinTocar(P)) return { vacio: true, respuestas: {} };
  const M = mirarMeses(leido, cuando);
  const fijos = LIBRES.slice().sort((a, b) => a - b).filter((f) => valor(P, f, c)).map((f, i) => {
    const [, alAnio] = String(celda(P, f, c)).match(/^=([\d.]+)\/12$/) || [];
    const id = rotulo(P, f) === norma(ROTULOS[f]) && Object.keys(FIJOS).find((k) => FIJOS[k] === f);
    return { id: id || `otro:${i + 1}`, ...(id ? {} : { nombre: lib.etiquetaFila(String(celda(P, f, 0)).replace(/^GASTO FIJO /i, "GASTO ")) }), importe: texto(alAnio ? Number(alAnio) : valor(P, f, c)), ...(alAnio ? { anual: true } : {}) };
  });
  const enBote = (f, campo) => texto(Math.max(0, valor(E, f, 1) - alPrincipio(M, 0, campo).valor));
  const nombre = String(celda(E, 5, 1) || "");
  return { vacio: false, respuestas: { nombre: nombre === lib.CONFIG_NUEVA.persona1 ? "" : nombre, ...Object.fromEntries(Object.entries(FILAS).map(([campo, f]) => [campo, texto(valor(P, f, c))])), fijos,
    viajesHay: enBote(11, "viajes"), movilHay: enBote(12, "movil"), nombres: Object.fromEntries(Object.keys(leido.nombres || {}).map((c) => [c, lib.suNombre(c, leido.nombres)]).filter(([, n]) => n)), ahorro: texto(valor(P, AHORRO, 1)), dinero: "", hecho: [] } };
}

// El Excel vacío, con lo justo para planear sin tener ninguno: para el modo de ensayo.
function enBlanco() {
  const ANIOS = [2026, 2027, 2028];
  const hoja = (filas, columnas, puestas) => { const m = Array.from({ length: filas }, () => Array(columnas).fill("")); for (const [f, fila] of Object.entries(puestas)) fila.forEach((v, i) => { m[f - 1][i] = v; }); return { formulas: m, valores: m }; };
  const conRotulos = (filas) => Object.fromEntries(ROTULOS.map((r, f) => [f, [r, ...filas(f)]]).filter(([f]) => ROTULOS[f]));
  const hojas = { [EMPEZAR]: hoja(12, 3, { 5: ["Tu nombre", lib.CONFIG_NUEVA.persona1], 6: ["Dinero", 0], 7: ["Fondo de inversión", 0], 8: ["Inversión 2", 0], 9: ["Inversión 3", 0], 10: ["Inversión 4", 0], 11: ["Bote de viajes", 0], 12: ["Bote de móvil", 0] }),
    [PRESUPUESTO]: hoja(AHORRO, 4, { 1: ["Al mes, en €", ...ANIOS], ...conRotulos((f) => (f === GASTADO_VIAJES ? [] : [`=C${f}`, 0, `=C${f}`])), [INVERTIDO]: ["DINERO INVERTIDO", "=C43", 0, "=C43"], [AHORRO]: ["Ahorro objetivo", 40] }) };
  for (const a of ANIOS) {
    const meses = Array.from({ length: 13 }, (_, i) => (a === ANIOS[0] && i < 11 ? "" : "=0")); // el primero solo tiene diciembre
    hojas[`${a} I`] = hoja(60, 14, { 1: [a], ...conRotulos(() => meses), 25: ["TOTAL GASTO", ...meses], [INVERTIDO]: ["DINERO INVERTIDO", ...meses],
      ...(a === ANIOS[0] ? {} : { 36: ["Liquido estimado", a === ANIOS[1] ? "=Empezar!$B$6" : "=0"], 55: ["Aportaciones a otras inversiones", ...meses] }) });
  }
  for (const h of Object.values(hojas)) h.valores = h.formulas.map((f) => f.map((v) => (typeof v === "string" && v.startsWith("=") ? 0 : v)));
  return { hojas, anios: Object.fromEntries(ANIOS.map((a) => [a, `${a} I`])), pagos: [] };
}

// Lo que escribiría en un Excel vacío, contado por hojas: [[hoja, [[texto, valor]]]]. Para el ensayo: ni lee ni escribe nada.
function ensayar(respuestas, cuando) {
  const leido = enBlanco();
  const { escrituras, nombre, nombres, partida } = planear(leido, respuestas, cuando);
  const { cuanto, objetivo } = sumas(respuestas);
  const enEuros = (v) => (typeof v === "number" ? v : v.slice(1).split("+").reduce((n, x) => { const [a, b = 1] = x.split("/").map(Number); return n + a / b; }, 0)); // «=300/12+5»
  const c = "ABCD".indexOf(CIFRAS);
  const cifras = escrituras[0].formulas.map((x, i) => [x[0] || celda(leido.hojas[PRESUPUESTO], i + 2, 0), x[c]]).filter(([, v]) => v).map(([texto, v]) => [texto, enEuros(v)]);
  const anio = leido.anios[cuando.slice(0, 4)];
  const deAnio = escrituras.filter((x) => x.hoja === anio && x.formulas).flatMap((x) => x.formulas.map(([r], i) => [r, Math.min(...LIBRES) + i])).filter(([r]) => r).map(([r, f]) => [`«${ROTULOS[f]}» pasa a llamarse «${r}»`]);
  if (escrituras.some((x) => x.vaciar)) deAnio.push([`En blanco, los meses de antes de ${lib.nombreMes(cuando.slice(0, 7)).toLowerCase()}`]);
  return [[EMPEZAR, [["Tu nombre", nombre], ...(String(respuestas.dinero || "").trim() ? [["Dinero al empezar el mes, sin los botes", lib.redondear(partida)]] : []), [deBoteDe(VIAJES, nombres), cuanto.viajesHay], [deBoteDe(MOVIL, nombres), cuanto.movilHay]]],
    [PRESUPUESTO, [...cifras, ["Ahorro objetivo", `${objetivo} %`]]], ...(deAnio.length ? [["Las hojas de cada año", deAnio]] : [])];
}

// ---- El Excel de verdad
const esDeEmpezar = (nombres) => nombres.includes(EMPEZAR) && nombres.includes(PRESUPUESTO);
async function leer() {
  const nombres = await graph.leerNombresHojas();
  if (!esDeEmpezar(nombres)) throw noVale("Estas preguntas son para el Excel que se da para empezar, y el tuyo no tiene sus hojas. No he tocado nada.");
  const anios = Object.fromEntries(Object.entries(lib.hojasPorAnio(nombres, perfilMod.config(), "persona1")).map(([a, [hoja]]) => [a, hoja]));
  const cuales = [EMPEZAR, PRESUPUESTO, ...Object.values(anios)];
  const deBotes = nombres.find((n) => /^botes$/i.test(n));
  const [pagos, resumen, losBotes, suyos, ...leidas] = await Promise.all([graph.leerTabla(), graph.leerFormulas(lib.hojaMovimientos(), RESUMEN), deBotes ? graph.leerFormulas(deBotes, "A1:A3") : null, botes.estan(nombres) ? botes.leer() : null, ...cuales.map((h) => graph.leerFormulas(h, RANGOS[h] || RANGO_ANIO))]);
  if (suyos && suyos.botes.some((b) => b.hoja)) throw noVale("Ya has juntado tus botes, y estas preguntas son para antes. Cambia lo que quieras en la hoja «Presupuesto». No he tocado nada.");
  return { hojas: Object.fromEntries(cuales.map((h, i) => [h, leidas[i]])), anios, pagos, lineas: suyos ? suyos.lineas : [],
    resumen, nombres: lib.leerNombresPuestos(resumen.formulas[0][0]), botes: losBotes && [2, 3].every((f) => /^BOTE/.test(rotulo(losBotes, f))) ? { hoja: deBotes, nombres: [2, 3].map((f) => String(celda(losBotes, f, 0)).trim()) } : null };
}

// Lo que se sabe de este Excel, en el iPhone: { estado: «pendiente», «hecho» o «no»; dia: cuándo se acabó la primera vez; paso, respuestas y cuando:
// lo contestado, hasta que se acaba; tocado: se ha empezado a escribir y aún no se ha acabado; atajo: ya se ha dado el de los pagos; invierte }.
// De otro Excel no vale.
const ESTADO = "cuestionario";
const DIAS_PARA_REPETIR = 31;
// Si iCloud no lo puede bajar, un error: darlo por vacío sería guardar encima y perder lo contestado. Se vuelve a probar, como sin conexión.
async function estado() {
  const x = await io.leerResumen(ESTADO).catch((e) => { throw Object.assign(e, { codigo: "red" }); });
  return x && x.libro === graph.baseLibro() ? x : {};
}
const SIN_RESPUESTAS = { paso: null, respuestas: null, cuando: null };
// De una en una: se puede estar contestando mientras se escribe.
let ultima = Promise.resolve();
function guardar(cambios) {
  const suya = ultima.then(async () => {
    const antes = await estado();
    const x = { version: 1, ...antes, libro: graph.baseLibro(), ...(typeof cambios === "function" ? cambios(antes) : cambios) };
    io.guardarResumen(x, ESTADO);
    return x;
  });
  ultima = suya.catch(() => {});
  return suya;
}
// Hasta dónde se ha contestado. Al repetirlas no se guarda: sale lo que hay en el Excel.
const guardarPaso = ({ paso, respuestas, cuando }) => guardar((x) => (x.estado === "hecho" ? {} : { paso, respuestas, cuando }));
const DIA = 86400000;
const sePuedeRepetir = (x, ahora) => x.estado === "hecho" && ahora - new Date(x.dia) < DIAS_PARA_REPETIR * DIA;
// Lo que enseña el panel, sin leer el Excel y sin ninguna respuesta. hasta: el último día para repetirlas.
async function enPanel(ahora) {
  const x = await estado().catch(() => ({}));
  return { falta: x.estado === "pendiente" || !!x.tocado, paso: x.paso || 0, invierte: !!x.invierte, sinAtajo: x.estado === "hecho" && !x.atajo,
    hasta: sePuedeRepetir(x, ahora) ? lib.fechaLocalIso(new Date(Number(new Date(x.dia)) + (DIAS_PARA_REPETIR - 1) * DIA)) : null };
}

// Si a este Excel le faltan las preguntas. l: un lector. Mientras falten se vuelve a mirar, por si lo rellena a mano; si no, una vez.
async function mirar(l) {
  const x = await estado();
  if (x.tocado || (x.estado && x.estado !== "pendiente")) return x;
  const { soy, ficha } = perfilMod.config();
  const faltan = soy !== 2 && !ficha && esDeEmpezar(await l.nombresHojas()) && sinTocar(await l.formulas(PRESUPUESTO, RANGOS[PRESUPUESTO]));
  if (faltan) return x.estado ? x : guardar({ estado: "pendiente" });
  return guardar({ estado: "no", ...SIN_RESPUESTAS });
}

// Un pedido de la cola (panel-cola). Se puede repetir desde el principio tantas veces como haga falta. Devuelve cómo se cuenta.
async function hacer({ pedido }, _, decir = async () => {}) {
  let donde = "";
  const paso = async (cual, texto) => { donde = cual; await decir(texto); };
  try {
    return await graph.conPlazo(120, () => hacerlo(pedido, paso));
  } catch (e) {
    if (donde && !e.noVale) e.paso = donde;
    throw e;
  }
}
const VECES = 8; // Excel puede contestar antes de acabar de recalcular
async function hacerlo({ respuestas, cuando }, paso) {
  const leido = await leer();
  const sabido = await estado();
  if (!sabido.tocado && !sinTocar(leido.hojas[PRESUPUESTO]) && !sePuedeRepetir(sabido, new Date())) throw noVale("Tu Excel ya tiene cifras en la hoja «Presupuesto», así que no lo cambio. Corrígelas ahí.");
  const { escrituras, nombre, nombres } = planear(leido, respuestas, cuando); // si algo no vale, antes de tocar nada
  if (!sabido.tocado) {
    if (leido.pagos.some((p) => !lib.filaVacia(p))) {
      await paso("al guardar la copia", "Guardando una copia de tu Excel…");
      await botes.copiar();
    }
    await guardar({ tocado: true });
  }
  await paso("al rellenar tu Excel", "Rellenando tu Excel…");
  for (const e of escrituras) await (e.vaciar ? graph.vaciarRango(e.hoja, e.vaciar) : graph.escribirRango(e.hoja, e.rango, { formulas: e.formulas }));
  await paso("al comprobar las cuentas", "Comprobando las cuentas…");
  let mal = "";
  for (let i = 0; i < VECES && mal !== null; i++) {
    if (i) await new Promise((seguir) => Timer.schedule(5000, false, seguir));
    mal = loQueNoCuadra(await leer(), respuestas, cuando);
  }
  await paso("al poner tu nombre", "Poniendo tu nombre…");
  const config = perfilMod.config();
  await cambiarNombre([config.persona1, String(celda(leido.hojas[EMPEZAR], 5, 1))], nombre);
  perfilMod.guardarConfig({ ...config, persona1: nombre, nombres }); // después, por si se corta
  await guardar({ estado: "hecho", dia: sabido.dia || lib.fechaLocalIso(new Date()), ...SIN_RESPUESTAS, tocado: false, invierte: !!respuestas.inviertes || sumas(respuestas).cuanto.invierte > 0 });
  io.guardarResumen({}, "historico-persona1"); // que se lean otra vez todos los años
  if (mal) throw noVale(`Tu Excel está relleno, pero algo no cuadra: ${mal}. Guárdalo otra vez y, si sigue igual, no te fíes de esa cifra.`); // lo último: no queda nada a medias
  return "Tu presupuesto";
}

// Los pagos que ya había llevan el nombre de antes: con el nuevo en el iPhone, parecerían de otra persona.
async function cambiarNombre(antes, nombre) {
  if (antes.every((x) => x === nombre)) return;
  const pagos = await graph.leerTabla();
  const suyos = pagos.map((p) => { const suyo = String(p.quien || "").trim(); return suyo !== nombre && antes.includes(suyo); });
  if (suyos.some(Boolean)) await graph.escribirRango(lib.hojaMovimientos(), `R2:R${pagos.length + 1}`, { values: suyos.map((si) => [si ? nombre : null]) });
}

module.exports = { planear, loQueNoCuadra, respuestasDe, enBlanco, ensayar, leer, estado, guardar, guardarPaso, enPanel, mirar, sePuedeRepetir, hacer };

// gastos-seguir.js — lo que se sigue sin tenerlo (cripto, ETF, acciones, fondos) y las pruebas «si hubiera metido X tal día». Solo en este iPhone,
// en Gastos/siguiendo.json: el Excel no se toca y no suma en ningún sitio. A la bolsa solo van el texto buscado y el símbolo, nunca cantidades.
// Las cuentas no usan el iPhone (se prueban solas); lo del iPhone se pide al usarlo.
const lib = typeof importModule === "function" ? importModule("gastos-lib") : require("./gastos-lib.js");
const inv = typeof importModule === "function" ? importModule("gastos-fondos") : require("./gastos-fondos.js");
const io = () => importModule("gastos-io");
const bolsa = () => importModule("gastos-bolsa");

const NOMBRE = "siguiendo";
const MAXIMO = 20;
const MAXIMO_EUROS = 10000000;
const ANIOS = 10; // más atrás la bolsa no da los precios día a día
const MS_VALE = 30 * 60000;
const FESTIVOS = 7; // días que puede haber sin precio al principio de lo que da la bolsa

// Cuánto hay que pedir para que entre el día de la prueba.
function rangoPara(dia, hoy) {
  const dias = dia ? inv.diasEntre(dia, hoy) : 0;
  return dias <= 355 ? "1y" : dias <= 720 ? "2y" : dias <= 1815 ? "5y" : "10y";
}

function validarPrueba(euros, dia, hoy) {
  let n = NaN;
  try { if (String(euros).trim()) n = lib.parseNumero(String(euros)); } catch (e) { /* no es un número */ }
  if (!Number.isFinite(n)) throw new Error("Pon una cantidad en euros.");
  if (!(n > 0)) throw new Error("La cantidad tiene que ser más de 0.");
  if (n > MAXIMO_EUROS) throw new Error("Como mucho, 10.000.000 €.");
  if (!/^\d{4}-\d\d-\d\d$/.test(dia) || inv.diaDeSerial(inv.serial(dia)) !== dia) throw new Error("Pon el día.");
  if (dia > hoy) throw new Error("El día no puede ser futuro.");
  if (dia < `${Number(hoy.slice(0, 4)) - ANIOS}${hoy.slice(4)}`) throw new Error(`Como mucho, hace ${ANIOS} años.`);
  return { euros: lib.redondear(n), dia };
}

const corto = (n) => Number(n.toPrecision(8)); // los puntos viajan a la página: sin cifras de más

// De una serie en euros, lo que hace falta guardar. entonces: el precio del día de la prueba, el último de ese día o antes.
function resumir(serie, prueba, hoy) {
  const { puntos } = serie;
  const ultimo = puntos[puntos.length - 1];
  const antes = inv.puntoEn(serie, inv.sumarDias(inv.inicioUltimoMes(hoy), -1));
  const anio = inv.sumarDias(hoy, -366);
  let entonces = null;
  if (prueba) {
    const p = inv.puntoEn(serie, prueba.dia) || (inv.diasEntre(prueba.dia, puntos[0].dia) <= FESTIVOS ? puntos[0] : null);
    entonces = p && p.precio;
  }
  return { precio: ultimo.precio, dia: ultimo.dia, mes: antes && antes.precio > 0 ? (ultimo.precio / antes.precio - 1) * 100 : null,
    puntos: puntos.filter((p) => p.dia >= anio).map((p) => [p.dia, corto(p.precio)]), entonces, desde: puntos[0].dia };
}

// Lo que valdría hoy. precios: lo que da resumir.
function prueba(puesta, precios) {
  if (!puesta) return null;
  const { precio, entonces } = precios || {};
  if (!(precio > 0) || !(entonces > 0)) return { ...puesta, precio: null, valor: null, ganado: null, pct: null };
  const valor = lib.redondear((puesta.euros * precio) / entonces);
  const ganado = lib.redondear(valor - puesta.euros);
  return { ...puesta, precio: entonces, valor, ganado, pct: lib.redondear((ganado / puesta.euros) * 100) };
}

// ---- Lo guardado: { version, lista: [{ simbolo, nombre, clase, bolsa, prueba }], precios: { símbolo: resumir + cuando } }
// Si no se puede leer (solo está en iCloud), que falle: guardar encima lo vaciaría. Si está dañado, se aparta y se dice.
async function leer() {
  const g = await io().leerResumen(NOMBRE).catch(() => { throw new Error("No puedo leer lo que sigues: está en iCloud y no hay conexión. No he cambiado nada."); });
  const vale = !!g && Array.isArray(g.lista);
  if (!vale && io().apartarResumen(NOMBRE)) throw new Error(`El archivo con lo que seguías estaba dañado. Lo he guardado como «${NOMBRE}-roto.json» y la lista empieza de nuevo.`);
  return { version: 1, lista: vale ? g.lista : [], precios: (vale && g.precios) || {} };
}

// Todo lo que cambia el archivo, de uno en uno y leyendo justo antes.
let turno = Promise.resolve();
function cambiar(f) {
  const suyo = turno.then(async () => {
    const g = await leer();
    f(g);
    io().guardarResumen(g, NOMBRE);
  });
  turno = suyo.catch(() => {});
  return suyo;
}

const hoyDe = (ahora) => inv.diaDe(ahora);
const laDe = (g, simbolo) => g.lista.find((x) => x.simbolo === simbolo);

// Pide los precios (fuera del turno: tarda) y los guarda en las que sigan en la lista con la misma prueba. Devuelve cuántas no se han podido.
async function pedirPrecios(cuales, ahora) {
  const hoy = hoyDe(ahora);
  const porRango = {};
  for (const x of cuales) {
    const dia = x.prueba ? x.prueba.dia : null;
    (porRango[rangoPara(dia, hoy)] = porRango[rangoPara(dia, hoy)] || []).push({ simbolo: x.simbolo, dia });
  }
  const leidas = [];
  for (const [rango, suyas] of Object.entries(porRango)) {
    const series = await bolsa().series(suyas.map((x) => x.simbolo), rango);
    leidas.push(...suyas.map((x) => ({ ...x, serie: series[x.simbolo] })));
  }
  const bien = leidas.filter((x) => x.serie);
  if (bien.length) {
    await cambiar((g) => {
      for (const { simbolo, dia, serie } of bien) {
        const x = laDe(g, simbolo);
        if (x && (x.prueba ? x.prueba.dia : null) === dia) g.precios[simbolo] = { ...resumir(serie, x.prueba, hoy), cuando: ahora.toISOString() };
      }
    });
  }
  return leidas.length - bien.length;
}

async function buscar(texto) {
  const t = String(texto || "").trim().slice(0, 60);
  if (!t) throw new Error("Escribe el nombre.");
  return bolsa().encontrar(t).catch(() => { throw new Error("No he podido buscar. Prueba otra vez con conexión."); });
}

async function anadir({ simbolo, nombre, clase, bolsa: donde }, ahora) {
  if (!simbolo) throw new Error("No sé cuál es.");
  let nueva = null;
  await cambiar((g) => {
    if (laDe(g, simbolo)) return;
    if (g.lista.length >= MAXIMO) throw new Error(`Ya sigues ${MAXIMO}. Deja de seguir alguna para poner otra.`);
    nueva = { simbolo: String(simbolo), nombre: String(nombre || simbolo).slice(0, 80), clase: String(clase || ""), bolsa: String(donde || ""), prueba: null };
    g.lista.push(nueva);
  });
  if (nueva) await pedirPrecios([nueva], ahora); // si no llegan, sale sin precio y se pide la próxima vez
}

function quitar(simbolo) {
  return cambiar((g) => {
    g.lista = g.lista.filter((x) => x.simbolo !== simbolo);
    delete g.precios[simbolo];
  });
}

const YA_NO = "Ya no la sigues.";
async function probar(simbolo, euros, dia, ahora) {
  const hoy = hoyDe(ahora);
  const puesta = validarPrueba(euros, dia, hoy);
  if (!laDe(await leer(), simbolo)) throw new Error(YA_NO);
  const serie = (await bolsa().series([simbolo], rangoPara(puesta.dia, hoy)))[simbolo];
  if (!serie) throw new Error("No he podido leer los precios. Prueba otra vez con conexión.");
  const r = resumir(serie, puesta, hoy);
  if (!(r.entonces > 0)) throw new Error(`Ese día todavía no había precio. El primero que tengo es del ${inv.diaLargo(r.desde)}.`);
  await cambiar((g) => {
    const x = laDe(g, simbolo);
    if (!x) throw new Error(YA_NO);
    x.prueba = puesta;
    g.precios[simbolo] = { ...r, cuando: ahora.toISOString() };
  });
}

function sinPrueba(simbolo) {
  return cambiar((g) => {
    const x = laDe(g, simbolo);
    if (x) x.prueba = null;
    if (g.precios[simbolo]) g.precios[simbolo].entonces = null;
  });
}

// Pone al día los precios de hace más de media hora; con forzar, todos. { pedidos, fallo }
async function alDia(ahora, forzar = false) {
  const g = await leer();
  const cuales = g.lista.filter((x) => forzar || !g.precios[x.simbolo] || !(ahora - Date.parse(g.precios[x.simbolo].cuando) <= MS_VALE));
  if (!cuales.length) return { pedidos: 0, fallo: null };
  const sin = await pedirPrecios(cuales, ahora);
  return { pedidos: cuales.length, fallo: sin ? "No he podido poner los precios al día." : null };
}

// Lo que enseña la página. hora: la de los precios más viejos.
async function vista(ahora) {
  const g = await leer();
  const lista = g.lista.map((x) => {
    const p = g.precios[x.simbolo] || {};
    return { simbolo: x.simbolo, nombre: x.nombre, corto: inv.nombreCorto(x.nombre), clase: x.clase, bolsa: x.bolsa, precio: p.precio > 0 ? p.precio : null, dia: p.dia || null,
      mes: typeof p.mes === "number" ? p.mes : null, puntos: p.puntos || [], prueba: prueba(x.prueba, p) };
  });
  const horas = g.lista.map((x) => (g.precios[x.simbolo] || {}).cuando).filter(Boolean).sort();
  return { lista, hora: horas.length ? lib.horaDatos(horas[0], ahora) : null };
}

module.exports = { MAXIMO, rangoPara, validarPrueba, resumir, prueba, leer, buscar, anadir, quitar, probar, sinPrueba, alDia, vista };

// gastos-bolsa.js — precios de fondos, ETF y acciones por su ISIN, de Yahoo Finance (gratis y sin clave, pero no es un servicio oficial).
// Solo se envía el ISIN, el símbolo o lo que se escribe al buscar: nunca cuánto se tiene.
const inv = importModule("gastos-fondos");
const YAHOO = "https://query1.finance.yahoo.com";

async function pedir(ruta) {
  const r = new Request(YAHOO + ruta);
  r.timeoutInterval = 8;
  r.headers = { "User-Agent": "Mozilla/5.0" }; // sin él contesta «Too Many Requests»
  return JSON.parse((await r.load()).toRawString());
}

const grafica = async (simbolo, rango) => inv.leerSerie(await pedir(`/v8/finance/chart/${encodeURIComponent(simbolo)}?range=${rango}&interval=1d`));

// Los cambios de moneda de una pasada se piden una sola vez.
function conCambios(rango) {
  const cambios = {};
  return async (simbolo) => {
    const serie = await grafica(simbolo, rango);
    if (!serie || serie.moneda === "EUR") return serie;
    cambios[serie.moneda] = cambios[serie.moneda] || grafica(`EUR${serie.moneda}=X`, rango);
    return inv.aEuros(serie, await cambios[serie.moneda]);
  };
}

// { símbolo: serie en euros, o null si no se ha podido }.
// De cuatro en cuatro: pedir veinte a la vez hace que Yahoo conteste «Too Many Requests» y no llegue ninguno.
const A_LA_VEZ = 4;
async function series(simbolos, rango) {
  const leer = conCambios(rango);
  const pares = [];
  const pendientes = [...new Set(simbolos)];
  await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, pendientes.length) }, async () => {
    while (pendientes.length) {
      const s = pendientes.shift();
      pares.push([s, await leer(s).catch(() => null)]);
    }
  }));
  return Object.fromEntries(pares);
}

const MAXIMO_BOLSAS = 6;

async function candidatas(texto, leer) {
  const { quotes = [] } = await pedir(`/v1/finance/search?quotesCount=10&newsCount=0&q=${encodeURIComponent(texto)}`);
  return Promise.all(quotes.filter((q) => q.symbol).slice(0, MAXIMO_BOLSAS).map(async (q) => {
    const serie = await leer(q.symbol).catch(() => null);
    const nombre = String(q.longname || q.shortname || (serie && serie.nombre) || q.symbol).trim();
    return { simbolo: q.symbol, nombre, serie: serie && Object.assign({}, serie, { nombre }) };
  }));
}

// El fondo de un ISIN: { simbolo, nombre, serie }, o null si Yahoo no lo tiene.
async function buscar(isin) {
  const leer = conCambios("3mo");
  const mejor = inv.mejorBolsa(await candidatas(isin, leer));
  if (!mejor || mejor.serie.puntos.length >= 5) return mejor;
  // Alguna bolsa pequeña da el precio de hoy pero no los anteriores: se busca el mismo fondo en otra.
  const otras = await candidatas(mejor.nombre, leer).catch(() => []);
  return inv.mejorBolsa([mejor, ...inv.mismaClase(mejor.serie, otras)]);
}

// Para seguir: lo que coincide con un nombre, un símbolo o un ISIN, sin precios. Ni índices ni futuros: no se pagan en euros.
const CLASES = { CRYPTOCURRENCY: "Cripto", ETF: "ETF", EQUITY: "Acción", MUTUALFUND: "Fondo" };
async function encontrar(texto) {
  const { quotes = [] } = await pedir(`/v1/finance/search?quotesCount=12&newsCount=0&q=${encodeURIComponent(texto)}`);
  const salen = [];
  for (const q of quotes.filter((x) => x.symbol && Object.hasOwn(CLASES, x.quoteType))) {
    const cripto = q.quoteType === "CRYPTOCURRENCY";
    const nombre = String(q.longname || q.shortname || q.symbol).trim();
    const r = { simbolo: q.symbol, nombre: cripto ? nombre.replace(/\s+(USD|EUR)$/, "") : nombre, clase: CLASES[q.quoteType], bolsa: cripto ? "" : String(q.exchDisp || "") };
    // Una cripto puede venir en euros y en dólares. Todo se ve en euros: sale una sola, mejor la de euros.
    const moneda = (s) => s.replace(/-[A-Z]{3}$/, "");
    const ya = cripto ? salen.findIndex((x) => x.clase === r.clase && moneda(x.simbolo) === moneda(r.simbolo)) : -1;
    if (ya < 0) salen.push(r);
    else if (r.simbolo.endsWith("-EUR")) salen[ya] = r;
  }
  return salen.slice(0, 8);
}

module.exports = { series, buscar, encontrar };

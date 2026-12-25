// panel-botes.js — apartar dinero en un bote y gastar de él desde el panel, tal como se hace a mano en el Excel: apartar suma en la casilla del
// mes de donde lo coge el bote (GASTO FUTURO VIAJE, GASTO MOVIL), y gastar resta en la casilla del bote de ese mes. Los viajes no: se apuntan
// como un gasto de «Viajes» y el bote ya los resta.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const P = importModule("panel-datos");

const RANGO = "A1:CV40";
const APUNTES = "botes-apuntes"; // lo hecho desde el iPhone, para poder borrarlo
const MAXIMO = 60;
const noVale = (mensaje) => Object.assign(new Error(mensaje), { noVale: true });
const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");
const laDeBotes = (hojas) => hojas.find((n) => /^botes$/i.test(n));
const buscarHoja = async () => laDeBotes(await graph.leerNombresHojas());
// Si no se pueden leer (solo están en iCloud), se espera: guardando encima se perderían.
const apuntes = async () => ((await io.leerResumen(APUNTES).catch((e) => { throw Object.assign(e, { codigo: "red" }); })) || {}).apuntes || [];

// De qué casillas del mes vive un bote: «=X3+'2026 I'!M19-'2026 I'!M18» → { aparta: { hoja, celda }, viajes: true }.
function partesDe(formula) {
  const refs = [...String(formula).matchAll(/([+=-])\s*(?:'((?:[^']|'')+)'|([\w.]+))!\$?([A-Z]{1,3})\$?(\d+)/g)]
    .map(([, signo, entre, suelta, columna, fila]) => ({ signo, hoja: entre ? entre.replace(/''/g, "'") : suelta, columna, celda: `${columna}${fila}` }));
  const suman = refs.filter((r) => r.signo !== "-");
  const mas = suman.find((r) => /^\d{4}/.test(r.hoja)) || suman[suman.length - 1]; // el primer mes de la plantilla suma antes lo que ya se tenía
  return { aparta: mas ? { hoja: mas.hoja, celda: mas.celda } : null, viajes: !!mas && refs.some((r) => r.signo === "-" && r.hoja === mas.hoja && r.columna === mas.columna) };
}

// Pide ya lo que va a leer «leer», si la última vez había hoja de botes.
async function pedir(l) {
  const hoja = laDeBotes(await l.hojasRecordadas());
  if (hoja) await l.formulas(hoja, RANGO);
}

// Los botes, con lo que se puede hacer en cada uno este mes y lo apuntado desde el iPhone.
async function leer(mes, l) {
  const hoja = laDeBotes(await l.nombresHojas());
  if (!hoja) return [];
  const [{ formulas, valores }, suyos] = await Promise.all([l.formulas(hoja, RANGO), apuntes().catch(() => [])]);
  return P.leerBotes(valores, mes).map((b) => {
    const c = P.casillaBote(valores, b.nombre, mes);
    const { aparta, viajes } = c ? partesDe(formulas[c.fila][c.columna]) : {};
    return { ...b, aparta: !!aparta, viajes: !!viajes, abierto: !!c, apuntes: suyos.filter((x) => x.bote === b.nombre).map(({ clave, que, importe, concepto, dia }) => ({ clave, que, importe, concepto, dia })) };
  });
}

// Cuántas veces está ese trozo en la fórmula: «+50» no está en «+500» ni en «+50.5».
const buscarTrozo = (trozo) => new RegExp(`${trozo.replace(/[+.]/g, "\\$&")}(?![\\d.])`, "g");
const veces = (formula, trozo) => (String(formula).match(buscarTrozo(trozo)) || []).length;
function anadirTrozo(formula, trozo) {
  const f = String(formula).trim();
  return `${f.startsWith("=") ? f : `=${f || 0}`}${trozo}`;
}
function quitarTrozo(formula, trozo) {
  const f = String(formula);
  const ultimo = [...f.matchAll(buscarTrozo(trozo))].pop();
  return f.slice(0, ultimo.index) + f.slice(ultimo.index + trozo.length);
}

function leerImporte(texto) {
  let n;
  try {
    n = lib.redondear(Math.abs(lib.parseNumero(String(texto || ""))));
  } catch (e) {
    throw noVale("Pon cuánto.");
  }
  if (!n) throw noVale("Pon cuánto.");
  return n;
}

// Qué casilla cambia y con qué trozo de fórmula.
async function preparar(p) {
  if (p.que === "quitar") {
    const x = (await apuntes()).find((a) => a.clave === p.apunte);
    if (!x) throw noVale("Eso ya no está apuntado.");
    return { hoja: x.hoja, celda: x.celda, trozo: x.trozo, suma: -1, apunte: x, texto: `Borrado · ${x.bote}: ${euros(x.importe)}` };
  }
  const importe = leerImporte(p.importe);
  const hoja = await buscarHoja();
  if (!hoja) throw noVale("Tu Excel no tiene la hoja de los botes.");
  const { formulas, valores } = await graph.leerFormulas(hoja, RANGO);
  const c = P.casillaBote(valores, p.bote, p.dia.slice(0, 7));
  if (!c) throw noVale(`No encuentro «${p.bote}» de ese mes en tu Excel.`);
  const { aparta, viajes } = partesDe(formulas[c.fila][c.columna]);
  const apartar = p.que === "apartar";
  if (apartar && !aparta) throw noVale(`En tu Excel, «${p.bote}» no dice de qué casilla sale lo que apartas.`);
  if (!apartar && viajes) throw noVale("Lo que se gasta de este bote se apunta como un gasto de «Viajes».");
  const donde = apartar ? aparta : { hoja, celda: c.celda };
  const trozo = `${apartar ? "+" : "-"}${importe}`;
  const concepto = String(p.concepto || "").trim();
  return { ...donde, trozo, suma: 1, texto: `${p.bote}: ${apartar ? "apartas" : "gastas"} ${euros(importe)}${concepto ? ` · ${concepto}` : ""}`,
    apunte: { clave: p.clave, bote: p.bote, que: p.que, importe, concepto, dia: p.dia, ...donde, trozo } };
}

async function hacer({ pedido, plan, distinto, descartado }, anotarPlan) {
  const antes = await apuntes();
  const casilla = async (x) => (await graph.leerFormulas(x.hoja, x.celda)).formulas[0][0];
  // Se cortó a medias: si el trozo ya está (o ya no está, al borrar), solo falta recordarlo.
  // Otros apuntes iguales en la misma casilla, hechos después, no son este.
  const iguales = (x) => antes.filter((a) => a.hoja === x.hoja && a.celda === x.celda && a.trozo === x.trozo && a.clave !== x.apunte.clave).length;
  const yaEsta = plan && (veces(await casilla(plan), plan.trozo) - veces(plan.antes, plan.trozo) - iguales(plan) + (plan.iguales || 0)) * plan.suma > 0;
  if (descartado && !yaEsta) return null;
  let x = plan;
  if (!yaEsta) {
    x = await preparar(pedido);
    x.antes = await casilla(x);
    x.iguales = iguales(x);
    if (x.suma < 0 && !veces(x.antes, x.trozo)) throw noVale(`Ya no está tal cual en tu Excel. Cámbialo ahí: pestaña «${x.hoja}», casilla ${x.celda}.`);
    await anotarPlan(x);
    await graph.escribirFormulas(x.hoja, x.celda, [[x.suma > 0 ? anadirTrozo(x.antes, x.trozo) : quitarTrozo(x.antes, x.trozo)]]);
  }
  const otros = antes.filter((a) => a.clave !== x.apunte.clave);
  io.guardarResumen({ version: 1, apuntes: x.suma > 0 ? [x.apunte, ...otros].slice(0, MAXIMO) : otros }, APUNTES);
  // Se corrigió o se descartó cuando el Excel ya lo tenía: no se deshace solo, se dice.
  return yaEsta && distinto ? `Esto ya había llegado a tu Excel: ${x.texto}.${x.suma > 0 ? " Si no es lo que querías, bórralo tocándolo en Botes" : ""}` : x.texto;
}

module.exports = { pedir, leer, hacer, partesDe, anadirTrozo, quitarTrozo, veces };

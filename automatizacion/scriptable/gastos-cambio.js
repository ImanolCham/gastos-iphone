// gastos-cambio.js — pausar los gastos y cambiar de Excel sin perder ningún apunte, sin pantallas. Lo usan el panel y Gastos-Pausa.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const botes = importModule("gastos-botes");
const patrimonio = importModule("gastos-patrimonio");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

const MAXIMO_LIBROS = 10;
const MAXIMO_FALTAN = 5;
const MINUTOS_MARGEN = 2; // OneDrive puede tardar en guardar lo último que se escribió antes de pausar

// Los otros Excel de su OneDrive, los últimos tocados primero.
async function libros() {
  const actual = graph.baseLibro();
  const otros = (await graph.buscarLibros("")).filter((l) => !graph.esElMismo(l.direccion, actual)).sort((a, b) => b.modificado.localeCompare(a.modificado)).slice(0, MAXIMO_LIBROS);
  if (!otros.length) throw new Error("No encuentro otro Excel en tu OneDrive. Si lo acabas de subir, espera un minuto.");
  return otros;
}

// Las filas de una de las tablas que crea el iPhone; ninguna si el Excel no la tiene.
const deTabla = async (tabla) => {
  try {
    return (await graph.leerCuerpo(tabla)).valores.filter((f) => f.some((v) => v !== ""));
  } catch (e) {
    if (e.codigo === "sinTabla") return [];
    throw e;
  }
};

// Lo que no se puede perder del Excel elegido: los gastos, los movimientos de las inversiones, los botes y el patrimonio, tal como están escritos.
async function leerApuntes() {
  const gastos = (await graph.leerTabla()).filter((f) => !lib.filaVacia(f))
    .map((f) => [f.id, f.fecha, f.comercio, f.categoria, f.importe, f.reparto, f.personas, f.incluida, f.fija, f.moneda, f.importeOriginal, f.quien]);
  const deBotes = [botes, botes.de("persona2")]; // los de cada persona
  const juntar = async (cual) => (await Promise.all(deBotes.map((b) => deTabla(b.T[cual])))).flat();
  return { gastos, inversiones: (await Promise.all(["persona1", "persona2"].map((q) => deTabla(inv.nombresDe(q).tablas.movimientos)))).flat(), botes: await juntar("apuntes"), patrimonio: await deTabla(patrimonio.TABLA),
    // Sin «Hay ahora» ni «Apuntado hasta», que cambian solos.
    listaBotes: (await juntar("lista")).map((f) => [f[0], f[2], f[3], f[4], f[6]]) };
}

const nombrar = ({ gastos, inversiones, botes: deBotes, patrimonio: suyo, listaBotes }) => listaBotes.map((f) => `El bote «${f[0]}»`).concat( gastos.map((f) => `${f[2] || f[3]} · ${typeof f[4] === "number" ? lib.formatoImporte(f[4], "EUR") : f[4]}`).concat(inversiones.concat(deBotes, suyo).map((f) => `${f[1]} · ${f[2]}`)));
const comparar = (a, b) => nombrar({ gastos: lib.filasQueFaltan(a.gastos, b.gastos), inversiones: lib.filasQueFaltan(a.inversiones, b.inversiones), botes: lib.filasQueFaltan(a.botes, b.botes), patrimonio: lib.filasQueFaltan(a.patrimonio, b.patrimonio), listaBotes: lib.filasQueFaltan(a.listaBotes, b.listaBotes) });

function lista(nombres) {
  const resto = nombres.length - MAXIMO_FALTAN;
  return nombres.slice(0, MAXIMO_FALTAN).join("\n") + (resto > 0 ? `\ny ${resto} más` : "");
}

// Compara el Excel de ahora con el elegido, sin guardar nada. Devuelve { falta } si no se puede cambiar, o { direccion, config, bien, avisos }.
// Mientras tanto, todo lo que lea este script lee del que se está mirando: que no haya nada más en marcha.
async function comprobar(direccion) {
  graph.saltarPausa(true);
  try {
    const antes = await leerApuntes();
    const tocado = await graph.modificado().catch(() => null);
    graph.mirarLibro(direccion);
    const libro = await envio.configDelLibro();
    const viejo = perfilMod.config();
    const { config } = libro;
    if (config.persona1 !== viejo.persona1 || (config.persona2 || "") !== (viejo.persona2 || "")) throw new Error("Ese Excel es de otras personas. Para usarlo, reanuda y ejecuta Gastos-Alta.");
    envio.ponerPersona(libro, viejo.soy);
    const despues = await leerApuntes();
    graph.mirarLibro(null);

    const faltan = comparar(antes, despues);
    if (faltan.length) return { falta: `En el Excel nuevo ${faltan.length === 1 ? "falta o es distinto 1 apunte" : `faltan o son distintos ${faltan.length} apuntes`} del de ahora:\n${lista(faltan)}` };
    const avisos = [];
    const sobran = comparar(despues, antes);
    if (sobran.length) avisos.push(`El nuevo tiene ${sobran.length === 1 ? "1 apunte" : `${sobran.length} apuntes`} que no ${sobran.length === 1 ? "está" : "están"} en el de ahora:\n${lista(sobran)}`);
    if (tocado && tocado - graph.pausa() > MINUTOS_MARGEN * 60000) {
      avisos.push("El Excel de ahora se ha cambiado después de pausar. Si alguien ha escrito en él fuera de los gastos, puede que no esté en el nuevo.");
    }
    const cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
    return { direccion, config, avisos, bien: `Comprobado, no falta nada: ${cuantos(antes.gastos.length, "gasto", "gastos")}` +
      `${antes.inversiones.length ? ` y ${cuantos(antes.inversiones.length, "movimiento", "movimientos")} de tus inversiones` : ""}.` };
  } finally {
    graph.saltarPausa(false);
    graph.mirarLibro(null);
  }
}

async function cambiar({ direccion, config }) {
  const juntos = await Promise.all([botes, botes.de("persona2")].map((b) => b.llevarJuntos())); // si no se puede leer, no se cambia nada
  graph.fijarLibro(direccion);
  for (const apuntar of juntos) if (apuntar) apuntar();
  perfilMod.guardarConfig(config);
  io.guardarResumen({}, "copia"); // la copia semanal empieza de cero con el nuevo
  // Los años cerrados se guardan una semana: los del otro Excel hay que leerlos otra vez.
  for (const modo of ["persona1", "persona2", "juntos"]) {
    const h = await io.leerResumen(`historico-${modo}`).catch(() => null);
    if (!h || !h.hojas) continue;
    for (const hoja of Object.values(h.hojas)) hoja.leido = new Date(0).toISOString();
    io.guardarResumen(h, `historico-${modo}`);
  }
}

module.exports = { libros, comprobar, cambiar };

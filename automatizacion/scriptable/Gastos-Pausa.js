// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: pause-circle;
// Deja de tocar el Excel, para poder cambiarlo por otro. Mientras tanto los pagos se guardan en el iPhone.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

const MAXIMO_LIBROS = 10;
const MAXIMO_FALTAN = 5;
const MINUTOS_MARGEN = 2; // OneDrive puede tardar en guardar lo último que se escribió antes de pausar

async function preguntar(titulo, mensaje, botones, salir = "Cancelar") {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  for (const b of botones) a.addAction(b);
  if (salir) a.addCancelAction(salir);
  return a.presentAlert();
}

const decir = (titulo, mensaje) => preguntar(titulo, mensaje, ["Vale"], null);

async function pausar() {
  const i = await preguntar("Pausar los gastos", "Este iPhone dejará de tocar el Excel. Puedes seguir pagando: los gastos se guardan aquí y se apuntan " +
    "al reanudar. Los widgets enseñarán lo último que leyeron.\n\nSi otra persona usa este Excel, tiene que pausarlo también en su iPhone, y hay que cerrarlo en el ordenador.", ["Pausar"]);
  if (i === -1) return;
  if (!(await envio.pausar())) return ui.avisarError("Se está enviando un gasto al Excel. Prueba otra vez dentro de un minuto.");
  await ui.programarAvisosPausa(graph.pausa()).catch(() => {}); // sin permiso de avisos, lo dicen los widgets
  await decir("En pausa", "Este iPhone ya no toca el Excel. Para reanudar o cambiar de Excel, ejecuta otra vez Gastos-Pausa.");
}

async function reanudar() {
  graph.ponerPausa(null);
  await ui.programarAvisosPausa(null).catch(() => {});
  const { enviados, error } = await envio.enviar(true);
  const apuntados = enviados === 1 ? "Se ha apuntado 1 pago que esperaba." : enviados ? `Se han apuntado ${enviados} pagos que esperaban.` : "";
  await decir("Reanudado", error ? `${apuntados} No he podido enviarlo todo al Excel; se reintenta solo.`.trim()
    : `${apuntados || "No había ningún pago esperando."} Toca ↻ en los widgets para ponerlos al día.`);
}

// ---- Cambiar de Excel

// Dirección del Excel nuevo, o null si se cancela.
async function elegirLibro() {
  if (perfilMod.config().soy === 2) {
    const a = new Alert();
    a.title = "Enlace del Excel nuevo";
    a.message = "Pega el enlace que te han compartido, con permiso para editar.";
    a.addTextField("https://1drv.ms/…", "");
    a.addAction("Aceptar");
    a.addCancelAction("Cancelar");
    return (await a.presentAlert()) === -1 ? null : graph.libroDeEnlace(a.textFieldValue(0).trim());
  }
  const actual = graph.baseLibro();
  const libros = (await graph.buscarLibros("")).filter((l) => l.direccion !== actual)
    .sort((a, b) => b.modificado.localeCompare(a.modificado)).slice(0, MAXIMO_LIBROS);
  if (!libros.length) throw new Error("No encuentro otro Excel en tu OneDrive. Si lo acabas de subir, espera un minuto.");
  const i = await preguntar("¿A qué Excel cambias?", "Los últimos que se han tocado salen primero.",
    libros.map((l) => (l.carpeta ? `${l.nombre} (${l.carpeta})` : l.nombre)));
  return i === -1 ? null : libros[i].direccion;
}

const deInversion = async () => {
  try {
    return (await graph.leerCuerpo(inv.TABLAS.movimientos)).valores.filter((f) => f.some((v) => v !== ""));
  } catch (e) {
    if (e.codigo === "sinTabla") return [];
    throw e;
  }
};

// Lo que no se puede perder del Excel elegido: los gastos y los movimientos de las inversiones, tal como están escritos.
async function leerApuntes() {
  const gastos = (await graph.leerTabla()).filter((f) => !lib.filaVacia(f))
    .map((f) => [f.id, f.fecha, f.comercio, f.categoria, f.importe, f.reparto, f.personas, f.incluida, f.fija, f.moneda, f.importeOriginal, f.quien]);
  return { gastos, inversiones: await deInversion() };
}

const nombrar = ({ gastos, inversiones }) => gastos.map((f) => `${f[2] || f[3]} · ${typeof f[4] === "number" ? lib.formatoImporte(f[4], "EUR") : f[4]}`).concat(inversiones.map((f) => `${f[1]} · ${f[2]}`));
const comparar = (a, b) => nombrar({ gastos: lib.filasQueFaltan(a.gastos, b.gastos), inversiones: lib.filasQueFaltan(a.inversiones, b.inversiones) });

function lista(nombres) {
  const resto = nombres.length - MAXIMO_FALTAN;
  return nombres.slice(0, MAXIMO_FALTAN).join("\n") + (resto > 0 ? `\ny ${resto} más` : "");
}

// Devuelve si se ha cambiado. Hasta el final no se guarda nada: si algo falla, sigue el Excel de antes.
async function cambiar() {
  const direccion = await elegirLibro();
  if (!direccion) return false;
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
  if (faltan.length) {
    await decir("No lo he cambiado", `En el Excel nuevo ${faltan.length === 1 ? "falta o es distinto 1 apunte" : `faltan o son distintos ${faltan.length} apuntes`} del de ahora:\n${lista(faltan)}\n\nSigues en pausa y con el Excel de siempre.`);
    return false;
  }
  const avisos = [];
  const sobran = comparar(despues, antes);
  if (sobran.length) avisos.push(`El nuevo tiene ${sobran.length === 1 ? "1 apunte" : `${sobran.length} apuntes`} que no ${sobran.length === 1 ? "está" : "están"} en el de ahora:\n${lista(sobran)}`);
  if (tocado && tocado - graph.pausa() > MINUTOS_MARGEN * 60000) {
    avisos.push("El Excel de ahora se ha cambiado después de pausar. Si alguien ha escrito en él fuera de los gastos, puede que no esté en el nuevo.");
  }
  const cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
  const bien = `Comprobado, no falta nada: ${cuantos(antes.gastos.length, "gasto", "gastos")}` +
    `${antes.inversiones.length ? ` y ${cuantos(antes.inversiones.length, "movimiento", "movimientos")} de tus inversiones` : ""}.`;
  if ((await preguntar(avisos.length ? "Míralo antes de cambiar" : "El Excel nuevo está completo", [bien, ...avisos].join("\n\n"), ["Cambiar a este"])) === -1) return false;
  graph.fijarLibro(direccion);
  perfilMod.guardarConfig(config);
  io.guardarResumen({}, "copia"); // la copia semanal empieza de cero con el nuevo
  return true;
}

async function main() {
  if (!perfilMod.configurado() || !graph.haySesion()) {
    return ui.avisarError("Este iPhone no está conectado al Excel. Ejecuta primero el script Gastos-Alta.");
  }
  const desde = graph.pausa();
  if (!desde) return pausar();
  const n = await envio.cuantosEsperan();
  const i = await preguntar("Gastos en pausa", `Desde: ${lib.horaDatos(desde.toISOString(), new Date())}. ` +
    (n === 0 ? "No hay pagos esperando." : n === 1 ? "Hay 1 pago esperando." : `Hay ${n} pagos esperando.`), ["Reanudar", "Cambiar de Excel…"], "Seguir en pausa");
  if (i === -1) return;
  if (i === 0) return reanudar();
  let cambiado = false;
  graph.saltarPausa(true);
  try {
    cambiado = await cambiar();
  } catch (e) {
    await decir("No lo he cambiado", `${e.message}\n\nSigues en pausa y con el Excel de siempre.`);
  } finally {
    graph.saltarPausa(false);
    graph.mirarLibro(null);
  }
  if (!cambiado) return;
  if ((await preguntar("Cambiado", "Este iPhone ya usa el Excel nuevo. ¿Reanudo?", ["Reanudar"], "Seguir en pausa")) === 0) await reanudar();
}

await main();
ui.volver();
Script.complete();

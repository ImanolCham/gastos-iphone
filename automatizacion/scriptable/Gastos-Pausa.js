// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: pause-circle;
// Deja de tocar el Excel, para poder cambiarlo por otro. Mientras tanto los pagos se guardan en el iPhone.
const lib = importModule("gastos-lib");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const cambio = importModule("gastos-cambio");
const perfilMod = importModule("gastos-perfil");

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
  const libros = await cambio.libros();
  const i = await preguntar("¿A qué Excel cambias?", "Los últimos que se han tocado salen primero.",
    libros.map((l) => (l.carpeta ? `${l.nombre} (${l.carpeta})` : l.nombre)));
  return i === -1 ? null : libros[i].direccion;
}

// Devuelve si se ha cambiado. Hasta el final no se guarda nada: si algo falla, sigue el Excel de antes.
async function cambiar() {
  graph.saltarPausa(true); // también para buscar los otros Excel
  const direccion = await elegirLibro();
  if (!direccion) return false;
  const r = await cambio.comprobar(direccion);
  if (r.falta) {
    await decir("No lo he cambiado", `${r.falta}\n\nSigues en pausa y con el Excel de siempre.`);
    return false;
  }
  if ((await preguntar(r.avisos.length ? "Míralo antes de cambiar" : "El Excel nuevo está completo", [r.bien, ...r.avisos].join("\n\n"), ["Cambiar a este"])) === -1) return false;
  await cambio.cambiar(r);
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
  try {
    cambiado = await cambiar();
  } catch (e) {
    await decir("No lo he cambiado", `${e.message}\n\nSigues en pausa y con el Excel de siempre.`);
  } finally {
    graph.saltarPausa(false);
  }
  if (!cambiado) return;
  if ((await preguntar("Cambiado", "Este iPhone ya usa el Excel nuevo. ¿Reanudo?", ["Reanudar"], "Seguir en pausa")) === 0) await reanudar();
}

await main();
ui.volver();
Script.complete();

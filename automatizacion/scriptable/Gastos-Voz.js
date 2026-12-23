// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: microphone;
// Apunta un gasto dicho a Siri: «12 euros en cena». Lo llama un atajo con el texto dictado y devuelve lo que Siri contesta.
// No pregunta nada; lo que no sepa clasificar queda en «Sin categoría».
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

async function apuntar(texto) {
  if (!perfilMod.configurado()) return "Falta el alta. Ejecuta Gastos-Alta en Scriptable.";
  const g = lib.gastoHablado(texto);
  if (!g) return "No he entendido el importe. No he apuntado nada.";
  const { otro } = perfilMod.perfil();
  const reglas = await io.leerReglas();
  const categoria = (g.moneda === "EUR" && lib.categoriaHablada(reglas, g.comercio)) || lib.SIN_CATEGORIA;
  // Reparto: lo que se diga; si no, el de la última vez en ese sitio; si no, el normal de la categoría.
  const recordado = lib.repartoRecordado(await io.leerRepartos(), g.comercio, otro, categoria);
  const reparto = lib.esCasa(categoria) && otro ? lib.repartoPorDefecto(categoria)
    : g.medias && otro ? lib.repartoDesdeOpcion("medias", { otro })
    : g.medias ? lib.repartoDesdeOpcion("varios", { personas: 2, otraIncluida: false })
      : recordado ? Object.assign({}, recordado, { mi_parte_fija: null }) : lib.repartoPorDefecto(categoria, !otro);
  const ahora = new Date();
  const pago = Object.assign(lib.construirPago({ id: lib.generarId(ahora, Math.random()), fecha: ahora, comercio: g.comercio,
    importe: g.importe, moneda: g.moneda, categoria, ...lib.repartoPorDefecto(categoria, !otro), origen: "Voz" }), reparto, { categoria });
  io.guardarPago(pago, false);
  if (categoria === lib.SIN_CATEGORIA) await ui.programarRecordatorio(true).catch(() => {});
  const r = await envio.enviar();
  const como = categoria === lib.SIN_CATEGORIA ? "Te falta ponerle categoría" : `${categoria}, ${pago.reparto.toLowerCase()}`;
  return `Apuntado: ${lib.formatoImporte(pago.importe, pago.moneda)}, ${pago.comercio}. ${como}.${r.error ? " Lo enviaré al Excel más tarde." : ""}`;
}

async function main() {
  const entrada = lib.leerEntrada(args);
  let texto = typeof entrada === "string" ? entrada : "";
  if (!texto && config.runsInApp) { // para probarlo sin Siri
    const a = new Alert();
    a.title = "Escribe lo que le dirías a Siri";
    a.addTextField("12 euros en cena", "");
    a.addAction("Apuntar");
    a.addCancelAction("Cancelar");
    if ((await a.presentAlert()) === -1) return;
    texto = a.textFieldValue(0);
  }
  const respuesta = await apuntar(texto);
  Script.setShortcutOutput(respuesta);
  if (config.runsInApp && !entrada) {
    const a = new Alert();
    a.message = respuesta;
    a.addAction("Vale");
    await a.presentAlert();
  }
}

await main();
Script.complete();

// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: archive;
// Dice cuándo se hizo la última copia del Excel y hace una en el momento. La semanal la hace el widget del mes.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

const ESPERAS = 8;
const esperar = (ms) => new Promise((seguir) => Timer.schedule(ms, false, seguir));

async function main() {
  if (!perfilMod.configurado() || !graph.haySesion()) {
    return ui.avisarError("Este iPhone no está conectado al Excel. Ejecuta primero el script Gastos-Alta.");
  }
  const a = new Alert();
  a.title = "Copia del Excel";
  if (perfilMod.config().soy === 2) {
    a.message = `Las copias se hacen desde el iPhone de ${perfilMod.config().persona1}, que es quien tiene el Excel.`;
    a.addAction("Vale");
    return a.presentAlert();
  }
  const { hecha, fallo } = (await io.leerResumen("copia")) || {};
  a.message = `${hecha ? `Última copia: ${lib.fechaLocalIso(new Date(hecha))}.` : "Aún no hay ninguna copia comprobada."} ` +
    `${fallo ? `El último intento falló: ${fallo.texto.replace(/\.$/, "")}. ` : ""}Se hace una cada semana en la carpeta «${graph.CARPETA_COPIAS}» de tu OneDrive y se guardan las 8 últimas.`;
  a.addAction("Hacer una ahora");
  a.addCancelAction("Cerrar");
  if ((await a.presentAlert()) === -1) return;
  const fin = new Alert();
  fin.addAction("Vale");
  try {
    let estado = await envio.copiaSemanal(new Date(), true);
    for (let i = 0; i < ESPERAS && estado.nombre; i++) {
      await esperar(2000);
      estado = await envio.copiaSemanal(new Date());
    }
    fin.title = estado.nombre ? "Copia pedida" : "Copia hecha";
    fin.message = estado.nombre ? "OneDrive aún la está haciendo. El widget comprobará luego que está."
      : `Está en «${graph.CARPETA_COPIAS}», junto a tu Excel.`;
  } catch (e) {
    fin.title = "No he podido hacer la copia";
    fin.message = e.message;
  }
  await fin.presentAlert();
}

await main();
Script.complete();

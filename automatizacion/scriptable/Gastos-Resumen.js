// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: calendar-check;
// Cómo fue el último mes cerrado: ahorro, límites superados y previsión. Lo abre el aviso del día 1.
const lib = importModule("gastos-lib");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");

async function main() {
  if (!perfilMod.configurado()) return ui.avisarError("Este iPhone aún no está dado de alta. Ejecuta primero el script Gastos-Alta.");
  let cierre;
  try {
    cierre = await envio.cierreDeMes(new Date());
  } catch (e) {
    return ui.avisarError(lib.motivoParada(e).texto.replace(" · Se reintenta solo", ". Prueba dentro de un rato."));
  }
  const a = new Alert();
  a.title = lib.nombreMes(cierre.mes);
  a.message = cierre.texto || "El Excel no tiene datos de ese mes.";
  a.addAction("Cerrar");
  await a.presentAlert();
}

await main();
Script.complete();

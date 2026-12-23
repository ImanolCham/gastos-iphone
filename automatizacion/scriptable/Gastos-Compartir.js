// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: share-alt;
// Crea un enlace para que otra persona edite este Excel y abre el menú de compartir. Lo ejecuta quien tiene el Excel.
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");

async function confirmar() {
  const a = new Alert();
  a.title = "Compartir tu Excel";
  a.message = "Se creará un enlace para editar. Quien lo tenga podrá ver y cambiar todo el archivo, así que mándaselo solo " +
    "a esa persona. Para dejar de compartirlo, quita el enlace en OneDrive.";
  a.addAction("Crear enlace");
  a.addCancelAction("Cancelar");
  return (await a.presentAlert()) === 0;
}

async function main() {
  if (!perfilMod.configurado() || !graph.haySesion()) {
    return ui.avisarError("Este iPhone no está conectado al Excel. Ejecuta primero el script Gastos-Alta.");
  }
  if (!(await confirmar())) return;
  let enlace;
  try {
    enlace = await graph.crearEnlace();
  } catch (e) {
    const permiso = e.estado === 401 || e.estado === 403;
    return ui.avisarError(permiso ? "OneDrive no deja compartirlo desde aquí. Tiene que hacerlo quien tiene el Excel en su OneDrive, " +
      "o puedes usar el botón Compartir de la app OneDrive." : e.message);
  }
  Pasteboard.copy(enlace); // por si se cierra el menú sin enviarlo
  await ShareSheet.present([enlace]);
}

await main();
Script.complete();

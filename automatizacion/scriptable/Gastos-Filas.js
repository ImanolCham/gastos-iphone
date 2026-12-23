// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: list-ul;
// Diagnóstico: copia los nombres de la columna A de las pestañas que lee el widget, con la cifra del mes,
// para ajustar qué filas lee el widget. No cambia nada del Excel.
const lib = importModule("gastos-lib");
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");

async function informe(nombre, mes) {
  const valores = await graph.leerHoja(nombre, "A1:N150");
  const col = lib.columnaMes(valores[0], mes);
  const lineas = [`== ${nombre} (columna del mes: ${col})`];
  if (col < 0) lineas.push(`Fila 1: ${valores[0].join(" | ")}`);
  valores.forEach((fila, i) => {
    const etiqueta = String(fila[0] ?? "").trim();
    if (!etiqueta) return;
    const v = col >= 0 ? fila[col] : "";
    lineas.push(`${i + 1}: ${etiqueta} = ${v === "" || v === null || v === undefined ? "—" : v}`);
  });
  return lineas.join("\n");
}

async function main() {
  const aviso = new Alert();
  aviso.addAction("Vale");
  if (!graph.haySesion()) {
    aviso.title = "Sin conexión con el Excel";
    aviso.message = "Conéctalo primero desde «Añadir gasto».";
    await aviso.presentAlert();
    return;
  }
  const ahora = new Date();
  const partes = [];
  const config = perfilMod.config();
  for (const modo of config.persona2 ? ["persona1", "persona2", "juntos"] : ["persona1"]) {
    const nombre = lib.hojaDe(config, modo, ahora.getFullYear());
    try {
      partes.push(await informe(nombre, ahora.getMonth() + 1));
    } catch (e) {
      partes.push(`== ${nombre}: no se ha podido leer (${e.message})`);
    }
  }
  Pasteboard.copy(partes.join("\n\n"));
  aviso.title = "Copiado";
  aviso.message = "Son las filas que ve el widget. Pégalo donde te lo hayan pedido.";
  await aviso.presentAlert();
}

await main();
Script.complete();

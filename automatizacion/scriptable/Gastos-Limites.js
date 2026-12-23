// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: tachometer-alt;
// Propone límites mensuales según lo gastado en los últimos meses y escribe en el Excel solo los que se acepten.
const lib = importModule("gastos-lib");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

const MESES = 3;
const euros = (n) => lib.formatoImporte(Math.round(n), "EUR");

async function decir(titulo, mensaje) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  a.addAction("Vale");
  await a.presentAlert();
}

async function elegir(propuestas) {
  const marcadas = new Set();
  let aceptado = false;
  const tabla = new UITable();
  tabla.showSeparators = true;
  const dibujar = () => {
    tabla.removeAllRows();
    const n = marcadas.size;
    const primera = new UITableRow();
    primera.dismissOnSelect = n > 0;
    primera.onSelect = () => { aceptado = n > 0; };
    primera.addText(n ? `Cambiar ${n} ${n === 1 ? "límite" : "límites"}` : "Toca los límites que quieras cambiar").titleColor = n ? Color.blue() : Color.gray();
    tabla.addRow(primera);
    for (const p of propuestas) {
      const r = new UITableRow();
      r.height = 60;
      r.dismissOnSelect = false;
      r.onSelect = () => {
        if (!marcadas.delete(p.clave)) marcadas.add(p.clave);
        dibujar();
      };
      r.addText(`${marcadas.has(p.clave) ? "☑" : "☐"}  ${p.etiqueta}: ${euros(p.limite)} → ${euros(p.propuesta)}`,
        `Gastaste ${p.gastos.map(euros).join(", ")}`).subtitleColor = Color.gray();
      tabla.addRow(r);
    }
    tabla.reload();
  };
  dibujar();
  await tabla.present();
  return aceptado ? propuestas.filter((p) => marcadas.has(p.clave)) : [];
}

// La cantidad final, que se puede cambiar; null si se cancela.
async function confirmar(p, formula) {
  const enlazado = lib.esCifraFija(formula) ? "" : " En tu Excel sale de una fórmula: al cambiarlo dejará de seguirla.";
  for (;;) {
    const texto = await ui.pedirNumero(`Límite de ${p.etiqueta}`, `Ahora: ${euros(p.limite)}.${enlazado}`, String(p.propuesta));
    if (texto === null) return null;
    try {
      const n = lib.parseNumero(texto);
      if (n > 0) return n;
      await ui.avisarError("Tiene que ser más de 0.");
    } catch (e) {
      await ui.avisarError(e.message);
    }
  }
}

async function main() {
  if (!perfilMod.configurado() || !graph.haySesion()) {
    return ui.avisarError("Este iPhone no está conectado al Excel. Ejecuta primero el script Gastos-Alta.");
  }
  const cambiados = [];
  try {
    const { resumenes, limites } = await envio.mesesAnteriores(new Date(), MESES);
    if (!resumenes.some((r) => r.gastos > 0)) return decir("Aún no hay datos", "Hace falta al menos un mes terminado con gastos en el Excel.");
    const propuestas = lib.proponerLimites(resumenes, limites);
    if (!propuestas.length) return decir("Tus límites están bien", "Ya se parecen a lo que gastas.");
    const prefijo = perfilMod.perfil().modo === "persona2" ? perfilMod.config().prefijoLimite2 : "";
    for (const p of await elegir(propuestas)) {
      const nombre = lib.nombreLimite(p.clave, prefijo);
      const n = await confirmar(p, await graph.leerFormulaNombre(nombre));
      if (n === null) continue;
      await graph.escribirNombre(nombre, n);
      cambiados.push(`${p.etiqueta}: ${euros(p.limite)} → ${euros(n)}`);
    }
  } catch (e) {
    return decir("No he podido terminar", `${e.message}${cambiados.length ? `\n\nSí se cambiaron:\n${cambiados.join("\n")}` : "\n\nNo se ha cambiado nada."}`);
  }
  if (cambiados.length) await decir("Límites cambiados", `${cambiados.join("\n")}\n\nToca ↻ en el widget para verlos.`);
}

await main();
Script.complete();

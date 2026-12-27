// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: sliders-h;
// Elige qué filas del Excel salen en el widget del mes. Se guarda en este iPhone; el Excel no se toca.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");

const quien = (b) => b.clave || b.fila;

// Salen numeradas en el orden en que se tocan. Devuelve la elección, [] para las de siempre o null si se cierra.
async function elegir(opciones, elegidas) {
  let lista = elegidas.slice();
  let resultado = null;
  const tabla = new UITable();
  tabla.showSeparators = true;
  const fila = (texto, alTocar, cerrar) => {
    const r = new UITableRow();
    r.dismissOnSelect = cerrar;
    r.onSelect = alTocar;
    const c = r.addText(texto);
    tabla.addRow(r);
    return c;
  };
  const dibujar = () => {
    tabla.removeAllRows();
    const n = lista.length;
    fila(n ? `Guardar (${n} de ${lib.MAXIMO_BARRAS})` : "Toca las filas en el orden en que quieras verlas",
      () => { if (n) resultado = lista; }, n > 0).titleColor = n ? Color.blue() : Color.gray();
    if (n) fila("Quitar todas las marcas", () => { lista = []; dibujar(); }, false).titleColor = Color.gray();
    fila("Volver a las de siempre", () => { resultado = []; }, true).titleColor = Color.gray();
    for (const o of opciones) {
      const i = lista.findIndex((b) => quien(b) === quien(o));
      fila(`${i >= 0 ? `${i + 1}.` : "○"}  ${o.etiqueta}`, () => {
        if (i >= 0) lista.splice(i, 1);
        else if (n < lib.MAXIMO_BARRAS) lista.push(o);
        dibujar();
      }, false);
    }
    tabla.reload();
  };
  dibujar();
  await tabla.present();
  return resultado;
}

// El Excel solo tiene límite para las barras de siempre: el de las demás se pregunta al elegirlas.
async function pedirLimite(b) {
  for (;;) {
    const texto = await ui.pedirNumero(b.etiqueta, "¿Cuánto quieres gastar como mucho al mes? Déjalo vacío para ver solo la cifra, sin barra.", "");
    if (texto === null || !texto.trim()) return null;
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
  let opciones;
  try {
    const hoja = lib.hojaDe(perfilMod.config(), perfilMod.perfil().modo, new Date().getFullYear());
    opciones = lib.opcionesBarras(await graph.leerHoja(hoja, "A1:N150"));
  } catch (e) {
    return ui.avisarError(lib.motivoParada(e).texto.replace(" · Se reintenta solo", ". Prueba dentro de un rato."));
  }
  const antes = lib.barrasActuales(((await io.leerResumen("barras")) || {}).barras);
  const siguen = antes.filter((b) => opciones.some((o) => quien(o) === quien(b)));
  const elegidas = await elegir(opciones, siguen.length ? siguen : opciones.slice(0, lib.BARRAS.length));
  if (!elegidas) return;
  const barras = [];
  for (const b of elegidas) {
    const suya = antes.find((x) => quien(x) === quien(b)); // también si se ha quitado y vuelto a poner: conserva su límite
    barras.push(suya || (b.fila ? Object.assign({}, b, { limite: await pedirLimite(b) }) : b));
  }
  io.guardarResumen({ version: 1, barras }, "barras");
  const a = new Alert();
  a.title = "Guardado";
  a.message = "Toca ↻ en el widget para verlo. En el mediano salen las dos primeras.";
  a.addAction("Vale");
  await a.presentAlert();
}

await main();
Script.complete();

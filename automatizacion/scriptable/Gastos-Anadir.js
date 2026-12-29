// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: plus-circle;
// Botón «Añadir gasto»: Bizum, transferencias, compras online, devoluciones e ingresos extra.
// Desde una barra del widget viene con sus categorías (?categorias=…) y se apunta en una sola pantalla.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

async function conectar() {
  const a = new Alert();
  a.title = "Aún no está conectado a tu Excel. ¿Conectar ahora?";
  const fallo = graph.ultimoFallo();
  if (fallo) a.message = `Lo último que dijo Microsoft: ${fallo}`;
  a.addAction("Conectar");
  a.addCancelAction("Luego");
  if ((await a.presentAlert()) !== 0) return;
  try {
    await graph.iniciarSesion();
  } catch (e) {
    await ui.avisarError(e.message);
  }
}

const OTRO = "Aceptar y apuntar otro";
const MESES = "Repartir en varios meses…";
const OTRA_CATEGORIA = "Otra categoría o reparto…";

// Importe y concepto en una sola pantalla: { importe, moneda, comercio, boton }, o null si se cancela.
// escrito guarda lo tecleado, por si hay que corregirlo o se vuelve atrás. anterior: el que se acaba de apuntar, si lo hay.
// directas: lo que se apunta de un toque si se viene de una barra del widget (lib.opcionesBarra). Va primero lo que más usas y al
// final lo que vuelve a preguntar, por si «Intro» en el teclado pulsa uno de los dos.
async function pedirGasto(escrito, anterior, directas) {
  const botones = directas.length ? directas.map((o) => o.etiqueta).concat(OTRA_CATEGORIA) : ["Aceptar", OTRO, MESES];
  for (;;) {
    const a = new Alert();
    a.title = "Añadir gasto";
    a.message = directas.length ? "Devoluciones, otra moneda o varios meses: toca las cifras de arriba del widget."
      : `${anterior ? `✓ ${ui.tituloGasto(anterior)}. Ahora, el siguiente.\n` : ""}Negativo si es una devolución. Añade USD, JPY… si no son euros.`;
    const importe = a.addTextField("Importe", escrito.importe);
    if (directas.length) importe.setDecimalPadKeyboard(); // teclas más grandes, pero sin signo menos ni letras
    else importe.setNumbersAndPunctuationKeyboard();
    a.addTextField("Qué es (opcional)", escrito.concepto);
    for (const b of botones) a.addAction(b);
    a.addCancelAction(anterior ? "Terminar" : "Cancelar");
    const i = await a.presentAlert();
    if (i === -1) return null;
    escrito.importe = a.textFieldValue(0);
    escrito.concepto = a.textFieldValue(1);
    try {
      const gasto = lib.parseImporte(escrito.importe);
      if (botones[i] === MESES && gasto.moneda !== "EUR") throw new Error("Solo se reparten en varios meses los gastos en euros.");
      return { ...gasto, comercio: escrito.concepto.trim(), boton: botones[i] };
    } catch (e) {
      await ui.avisarError(e.message);
    }
  }
}

// Pregunta un gasto y lo guarda en el iPhone. Devuelve { partes, otro }, o null si se cancela.
async function apuntar(directas, anterior) {
  const escrito = { importe: "", concepto: "" };
  for (;;) {
    const { boton, ...gasto } = (await pedirGasto(escrito, anterior, directas)) || {};
    if (!boton) return null;
    const ahora = new Date();
    const meses = boton === MESES ? await ui.pedirMeses(ui.tituloGasto(gasto), ahora) : 1;
    const base = lib.construirPago({
      id: lib.generarId(ahora, Math.random()), fecha: ahora, ...gasto, categoria: lib.SIN_CATEGORIA,
      ...lib.repartoPorDefecto(lib.SIN_CATEGORIA), origen: "Manual",
    });
    const directa = directas.find((o) => o.etiqueta === boton);
    const pago = directa ? await ui.completar(base, directa)
      : meses && await ui.preguntar(base, await io.leerReglas(), { manual: true, salir: "Atrás" });
    if (!pago) continue; // «Atrás»: a la primera pantalla, con lo que ya estaba escrito
    if (!pago.comercio) pago.comercio = pago.categoria;
    const partes = meses > 1 ? lib.repartirEnMeses(pago, meses) : [pago];
    for (const p of partes) io.guardarPago(p, false);
    return { partes, otro: boton === OTRO };
  }
}

async function main() {
  if (!perfilMod.configurado()) {
    return ui.avisarError("Este iPhone aún no está dado de alta. Ejecuta primero el script Gastos-Alta.");
  }
  if (!graph.haySesion()) await conectar();
  envio.adelantar(new Date());
  const { categorias } = args.queryParameters || {};
  const { rapidas = [] } = (categorias && (await io.leerResumen("rapidas"))) || {};
  const directas = categorias ? lib.opcionesBarra(categorias.split(","), rapidas, perfilMod.perfil().otro) : [];
  const apuntados = [];
  for (let r = await apuntar(directas); r; r = r.otro ? await apuntar(directas, r.partes[0]) : null) apuntados.push(r.partes);
  if (!apuntados.length) return;
  const enviado = await ui.avisarYEnviar((estado) => ui.avisarVarios(apuntados, estado));
  if (enviado) await envio.copiaSemanal(new Date()).catch(() => {}); // aquí hay más tiempo que en el widget
}

await main();
ui.volver();
Script.complete();

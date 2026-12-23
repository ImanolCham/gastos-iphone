// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: tags;
// Revisar pagos: clasifica o elimina los que quedaron sin categoría, y cambia los ya apuntados este mes y el pasado.
// Lo abren las notificaciones (con ?id=… va a ese pago); también se puede ejecutar desde Scriptable.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

async function leerTablaSiSePuede() {
  if (!graph.haySesion()) return null;
  try {
    return await envio.arreglarIds(await graph.leerTabla());
  } catch (e) {
    return null;
  }
}

const VARIOS = "varios";
const APUNTADOS = "apuntados";
const MAXIMO_MENU = 12;

// Los sin categoría, y debajo «Eliminar varios» (con dos o más) y los ya apuntados.
async function elegir(pendientes, hayApuntados) {
  const opciones = pendientes.slice(0, MAXIMO_MENU);
  const a = new Alert();
  a.title = "Revisar pagos";
  a.message = pendientes.length === 1 ? "Hay 1 pago sin categoría." : `Hay ${pendientes.length} pagos sin categoría.`;
  for (const p of opciones) a.addAction(lib.etiquetaRevision(p));
  if (pendientes.length > 1) {
    a.addDestructiveAction("Eliminar varios…");
    opciones.push(VARIOS);
  }
  if (hayApuntados) {
    a.addAction("Cambiar uno ya apuntado…");
    opciones.push(APUNTADOS);
  }
  a.addCancelAction("Cerrar");
  const i = await a.presentAlert();
  return i === -1 ? null : opciones[i];
}

// Lista de los ya apuntados, separados por mes. Devuelve el que se toca, o null si se cierra.
async function elegirApuntado(pagos, conExcel) {
  let elegido = null;
  const tabla = new UITable();
  tabla.showSeparators = true;
  const cabecera = (texto) => {
    const r = new UITableRow();
    r.isHeader = true;
    r.addText(texto);
    tabla.addRow(r);
  };
  cabecera(conExcel ? "Toca el gasto que quieras cambiar" : "Sin conexión con el Excel: solo los guardados en el iPhone");
  let mes = null;
  for (const p of pagos) {
    const suyo = lib.mesDe(new Date(p.fecha));
    if (suyo !== mes) cabecera(lib.nombreMes(suyo));
    mes = suyo;
    const r = new UITableRow();
    r.height = 56;
    r.dismissOnSelect = true;
    r.onSelect = () => { elegido = p; };
    r.addText(lib.etiquetaRevision(p, false), p.categoria).subtitleColor = Color.gray();
    tabla.addRow(r);
  }
  await tabla.present();
  return elegido;
}

// Lista con marcas: se tocan los pagos y luego la fila de arriba. Cerrar sin tocarla no elimina nada.
async function marcarVarios(pagos) {
  const marcados = new Set();
  let aceptado = false;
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
    const n = marcados.size;
    fila(n ? `Eliminar ${n} ${n === 1 ? "pago" : "pagos"}` : "Toca los pagos que quieras eliminar", () => { aceptado = n > 0; }, n > 0)
      .titleColor = n ? Color.red() : Color.gray();
    const todos = n === pagos.length;
    fila(todos ? "Quitar todas las marcas" : "Marcar todos", () => {
      if (todos) marcados.clear();
      else for (const p of pagos) marcados.add(p.id);
      dibujar();
    }, false).titleColor = Color.blue();
    for (const p of pagos) {
      fila(`${marcados.has(p.id) ? "☑" : "☐"}  ${lib.etiquetaRevision(p, false)}`, () => {
        if (!marcados.delete(p.id)) marcados.add(p.id);
        dibujar();
      }, false);
    }
    tabla.reload();
  };
  dibujar();
  await tabla.present();
  return aceptado ? pagos.filter((p) => marcados.has(p.id)) : [];
}

// El pago sin las marcas del registro automático.
function limpiar(p) {
  const base = Object.assign({}, p);
  for (const campo of ["provisional", "automatico", "correccion"]) delete base[campo];
  return base;
}

// Con «correccion», el envío sobrescribe su fila del Excel aunque ya estuviera enviado.
function guardar(pago, ahora) {
  pago.correccion = ahora.toISOString();
  io.guardarPago(pago, false);
}

async function eliminarVarios(pagos, tabla, ahora) {
  const elegidos = await marcarVarios(pagos);
  if (!elegidos.length) return;
  for (const p of elegidos) guardar(lib.eliminar(limpiar(p)), ahora);
  await ui.programarRecordatorio(lib.pendientesDeClasificar(await io.leerPendientes(null), tabla).length > 0);
  await ui.avisarYEnviar(async (estado) => {
    const n = new Notification();
    n.identifier = `gasto-${elegidos[0].id}`;
    n.title = elegidos.length === 1 ? "Gasto eliminado" : `${elegidos.length} gastos eliminados`;
    n.body = elegidos.map((p) => p.comercio).join(", ") + (estado ? " · se quitarán del Excel más tarde" : "");
    await n.schedule().catch(() => {});
  });
}

async function confirmarEliminar(p) {
  const a = new Alert();
  a.title = `¿Eliminar ${p.comercio}?`;
  a.message = "Se borrará de tu Excel y dejará de contar.";
  a.addDestructiveAction("Eliminar");
  a.addCancelAction("Cancelar");
  return (await a.presentAlert()) === 0;
}

// Qué hacer con el pago elegido: "clasificar", "importe", "meses", "eliminar" o null.
async function elegirAccion(p) {
  const pendiente = lib.faltaCategoria(p);
  const acciones = pendiente ? [["clasificar", "Clasificar"]]
    : [["clasificar", "Cambiar categoría o reparto"], ["importe", "Cambiar importe"],
      ...(lib.sePuedeRepartir(p) ? [["meses", "Repartir en varios meses…"]] : [])];
  const a = new Alert();
  a.title = `${p.comercio} · ${lib.formatoImporte(p.importe, p.moneda)}`;
  a.message = pendiente ? "¿Qué hago con este pago?" : `Ahora: ${p.categoria}${p.reparto ? ` · ${p.reparto}` : ""}`;
  for (const [, texto] of acciones) a.addAction(texto);
  a.addDestructiveAction(pendiente ? ui.ELIMINAR : "Eliminar del Excel");
  a.addCancelAction("Cancelar");
  const i = await a.presentAlert();
  if (i === -1) return null;
  if (i < acciones.length) return acciones[i][0];
  return pendiente || (await confirmarEliminar(p)) ? "eliminar" : null;
}

async function cambiarImporte(p) {
  const fija = p.mi_parte_fija !== null && p.mi_parte_fija !== undefined
    ? ` Tu parte seguirá siendo ${lib.formatoImporte(lib.redondear(p.mi_parte_fija), p.moneda)}.` : "";
  for (;;) {
    const texto = await ui.pedirNumero(p.comercio, `¿Cuál es el importe total${p.moneda === "EUR" ? "" : `, en ${p.moneda}`}? ` +
      `Ahora: ${lib.formatoImporte(p.importe, p.moneda)}.${fija}`, "", "puntuacion");
    if (texto === null) return null;
    try {
      return Object.assign({}, p, { importe: lib.redondear(lib.parseNumero(texto)) });
    } catch (e) {
      await ui.avisarError(e.message);
    }
  }
}

// El pago ya cambiado, o null si se cancela.
async function cambiar(p, accion, reglas) {
  const base = limpiar(p);
  if (accion === "eliminar") return lib.eliminar(base);
  if (accion === "importe") return cambiarImporte(base);
  delete base.etiqueta_viaje; // se vuelve a preguntar si sigue siendo un viaje
  return ui.preguntar(base, reglas, { manual: p.origen === "Manual" });
}

// La primera parte se queda en la fila que ya tenía; las demás son filas nuevas.
async function repartirEnMeses(p, ahora) {
  const meses = await ui.pedirMeses(`${p.comercio} · ${lib.formatoImporte(p.importe, p.moneda)}`, new Date(p.fecha));
  if (!meses) return;
  const partes = lib.repartirEnMeses(limpiar(p), meses);
  guardar(partes[0], ahora);
  for (const parte of partes.slice(1)) io.guardarPago(parte, false);
  await ui.avisarYEnviar((estado) => ui.avisarVarios([partes], estado));
}

async function leerEnviados() {
  try {
    return await io.leerEnviados();
  } catch (e) {
    return {};
  }
}

async function main() {
  const ahora = new Date();
  const perfil = perfilMod.perfil();
  // Antes que el Excel: si se está enviando uno en este momento, así sale de un sitio o del otro, pero no falta.
  const enviados = await leerEnviados();
  const tabla = await leerTablaSiSePuede();
  const { pendientes, apuntados } = lib.listaRevision(await io.leerPendientes(null), tabla, enviados, ahora,
    perfil.yo, perfil.principal);
  const { id, acciones } = args.queryParameters || {};
  let elegido = id ? pendientes.concat(apuntados).find((p) => p.id === id) : null;
  // El aviso de un pago clasificado solo («toca si no es…») va directo a elegir la categoría.
  const directo = !!elegido && !acciones && !lib.faltaCategoria(elegido);
  if (!elegido) {
    if (!pendientes.length) await ui.programarRecordatorio(false);
    if (!pendientes.length && !apuntados.length) {
      const a = new Alert();
      a.title = "Nada que revisar";
      a.message = "No hay pagos sin categoría ni gastos de este mes o del pasado.";
      a.addAction("Vale");
      await a.presentAlert();
      return;
    }
    elegido = pendientes.length ? await elegir(pendientes, apuntados.length > 0) : APUNTADOS;
    if (elegido === VARIOS) return eliminarVarios(pendientes, tabla, ahora);
    if (elegido === APUNTADOS) elegido = await elegirApuntado(apuntados, tabla !== null);
    if (!elegido) return;
  }
  const reglas = await io.leerReglas();
  const accion = directo ? "clasificar" : await elegirAccion(elegido);
  if (!accion) return;
  if (accion === "meses") return repartirEnMeses(elegido, ahora);
  const pago = await cambiar(elegido, accion, reglas);
  if (!pago) return;
  guardar(pago, ahora);
  if (accion === "clasificar" && pago.origen === "Apple Pay") {
    io.guardarReglas(lib.recordarCategoria(reglas, pago.comercio, pago.categoria));
  }
  await ui.programarRecordatorio(lib.pendientesDeClasificar(await io.leerPendientes(null), tabla).length > 0);
  await ui.avisarYEnviar((estado) => ui.avisar(pago, estado && pago.eliminado ? "se quitará del Excel más tarde" : estado));
}

await main();
Script.complete();

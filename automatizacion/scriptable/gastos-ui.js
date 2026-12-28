// gastos-ui.js — preguntas (categoría y reparto), aviso final y recordatorio de pagos sin categoría.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

async function avisarError(texto) {
  const a = new Alert();
  a.title = "No lo he entendido";
  a.message = texto;
  a.addAction("Vale");
  await a.presentAlert();
}

async function pedirNumero(titulo, mensaje, sugerencia, teclado = "decimal") {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  const campo = a.addTextField("", sugerencia || "");
  if (teclado === "entero") campo.setNumberPadKeyboard();
  else if (teclado === "puntuacion") campo.setNumbersAndPunctuationKeyboard();
  else campo.setDecimalPadKeyboard();
  a.addAction("Aceptar");
  a.addCancelAction("Cancelar");
  return (await a.presentAlert()) === -1 ? null : a.textFieldValue(0);
}

// ¿Le falta al Excel la pestaña de ese año? Sin conexión no se sabe, y se da por buena.
async function faltaPestana(anio) {
  if (anio === new Date().getFullYear() || !graph.haySesion()) return false;
  try {
    return !(await graph.leerNombresHojas()).includes(lib.hojaDe(perfilMod.config(), perfilMod.perfil().modo, anio));
  } catch (e) {
    return false;
  }
}

// En cuántos meses repartir un gasto de esa fecha, o null si se cancela.
async function pedirMeses(titulo, fecha) {
  for (;;) {
    const texto = await pedirNumero(titulo, "¿En cuántos meses lo reparto, contando el del gasto?", "", "entero");
    if (texto === null) return null;
    const meses = Number(texto);
    const anio = new Date(fecha.getFullYear(), fecha.getMonth() + meses - 1, 1).getFullYear();
    if (!Number.isInteger(meses) || meses < 2 || meses > lib.MAXIMO_MESES) {
      await avisarError(`Tiene que ser un número del 2 al ${lib.MAXIMO_MESES}.`);
    } else if (await faltaPestana(anio)) {
      await avisarError(`Tu Excel aún no tiene la pestaña de ${anio}. Elige menos meses.`);
    } else {
      return meses;
    }
  }
}

const ELIMINAR = "Eliminar: no lo apuntes";

// Una de las opciones (lib.opcionesMenu), ELIMINAR o null.
async function elegirCategoria(titulo, opciones, conEliminar, salir) {
  const a = new Alert();
  a.title = titulo;
  a.message = "¿Categoría?";
  for (const o of opciones) a.addAction(o.etiqueta);
  if (conEliminar) a.addDestructiveAction(ELIMINAR);
  a.addCancelAction(salir);
  const i = await a.presentAlert();
  if (i === -1) return null;
  return i === opciones.length ? ELIMINAR : opciones[i];
}

async function elegirReparto(titulo, salir) {
  const { otro } = perfilMod.perfil();
  const opciones = [["todo", "Todo mío"], ...(otro ? [["medias", `A medias con ${otro}`], ["suyo", `Todo de ${otro}`]] : []),
    ["varios", "Entre varios…"], ["fija", "Pongo mi parte"]];
  const a = new Alert();
  a.title = titulo;
  a.message = "¿Cómo lo reparto?";
  for (const [, texto] of opciones) a.addAction(texto);
  a.addCancelAction(salir);
  const i = await a.presentAlert();
  if (i === -1) return null;
  const opcion = opciones[i][0];
  if (opcion === "varios") {
    const personas = await pedirNumero(titulo, "¿Cuántos sois en total, contándote a ti?", "3", "entero");
    if (personas === null) return null;
    if (!otro) return lib.repartoDesdeOpcion("varios", { personas, otraIncluida: false });
    const p = new Alert();
    p.title = titulo;
    p.message = `¿${otro} está entre ellos?`;
    p.addAction("Sí");
    p.addAction("No");
    const j = await p.presentAlert();
    return lib.repartoDesdeOpcion("varios", { personas, otraIncluida: j === 0 });
  }
  if (opcion === "fija") {
    const miParte = await pedirNumero(titulo, "¿Cuánto es tuyo?", "", "decimal");
    if (miParte === null) return null;
    return lib.repartoDesdeOpcion("fija", { miParte });
  }
  return lib.repartoDesdeOpcion(opcion, { otro });
}

// Un ingreso no se reparte: es de uno o del otro.
async function elegirDeQuien(titulo, otro, salir) {
  const a = new Alert();
  a.title = titulo;
  a.message = "¿De quién es este ingreso?";
  a.addAction("Mío");
  a.addAction(`De ${otro}`);
  a.addCancelAction(salir);
  const i = await a.presentAlert();
  return i === -1 ? null : lib.repartoDesdeOpcion(["todo", "suyo"][i], { otro });
}

function tituloGasto({ comercio, importe, moneda }) {
  return [comercio, lib.formatoImporte(importe, moneda)].filter(Boolean).join(" · ");
}

// El pago con el importe que Apple Pay no ha pasado (o marcado como eliminado), o null si se deja para luego.
async function pedirImporte(base, conEliminar, salir) {
  for (;;) {
    const a = new Alert();
    a.title = base.comercio;
    a.message = `Apple Pay no ha pasado el importe. ¿Cuánto ha sido${base.moneda === "EUR" ? "" : `, en ${base.moneda}`}?`;
    a.addTextField("Importe", "").setDecimalPadKeyboard();
    a.addAction("Aceptar");
    if (conEliminar) a.addDestructiveAction(ELIMINAR);
    a.addCancelAction(salir);
    const i = await a.presentAlert();
    if (i === -1) return null;
    if (i === 1) return lib.eliminar(base);
    try {
      return Object.assign({}, base, { importe: lib.redondear(lib.parseNumero(a.textFieldValue(0))) });
    } catch (e) {
      await avisarError(e.message);
    }
  }
}

// El pago con la opción elegida; la recuerda para la próxima vez en ese sitio, salvo en un viaje (etiqueta).
async function completar(base, { categoria, reparto }, etiqueta = null) {
  const pago = Object.assign({}, base, { categoria },
    reparto ? Object.assign({ mi_parte_fija: null }, reparto) : lib.repartoPorDefecto(categoria, !perfilMod.perfil().otro),
    etiqueta ? { etiqueta_viaje: etiqueta } : {});
  if (!etiqueta) io.guardarRepartos(lib.recordarReparto(await io.leerRepartos(), base.comercio, pago));
  return pago;
}

// Devuelve el pago completo (o marcado como eliminado), o null si el usuario lo deja con el botón «salir».
// manual: añadido a mano. Puede ser un ingreso, y el reparto se pregunta en todo lo que no sea de la casa.
async function preguntar(base, reglas, { manual = false, conEliminar = false, salir = "Luego" } = {}) {
  if (lib.faltaImporte(base)) {
    base = await pedirImporte(base, conEliminar, salir);
    if (!base || base.eliminado) return base;
  }
  const titulo = tituloGasto(base);
  const viaje = lib.viajeDeMoneda(base.moneda, perfilMod.config().viajes);
  // En el extranjero se sugiere primero «Viajes»; en casa, lo de la última vez en ese comercio y lo que más se repite.
  const sugerida = viaje ? lib.categoriaDe("viajes") : lib.buscarSugerencia(reglas, base.comercio);
  const { otro } = perfilMod.perfil();
  const ultimo = viaje ? null : lib.repartoRecordado(await io.leerRepartos(), base.comercio, otro, manual ? null : sugerida);
  const { rapidas } = (!viaje && (await io.leerResumen("rapidas"))) || {};
  const elegida = await elegirCategoria(titulo, lib.opcionesMenu({ sugerida, ultimo, rapidas, manual, otro }), conEliminar, salir);
  if (!elegida) return null;
  if (elegida === ELIMINAR) return lib.eliminar(base);
  const { categoria } = elegida;
  let { reparto } = elegida;
  let etiqueta = null;
  if (categoria === lib.categoriaDe("viajes") && viaje) {
    const a = new Alert();
    a.title = titulo;
    a.message = `${viaje}: ¿qué partida?`;
    for (const p of lib.PARTIDAS_VIAJE) a.addAction(p);
    a.addCancelAction(salir);
    const i = await a.presentAlert();
    if (i === -1) return null;
    etiqueta = `${viaje} · ${lib.PARTIDAS_VIAJE[i]}`;
  }
  if (categoria === lib.INGRESO_EXTRA && otro) {
    reparto = await elegirDeQuien(titulo, otro, salir);
    if (!reparto) return null;
  } else if (!reparto && lib.permiteReparto(categoria, manual)) {
    for (;;) {
      try {
        reparto = await elegirReparto(titulo, salir);
        break;
      } catch (e) {
        await avisarError(e.message);
      }
    }
    if (!reparto) return null;
  }
  return completar(base, { categoria, reparto }, etiqueta);
}

// Lo que hay que añadir al aviso si no se puede enviar al Excel, o null si no pasa nada.
function estadoEnvio(error) {
  if (!error) return null;
  if (error === "pausa") return "en pausa: se enviará al Excel cuando reanudes";
  if (error !== "sin_sesion") return "se enviará al Excel más tarde";
  return perfilMod.configurado() ? "Conecta el Excel desde «Añadir gasto»" : "Falta el alta: ejecuta Gastos-Alta";
}

// Se calcula con lo último que leyó el widget más los pagos del iPhone, sin esperar al Excel.
async function limite(pago) {
  try {
    const ahora = new Date();
    const resumen = await io.leerResumen();
    const pagos = await io.leerPendientes(lib.prefijoMes(ahora), new Set(resumen && resumen.incluidos));
    return lib.avisoLimite(resumen, pagos, pago, await io.leerEnviados(), ahora);
  } catch (e) {
    return null; // el aviso del gasto sale igual
  }
}

// El aviso de un gasto. Sale en cuanto está a salvo en el iPhone, sin esperar al Excel; si luego no se puede enviar, se repite
// con el estado y sustituye al primero. Al tocarlo se puede cambiar: uno clasificado solo va directo a elegir la categoría.
async function avisar(pago, ...estados) {
  const deLimite = await limite(pago);
  const n = new Notification();
  n.identifier = `gasto-${pago.id}`;
  n.title = pago.eliminado ? "Gasto eliminado" : "Gasto apuntado";
  n.body = [pago.eliminado ? tituloGasto(pago) : lib.textoConfirmacion(pago, perfilMod.perfil().otro), ...estados]
    .filter(Boolean).join(" · ") + (deLimite ? `\n${deLimite}` : "");
  if (!pago.eliminado) n.openURL = urlRevisar(pago.id);
  await n.schedule().catch(() => {}); // sin permiso de avisos, se envía igual
}

// El atajo de los pagos sin ningún pago: así se prueba al instalarlo, y de paso el iPhone pide los permisos.
async function avisarSinPago() {
  const n = new Notification();
  n.identifier = "gastos-sin-pago";
  n.title = "No ha llegado ningún pago";
  n.body = "Si no has pagado, todo va bien: salta solo con Apple Pay. Si acabas de pagar, toca aquí y apúntalo.";
  n.openURL = lib.enlacePanel({ apuntar: [] });
  await n.schedule().catch(() => {});
}

// Un solo aviso para varios gastos apuntados seguidos, o para las partes de uno repartido en meses: [[pago], [parte, parte…]].
async function avisarVarios(grupos, estado) {
  if (grupos.length === 1 && grupos[0].length === 1) return avisar(grupos[0][0], estado);
  const lineas = [];
  const limites = new Set();
  for (const partes of grupos) {
    const ultima = partes[partes.length - 1];
    const hasta = partes.length > 1 ? ` al mes hasta ${lib.nombreMes(lib.mesDe(new Date(ultima.fecha))).toLowerCase().replace(" ", " de ")}` : "";
    lineas.push(`${ultima.comercio} · ${lib.formatoImporte(ultima.importe, ultima.moneda)}${hasta} · ${ultima.categoria}`);
    limites.add(await limite(partes[0]));
  }
  const n = new Notification();
  n.identifier = `gasto-${grupos[0][0].id}`;
  n.title = grupos.length > 1 ? `${grupos.length} gastos apuntados` : `Gasto repartido en ${grupos[0].length} meses`;
  n.body = lineas.concat(estado ? [estado[0].toUpperCase() + estado.slice(1)] : [], [...limites].filter(Boolean)).join("\n");
  n.openURL = urlRevisar(null);
  await n.schedule().catch(() => {});
}

// Avisa ya, porque el gasto está a salvo en el iPhone, y después lo envía al Excel sin nadie esperando. Si no puede, avisa otra
// vez con el motivo. avisar(estado): estado null si todo va bien. Devuelve si se ha enviado.
async function avisarYEnviar(avisar) {
  const parado = !graph.haySesion() ? "sin_sesion" : graph.pausa() ? "pausa" : null;
  await avisar(estadoEnvio(parado));
  if (parado || vieneDelPanel()) return false; // el panel se abre ahora mismo y lo envía él
  const { error } = await envio.enviar(true);
  if (error) await avisar(estadoEnvio(error));
  return !error;
}

function urlRevisar(id) {
  return lib.enlacePanel(id ? { editar: id } : { revisar: true });
}

// Lo que el panel puso en el enlace para volver tal como estaba; null si este script no se ha abierto desde él.
const vieneDelPanel = () => (args.queryParameters || {}).volver || null;

function volver() {
  const estado = vieneDelPanel();
  if (estado) Safari.open(`scriptable:///run?scriptName=Gastos-Panel&en=${encodeURIComponent(estado)}`);
}

// El pago sin las marcas del registro automático.
function limpiar(p) {
  const base = Object.assign({}, p);
  for (const campo of ["provisional", "automatico", "correccion", "solo_reparto"]) delete base[campo];
  return base;
}

// Con «correccion», el envío sobrescribe su fila del Excel aunque ya estuviera enviado.
function corregir(pago, ahora) {
  pago.correccion = ahora.toISOString();
  io.guardarPago(pago, false);
}

const HORAS_AVISO_PAUSA = [4, 24, 72];
const idsPausa = HORAS_AVISO_PAUSA.map((h) => `gastos-pausa-${h}`);

// Avisos por si se olvida reanudar; con desde a null se quitan.
async function programarAvisosPausa(desde) {
  await Notification.removePending(idsPausa);
  if (!desde) return;
  for (const [i, horas] of HORAS_AVISO_PAUSA.entries()) {
    const n = new Notification();
    n.identifier = idsPausa[i];
    n.title = "Los gastos siguen en pausa";
    n.body = "Lo que pagas se guarda en el iPhone, pero no llega al Excel. Toca para reanudar.";
    n.openURL = lib.enlacePanel({ ajuste: "pausa" });
    n.setTriggerDate(new Date(Number(desde) + horas * 3600000));
    await n.schedule();
  }
}

const ID_RECORDATORIO = "gastos-sin-categoria";

// Resumen del mes: aviso del día 1 a las 10:00. Lo deja puesto el widget con las cifras de cada momento.
async function programarCierre(t, ahora) {
  const texto = lib.avisoCierre(t);
  const guardado = await io.leerResumen("aviso-cierre");
  if (!texto || (guardado && guardado.mes === t.mes && guardado.texto === texto)) return;
  const n = new Notification();
  n.identifier = `gastos-cierre-${t.mes}`; // el mismo aviso se sustituye cada vez que cambian las cifras
  n.title = `Así fue ${lib.nombreMes(t.mes).split(" ")[0].toLowerCase()}`;
  n.body = texto;
  n.openURL = lib.enlacePanel({ ajuste: "resumen" });
  n.setTriggerDate(new Date(ahora.getFullYear(), ahora.getMonth() + 1, 1, 10, 0, 0));
  await n.schedule();
  io.guardarResumen({ mes: t.mes, texto }, "aviso-cierre");
}

// Aviso diario a las 20:00 mientras haya pagos sin categoría; programarlo otra vez lo sustituye.
async function programarRecordatorio(hayPendientes) {
  if (!hayPendientes) {
    await Notification.removePending([ID_RECORDATORIO]);
    return;
  }
  const r = new Notification();
  r.identifier = ID_RECORDATORIO;
  r.title = "Pagos sin categoría";
  r.body = "Tienes pagos sin categoría. Toca para clasificarlos.";
  r.openURL = urlRevisar(null);
  r.setDailyTrigger(20, 0, true);
  await r.schedule().catch(() => {});
}

// El aviso, solo mientras quede algo por clasificar. leido: { filas, enviados } de lo que se acaba de leer del Excel, si se ha leído.
async function recordarPendientes(leido = null) {
  const [pagos, enviados, resumen] = await Promise.all([io.leerPendientes(null), leido ? leido.enviados : io.leerEnviados().catch(() => ({})), leido ? null : io.leerResumen().catch(() => null)]);
  await programarRecordatorio(lib.pendientesDeClasificar(pagos, leido && leido.filas, enviados, resumen).length > 0);
}

// Lo que hay que hacer después de añadir el atajo de los pagos. Desde iOS 27 la automatización va dentro.
const trasElAtajo = () => `Después ${parseInt(Device.systemVersion(), 10) >= 27 ? "ábrelo, toca la flecha del bloque de Wallet y enciende «Automatización»." : "crea su automatización: está en la guía, en «Haz que salte al pagar»."} Si al pagar ya te pregunta, no lo añadas: cada pago se apuntaría dos veces.`;

module.exports = { trasElAtajo, limpiar, corregir, faltaPestana, limite, programarAvisosPausa, tituloGasto, preguntar, completar, avisar, avisarSinPago, avisarVarios, avisarYEnviar, avisarError, pedirNumero, pedirMeses, ELIMINAR, urlRevisar, volver, programarCierre,
  programarRecordatorio, recordarPendientes };

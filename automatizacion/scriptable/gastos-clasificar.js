// gastos-clasificar.js — clasificar desde el widget del mes el último pago sin categoría, con un botón, y deshacerlo.
// Al tocar un botón, iOS ejecuta el script dos veces: por el toque (tocado), que solo lo guarda en el iPhone, y para dibujar, que ya lo envía.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const perfilMod = importModule("gastos-perfil");

const CUANTOS = 3;
const ULTIMO = "clasificado"; // { id, titulo, dicho, cuando, correccion, antes, regla, reparto }
const MINUTOS_DESHACER = 10;
const CAMPOS = ["categoria", "reparto", "personas", "otra_incluida", "mi_parte_fija"];

// Desde aquí solo cambian esos campos, así que al enviarlo manda el Excel en lo demás (repartoSobreFila). Salvo que haya otro
// cambio hecho en el iPhone esperando a enviarse, que se perdería: entonces va el pago entero.
async function corregirReparto(p, pago, ahora) {
  const otroEsperando = p.correccion && !p.solo_reparto && lib.porEnviar(p, await io.leerEnviados());
  if (!otroEsperando) pago.solo_reparto = true;
  ui.corregir(pago, ahora);
}

// En dos líneas: la categoría y cómo se reparte, si no es lo normal.
function partir(etiqueta) {
  const [categoria, reparto = ""] = etiqueta.replace(" (última vez)", "").split(" · ");
  return { categoria, detalle: reparto || (perfilMod.perfil().otro && lib.esCasa(categoria) ? "casa" : "") };
}

// { titulo, id, quedan, opciones: [{ categoria, detalle, accion }] } del último pago sin clasificar, o null si no hay o si necesita algo más
// que un toque. tabla: Movimientos recién leído.
async function propuesta(pagos, tabla, enviados) {
  const lista = lib.pendientesDeClasificar(pagos, tabla || [], enviados).sort((a, b) => new Date(b.fecha) - new Date(a.fecha)); // sin leer el Excel, solo los que no se han enviado
  const [p] = lista;
  const { otro } = perfilMod.perfil();
  if (!p || !p.importe || lib.viajeDeMoneda(p.moneda, perfilMod.config().viajes)) return null;
  const [reglas, repartos, usadas] = await Promise.all([io.leerReglas(), io.leerRepartos(), io.leerResumen("rapidas")]);
  const sugerida = lib.buscarSugerencia(reglas, p.comercio);
  const opciones = lib.opcionesMenu({ sugerida, ultimo: lib.repartoRecordado(repartos, p.comercio, otro, sugerida), rapidas: (usadas || {}).rapidas, otro })
    .filter((o) => o.reparto || !lib.necesitaReparto(o.categoria)).slice(0, CUANTOS)
    .map(({ etiqueta, categoria, reparto }) => ({ ...partir(etiqueta), accion: `clasificar:${JSON.stringify({ id: p.id, categoria, reparto })}` }));
  return { titulo: ui.tituloGasto(p), id: p.id, quedan: lista.length - 1, opciones };
}

// Lo último que se ha clasificado con un botón, durante un rato: { texto, accion }.
async function reciente(ahora) {
  const u = await io.leerResumen(ULTIMO);
  return u && !u.deshecho && Math.abs(ahora - new Date(u.cuando)) < MINUTOS_DESHACER * 60000 ? { texto: `✓ ${u.titulo}: ${u.dicho}`, accion: `deshacer:${u.id}` } : null;
}

const elPago = async (id) => lib.fusionarPagos(await io.leerPendientes(id)).find((p) => p.id === id);

async function clasificar({ id, categoria: elegida, reparto }, ahora) {
  const categoria = lib.categoriaActual(elegida); // el botón puede ser de antes de cambiarle el nombre
  const p = id && (await elPago(id));
  if (!p || p.eliminado || !lib.faltaCategoria(p) || !lib.CATEGORIAS_MENU.includes(categoria)) return; // ya está, o el botón es de antes
  const [reglas, repartos] = await Promise.all([io.leerReglas(), io.leerRepartos()]);
  const clave = lib.claveRegla(p.comercio);
  const base = ui.limpiar(p);
  const pago = Object.assign({}, base, { categoria }, reparto ? { mi_parte_fija: null, ...reparto } : lib.repartoPorDefecto(categoria, !perfilMod.perfil().otro));
  await corregirReparto(p, pago, ahora);
  const { categoria: dicha, detalle } = partir(reparto ? lib.etiquetaReparto(pago, perfilMod.perfil().otro) : categoria);
  io.guardarResumen({ version: 1, id, titulo: ui.tituloGasto(p), dicho: [dicha, detalle].filter(Boolean).join(", "), cuando: ahora.toISOString(), correccion: pago.correccion,
    antes: Object.fromEntries(CAMPOS.map((c) => [c, base[c]])), regla: reglas[clave] || null, reparto: repartos[clave] || null }, ULTIMO);
  io.guardarRepartos(lib.recordarReparto(repartos, p.comercio, pago));
  if (p.origen === "Apple Pay") io.guardarReglas(lib.recordarCategoria(reglas, p.comercio, categoria));
}

async function deshacer(id, ahora) {
  const u = await io.leerResumen(ULTIMO);
  const p = await elPago(id);
  if (!u || u.id !== id || u.deshecho || !p || p.correccion !== u.correccion) return; // se ha cambiado después en otro sitio
  await corregirReparto(p, Object.assign(ui.limpiar(p), u.antes), ahora);
  io.guardarResumen({ ...u, deshecho: true }, ULTIMO);
  const clave = lib.claveRegla(p.comercio);
  const volver = (todas, antes) => { const { [clave]: _, ...resto } = todas; return antes ? { ...resto, [clave]: antes } : resto; };
  io.guardarReglas(volver(await io.leerReglas(), u.regla));
  io.guardarRepartos(volver(await io.leerRepartos(), u.reparto));
}

// accion: args.widgetAction. Lo que no es de aquí (el ↻) no hace nada: ya se lee al dibujar.
async function tocado(accion) {
  const [, que, resto] = String((accion || {}).id || "").match(/^(clasificar|deshacer):(.*)$/s) || [];
  if (!que) return;
  const ahora = new Date();
  try {
    if (que === "deshacer") await deshacer(resto, ahora);
    else await clasificar(JSON.parse(resto), ahora);
    await ui.recordarPendientes();
  } catch (e) {} // lo que no se haya guardado sigue saliendo sin clasificar
}

module.exports = { propuesta, reciente, tocado };

// panel-apuntar.js — lo que se apunta, corrige o elimina desde el formulario del panel, con las mismas reglas que Gastos-Anadir y Gastos-Revisar.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const perfilMod = importModule("gastos-perfil");

// Cómo se reparte, con los nombres del formulario: { opcion, personas, conOtro, miParte }.
function opcionDe(p) {
  if (lib.esCasa(p.categoria) && p.personas !== 1) return { opcion: "casa" };
  if (lib.titular(p, null)) return { opcion: "suyo" };
  if (p.mi_parte_fija !== null && p.mi_parte_fija !== undefined) return { opcion: "fija", miParte: p.mi_parte_fija };
  if (!(p.personas > 1)) return { opcion: "todo" };
  return p.personas === 2 && p.otra_incluida && p.reparto !== "Entre N" ? { opcion: "medias" } : { opcion: "varios", personas: p.personas, conOtro: !!p.otra_incluida };
}

// Lo que el formulario necesita saber de cada gasto que se puede tocar.
function formaDe(p, { reglas, repartos, viajes }) {
  const pendiente = lib.faltaCategoria(p);
  const sinCambio = lib.faltaCambio(p);
  const viaje = lib.viajeDeMoneda(p.moneda, viajes);
  const sugerida = !pendiente ? null : viaje ? lib.categoriaDe("viajes") : lib.buscarSugerencia(reglas, p.comercio);
  const recordado = pendiente && !viaje && lib.repartoRecordado(repartos, p.comercio, perfilMod.perfil().otro, sugerida);
  return { comercio: p.comercio, importe: p.importe || null, moneda: p.moneda || "EUR", categoria: pendiente ? null : p.categoria, sugerida: (recordado && recordado.categoria) || sugerida,
    reparto: pendiente ? recordado ? opcionDe(recordado) : null : opcionDe(p), partida: p.etiqueta_viaje ? p.etiqueta_viaje.split(" · ").pop() : null, enMeses: pendiente || lib.sePuedeRepartir(p), fecha: lib.fechaLocalIso(new Date(p.fecha)),
    ...(sinCambio ? { sinCambio: true } : {}), ...(p.cambio_a_mano && p.cambio_fijo ? { cambio: p.cambio_fijo } : {}) };
}

async function formas(revisables) {
  const [reglas, repartos] = await Promise.all([io.leerReglas(false), io.leerRepartos(false)].map((x) => x.catch(() => ({}))));
  const { viajes } = perfilMod.config();
  return Object.fromEntries([...revisables].map(([id, p]) => [id, formaDe(p, { reglas, repartos, viajes })]));
}

// Lo que hay para elegir. habitual: cómo se reparte más a menudo cada categoría. sitios: donde más apunta, con lo que suele ser.
async function opciones() {
  const { otro } = perfilMod.perfil();
  const guardadas = (await io.leerResumen("rapidas", false).catch(() => null)) || {};
  const [rapidas, sitios] = [guardadas.rapidas, guardadas.sitios].map((x) => (x || []).map(lib.conCategoriaActual));
  const habitual = {};
  for (const r of rapidas) if (!habitual[r.categoria] && lib.repartoVale(r, otro)) habitual[r.categoria] = opcionDe(r);
  const eran = Object.fromEntries(Object.keys(lib.CAMPOS).filter((c) => lib.CAMPOS[c].categoria && lib.suNombre(c)).map((c) => [lib.suNombre(c), lib.CAMPOS[c].categoria])); // para su dibujo
  const cambios = ((await io.leerResumen("cambios", false).catch(() => null)) || {}).cambios || {};
  return { cambios, categorias: lib.CATEGORIAS_MENU, deViajes: lib.categoriaDe("viajes"), eran, casa: lib.CATEGORIAS_CASA, ingreso: lib.INGRESO_EXTRA, otro, habitual, sitios: sitios.filter((s) => lib.repartoVale(s, otro) && lib.CATEGORIAS_MENU.includes(s.categoria)).map((s) => ({ comercio: s.comercio, categoria: s.categoria, importe: s.importe, forma: opcionDe(s) })), viajes: perfilMod.config().viajes || {}, partidas: lib.PARTIDAS_VIAJE,
    monedas: lib.MONEDAS, maximoMeses: lib.MAXIMO_MESES };
}

function leerImporte(texto, devolucion) {
  if (!String(texto || "").trim()) throw new Error("Falta el importe.");
  const importe = Math.abs(lib.redondear(lib.parseNumero(texto)));
  if (!importe) throw new Error("El importe no puede ser cero.");
  return devolucion ? -importe : importe;
}

// El reparto elegido, tal como se guarda; null: el normal de esa categoría.
function leerReparto(r, categoria, importe) {
  const { otro } = perfilMod.perfil();
  if (r.opcion === "casa" || (otro && lib.esCasa(categoria))) return null;
  if (categoria === lib.INGRESO_EXTRA && r.opcion !== "suyo") return lib.repartoDesdeOpcion("todo");
  if (r.opcion !== "fija") return lib.repartoDesdeOpcion(r.opcion, { otro, personas: r.personas, otraIncluida: !!otro && r.conOtro });
  const miParte = leerImporte(r.miParte, importe < 0);
  if (Math.abs(miParte) > Math.abs(importe)) throw new Error("Tu parte no puede ser más que el total.");
  return lib.repartoDesdeOpcion("fija", { miParte });
}

// pedido: lo escrito en el formulario; al corregir (p), solo lo que se ha cambiado. Devuelve los pagos, sin guardarlos: si algo no vale, lanza el motivo.
async function preparar(pedido, p, ahora) {
  pedido = lib.conCategoriaActual(pedido); // se ha podido elegir antes de cambiarle el nombre
  const cambia = (campo) => !p || pedido[campo] !== undefined;
  const base = p ? ui.limpiar(p) : lib.construirPago({ id: lib.generarId(ahora, Math.random()), fecha: ahora, importe: null, moneda: pedido.moneda || "EUR", comercio: "", categoria: lib.SIN_CATEGORIA,
    ...lib.repartoPorDefecto(lib.SIN_CATEGORIA), origen: "Manual" });
  if (cambia("importe")) {
    const importe = leerImporte(pedido.importe, pedido.devolucion);
    Object.assign(base, pedido.reparto ? { importe } : lib.conImporte(base, importe));
  }
  if (!base.importe) throw new Error("Falta el importe.");
  if (cambia("cambio") && String(pedido.cambio || "").trim()) {
    if (base.moneda === "EUR") throw new Error("El cambio solo vale para otras monedas.");
    Object.assign(base, { cambio_fijo: lib.leerCambio(pedido.cambio), cambio_a_mano: true }); // la fila lo usa tal cual, sin pedirlo al BCE
  }
  if (cambia("comercio")) base.comercio = String(pedido.comercio || "").trim() || base.comercio;
  let pago = base;
  if (cambia("categoria") || cambia("reparto") || cambia("partida")) {
    const categoria = pedido.categoria || base.categoria;
    if (categoria === lib.SIN_CATEGORIA || ![...lib.CATEGORIAS_MENU, lib.INGRESO_EXTRA, p && p.categoria].includes(categoria)) throw new Error("Elige una categoría.");
    const reparto = pedido.reparto ? leerReparto(pedido.reparto, categoria, base.importe) : lib.esCasa(categoria) && !lib.esCasa(base.categoria) ? null
      : { reparto: base.reparto, personas: base.personas, otra_incluida: base.otra_incluida, mi_parte_fija: base.mi_parte_fija };
    const viaje = categoria === lib.categoriaDe("viajes") && lib.viajeDeMoneda(base.moneda, perfilMod.config().viajes);
    const partida = pedido.partida || (base.etiqueta_viaje || "").split(" · ").pop();
    if (viaje && !partida) throw new Error("Elige la partida del viaje.");
    if (viaje || categoria !== base.categoria) delete base.etiqueta_viaje;
    pago = { base, eleccion: { categoria, reparto }, etiqueta: viaje ? `${viaje} · ${partida}` : null };
  }
  const meses = Number(pedido.meses) || 1;
  if (meses > 1) {
    if (base.moneda !== "EUR") throw new Error("Solo se reparten en varios meses los gastos en euros.");
    const f = new Date(base.fecha);
    const anio = new Date(f.getFullYear(), f.getMonth() + meses - 1, 1).getFullYear();
    if (await ui.faltaPestana(anio)) throw new Error(`Tu Excel aún no tiene la pestaña de ${anio}. Elige menos meses.`);
  }
  if (pago !== base) pago = await ui.completar(pago.base, pago.eleccion, pago.etiqueta);
  if (!pago.comercio) pago.comercio = pago.categoria;
  return meses > 1 ? lib.repartirEnMeses(pago, meses) : [pago];
}

// Guarda en el iPhone lo del formulario. p: el gasto de antes, tal como está ahora; null si es nuevo. Devuelve { texto, id }: lo que se dice en
// la página y cuál es el gasto, para poder deshacerlo.
async function guardar(pedido, p, ahora) {
  const { otro } = perfilMod.perfil();
  const partes = pedido.eliminar ? [lib.eliminar(ui.limpiar(p))] : await preparar(pedido, p, ahora);
  const [pago] = partes;
  if (p) ui.corregir(pago, ahora);
  else io.guardarPago(pago, false);
  for (const parte of partes.slice(1)) io.guardarPago(parte, false);
  if (pago.origen === "Apple Pay" && !pago.eliminado && pedido.categoria) io.guardarReglas(lib.recordarCategoria(await io.leerReglas(), pago.comercio, pago.categoria));
  if (pago.eliminado) return { texto: `${ui.tituloGasto(pago)} · eliminado`, id: pago.id };
  const limite = await ui.limite(pago);
  const enMeses = partes.length > 1 ? `, durante ${partes.length} meses` : "";
  return { texto: `${lib.textoConfirmacion(pago, otro)}${enMeses}${limite ? `. ${limite}` : ""}`, id: pago.id };
}

// Varios de una vez. ps: los gastos tal como están ahora.
async function eliminarVarios(ps, ahora) {
  for (const p of ps) ui.corregir(lib.eliminar(ui.limpiar(p)), ahora);
  return ps.length === 1 ? `${ui.tituloGasto(ps[0])} · eliminado` : `${ps.length} gastos eliminados`;
}

module.exports = { eliminarVarios, guardar, preparar, opcionDe, formas, opciones };

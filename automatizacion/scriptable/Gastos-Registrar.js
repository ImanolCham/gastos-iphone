// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: credit-card;
// Lo lanza al pagar el atajo «Gastos Apple Pay» con {comercio, importe, tarjeta}.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

async function main() {
  const entrada = lib.leerEntrada(args) || {};
  if (lib.entradaVacia(entrada)) return ui.avisarSinPago();
  if (lib.esTarjetaTransporte(entrada.tarjeta)) return; // Suica, PASMO…: se apunta la recarga, no cada uso
  const ahora = new Date();
  let importe = null;
  let moneda = "EUR";
  try {
    ({ importe, moneda } = lib.parseImporte(entrada.importe));
  } catch (e) {
    // Se guarda igualmente; en el Excel llevará la nota «Revisar importe» con el texto original.
  }
  const comercio = String(entrada.comercio || "Desconocido").trim();
  const base = lib.construirPago({
    id: lib.generarId(ahora, Math.random()), fecha: ahora, comercio, importe, moneda,
    importe_texto: String(entrada.importe ?? ""), categoria: lib.SIN_CATEGORIA,
    ...lib.repartoPorDefecto(lib.SIN_CATEGORIA), origen: "Apple Pay", tarjeta: String(entrada.tarjeta || ""),
  });
  io.guardarPago(base, true); // a salvo aunque no se responda al menú
  const reglas = await io.leerReglas();
  const automatica = lib.faltaImporte(base) ? null : lib.categoriaAutomatica(reglas, comercio, moneda);
  let pago;
  if (automatica) {
    pago = Object.assign({}, base, { categoria: automatica, automatico: true }, lib.repartoPorDefecto(automatica, !perfilMod.perfil().otro));
  } else {
    await ui.programarRecordatorio(true); // antes del menú: si no se contesta, el aviso de las 20:00 ya está puesto
    envio.adelantar(ahora);
    pago = await ui.preguntar(base, reglas, { conEliminar: true });
    if (!pago) return; // «Luego»: irá como Sin categoría a los 10 minutos
    io.guardarReglas(lib.recordarCategoria(reglas, comercio, pago.categoria));
  }
  io.guardarPago(pago, false);
  if (!automatica) await ui.programarRecordatorio(lib.pendientesDeClasificar(await io.leerPendientes(null), null).length > 0);
  if (pago.eliminado) {
    await ui.avisar(pago);
    await envio.enviar(true); // puede que ya esté en el Excel, como «Sin categoría»
    return;
  }
  await ui.avisarYEnviar((estado) => ui.avisar(pago, estado, automatica && `toca si no es ${automatica}`));
}

await main();
Script.complete();

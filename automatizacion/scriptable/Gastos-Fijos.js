// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: redo;
// Gastos que se repiten cada mes y se apuntan solos en Movimientos el día que toca. Se guardan en este iPhone.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

const leer = async () => lib.fijosActuales(((await io.leerResumen("fijos")) || {}).fijos || []);
const guardar = (fijos) => io.guardarResumen({ version: 1, fijos }, "fijos");

async function preguntar(titulo, mensaje, botones) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  for (const b of botones) a.addAction(b);
  a.addCancelAction("Cancelar");
  return a.presentAlert();
}

async function pedirImporte(titulo, sugerido) {
  for (;;) {
    const texto = await ui.pedirNumero(titulo, "¿Cuánto es cada mes?", sugerido, "puntuacion");
    if (texto === null) return null;
    try {
      const x = lib.parseImporte(texto);
      if (x.importe > 0) return x;
      await ui.avisarError("Tiene que ser más de 0.");
    } catch (e) {
      await ui.avisarError(e.message);
    }
  }
}

async function pedirDia(titulo) {
  for (;;) {
    const texto = await ui.pedirNumero(titulo, "¿Qué día del mes se cobra? Si pones 31, en los meses cortos será el último día.", "1", "entero");
    if (texto === null) return null;
    const dia = Number(texto);
    if (Number.isInteger(dia) && dia >= 1 && dia <= 31) return dia;
    await ui.avisarError("Tiene que ser un día del 1 al 31.");
  }
}

async function anadir() {
  const a = new Alert();
  a.title = "Nuevo gasto fijo";
  a.message = "¿Qué es? No pongas lo que pagas con Apple Pay ni lo que tu Excel ya cuenta solo, como el alquiler: contaría dos veces.";
  a.addTextField("p. ej. Clase de inglés", "");
  a.addAction("Seguir");
  a.addCancelAction("Cancelar");
  if ((await a.presentAlert()) === -1) return;
  const comercio = a.textFieldValue(0).trim();
  if (!comercio) return;
  const ya = lib.filaQueYaCuenta(((await io.leerResumen()) || {}).filas, comercio);
  if (ya && (await preguntar(`¿Seguro? ${ya.etiqueta} ya está en tu Excel`,
    `Tu Excel ya cuenta ${lib.formatoImporte(ya.importe, "EUR")} este mes en «${ya.etiqueta}». Si lo añades aquí, contará dos veces.`, ["Añadirlo igualmente"])) !== 0) return;
  const importe = await pedirImporte(comercio, "");
  if (!importe) return;
  const dia = await pedirDia(comercio);
  if (dia === null) return;
  const ahora = new Date();
  const base = lib.construirPago({ id: "", fecha: ahora, comercio, ...importe, categoria: lib.SIN_CATEGORIA,
    ...lib.repartoPorDefecto(lib.SIN_CATEGORIA), origen: "Gasto fijo" });
  const pago = await ui.preguntar(base, await io.leerReglas(), { salir: "Cancelar" });
  if (!pago) return;
  const mes = lib.mesDe(ahora);
  const fijo = { id: String(Math.floor(Math.random() * 10000)).padStart(4, "0"), dia, ultimo: lib.mesAnterior(mes), pago };
  if (lib.vencimientos(fijo, ahora).length &&
    (await preguntar(comercio, "El día de este mes ya ha pasado. ¿Lo apunto también este mes?", ["Sí, apúntalo", "No, desde el mes que viene"])) !== 0) fijo.ultimo = mes;
  guardar((await leer()).concat([fijo]));
  if ((await envio.apuntarFijos(ahora)).length) await envio.enviar();
}

async function cambiar(fijo) {
  const titulo = `${fijo.pago.comercio} · ${lib.formatoImporte(fijo.pago.importe, fijo.pago.moneda)}`;
  const i = await preguntar(titulo, "Los cambios valen para los próximos meses. Lo ya apuntado se cambia en Gastos-Revisar.", ["Cambiar importe", "Quitar"]);
  if (i === -1) return;
  const fijos = await leer();
  if (i === 1) return guardar(fijos.filter((f) => f.id !== fijo.id));
  const importe = await pedirImporte(titulo, "");
  if (!importe) return;
  guardar(fijos.map((f) => (f.id === fijo.id ? Object.assign(f, { pago: Object.assign(f.pago, importe) }) : f)));
}

async function main() {
  if (!perfilMod.configurado()) return ui.avisarError("Este iPhone aún no está dado de alta. Ejecuta primero el script Gastos-Alta.");
  for (;;) {
    const fijos = (await leer()).sort((x, y) => x.dia - y.dia);
    let elegido = null;
    const tabla = new UITable();
    tabla.showSeparators = true;
    const fila = (accion, texto, detalle) => {
      const r = new UITableRow();
      r.height = 56;
      r.dismissOnSelect = true;
      r.onSelect = () => { elegido = accion; };
      const c = r.addText(texto, detalle);
      c.subtitleColor = Color.gray();
      tabla.addRow(r);
      return c;
    };
    fila(anadir, "Añadir un gasto fijo…", "Se apuntará solo cada mes").titleColor = Color.blue();
    for (const f of fijos) {
      fila(() => cambiar(f), `${f.pago.comercio} · ${lib.formatoImporte(f.pago.importe, f.pago.moneda)}`, `Día ${f.dia} · ${f.pago.categoria} · ${f.pago.reparto}`);
    }
    await tabla.present();
    if (!elegido) return;
    await elegido();
  }
}

await main();
Script.complete();

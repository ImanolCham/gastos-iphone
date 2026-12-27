// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: seedling;
// Apunta lo que metes o sacas de tus inversiones, da de alta una por su ISIN y enlaza el total con la pestaña del año.
const lib = importModule("gastos-lib");
const ui = importModule("gastos-ui");
const inv = importModule("gastos-fondos");
const graph = importModule("gastos-graph");
const bolsa = importModule("gastos-bolsa");
const reglas = importModule("panel-invertir");
const { leerCantidad, leerPartes } = reglas;
const perfilMod = importModule("gastos-perfil");
const MODO = perfilMod.perfil().modo; // las de quien lleva este iPhone
const cartera = importModule("gastos-cartera").de(MODO);

const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");
const partes = (n) => lib.formatoNumero(n, 6).replace(/,?0+$/, "");
const hoy = () => inv.diaDe(new Date());

async function preguntar(titulo, mensaje, botones, cancelar = "Cancelar") {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  for (const b of botones) a.addAction(b);
  if (cancelar) a.addCancelAction(cancelar);
  return a.presentAlert();
}
const decir = (titulo, mensaje) => preguntar(titulo, mensaje, ["Vale"], null);

// Varios campos en una pantalla: [[guía, texto, teclado]] → textos, o null si se cancela.
async function pedir(titulo, mensaje, campos) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  for (const [guia, texto, teclado] of campos) {
    const c = a.addTextField(guia, texto || "");
    if (teclado === "decimal") c.setDecimalPadKeyboard();
    else if (teclado === "puntuacion") c.setNumbersAndPunctuationKeyboard();
  }
  a.addAction("Seguir");
  a.addCancelAction("Cancelar");
  if ((await a.presentAlert()) === -1) return null;
  return campos.map((_, i) => String(a.textFieldValue(i) || "").trim());
}

async function elegir(titulo, inversiones) {
  if (inversiones.length === 1) return inversiones[0];
  const i = await preguntar(titulo, "¿Cuál?", inversiones.map((x) => x.nombre));
  return i === -1 ? null : inversiones[i];
}

// Euros, participaciones y día; repite hasta que valgan. null si se cancela.
async function pedirMovimiento(titulo, mensaje, { conPartes = true, dia = hoy(), escrito = ["", ""] } = {}) {
  let textos = [...escrito, inv.diaLargo(dia)];
  for (;;) {
    const campos = [["Euros", textos[0], "decimal"], ...(conPartes ? [["Participaciones", textos[1], "decimal"]] : []), ["Día", textos[2], "puntuacion"]];
    const r = await pedir(titulo, mensaje, campos);
    if (!r) return null;
    textos = conPartes ? r : [r[0], "", r[1]];
    try {
      const m = { euros: leerCantidad(textos[0]), unidades: leerPartes(textos[1]), dia: textos[2] ? inv.leerDia(textos[2], hoy()) : hoy() };
      if (!m.dia) throw new Error("El día tiene que ser como 3/12/2026, y no puede ser futuro.");
      if (m.euros === null && m.unidades === null) throw new Error(conPartes ? "Pon los euros o las participaciones." : "Pon los euros.");
      return m;
    } catch (e) {
      await ui.avisarError(e.message);
    }
  }
}

async function mover(estado, vender) {
  const titulo = vender ? "He vendido" : "He aportado";
  const x = await elegir(titulo, estado.inversiones);
  if (!x) return;
  const p = await pedirMovimiento(`${titulo} · ${x.nombre}`, x.isin ? "Pon los euros, las participaciones o las dos cosas. Lo que dejes en blanco lo calculo con el precio de ese día." : "¿Cuántos euros?", { conPartes: !!x.isin });
  if (!p) return;
  const plan = await reglas.preparar(estado, { ...p, que: vender ? "vender" : "aportar", nombre: x.nombre }, hoy());
  if ((await preguntar(`${titulo} · ${x.nombre}`, `${plan.detalle}\n\nDía: ${inv.diaLargo(p.dia)}`, ["Apuntar"])) !== 0) return;
  await apuntado(await reglas.ejecutar(estado, plan, cartera), x.nombre);
}

async function apuntado(datos, nombre, titulo = "Apuntado") {
  const x = datos.inversiones.find((i) => i.nombre === nombre);
  await decir(titulo, `${x ? `${nombre}: ${euros(x.valor)}\n` : ""}Total: ${euros(datos.valor)}`);
}

async function pedirNombre(estado, sugerido, isin, { sitio = "", titulo = "¿Cómo la llamo?", suyo = null } = {}) {
  let textos = [inv.limpiarNombre(sugerido), sitio];
  for (;;) {
    textos = await pedir(titulo, isin ? "Puedes acortar el nombre. Dónde la tienes es opcional." : "Dónde la tienes es opcional.", [["Nombre", textos[0]], ["Dónde", textos[1]]]);
    if (!textos) return null;
    const nombre = inv.limpiarNombre(textos[0]);
    if (!nombre) await ui.avisarError("Ponle un nombre.");
    else if (estado.inversiones.some((x) => x.nombre !== suyo && inv.mismoNombre(x.nombre, nombre))) await ui.avisarError(`Ya hay una que se llama «${nombre}».`);
    else return { nombre, donde: inv.limpiarNombre(textos[1]) };
  }
}

// El fondo del ISIN, {} para una sin ISIN o null si se deja.
async function pedirFondo(estado) {
  let texto = "";
  for (;;) {
    const a = new Alert();
    a.title = "Nueva inversión";
    a.message = "Pega su ISIN: 12 letras y números, sale en la ficha del fondo, del ETF o de la acción. Si no tiene, su valor lo pones tú a mano.";
    a.addTextField("ISIN", texto);
    a.addAction("Buscar");
    a.addAction("No tiene ISIN");
    a.addCancelAction("Cancelar");
    const i = await a.presentAlert();
    if (i === -1) return null;
    if (i === 1) return {};
    texto = a.textFieldValue(0);
    const isin = inv.limpiarIsin(texto);
    const ya = estado.inversiones.find((x) => x.isin === isin);
    if (!inv.esIsin(isin)) {
      await ui.avisarError("Ese ISIN no está bien escrito. Cópialo otra vez de su ficha.");
    } else if (ya) {
      await decir("Ya la tienes", `Es «${ya.nombre}». Si la tienes en dos sitios, apúntalo con «He aportado»: se suma en la misma línea.`);
      return null;
    } else {
      const f = await bolsa.buscar(isin);
      if (!f) await ui.avisarError("No encuentro el precio de ese ISIN. Compruébalo o elige «No tiene ISIN» para poner su valor a mano.");
      else {
        const p = f.serie.puntos[f.serie.puntos.length - 1];
        const si = await preguntar("¿Es este?", `${inv.nombreLargo(f.nombre)}\n${euros(p.precio)} el ${inv.diaCorto(p.dia)}`, ["Sí", "No"]);
        if (si === 0) return { isin, simbolo: f.simbolo, nombre: inv.nombreLargo(f.nombre), serie: f.serie };
        if (si === -1) return null;
      }
    }
  }
}

// Lo que se tiene hoy y lo puesto en total. Devuelve { euros, unidades, puesto } o null.
async function pedirLoQueHay(nombre, conIsin, { escrito = ["", "", ""], mensaje = null } = {}) {
  let textos = escrito;
  for (;;) {
    const r = await pedir(nombre, mensaje || `¿Cuánto tienes hoy? ${conIsin ? "En euros o en participaciones (si es una acción, cuántas acciones). " : ""}Y, si lo sabes, cuánto has puesto en total: sin eso, lo ganado se cuenta desde hoy.`,
      [["Vale hoy (€)", textos[0], "decimal"], ...(conIsin ? [["Participaciones", textos[1], "decimal"]] : []), ["Has puesto en total (€)", conIsin ? textos[2] : textos[1], "decimal"]]);
    if (!r) return null;
    textos = r;
    try {
      const x = { euros: leerCantidad(r[0]), unidades: conIsin ? leerPartes(r[1]) : null, puesto: leerCantidad(r[conIsin ? 2 : 1]) };
      if (x.euros === null && x.unidades === null) throw new Error("Pon cuánto tienes hoy.");
      return x;
    } catch (e) {
      await ui.avisarError(e.message);
    }
  }
}

async function nueva(estado) {
  const f = await pedirFondo(estado);
  if (!f) return;
  const n = await pedirNombre(estado, inv.nombreCorto(f.nombre), !!f.isin);
  if (!n) return;
  const { nombre, donde } = n;
  const cual = await preguntar(nombre, "¿La acabas de comprar o ya la tenías?", ["Ya la tenía", "La acabo de comprar"]);
  if (cual === -1) return;
  const p = cual === 1 ? await pedirMovimiento(nombre, f.isin ? "Pon los euros, las participaciones (si es una acción, cuántas acciones) o las dos cosas." : "¿Cuántos euros?", { conPartes: !!f.isin })
    : await pedirLoQueHay(nombre, !!f.isin);
  if (!p) return;
  const plan = await reglas.preparar(estado, { puesto: null, ...p, que: "nueva", tenia: cual === 0, nombre, donde, isin: f.isin, simbolo: f.simbolo, fondo: f.nombre }, hoy(), f.serie);
  if ((await preguntar(nombre, plan.detalle, ["Apuntar"])) !== 0) return;
  await apuntado(await reglas.ejecutar(estado, plan, cartera), nombre);
}

async function corregir(estado) {
  const elegida = await elegir("Corregir", estado.inversiones);
  if (!elegida) return;
  const x = inv.calcular(estado, hoy()).inversiones.find((i) => i.nombre === elegida.nombre);
  let textos = [x.isin ? String(x.unidades).replace(".", ",") : lib.formatoNumero(x.valor, 2), lib.formatoNumero(x.puesto, 2)];
  for (;;) {
    textos = await pedir(x.nombre, x.isin ? "Pon las participaciones que ves en tu plataforma y lo que has puesto en total." : "Pon lo que vale hoy y lo que has puesto en total.",
      [[x.isin ? "Participaciones" : "Vale hoy (€)", textos[0], "decimal"], ["Has puesto en total (€)", textos[1], "decimal"]]);
    if (!textos) return;
    let plan;
    try {
      plan = await reglas.preparar(estado, { que: "corregir", nombre: x.nombre, euros: x.isin ? null : leerCantidad(textos[0], true), unidades: x.isin ? leerPartes(textos[0], true) : null, puesto: leerCantidad(textos[1], true) }, hoy());
    } catch (e) {
      await ui.avisarError(e.message);
      continue;
    }
    return apuntado((await reglas.ejecutar(estado, plan, cartera)) || (await cartera.actualizar({ estado })), x.nombre);
  }
}

async function tocarMovimiento(estado, m) {
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, m.nombre));
  const texto = `${m.nombre} · ${inv.diaLargo(m.dia)}\n${euros(m.euros)}${m.unidades ? ` · ${partes(m.unidades)} participaciones` : ""}`;
  // Una corrección es la diferencia con lo que había: no se edita, se vuelve a corregir.
  if (!x || m.que === inv.CORRECCION) return quitar(m);
  const i = await preguntar(m.que, texto, ["Editar", "Borrar"]);
  if (i === 0) await editar(estado, x, m);
  else if (i === 1) await quitar(m);
}

const enTexto = (n) => String(n).replace(".", ",");

async function editar(estado, x, m) {
  const [estimadas, estimados] = [m.exacto.startsWith(inv.ESTIMADO.unidades), m.exacto.startsWith(inv.ESTIMADO.euros)];
  let p;
  let antes;
  if (m.que === inv.INICIAL) {
    const vale = lib.redondear(x.isin ? m.unidades * (x.precio || 0) : x.precio || 0);
    // Lo puesto igual a lo que vale es que no se sabía: en blanco, sigue igual.
    antes = [enTexto(vale), x.isin && !estimadas ? enTexto(m.unidades) : "", estimadas && Math.abs(m.euros - vale) < 0.01 ? "" : enTexto(m.euros)];
    p = await pedirLoQueHay(x.nombre, !!x.isin, { escrito: x.isin ? antes : [antes[0], antes[2]], mensaje: x.isin
      ? "Cambia lo que esté mal. Si pones las participaciones, mandan sobre los euros." : "Cambia lo que esté mal: lo que vale hoy en total y lo que habías puesto." });
  } else {
    antes = [estimados ? "" : enTexto(Math.abs(m.euros)), x.isin && !estimadas ? enTexto(Math.abs(m.unidades)) : ""];
    p = await pedirMovimiento(`${m.que} · ${x.nombre}`, x.isin ? "Cambia lo que esté mal. Lo que dejes en blanco lo calculo con el precio de ese día." : "Cambia lo que esté mal.",
      { conPartes: !!x.isin, dia: m.dia, escrito: antes });
  }
  if (!p) return;
  const sinTocar = p.euros === leerCantidad(antes[0], true) && p.unidades === leerPartes(antes[1], true);
  const plan = await reglas.preparar(estado, { puesto: null, ...p, que: "editar", movimiento: m.id, sinTocar }, hoy());
  if (plan.tipo === "nada") return;
  if ((await preguntar(`${m.que} · ${x.nombre}`, `Queda así:\n${plan.detalle}${m.que === inv.INICIAL ? "\n\nLos euros son lo que habías puesto." : ""}`, ["Guardar"])) !== 0) return;
  await apuntado(await reglas.ejecutar(estado, plan, cartera), x.nombre, "Guardado");
}

async function renombrar(estado, x) {
  const n = await pedirNombre(estado, x.nombre, true, { sitio: x.donde, titulo: "Nombre y sitio", suyo: x.nombre });
  if (!n || (n.nombre === x.nombre && n.donde === x.donde)) return;
  await apuntado(await cartera.renombrar(x.nombre, n), n.nombre, "Guardado");
}

async function quitar(m) {
  const texto = `${m.que} · ${m.nombre}\n${inv.diaLargo(m.dia)} · ${euros(m.euros)}${m.unidades ? ` · ${partes(m.unidades)} participaciones` : ""}`;
  if ((await preguntar("¿Borrar esto?", `${texto}\n\nEl Excel se recalcula como si no lo hubieras apuntado.`, ["Borrar"])) !== 0) return;
  await cartera.borrar(m.id);
}

async function enlazar() {
  const e = await cartera.mirarEnlace(hoy());
  if (e.enlazada) return decir("Ya está enlazada", `La pestaña «${e.hoja}» ya coge el total de ${cartera.HOJA}.`);
  if (e.falta) return decir("No se puede enlazar", e.falta);
  const desde = lib.nombreMes(`${e.anio}-${String(e.mes).padStart(2, "0")}`).toLowerCase();
  const ok = await preguntar(`Enlazar con «${e.hoja}»`, `Desde ${desde}${e.solo ? ", y en los años que vienen" : ""}, la línea INVERSIONES tendrá el total de ${cartera.HOJA} a precio de hoy, y lo que aportes se restará de tus cuentas ese mes.\n\n` +
    `${e.plan.otras.length ? `Dejan de sumar, porque ya van en ${cartera.HOJA}: ${e.plan.otras.join(", ")}. Comprueba antes que las has apuntado todas.\n\n` : ""}Los meses anteriores no cambian. Guardo las fórmulas de ahora por si hay que volver atrás.`, ["Enlazar"]);
  if (ok !== 0) return;
  await cartera.enlazar(e);
  await decir("Enlazado", `Mira la pestaña «${e.hoja}» del Excel: INVERSIONES ya sale de ${cartera.HOJA}.`);
}

const ULTIMOS = 200;

// Enseña el menú y devuelve lo que se ha tocado, o null al cerrarlo.
async function menu(estado) {
  const { inversiones, valor, ganado, esteMes } = inv.calcular(estado, hoy());
  let elegido = null;
  const tabla = new UITable();
  tabla.showSeparators = true;
  const fila = (accion, texto, detalle) => {
    const r = new UITableRow();
    r.height = 52;
    r.dismissOnSelect = !!accion;
    if (accion) r.onSelect = () => { elegido = accion; };
    const c = r.addText(texto, detalle);
    c.subtitleColor = Color.gray();
    if (accion && !detalle) c.titleColor = Color.blue();
    tabla.addRow(r);
  };
  if (inversiones.length) {
    fila(null, `Total: ${euros(valor)}`, `Desde el principio ${lib.formatoSigno(ganado)} · Último mes ${lib.formatoSigno(esteMes)}`);
    fila(() => mover(estado, false), "He aportado…");
    fila(() => mover(estado, true), "He vendido…");
  }
  fila(() => nueva(estado), "Nueva inversión…");
  if (inversiones.length) {
    fila(() => corregir(estado), "Corregir…");
    fila(enlazar, "Enlazar con la pestaña del año…");
    for (const x of inversiones) fila(() => renombrar(estado, x), `${x.nombre} · ${euros(x.valor)}`, x.isin ? `Precio del ${inv.diaCorto(x.dia)} · toca para cambiar el nombre` : `Puesto a mano el ${inv.diaCorto(x.dia)} · toca para cambiar el nombre`);
    for (const m of estado.movimientos.slice(-ULTIMOS).reverse()) fila(() => tocarMovimiento(estado, m), `${inv.diaCorto(m.dia)} · ${m.que} · ${euros(m.euros)}`, `${m.nombre} · editar o borrar`);
  }
  await tabla.present();
  return elegido;
}

async function main() {
  if (!perfilMod.configurado() || !graph.haySesion()) return ui.avisarError("Este iPhone no está conectado al Excel. Ejecuta primero el script Gastos-Alta.");
  for (;;) {
    let estado;
    try {
      estado = await cartera.leer();
    } catch (e) {
      if (e.codigo !== "sinTabla") throw e;
      const { hoja, aportaciones, evolucion } = inv.nombresDe(MODO);
      const ok = await preguntar("Tus inversiones", `Voy a añadir tres pestañas a tu Excel: ${hoja}, ${aportaciones} y ${evolucion}. Las que ya tienes no se tocan. Tarda menos de un minuto.`, ["Crearlas"]);
      if (ok !== 0) return;
      await cartera.crear(hoy(), { seguir: MODO === "persona2" }); // las de la segunda se enlazan solas, si se puede
      continue;
    }
    const accion = await menu(estado);
    if (!accion) return;
    try {
      await accion();
    } catch (e) {
      if (!e.noVale) throw e;
      await decir(e.titulo, e.message);
    }
  }
}

try {
  await main();
} catch (e) {
  await decir("No he podido terminar", `${e.message}\n\nVuelve a abrir Gastos-Invertir para ver lo que se ha guardado.`);
}
ui.volver();
Script.complete();

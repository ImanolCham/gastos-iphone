// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: seedling;
// Apunta lo que metes o sacas de tus inversiones, da de alta una por su ISIN y enlaza el total con la pestaña del año.
const lib = importModule("gastos-lib");
const ui = importModule("gastos-ui");
const inv = importModule("gastos-fondos");
const graph = importModule("gastos-graph");
const bolsa = importModule("gastos-bolsa");
const cartera = importModule("gastos-cartera");
const perfilMod = importModule("gastos-perfil");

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

// Un número mayor que 0 (o 0, si se admite); null si está en blanco.
function leerCantidad(texto, cero = false) {
  if (!texto) return null;
  const n = lib.parseNumero(texto);
  if (n < 0 || (n === 0 && !cero)) throw new Error("Tiene que ser más de 0.");
  return n;
}

// Las participaciones llevan tres decimales a menudo: «1,234» es 1,234 y no mil doscientas.
function leerPartes(texto, cero = false) {
  return leerCantidad(/^\d+[.,]\d+$/.test(texto) ? `${texto.replace(",", ".")}0000`.replace(".", ",") : texto, cero);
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

async function serieDe(x, dia) {
  if (!x.simbolo) return null;
  return (await bolsa.series([x.simbolo], inv.rangoDesde(dia, hoy())))[x.simbolo];
}

function explicar(m) {
  if (m.exacto === inv.EXACTO) return `${euros(m.euros)} · ${partes(m.unidades)} participaciones`;
  const precio = `a ${euros(m.precio)}${m.diaPrecio ? `, el precio del ${inv.diaCorto(m.diaPrecio)}` : ""}`;
  const provisional = m.exacto.endsWith(inv.PENDIENTE) ? " Aún no ha salido el precio de ese día: se corregirá solo." : "";
  return (m.exacto.startsWith(inv.ESTIMADO.unidades) ? `${euros(m.euros)} ≈ ${partes(m.unidades)} participaciones` : `${partes(m.unidades)} participaciones ≈ ${euros(m.euros)}`) +
    ` ${precio}.${provisional}`;
}

async function mover(estado, vender) {
  const titulo = vender ? "He vendido" : "He aportado";
  const x = await elegir(titulo, estado.inversiones);
  if (!x) return;
  const p = await pedirMovimiento(`${titulo} · ${x.nombre}`, x.isin ? "Pon los euros, las participaciones o las dos cosas. Lo que dejes en blanco lo calculo con el precio de ese día." : "¿Cuántos euros?", { conPartes: !!x.isin });
  if (!p) return;
  const signo = vender ? -1 : 1;
  let m = { euros: p.euros, unidades: 0, exacto: inv.EXACTO };
  if (x.isin) {
    m = inv.completarMovimiento(p, await serieDe(x, p.dia), x.precio);
    if (!m) return decir("No sé el precio", "Ahora mismo no puedo ver el precio. Pon los euros y las participaciones, o prueba más tarde.");
    const tiene = inv.calcular(estado, hoy()).inversiones.find((i) => i.nombre === x.nombre).unidades;
    if (vender && m.unidades > tiene + 0.001) return decir("No puede ser", `Según el Excel tienes ${partes(tiene)} participaciones y esto son ${partes(m.unidades)}. Si no cuadra, usa «Corregir».`);
  } else if (vender && p.euros > (x.precio || 0)) return decir("No puede ser", `Según el Excel vale ${euros(x.precio || 0)}. Si no cuadra, usa «Corregir».`);
  if ((await preguntar(`${titulo} · ${x.nombre}`, `${x.isin ? explicar(m) : euros(m.euros)}\n\nDía: ${inv.diaLargo(p.dia)}`, ["Apuntar"])) !== 0) return;
  const datos = await cartera.apuntar(estado, { dia: p.dia, que: vender ? inv.VENTA : inv.APORTACION, nombre: x.nombre, euros: signo * m.euros, unidades: signo * m.unidades, exacto: m.exacto },
    x.isin ? {} : { valor: lib.redondear((x.precio || 0) + signo * m.euros) });
  await apuntado(datos, x.nombre);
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
  const dia = hoy();
  const ultimo = f.serie && f.serie.puntos[f.serie.puntos.length - 1];
  let m;
  let valor = null;
  if (cual === 1) {
    const p = await pedirMovimiento(nombre, f.isin ? "Pon los euros, las participaciones (si es una acción, cuántas acciones) o las dos cosas." : "¿Cuántos euros?", { conPartes: !!f.isin });
    if (!p) return;
    m = f.isin ? inv.completarMovimiento(p, f.isin && p.dia < f.serie.puntos[0].dia ? await serieDe(f, p.dia) : f.serie, ultimo.precio) : { euros: p.euros, unidades: 0, exacto: inv.EXACTO };
    Object.assign(m, { que: inv.APORTACION, dia: p.dia });
    valor = m.euros;
  } else {
    const p = await pedirLoQueHay(nombre, !!f.isin);
    if (!p) return;
    // Con las dos cosas mandan las participaciones: los euros cambian cada día.
    const unidades = !f.isin ? 0 : p.unidades === null ? Math.round((p.euros / ultimo.precio) * 1e6) / 1e6 : p.unidades;
    valor = f.isin ? unidades * ultimo.precio : p.euros;
    m = { que: inv.INICIAL, dia, unidades, euros: lib.redondear(p.puesto === null ? valor : p.puesto), exacto: f.isin && p.unidades === null ? inv.ESTIMADO.unidades : inv.EXACTO };
  }
  const inversion = { nombre, fondo: f.nombre || "", isin: f.isin, donde, simbolo: f.simbolo, precio: ultimo ? ultimo.precio : valor, dia: ultimo ? ultimo.dia : dia };
  // Una sin ISIN comprada en el último mes empieza en 0; si ya se tenía, en lo que vale hoy.
  inversion.inicio = f.isin || m.que === inv.INICIAL || m.dia < inv.inicioUltimoMes(dia) ? inversion.precio : 0;
  const texto = m.que === inv.INICIAL ? `Vale hoy: ${euros(valor)}${f.isin ? ` (${partes(m.unidades)} participaciones)` : ""}\nHas puesto: ${euros(m.euros)}` : f.isin ? explicar(m) : euros(m.euros);
  if ((await preguntar(nombre, texto, ["Apuntar"])) !== 0) return;
  delete m.precio;
  await apuntado(await cartera.apuntar(estado, Object.assign(m, { nombre }), { inversion }), nombre);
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
    try {
      const tiene = x.isin ? leerPartes(textos[0], true) : leerCantidad(textos[0], true);
      const puesto = leerCantidad(textos[1], true);
      if (tiene === null || puesto === null) throw new Error("No dejes ninguno en blanco.");
      const m = { dia: hoy(), que: inv.CORRECCION, nombre: x.nombre, euros: lib.redondear(puesto - x.puesto), unidades: x.isin ? Math.round((tiene - x.unidades) * 1e6) / 1e6 : 0, exacto: inv.EXACTO };
      const datos = m.euros || m.unidades ? await cartera.apuntar(estado, m, x.isin ? {} : { valor: tiene }) : await cartera.ponerValor(estado, x, tiene);
      return await apuntado(datos, x.nombre);
    } catch (e) {
      if (e.estado || e.codigo) throw e;
      await ui.avisarError(e.message);
    }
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
  const extra = {};
  let cambios;
  if (m.que === inv.INICIAL) {
    const vale = lib.redondear(x.isin ? m.unidades * (x.precio || 0) : x.precio || 0);
    // Lo puesto igual a lo que vale es que no se sabía: en blanco, sigue igual.
    const antes = [enTexto(vale), x.isin && !estimadas ? enTexto(m.unidades) : "", estimadas && Math.abs(m.euros - vale) < 0.01 ? "" : enTexto(m.euros)];
    const p = await pedirLoQueHay(x.nombre, !!x.isin, { escrito: x.isin ? antes : [antes[0], antes[2]], mensaje: x.isin
      ? "Cambia lo que esté mal. Si pones las participaciones, mandan sobre los euros." : "Cambia lo que esté mal: lo que vale hoy en total y lo que habías puesto." });
    if (!p) return;
    const igual = p.unidades === null && p.euros === vale;
    const unidades = !x.isin ? 0 : p.unidades !== null ? p.unidades : igual ? m.unidades : x.precio ? Math.round((p.euros / x.precio) * 1e6) / 1e6 : null;
    if (unidades === null) return decir("No sé el precio", "Ahora mismo no puedo ver el precio. Pon las participaciones, o prueba más tarde.");
    const valor = x.isin ? lib.redondear(unidades * (x.precio || 0)) : p.euros;
    cambios = { dia: m.dia, unidades, euros: p.puesto !== null ? p.puesto : igual ? m.euros : valor, exacto: x.isin && p.unidades === null ? inv.ESTIMADO.unidades : inv.EXACTO };
    if (!x.isin && valor !== x.precio) {
      extra.valor = valor;
      // Si se dio de alta en el último mes, el error no es algo ganado ni perdido.
      if (m.dia >= inv.inicioUltimoMes(hoy())) extra.inicio = lib.redondear((x.inicio || 0) + valor - (x.precio || 0));
    }
  } else {
    const signo = m.que === inv.VENTA ? -1 : 1;
    const [e, u] = [Math.abs(m.euros), Math.abs(m.unidades)];
    const p = await pedirMovimiento(`${m.que} · ${x.nombre}`, x.isin ? "Cambia lo que esté mal. Lo que dejes en blanco lo calculo con el precio de ese día." : "Cambia lo que esté mal.",
      { conPartes: !!x.isin, dia: m.dia, escrito: [estimados ? "" : enTexto(e), x.isin && !estimadas ? enTexto(u) : ""] });
    if (!p) return;
    let r = { euros: p.euros, unidades: 0, exacto: inv.EXACTO };
    if (x.isin) {
      const igual = p.dia === m.dia && (estimadas ? p.unidades === null && p.euros === e : estimados && p.euros === null && p.unidades === u);
      r = igual ? { euros: e, unidades: u, exacto: m.exacto } : inv.completarMovimiento(p, await serieDe(x, p.dia), x.precio);
      if (!r) return decir("No sé el precio", "Ahora mismo no puedo ver el precio. Pon los euros y las participaciones, o prueba más tarde.");
    } else if (p.euros !== e) extra.valor = lib.redondear((x.precio || 0) + signo * (p.euros - e));
    cambios = { dia: p.dia, euros: signo * r.euros, unidades: signo * r.unidades, exacto: r.exacto };
  }
  const tiene = x.isin ? inv.calcular(estado, hoy()).inversiones.find((i) => i.nombre === x.nombre).unidades - m.unidades + cambios.unidades : extra.valor || 0;
  if (tiene < -0.001) return decir("No puede ser", "Con ese cambio habrías vendido más de lo que tienes.");
  if (["dia", "euros", "unidades", "exacto"].every((k) => cambios[k] === m[k]) && extra.valor === undefined) return;
  const queda = `${euros(cambios.euros)}${x.isin ? ` · ${partes(cambios.unidades)} participaciones` : ""}`;
  if ((await preguntar(`${m.que} · ${x.nombre}`, `Queda así:\n${queda}\n${inv.diaLargo(cambios.dia)}${m.que === inv.INICIAL ? "\n\nLos euros son lo que habías puesto." : ""}`, ["Guardar"])) !== 0) return;
  await apuntado(await cartera.editar(m.id, cambios, extra), x.nombre, "Guardado");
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
  if (e.enlazada) return decir("Ya está enlazada", `La pestaña «${e.hoja}» ya coge el total de Cartera.`);
  if (e.falta) return decir("No se puede enlazar", e.falta);
  const desde = lib.nombreMes(`${e.anio}-${String(e.mes).padStart(2, "0")}`).toLowerCase();
  const ok = await preguntar(`Enlazar con «${e.hoja}»`, `Desde ${desde}, la línea INVERSIONES tendrá el total de Cartera a precio de hoy, y lo que aportes se restará de tus cuentas ese mes.\n\n` +
    `${e.plan.otras.length ? `Dejan de sumar, porque ya van en Cartera: ${e.plan.otras.join(", ")}. Comprueba antes que las has apuntado todas.\n\n` : ""}Los meses anteriores no cambian. Guardo las fórmulas de ahora por si hay que volver atrás.`, ["Enlazar"]);
  if (ok !== 0) return;
  await cartera.enlazar(e);
  await decir("Enlazado", `Mira la pestaña «${e.hoja}» del Excel: INVERSIONES ya sale de Cartera.`);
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
      const ok = await preguntar("Tus inversiones", "Voy a añadir tres pestañas a tu Excel: Cartera, Aportaciones y Evolución. Las que ya tienes no se tocan. Tarda menos de un minuto.", ["Crearlas"]);
      if (ok !== 0) return;
      await cartera.crear(hoy());
      continue;
    }
    const accion = await menu(estado);
    if (!accion) return;
    await accion();
  }
}

try {
  await main();
} catch (e) {
  await decir("No he podido terminar", `${e.message}\n\nVuelve a abrir Gastos-Invertir para ver lo que se ha guardado.`);
}
ui.volver();
Script.complete();

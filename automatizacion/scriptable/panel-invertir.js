// panel-invertir.js — las reglas para apuntar y corregir inversiones, sin pantallas. Las usan el panel y Gastos-Invertir.
// Lo que se pide desde el panel se anota antes en el iPhone: si se corta a medias, se termina la próxima vez sin apuntarlo dos veces.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const bolsa = importModule("gastos-bolsa");
const cartera = importModule("gastos-cartera");
const botes = importModule("gastos-botes");
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");

const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");
const partes = (n) => lib.formatoNumero(n, 6).replace(/,?0+$/, "");
// Lo que tiene que arreglar quien lo escribe: repetirlo igual no sirve de nada.
const noVale = (mensaje, titulo = "No puede ser") => Object.assign(new Error(mensaje), { noVale: true, titulo });
const sinPrecio = (que) => noVale(`Ahora mismo no puedo ver el precio. Pon ${que}, o prueba más tarde.`, "No sé el precio");

// Un número mayor que 0 (o 0, si se admite); null si está en blanco.
function leerCantidad(texto, cero = false) {
  if (!texto) return null;
  const n = lib.parseNumero(texto);
  if (n < 0 || (n === 0 && !cero)) throw noVale("Tiene que ser más de 0.");
  return n;
}

// Las participaciones llevan tres decimales a menudo: «1,234» es 1,234 y no mil doscientas.
function leerPartes(texto, cero = false) {
  return leerCantidad(/^\d+[.,]\d+$/.test(texto) ? `${texto.replace(",", ".")}0000`.replace(".", ",") : texto, cero);
}

function explicar(m) {
  if (m.exacto === inv.EXACTO) return `${euros(m.euros)} · ${partes(m.unidades)} participaciones`;
  const precio = `a ${euros(m.precio)}${m.diaPrecio ? `, el precio del ${inv.diaCorto(m.diaPrecio)}` : ""}`;
  const provisional = m.exacto.endsWith(inv.PENDIENTE) ? " Aún no ha salido el precio de ese día: se corregirá solo." : "";
  return (m.exacto.startsWith(inv.ESTIMADO.unidades) ? `${euros(m.euros)} ≈ ${partes(m.unidades)} participaciones` : `${partes(m.unidades)} participaciones ≈ ${euros(m.euros)}`) +
    ` ${precio}.${provisional}`;
}

async function serieDe(x, dia, hoy) {
  if (!x.simbolo) return null;
  return (await bolsa.series([x.simbolo], inv.rangoDesde(dia, hoy)))[x.simbolo];
}

function laDe(estado, nombre) {
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, nombre));
  if (!x) throw noVale(`«${nombre}» ya no está en tu Excel.`);
  return x;
}
const calculada = (estado, x, hoy) => inv.calcular(estado, hoy).inversiones.find((i) => i.nombre === x.nombre);

function comprobar(p, conPartes, hoy) {
  if (!/^\d{4}-\d\d-\d\d$/.test(p.dia || "") || p.dia > hoy) throw noVale("Pon el día. No puede ser futuro.");
  if (p.euros === null && p.unidades === null) throw noVale(conPartes ? "Pon los euros o las participaciones." : "Pon los euros.");
}

// ---- Cada cosa que se puede pedir: { ...lo escrito, con los números ya leídos } → un plan, sin escribir nada.
// tipo: qué hay que hacer con él (ejecutar); texto: cómo se cuenta.

async function mover(estado, p, hoy) {
  const vender = p.que === "vender";
  const x = laDe(estado, p.nombre);
  comprobar(p, !!x.isin, hoy);
  const signo = vender ? -1 : 1;
  let m = { euros: p.euros, unidades: 0, exacto: inv.EXACTO };
  if (x.isin) {
    m = inv.completarMovimiento(p, await serieDe(x, p.dia, hoy), x.precio);
    if (!m) throw sinPrecio("los euros y las participaciones");
    const tiene = calculada(estado, x, hoy).unidades;
    if (vender && m.unidades > tiene + 0.001) throw noVale(`Según el Excel tienes ${partes(tiene)} participaciones y esto son ${partes(m.unidades)}. Si no cuadra, usa «Corregir».`);
  } else if (p.euros === null) throw noVale("Pon los euros.");
  else if (vender && p.euros > (x.precio || 0)) throw noVale(`Según el Excel vale ${euros(x.precio || 0)}. Si no cuadra, usa «Corregir».`);
  const detalle = x.isin ? explicar(m) : euros(m.euros);
  const que = vender ? inv.VENTA : inv.APORTACION;
  return { tipo: "apuntar", nombre: x.nombre, detalle, texto: `${que} · ${x.nombre}: ${detalle}`,
    movimiento: { dia: p.dia, que, nombre: x.nombre, euros: signo * m.euros, unidades: signo * m.unidades, exacto: m.exacto },
    extra: x.isin ? {} : { valor: lib.redondear((x.precio || 0) + signo * m.euros) } };
}

function nombreLibre(estado, escrito, suyo = null) {
  const nombre = inv.limpiarNombre(escrito);
  if (!nombre) throw noVale("Ponle un nombre.");
  if (estado.inversiones.some((x) => x.nombre !== suyo && inv.mismoNombre(x.nombre, nombre))) throw noVale(`Ya hay una que se llama «${nombre}».`);
  return nombre;
}

// p: { isin, simbolo, fondo, nombre, donde, tenia, euros, unidades, puesto, dia }. serie: la suya, si ya se ha pedido.
async function nueva(estado, p, hoy, serie = null) {
  // Una fila sin ningún apunte es una que se quedó a medias: se aprovecha.
  const suelta = estado.inversiones.find((x) => inv.mismoNombre(x.nombre, inv.limpiarNombre(p.nombre)) && x.isin === (p.isin || "") && !estado.movimientos.some((m) => inv.mismoNombre(m.nombre, x.nombre)));
  const nombre = suelta ? suelta.nombre : nombreLibre(estado, p.nombre);
  const ya = p.isin && estado.inversiones.find((x) => x.isin === p.isin && x !== suelta && (inv.esIsin(p.isin) || x.simbolo === p.simbolo)); // sin ISIN de verdad, el símbolo limpiado puede coincidir con otro
  if (ya) throw noVale(`Ya la tienes: es «${ya.nombre}». Apúntalo ahí con «Aportar».`);
  const dia = p.tenia ? hoy : p.dia;
  if (p.tenia && p.euros === null && p.unidades === null) throw noVale("Pon cuánto tienes hoy.");
  comprobar({ ...p, dia }, !!p.isin, hoy);
  if (!p.isin && p.euros === null) throw noVale("Pon los euros.");
  if (p.isin && (!serie || dia < serie.puntos[0].dia)) serie = await serieDe(p, dia, hoy);
  if (p.isin && !serie) throw noVale("Ahora mismo no puedo ver su precio. Prueba más tarde.", "No sé el precio");
  const ultimo = p.isin && serie.puntos[serie.puntos.length - 1];
  let m;
  let valor;
  if (p.tenia) {
    // Con las dos cosas mandan las participaciones: los euros cambian cada día.
    const unidades = !p.isin ? 0 : p.unidades === null ? Math.round((p.euros / ultimo.precio) * 1e6) / 1e6 : p.unidades;
    valor = p.isin ? unidades * ultimo.precio : p.euros;
    m = { que: inv.INICIAL, unidades, euros: lib.redondear(p.puesto === null ? valor : p.puesto), exacto: p.isin && p.unidades === null ? inv.ESTIMADO.unidades : inv.EXACTO };
  } else {
    m = { que: inv.APORTACION, ...(p.isin ? inv.completarMovimiento(p, serie, ultimo.precio) : { euros: p.euros, unidades: 0, exacto: inv.EXACTO }) };
    valor = m.euros;
  }
  const inversion = { nombre, fondo: p.fondo || "", isin: p.isin, donde: inv.limpiarNombre(p.donde), simbolo: p.simbolo, precio: ultimo ? ultimo.precio : valor, dia: ultimo ? ultimo.dia : dia };
  // Una sin ISIN comprada en el último mes empieza en 0; si ya se tenía, en lo que vale hoy.
  inversion.inicio = p.isin || p.tenia || dia < inv.inicioUltimoMes(hoy) ? inversion.precio : 0;
  const detalle = p.tenia ? `Vale hoy: ${euros(valor)}${p.isin ? ` (${partes(m.unidades)} participaciones)` : ""}\nHas puesto: ${euros(m.euros)}` : p.isin ? explicar(m) : euros(m.euros);
  return { tipo: "apuntar", nombre, detalle, texto: `Nueva inversión · ${nombre}: ${euros(valor)}`,
    movimiento: { dia, que: m.que, nombre, euros: m.euros, unidades: m.unidades, exacto: m.exacto }, extra: suelta ? (p.isin ? {} : { valor }) : { inversion } };
}

// p: { nombre, euros o unidades: lo que hay de verdad, puesto }.
function corregir(estado, p, hoy) {
  const x = calculada(estado, laDe(estado, p.nombre), hoy);
  const tiene = x.isin ? p.unidades : p.euros;
  if (tiene === null || p.puesto === null) throw noVale("No dejes ninguno en blanco.");
  const m = { dia: hoy, que: inv.CORRECCION, nombre: x.nombre, euros: lib.redondear(p.puesto - x.puesto), unidades: x.isin ? Math.round((tiene - x.unidades) * 1e6) / 1e6 : 0, exacto: inv.EXACTO };
  const texto = `Corregido · ${x.nombre}: ${x.isin ? `${partes(tiene)} participaciones` : euros(tiene)}, puesto ${euros(p.puesto)}`;
  if (m.euros || m.unidades) return { tipo: "apuntar", nombre: x.nombre, texto, movimiento: m, extra: x.isin ? {} : { valor: tiene } };
  return x.isin ? { tipo: "nada", nombre: x.nombre, texto: "Ya estaba así" } : { tipo: "valor", nombre: x.nombre, texto, valor: tiene };
}

const elApunte = (estado, id) => {
  const m = estado.movimientos.find((o) => o.id === id);
  if (!m) throw noVale("Ese apunte ya no está en el Excel.");
  return m;
};

// p: { movimiento: su id, euros, unidades, puesto, dia, sinTocar: las cantidades siguen como estaban }.
async function editar(estado, p, hoy) {
  const m = elApunte(estado, p.movimiento);
  const x = laDe(estado, m.nombre);
  if (m.que === inv.CORRECCION) throw noVale("Una corrección no se edita: bórrala o corrige otra vez.");
  const extra = {};
  let cambios;
  if (m.que === inv.INICIAL) {
    if (p.euros === null && p.unidades === null) throw noVale("Pon cuánto tienes hoy.");
    if (!x.isin && p.euros === null) throw noVale("Pon los euros.");
    const igual = p.sinTocar && p.unidades === null;
    const unidades = !x.isin ? 0 : p.unidades !== null ? p.unidades : igual ? m.unidades : x.precio ? Math.round((p.euros / x.precio) * 1e6) / 1e6 : null;
    if (unidades === null) throw sinPrecio("las participaciones");
    const valor = x.isin ? lib.redondear(unidades * (x.precio || 0)) : p.euros;
    cambios = { dia: m.dia, unidades, euros: p.puesto !== null ? p.puesto : igual ? m.euros : valor, exacto: x.isin && p.unidades === null ? inv.ESTIMADO.unidades : inv.EXACTO };
    if (!x.isin && !igual && valor !== x.precio) {
      extra.valor = valor;
      // Si se dio de alta en el último mes, el error no es algo ganado ni perdido.
      if (m.dia >= inv.inicioUltimoMes(hoy)) extra.inicio = lib.redondear((x.inicio || 0) + valor - (x.precio || 0));
    }
  } else {
    comprobar(p, !!x.isin, hoy);
    if (!x.isin && p.euros === null) throw noVale("Pon los euros.");
    const signo = m.que === inv.VENTA ? -1 : 1;
    const [e, u] = [Math.abs(m.euros), Math.abs(m.unidades)];
    let r = { euros: p.euros, unidades: 0, exacto: inv.EXACTO };
    if (x.isin) {
      r = p.dia === m.dia && p.sinTocar ? { euros: e, unidades: u, exacto: m.exacto } : inv.completarMovimiento(p, await serieDe(x, p.dia, hoy), x.precio);
      if (!r) throw sinPrecio("los euros y las participaciones");
    } else if (p.euros !== e) extra.valor = lib.redondear((x.precio || 0) + signo * (p.euros - e));
    cambios = { dia: p.dia, euros: signo * r.euros, unidades: signo * r.unidades, exacto: r.exacto };
  }
  const tiene = x.isin ? calculada(estado, x, hoy).unidades - m.unidades + cambios.unidades : extra.valor || 0;
  if (tiene < -0.001) throw noVale("Con ese cambio habrías vendido más de lo que tienes.");
  if (igualQue(m, cambios) && extra.valor === undefined) return { tipo: "nada", nombre: x.nombre, texto: "Ya estaba así" };
  const detalle = `${euros(cambios.euros)}${x.isin ? ` · ${partes(cambios.unidades)} participaciones` : ""}\n${inv.diaLargo(cambios.dia)}`;
  return { tipo: "editar", id: m.id, nombre: x.nombre, detalle, texto: `Cambiado · ${x.nombre}: ${detalle.replace("\n", " · ")}`, cambios, extra };
}
const igualQue = (m, cambios) => ["dia", "euros", "unidades", "exacto"].every((k) => cambios[k] === m[k]);

function borrar(estado, p) {
  const m = elApunte(estado, p.movimiento);
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, m.nombre));
  // El valor de una sin ISIN no sale de los apuntes: cómo tiene que quedar, por si se corta con el apunte ya borrado.
  const valor = x && !x.isin && (m.que === inv.APORTACION || m.que === inv.VENTA) ? lib.redondear((x.precio || 0) - m.euros) : null;
  const unico = !!x && estado.movimientos.filter((o) => inv.mismoNombre(o.nombre, m.nombre)).length === 1; // se va también su fila de Cartera
  return { tipo: "borrar", id: m.id, nombre: m.nombre, valor, unico, desde: inv.diaReal(estado, m), texto: `Borrado · ${m.nombre}: ${m.que} de ${euros(m.euros)}` };
}

function renombrar(estado, p) {
  const x = laDe(estado, p.nombre);
  const nuevo = { nombre: nombreLibre(estado, p.nuevoNombre, x.nombre), donde: inv.limpiarNombre(p.donde) };
  if (nuevo.nombre === x.nombre && nuevo.donde === x.donde) return { tipo: "nada", nombre: x.nombre, texto: "Ya estaba así" };
  return { tipo: "renombrar", antes: x.nombre, nuevo, nombre: nuevo.nombre, texto: nuevo.nombre === x.nombre ? `${x.nombre}: ${nuevo.donde || "sin sitio"}` : `${x.nombre} ahora se llama ${nuevo.nombre}` };
}

const REGLAS = { aportar: mover, vender: mover, nueva, corregir, editar, borrar, renombrar };
async function preparar(estado, p, hoy, serie) {
  if (!Object.hasOwn(REGLAS, p.que)) throw noVale("No sé qué hay que hacer.");
  return REGLAS[p.que](estado, p, hoy, serie);
}

// Escribe el plan en el Excel. Devuelve las inversiones ya calculadas, o null si no había nada que cambiar. suya: la cartera de quien sea (gastos-cartera).
async function ejecutar(estado, plan, suya = cartera) {
  if (plan.tipo === "apuntar") return suya.apuntar(estado, plan.movimiento, plan.extra);
  if (plan.tipo === "valor") return suya.ponerValor(estado, laDe(estado, plan.nombre), plan.valor);
  if (plan.tipo === "editar") return suya.editar(plan.id, plan.cambios, plan.extra);
  if (plan.tipo === "borrar") return suya.borrar(plan.id);
  if (plan.tipo === "renombrar") return suya.renombrar(plan.antes, plan.nuevo);
  return null;
}

// ---- Lo pedido desde el panel (panel-cola)
function leerPedido(p) {
  const leer = (f, texto, cero) => {
    try {
      return f(String(texto || "").trim(), cero);
    } catch (e) {
      throw noVale(e.message);
    }
  };
  if (p.que === "borrar" || p.que === "renombrar") return p; // no usan las cantidades: lo que haya escrito da igual
  const cero = p.que === "corregir";
  return { ...p, euros: leer(leerCantidad, p.euros, cero), unidades: leer(leerPartes, p.unidades, cero), puesto: leer(leerCantidad, p.puesto, cero) };
}

// Lo que había antes de escribir un plan. Con ello se sabe si llegó al Excel y se puede deshacer sin tocar lo que se haya apuntado después.
function comoEstaba(estado, plan) {
  const m = estado.movimientos.find((o) => o.id === plan.id);
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, plan.tipo === "renombrar" ? plan.antes : plan.nombre));
  return { nombre: x ? x.nombre : null, donde: x ? x.donde : null, valor: x && !x.isin ? x.precio || 0 : null, inicio: x && !x.isin ? x.inicio || 0 : null,
    movimiento: m ? { dia: m.dia, euros: m.euros, unidades: m.unidades, exacto: m.exacto } : null };
}

// ¿El apunte es ya el del plan? Si llevaba un precio provisional, puede que después se haya puesto el bueno: cuenta lo escrito.
function esElDelPlan(m, cambios) {
  if (igualQue(m, cambios)) return true;
  if (!cambios.exacto.endsWith(inv.PENDIENTE) || m.dia !== cambios.dia) return false;
  const fija = cambios.exacto.startsWith(inv.ESTIMADO.unidades) ? "euros" : "unidades";
  return m[fija] === cambios[fija];
}

// Si el Excel ya tiene lo de este plan, entero o a medias (se cortó al escribirlo), lo que falta para terminarlo; si no, null. Solo reconoce lo que
// dejó él: lo que se haya cambiado después no se toca. Lo que falta devuelve true si no se puede saber si el valor de una sin ISIN es el bueno.
function rematar(estado, plan, suya) {
  const previo = plan.previo || comoEstaba(estado, plan);
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, plan.nombre));
  const ahora = x && !x.isin ? x.precio || 0 : null;
  const terminar = (valor, desde, conHistoria = false) => async () => {
    const falta = typeof valor === "number" && ahora !== null && ahora !== valor;
    if (falta && ahora === previo.valor) await suya.ponerValor(estado, x, valor, desde, conHistoria);
    else await suya.actualizar({ estado, desde });
    return falta && ahora !== previo.valor;
  };
  if (plan.tipo === "apuntar") return estado.movimientos.some((m) => m.id === plan.movimiento.id) ? terminar(plan.extra.valor, plan.movimiento.dia) : null;
  if (plan.tipo === "editar") {
    const m = estado.movimientos.find((o) => o.id === plan.id);
    const { valor } = plan.extra;
    if (!m || !previo.movimiento) return null;
    const entero = esElDelPlan(m, plan.cambios) && (!igualQue(m, previo.movimiento) || (valor !== undefined && ahora === valor));
    const soloElDia = !entero && plan.cambios.dia !== previo.movimiento.dia && igualQue(m, { ...previo.movimiento, dia: plan.cambios.dia });
    if (!entero && !soloElDia) return null;
    if (soloElDia || (valor !== undefined && (ahora === previo.valor || ahora === valor))) {
      // Antes de llegar al valor: si es otro, se cambió después y se le suma la diferencia.
      const extra = valor === undefined ? {} : ahora === previo.valor || ahora === valor ? plan.extra : { valor: lib.redondear(ahora + valor - previo.valor) };
      return async () => { await suya.editar(plan.id, plan.cambios, extra, previo.movimiento.dia); return false; };
    }
    return terminar(valor, [previo.movimiento.dia, m.dia].sort()[0]);
  }
  if (plan.tipo === "borrar" && !estado.movimientos.some((m) => m.id === plan.id)) {
    if (plan.unico && x && !estado.movimientos.some((m) => inv.mismoNombre(m.nombre, plan.nombre))) return async () => { await suya.quitarInversion(plan.nombre, plan.desde); return false; };
    return terminar(plan.valor, plan.desde, true);
  }
  if (plan.tipo === "valor" && x && ahora === plan.valor && ahora !== previo.valor) return terminar(plan.valor);
  if (plan.tipo === "renombrar" && x && x.nombre === plan.nombre) {
    if (x.donde === plan.nuevo.donde) return terminar();
    if (plan.antes === plan.nombre || estado.inversiones.some((i) => i.nombre === plan.antes)) return null;
    return x.donde === previo.donde ? async () => { await suya.renombrar(x.nombre, plan.nuevo); return false; } : terminar(); // faltaba el sitio
  }
  return null;
}

// Un pedido de la cola: lo escribe y devuelve cómo se cuenta. anotarPlan lo guarda antes en el iPhone.
// distinto: se ha corregido después de hacer el plan; descartado: ya no se quiere. Si el plan había llegado al Excel no se deshace: se termina y se
// dice, para cambiarlo o borrarlo como cualquier otro.
// pedido.quien: de quién es; los de antes no lo llevan y son de la primera persona. Si aún no tiene pestañas, se crean con su primera inversión.
async function hacer(x, anotarPlan, decir = async () => {}) {
  const quien = x.pedido.quien || "persona1";
  const suya = cartera.de(quien);
  const hoy = inv.diaDe(new Date());
  let donde = "";
  const paso = async (cual, texto) => { donde = cual; await decir(texto); };
  try {
    return await graph.conPlazo(120, async () => {
      const texto = await hacerlo(x, anotarPlan, { suya, quien, hoy, paso });
      return texto === null ? null : `${texto}${await enlazarSiFalta(suya, hoy, paso)}`;
    });
  } catch (e) {
    if (donde && !e.noVale) e.paso = donde;
    throw e;
  }
}

async function empezar(suya, hoy, paso) {
  if (perfilMod.config().soy !== 2) { // en el OneDrive de otra persona no se puede
    await paso("al guardar la copia", "Guardando una copia de tu Excel…");
    await botes.copiar();
  }
  await paso("al añadir las pestañas", "Añadiendo sus pestañas a tu Excel…");
  await suya.crear(hoy, { seguir: true });
  await paso("al apuntarlo", "Guardando en tu Excel…");
  return suya.leer();
}

// Recién creadas, que la hoja del año las cuente. Si no se puede ahora, sigue el panel la próxima vez: lo apuntado ya está.
async function enlazarSiFalta(suya, hoy, paso) {
  if (!(await suya.porSeguir())) return "";
  await paso("", "Enlazando con la hoja del año…");
  const pudo = await suya.enlazarSolo(hoy).catch((e) => !e.noVale);
  return pudo ? "" : ". Para que cuente en la hoja del año, toca «Enlazar con la pestaña del año» en Ajustes";
}

async function hacerlo({ id, pedido, plan, distinto, descartado }, anotarPlan, { suya, quien, hoy, paso }) {
  const contar = (p) => `${p.texto}${quien === perfilMod.perfil().modo ? "" : ` (${perfilMod.config()[quien]})`}`;
  let estado = await suya.leer().catch((e) => { if (e.codigo !== "sinTabla" || pedido.que !== "nueva" || !pedido.quien) throw e; return null; });
  if (!estado) {
    if (descartado) return null;
    estado = await empezar(suya, hoy, paso);
  }
  const falta = plan && rematar(estado, plan, suya);
  let duda = "";
  if (falta) {
    duda = (await falta()) ? `. El valor de «${plan.nombre}» ha cambiado entre medias: comprueba que es el bueno` : "";
    if (!distinto) return `${contar(plan)}${duda}`;
    if (descartado || plan.tipo === "apuntar") return `Esto ya había llegado a tu Excel: ${contar(plan)}. ${plan.tipo === "borrar" ? "" : "Si no es lo que querías, cámbialo tocando la inversión"}${duda}`;
    estado = await suya.leer();
    if (plan.tipo === "renombrar") pedido = { ...pedido, nombre: plan.nombre }; // ya se llama así
  }
  if (distinto) {
    // De una nueva pudo quedarse solo su fila, sin ningún apunte.
    const sola = plan && plan.tipo === "apuntar" && plan.previo && plan.previo.nombre === null && estado.inversiones.find((x) => inv.mismoNombre(x.nombre, plan.nombre));
    if (sola && !estado.movimientos.some((m) => inv.mismoNombre(m.nombre, sola.nombre))) {
      await suya.quitarInversion(sola.nombre, plan.movimiento.dia);
      estado = await suya.leer();
    }
    if (descartado) return null;
  }
  const nuevo = await preparar(estado, leerPedido(pedido), hoy);
  if (nuevo.movimiento) nuevo.movimiento.id = id;
  nuevo.previo = comoEstaba(estado, nuevo);
  // Una fila suelta que dejó el intento anterior no estaba antes.
  if (plan && plan.previo && plan.previo.nombre === null && inv.mismoNombre(plan.nombre, nuevo.nombre)) nuevo.previo.nombre = null;
  await anotarPlan(nuevo);
  await ejecutar(estado, nuevo, suya);
  return `${contar(nuevo)}${duda}`;
}

// El fondo de un ISIN, para dar de alta una inversión. Si no es un ISIN se busca por nombre y devuelve { lista }.
// Con el símbolo de una de esas coincidencias, devuelve el fondo como con un ISIN; en su casilla va el símbolo, que sirve igual de seña.
async function buscar(texto, inversiones, elegida) {
  const sinConexion = () => { throw noVale("No he podido buscarlo: no hay conexión o la bolsa no contesta. Prueba otra vez."); };
  let isin = inv.limpiarIsin(texto);
  let simbolo = null;
  if (elegida && elegida.simbolo) {
    simbolo = String(elegida.simbolo);
    isin = inv.limpiarIsin(simbolo);
  } else if (!inv.esIsin(isin)) {
    if (!String(texto).trim()) throw noVale("Escribe el ISIN o el nombre.");
    // Con pinta de ISIN (una sola palabra de unas 12 letras y números, con cifras) pero mal escrito: se dice, no se busca como nombre.
    if (!/\s/.test(String(texto).trim()) && /^[A-Z]{2}[A-Z0-9]{8,11}$/.test(isin) && /\d{2}/.test(isin)) throw noVale("Ese ISIN no está bien escrito. Cópialo otra vez de su ficha.");
    const lista = (await bolsa.encontrar(String(texto).trim()).catch(sinConexion)).map(({ simbolo: s, nombre, clase, bolsa: b }) => ({ simbolo: s, nombre, clase, bolsa: b }));
    if (!lista.length) throw noVale("No encuentro nada con eso. Prueba con su nombre en inglés o revisa el ISIN.");
    return { lista };
  }
  // Con símbolo se compara por él (limpiado como ISIN, «BRK-B» y «BRKB» salen igual); si la que ya hay no lo trae, por lo limpiado.
  const ya = inversiones.find((x) => (simbolo && x.simbolo ? x.simbolo === simbolo : x.isin === isin));
  if (ya) throw noVale(`Ya la tienes: es «${ya.nombre}». Si la tienes en dos sitios, apúntalo ahí con «Aportar».`);
  if (simbolo) {
    const serie = (await bolsa.series([simbolo], "3mo").catch(sinConexion))[simbolo];
    if (!serie || !serie.puntos.length) throw noVale("No encuentro el precio de esa. Prueba con otra de la lista o elige «No tiene ISIN» para poner su valor a mano.");
    const nombre = String(elegida.nombre || serie.nombre || simbolo);
    const p = serie.puntos[serie.puntos.length - 1];
    return { isin, simbolo, fondo: inv.nombreLargo(nombre), corto: inv.limpiarNombre(inv.nombreCorto(nombre)), precio: p.precio, dia: p.dia };
  }
  const f = await bolsa.buscar(isin).catch(sinConexion);
  if (!f) throw noVale("No encuentro el precio de ese ISIN. Compruébalo o elige «No tiene ISIN» para poner su valor a mano.");
  const p = f.serie.puntos[f.serie.puntos.length - 1];
  return { isin, simbolo: f.simbolo, fondo: inv.nombreLargo(f.nombre), corto: inv.limpiarNombre(inv.nombreCorto(f.nombre)), precio: p.precio, dia: p.dia };
}

module.exports = { leerCantidad, leerPartes, preparar, ejecutar, hacer, buscar };

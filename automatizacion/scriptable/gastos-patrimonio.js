// gastos-patrimonio.js — lo que se tiene y lo que se debe, con el nombre y el valor que ponga la persona. No cambia el dinero ni los
// gastos; el total con el dinero y las inversiones lo hace panel-datos. En el Excel, la pestaña «Patrimonio», una línea por cada valor; el último de cada cosa es el de ahora.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const cartera = importModule("gastos-cartera");
const botes = importModule("gastos-botes");
const perfilMod = importModule("gastos-perfil");

const HOJA = "Patrimonio";
const TABLA = "tblPatrimonio";
const NOTA = "Una línea por cada valor que pones en el iPhone. Lo que debes, en negativo. No cambia ninguna otra pestaña. Lo de la segunda persona lleva «persona2» en su ID.";
const COLUMNAS = [["Fecha", 80, "dd/mm/yyyy"], ["Nombre", 190, "@"], ["Valor", 110, cartera.SIGNO], ["ID de la cosa", 170, "@"], ["ID", 170, "@"]];
const MODOS = ["persona1", "persona2", "juntos"];
const GUARDADO = (modo) => `panel-${modo}`; // lo que enseña el panel al abrir (Gastos-Panel)
const SEGUNDA = "persona2·"; // así empieza el ID de lo que es de la segunda persona; lo demás, y lo escrito a mano sin ID, es de la primera
const DIAS = 62; // hasta aquí, la gráfica va por días; después, por meses
const MESES = 120;

const noVale = (mensaje) => Object.assign(new Error(mensaje), { noVale: true });
const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");

// ---- Leer
// libre: una tabla recién creada tiene una fila en blanco, y la primera va ahí.
function leerEstado({ valores, primera }) {
  const escritas = valores.map((v, i) => ({ fila: primera + i, dia: inv.diaDeSerial(v[0]), nombre: String(v[1]).trim(), valor: v[2], cosa: String(v[3]), id: String(v[4]) }))
    .filter((x) => x.nombre && x.dia && typeof x.valor === "number");
  // Una escrita a mano no dice de qué cosa es: de la que ya se llama así (si la tienen los dos, de la de la primera persona) o de una nueva.
  const suya = new Map();
  for (const x of escritas) if (x.cosa && (de(x.cosa) === "persona1" || !suya.has(x.nombre.toLowerCase()))) suya.set(x.nombre.toLowerCase(), x.cosa);
  const usadas = new Set(escritas.map((x) => x.cosa));
  const cosaDe = (nombre) => {
    if (suya.has(nombre)) return suya.get(nombre);
    let nueva = `mano·${nombre}`;
    while (usadas.has(nueva)) nueva += "·"; // la que se llamaba así ahora tiene otro nombre
    suya.set(nombre, nueva);
    return nueva;
  };
  const lineas = lib.conIdPropio(escritas.map((x) => (x.cosa ? x : { ...x, cosa: cosaDe(x.nombre.toLowerCase()), sinId: true })), (x) => [x.dia, x.nombre.toLowerCase(), x.valor]);
  return { lineas, libre: { [HOJA]: !valores.some((v) => v.some((x) => x !== "")) && primera } };
}
const leer = async () => leerEstado(await graph.leerCuerpo(TABLA));
const siHay = (p) => p.catch((e) => { if (e.codigo !== "sinTabla") throw e; return null; });

// Por orden de día; en el mismo, la de más abajo es la última.
const ordenar = (lineas) => lineas.slice().sort((a, b) => (a.dia === b.dia ? a.fila - b.fila : a.dia < b.dia ? -1 : 1));
const de = (cosa) => (cosa.startsWith(SEGUNDA) ? "persona2" : "persona1");
function cosasDe(lineas) {
  const cosas = new Map();
  for (const x of ordenar(lineas)) cosas.set(x.cosa, [...(cosas.get(x.cosa) || []), x]);
  return [...cosas].map(([id, suyas]) => ({ id, nombre: suyas[suyas.length - 1].nombre, valor: suyas[suyas.length - 1].valor, suyas }));
}

const sumarDias = (dia, n) => { const [a, m, d] = dia.split("-").map(Number); return lib.fechaLocalIso(new Date(a, m - 1, d + n, 12)).slice(0, 10); };
// Los días que salen en la gráfica desde uno hasta hoy: todos, o el último de cada mes.
function diasHasta(desde, hoy) {
  const dias = [];
  for (let d = desde; d <= hoy && dias.length <= DIAS; d = sumarDias(d, 1)) dias.push(d);
  if (dias.length <= DIAS) return { porMeses: false, dias };
  const [[a, m], [b, n]] = [desde, hoy].map((x) => x.split("-").map(Number));
  const cuantos = (b - a) * 12 + n - m;
  const finales = Array.from({ length: cuantos }, (_, i) => lib.fechaLocalIso(new Date(a, m + i, 0, 12)).slice(0, 10));
  return { porMeses: true, dias: finales.concat(hoy).slice(-MESES) };
}
// Entre dos valores se mantiene el anterior.
const valorEn = (suyas, dia) => suyas.reduce((n, x) => (x.dia <= dia ? x.valor : n), 0);
function grafica(cosas, hoy) {
  const primero = cosas.flatMap((c) => c.suyas.map((x) => x.dia)).sort()[0];
  const { porMeses, dias } = diasHasta(primero, hoy);
  return { porMeses, puntos: dias.map((dia) => ({ dia, total: lib.redondear(cosas.reduce((n, c) => n + valorEn(c.suyas, dia), 0)) })) };
}

// modo: de quién se mira; juntos, lo de los dos.
function paraPanel(estado, hoy, modo = "persona1") {
  const cosas = cosasDe(estado.lineas.filter((x) => x.dia <= hoy && (modo === "juntos" || de(x.cosa) === modo)));
  return { crear: true, total: lib.redondear(cosas.reduce((n, c) => n + c.valor, 0)), ...(cosas.length ? grafica(cosas, hoy) : { porMeses: false, puntos: [] }),
    cosas: cosas.map((c) => ({ id: c.id, de: de(c.id), nombre: c.nombre, valor: c.valor, ...grafica([c], hoy), valores: c.suyas.map(({ id, dia, valor }) => ({ clave: id, dia, valor })).reverse() })) };
}

// ---- Para el panel
const deUnaVez = (l) => l.unaVez("patrimonio", leer);
const pedir = async (l) => ((await l.hojasRecordadas()).includes(HOJA) ? deUnaVez(l) : null);
// crear: si se puede añadir algo. Lo primero lo añade la primera persona, que es quien puede hacer la copia.
async function leerPanel(ahora, l, modo = "persona1") {
  const estado = (await l.nombresHojas()).includes(HOJA) ? await siHay(deUnaVez(l)) : null;
  return estado ? paraPanel(estado, lib.fechaLocalIso(ahora).slice(0, 10), modo) : { cosas: [], total: 0, puntos: [], crear: perfilMod.config().soy !== 2 };
}

// ---- Escribir
function leerValor({ valor, debe }) {
  let n;
  try {
    n = lib.redondear(Math.abs(lib.parseNumero(String(valor || ""))));
  } catch (e) {
    throw noVale("Pon cuánto vale.");
  }
  return debe && n ? -n : n;
}

async function preparar(paso) {
  const hojas = await graph.leerNombresHojas();
  const estado = hojas.includes(HOJA) ? await siHay(leer()) : null;
  if (estado) return estado;
  const { soy, persona1 } = perfilMod.config();
  if (soy === 2) throw noVale(`Lo primero del patrimonio tiene que ponerlo ${persona1} desde su iPhone.`);
  await paso("al guardar la copia", "Guardando una copia de tu Excel…");
  await botes.copiar();
  await paso("al añadir la pestaña", "Añadiendo la pestaña «Patrimonio» a tu Excel…");
  await botes.crearPestanas(hojas, [[HOJA, TABLA, NOTA, COLUMNAS]]);
  await paso("al apuntarlo", "Guardando en tu Excel…");
  return leer();
}

// Todo se puede repetir: parte de cómo está el Excel y solo escribe lo que falte. Devuelve las líneas que quedan.
async function poner(estado, { cosa, nombre, valor, dia, id }) {
  const suyas = estado.lineas.filter((x) => x.cosa === cosa);
  const otras = suyas.filter((x) => x.nombre !== nombre);
  if (otras.length) await cartera.escribirSeguidas(HOJA, "B", "B", otras.map((x) => ({ fila: x.fila, valores: [nombre] })));
  let lineas = estado.lineas.map((x) => (x.cosa === cosa ? { ...x, nombre } : x));
  const esta = suyas.find((x) => x.id === id) || ordenar(suyas).reverse().find((x) => x.dia === dia); // de cada día, uno
  if (esta) {
    if (esta.dia !== dia || esta.valor !== valor) await graph.escribirRango(HOJA, `A${esta.fila}:C${esta.fila}`, { values: [[inv.serial(dia), null, valor]] });
    lineas = lineas.map((x) => (x.id === esta.id ? { ...x, dia, valor } : x));
  } else {
    // Solo ha cambiado el nombre: sin otra línea igual.
    if (suyas.length && valorEn(ordenar(suyas), dia) === valor && suyas.some((x) => x.dia <= dia)) return lineas;
    await cartera.anadir(estado, HOJA, TABLA, [[inv.serial(dia), nombre, valor, cosa, id]]);
    lineas = lineas.concat({ fila: Math.max(0, ...estado.lineas.map((x) => x.fila)) + 1, dia, nombre, valor, cosa, id });
  }
  return lineas;
}

async function quitar(estado, fuera) {
  let quedan = estado.lineas.slice();
  for (const x of fuera.sort((a, b) => b.fila - a.fila)) { // de abajo arriba: al borrar, suben las de debajo
    await cartera.quitarFila(HOJA, "E", quedan, x.fila);
    quedan = quedan.filter((o) => o !== x).map((o) => (o.fila > x.fila ? { ...o, fila: o.fila - 1 } : o));
  }
  return quedan;
}

// Un pedido de la cola (panel-cola). Devuelve cómo se cuenta.
async function hacer(x, anotarPlan, decir = async () => {}) {
  let donde = "";
  const paso = async (cual, texto) => { donde = cual; await decir(texto); };
  try {
    return await graph.conPlazo(120, () => hacerlo(x, anotarPlan, paso));
  } catch (e) {
    if (donde && !e.noVale) e.paso = donde;
    throw e;
  }
}
async function hacerlo({ id, pedido, plan, descartado }, anotarPlan, paso) {
  const { que } = pedido;
  const estado = que === "nuevo" && !descartado ? await preparar(paso) : await siHay(leer());
  if (!estado) {
    if (descartado) return null;
    throw noVale("Tu Excel ya no tiene la pestaña «Patrimonio».");
  }
  const cosas = cosasDe(estado.lineas);
  if (descartado) {
    // Ya no se quiere, pero pudo llegar: no se deshace solo, se dice.
    const llego = que === "borrar" ? !cosas.some((c) => c.id === pedido.cosa) : que === "quitar" ? !estado.lineas.some((l) => l.id === pedido.apunte) : estado.lineas.some((l) => l.id === id || (l.cosa === pedido.cosa && l.dia === pedido.dia && l.valor === leerValor(pedido)));
    return llego && plan ? `Esto ya había llegado a tu Excel: ${pedido.texto}. Si no es lo que querías, cámbialo en Patrimonio` : null;
  }
  let [lineas, texto] = [];
  // Las escritas a mano, o copiadas, con sus ids antes de cambiar nada: si se corta a medias, se sigue sabiendo cuál es cada una.
  const ponerIds = () => cartera.escribirSeguidas(HOJA, "D", "E", estado.lineas.filter((x) => x.sinId).map((x) => ({ fila: x.fila, valores: [x.cosa, x.id] })));
  if (que === "borrar" || que === "quitar") {
    const fuera = estado.lineas.filter((l) => (que === "borrar" ? l.cosa === pedido.cosa : l.id === pedido.apunte));
    await ponerIds();
    await anotarPlan({ que });
    lineas = await quitar(estado, fuera);
    texto = que === "borrar" ? `Borrado · ${pedido.nombre}` : `Borrado · un valor de ${pedido.nombre}`;
  } else {
    const nombre = String(pedido.nombre || "").trim();
    if (!nombre) throw noVale("Ponle un nombre.");
    const cosa = que !== "nuevo" ? pedido.cosa : pedido.duenio === "persona2" ? `${SEGUNDA}${id}` : id;
    if (que !== "nuevo" && !cosas.some((c) => c.id === cosa)) throw noVale(`«${nombre}» ya no está en tu Excel.`);
    if (cosas.some((c) => c.id !== cosa && de(c.id) === de(cosa) && inv.mismoNombre(c.nombre, nombre))) throw noVale(`Ya hay algo que se llama «${nombre}».`);
    const valor = leerValor(pedido);
    await ponerIds();
    await anotarPlan({ que });
    lineas = await poner(estado, { cosa, nombre, valor, dia: pedido.dia, id });
    texto = `${nombre}: ${valor < 0 ? `debes ${euros(-valor)}` : euros(valor)}`;
  }
  // Se ve ya en lo guardado del panel; leer el Excel otra vez va después, por detrás.
  for (const modo of MODOS) {
    const g = await io.leerResumen(GUARDADO(modo)).catch(() => null);
    if (g) io.guardarResumen({ ...g, patrimonio: paraPanel({ lineas }, lib.fechaLocalIso(new Date()).slice(0, 10), modo) }, GUARDADO(modo));
  }
  return texto;
}

module.exports = { HOJA, TABLA, leerEstado, paraPanel, pedir, leerPanel, hacer };

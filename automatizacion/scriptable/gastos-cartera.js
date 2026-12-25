// gastos-cartera.js — las pestañas Cartera, Aportaciones y Evolución del Excel: las crea, las lee y las pone al día.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const bolsa = importModule("gastos-bolsa");
const perfilMod = importModule("gastos-perfil");

const CARTERA = "Cartera";
const APORTACIONES = "Aportaciones";
const EVOLUCION = "Evolución";
const T = inv.TABLAS;
const CELDA_MES = "M2"; // día en que empieza el último mes
const ROTULO_MES = "Último mes, desde"; // en L2
const FILA_CARTERA = 26; // cabecera de la tabla: encima van los totales y la gráfica

const AZUL = "#1F3864";
const CLARO = "#EEF3FA";
const GRIS = "#7F7F7F";
const EUROS = '#,##0.00 "€"';
const SIGNO = '[Color10]+#,##0.00 "€";[Red]-#,##0.00 "€";0.00 "€"';
const PORCENTAJE = "[Color10]+0.0%;[Red]-0.0%;0.0%";
const FECHA = "dd/mm/yyyy";
const PARTES = "0.0000;-0.0000;"; // lo que no va por participaciones, en blanco

const esta = (c) => `${T.cartera}[[#This Row],[${c}]]`;
const suyos = (columna, mas = "") => `SUMIFS(${T.movimientos}[${columna}],${T.movimientos}[Inversión],${esta("Inversión")}${mas})`;
const delMes = (columna) => [inv.APORTACION, inv.VENTA]
  .map((que) => suyos(columna, `,${T.movimientos}[Fecha],">="&$M$2,${T.movimientos}[Qué],"${que}"`)).join("+");

// Cabecera, ancho y formato de cada columna. En Cartera, las cuentas son las mismas que en inv.calcular.
const COLUMNAS = {
  [CARTERA]: [["Inversión", 170], ["Nombre del fondo", 330], ["ISIN", 105], ["Dónde", 80], ["Participaciones", 95, PARTES], ["Has puesto", 90, EUROS], ["Precio", 80, EUROS], ["Fecha del precio", 95, FECHA],
    ["Valor hoy", 95, EUROS], ["Ganado", 90, SIGNO], ["Ganado %", 75, PORCENTAJE], ["Último mes", 90, SIGNO], ["Precio hace un mes", 100, EUROS], ["Símbolo", 100]],
  [APORTACIONES]: [["Fecha", 80, FECHA], ["Qué", 80], ["Inversión", 190], ["ISIN", 105], ["Euros", 90, EUROS], ["Participaciones", 95, "0.000000;-0.000000;"], ["Exacto", 130], ["ID", 130]],
  [EVOLUCION]: [["Fecha", 80, FECHA], ["Valor total", 95, EUROS], ["Has puesto", 95, EUROS]],
};

const ganadoUltimoMes = () => `=ROUND(${esta("Valor hoy")}-IF(${esta("ISIN")}="",1,${esta("Participaciones")}-(${delMes("Participaciones")}))*${esta("Precio hace un mes")}-(${delMes("Euros")}),2)`;

function filaCartera({ nombre, fondo = "", isin = "", donde = "", precio, dia, inicio, simbolo = "" }) {
  const conIsin = `${esta("ISIN")}=""`;
  return [nombre, fondo, isin, donde, `=${suyos("Participaciones")}`, `=${suyos("Euros")}`, precio, inv.serial(dia),
    `=ROUND(IF(${conIsin},${esta("Precio")},${esta("Participaciones")}*${esta("Precio")}),2)`,
    `=ROUND(${esta("Valor hoy")}-${esta("Has puesto")},2)`,
    `=IF(${esta("Has puesto")}>0,${esta("Ganado")}/${esta("Has puesto")},0)`,
    ganadoUltimoMes(),
    inicio, simbolo];
}

const filaMovimiento = (m, isin) => [inv.serial(m.dia), m.que, m.nombre, isin, m.euros, m.unidades, m.exacto, m.id];
const filaEvolucion = (e) => [inv.serial(e.dia), e.valor, e.puesto];

// ---- Crear las pestañas

const HOJAS = [[CARTERA, T.cartera, FILA_CARTERA], [APORTACIONES, T.movimientos, 4], [EVOLUCION, T.evolucion, 4]];

async function montarHoja(nombre, tabla, cabecera, hoy) {
  const columnas = COLUMNAS[nombre];
  const fin = lib.letraColumna(columnas.length);
  const poner = (rango, valores) => graph.escribirRango(nombre, rango, { formulas: valores });
  const fuente = (rango, f) => graph.darFormato(nombre, rango, "/font", f);
  await poner("A1:A2", [[nombre.toUpperCase()], [{ [CARTERA]: "Los precios se ponen solos desde el iPhone. Para apuntar algo, usa Gastos-Invertir.",
    [APORTACIONES]: "Una línea por cada cosa que apuntas en el iPhone. Venta resta. ≈ es lo calculado con el precio de ese día.",
    [EVOLUCION]: "Una línea al día. La añade el iPhone solo." }[nombre]]]);
  await fuente("A1", { bold: true, size: 18, color: AZUL });
  await fuente("A2", { color: GRIS });
  await poner(`A${cabecera}:${fin}${cabecera}`, [columnas.map((c) => c[0])]);
  for (let i = 0; i < columnas.length; i++) {
    const L = lib.letraColumna(i + 1);
    await graph.darFormato(nombre, `${L}:${L}`, "", { columnWidth: columnas[i][1] });
    if (columnas[i][2]) await graph.escribirRango(nombre, `${L}${cabecera + 1}`, { numberFormat: [[columnas[i][2]]] });
  }
  await graph.crearTabla(nombre, `A${cabecera}:${fin}${cabecera + 1}`, tabla, "TableStyleMedium2");
  await graph.darFormato(nombre, `A${cabecera}:${fin}${cabecera}`, "", { rowHeight: 32, wrapText: true, horizontalAlignment: "Center", verticalAlignment: "Center" });
  await graph.darFormato(nombre, `A${cabecera}:${fin}${cabecera}`, "/fill", { color: AZUL }); // el iPhone no pinta el estilo de la tabla
  await fuente(`A${cabecera}:${fin}${cabecera}`, { bold: true, color: "#FFFFFF" });
  if (nombre !== CARTERA) return;
  await poner("A4:E5", [["Valor total", "Has puesto", "Ganado desde el principio", "En porcentaje", "Ganado en el último mes"],
    [`=SUM(${T.cartera}[Valor hoy])`, `=SUM(${T.cartera}[Has puesto])`, "=ROUND(A5-B5,2)", "=IF(B5>0,C5/B5,0)", `=SUM(${T.cartera}[Último mes])`]]);
  await graph.escribirRango(nombre, "A5:E5", { numberFormat: [[EUROS, EUROS, SIGNO, PORCENTAJE, SIGNO]] });
  await graph.darFormato(nombre, "A4:E5", "", { horizontalAlignment: "Center", verticalAlignment: "Center", wrapText: true });
  await graph.darFormato(nombre, "A4:E4", "", { rowHeight: 30 });
  await graph.darFormato(nombre, "A5:E5", "", { rowHeight: 24 });
  await graph.darFormato(nombre, "A4:E5", "/fill", { color: CLARO });
  await fuente("A4:E4", { color: GRIS, size: 10 });
  await fuente("A5:E5", { bold: true, size: 14, color: AZUL });
  await poner("L2:M2", [[ROTULO_MES, inv.serial(inv.inicioUltimoMes(hoy))]]);
  await graph.escribirRango(nombre, CELDA_MES, { numberFormat: [[FECHA]] });
  await fuente("L2:M2", { color: GRIS, size: 9 });
}

// Si algo falla a medias, quita lo que haya creado: nunca una pestaña que ya estuviera.
async function crear(hoy) {
  const hay = await graph.leerNombresHojas();
  const choca = HOJAS.map(([n]) => n).filter((n) => hay.some((h) => h.toLowerCase() === n.toLowerCase()));
  if (choca.length) throw new Error(`Tu Excel ya tiene una pestaña «${choca[0]}» que no es de estos scripts. Cámbiale el nombre y vuelve a probar.`);
  const creadas = [];
  try {
    for (const [nombre] of HOJAS) {
      await graph.crearHoja(nombre);
      creadas.push(nombre);
    }
    // Cartera, la última: sus fórmulas nombran la tabla de Aportaciones.
    for (const [nombre, tabla, cabecera] of HOJAS.slice().reverse()) await montarHoja(nombre, tabla, cabecera, hoy);
  } catch (e) {
    for (const nombre of creadas) await graph.borrarHoja(nombre).catch(() => {});
    throw e;
  }
}

// ---- Leer y poner al día

// Las primeras Cartera comparaban con el día 1 del mes. El rótulo de L2, lo último: si se corta, se repite entero.
async function cambiarRotulos({ primera, valores }) {
  await graph.escribirRango(CARTERA, `L${primera - 1}:M${primera - 1}`, { values: [["Último mes", "Precio hace un mes"]] });
  const conNombre = valores.filter((v) => String(v[0]).trim()).length;
  if (conNombre) await graph.escribirRango(CARTERA, `L${primera}:L${primera + valores.length - 1}`, { formulas: valores.map((v) => [String(v[0]).trim() ? ganadoUltimoMes() : null]) });
  await graph.escribirRango(CARTERA, "E4:E5", { formulas: [["Ganado en el último mes"], [`=SUM(${T.cartera}[Último mes])`]] });
  await graph.escribirRango(CARTERA, "L2", { values: [[ROTULO_MES]] });
}

// Lo que valía cada una, para saber lo de hace un mes sin ISIN o sin bolsa. Está en iCloud, no en el Excel.
const leerHistoria = async () => ((await io.leerResumen("cartera-valores")) || {}).valores || {};
const guardarHistoria = (valores) => io.guardarResumen({ version: 1, valores }, "cartera-valores");

// Al corregir un valor, lo visto desde ese día también estaba mal.
async function corregirHistoria(nombre, dia, diferencia) {
  const historia = await leerHistoria();
  for (const p of historia[nombre] || []) if (p.dia >= dia) p.precio = lib.redondear(p.precio + diferencia);
  guardarHistoria(historia);
}

async function leer() {
  const [cartera, movimientos, evolucion, [rotulo, mes]] = await Promise.all([graph.leerCuerpo(T.cartera), graph.leerCuerpo(T.movimientos), graph.leerCuerpo(T.evolucion),
    graph.leerHoja(CARTERA, "L2:M2").then((v) => v[0])]);
  if (rotulo !== ROTULO_MES) await cambiarRotulos(cartera).catch(() => {}); // se reintenta la próxima vez
  const estado = inv.leerEstado({ cartera, movimientos, evolucion, mes });
  // Una tabla recién creada tiene una fila en blanco: la primera va ahí.
  estado.libre = { [CARTERA]: !estado.inversiones.length && cartera.primera, [APORTACIONES]: !estado.movimientos.length && movimientos.primera,
    [EVOLUCION]: !estado.evolucion.length && evolucion.primera };
  return estado;
}

async function anadir(estado, hoja, tabla, filas) {
  if (!filas.length) return;
  const libre = estado.libre[hoja];
  if (libre) {
    const fin = lib.letraColumna(filas[0].length);
    await graph.escribirRango(hoja, `A${libre}:${fin}${libre}`, { formulas: [filas[0]] });
    estado.libre[hoja] = false;
    filas = filas.slice(1);
  }
  if (filas.length) await graph.anadirATabla(tabla, filas);
}

// Escribe filas sueltas de una hoja juntando las que van seguidas: [{ fila, valores }].
async function escribirSeguidas(hoja, desde, hasta, filas) {
  const orden = filas.slice().sort((a, b) => a.fila - b.fila);
  while (orden.length) {
    const grupo = [orden.shift()];
    while (orden.length && orden[0].fila === grupo[grupo.length - 1].fila + 1) grupo.push(orden.shift());
    await graph.escribirRango(hoja, `${desde}${grupo[0].fila}:${hasta}${grupo[grupo.length - 1].fila}`, { values: grupo.map((g) => g.valores) });
  }
}

async function leerPrecios(estado, hoy, desde) {
  const conIsin = estado.inversiones.filter((x) => x.isin && x.simbolo);
  const ultimo = estado.evolucion.length ? estado.evolucion[estado.evolucion.length - 1].dia : null;
  const pendientes = estado.movimientos.filter((m) => m.exacto.endsWith(inv.PENDIENTE)).map((m) => m.dia);
  const primero = estado.evolucion.length ? null : estado.movimientos.map((m) => m.dia).sort()[0];
  const series = await bolsa.series(conIsin.map((x) => x.simbolo), inv.rangoDesde([ultimo, desde, primero, ...pendientes].filter(Boolean).sort()[0], hoy));
  return Object.fromEntries(conIsin.map((x) => [x.nombre, series[x.simbolo]]));
}

const DIAS_GRAFICA = 400;
const APUNTES = 200;

function guardar(estado, resultado, fallan, ahora) {
  const datos = { version: 1, generado: ahora.toISOString(), fallan, evolucion: estado.evolucion.slice(-DIAS_GRAFICA).map(({ dia, valor, puesto }) => ({ dia, valor, puesto })),
    ...resultado, inversiones: resultado.inversiones.map(({ nombre, isin, donde, dia, precio, unidades, puesto, valor, ganado, pct, esteMes, antes }) => ({ nombre, isin, donde, dia, precio, unidades, puesto, valor, ganado, pct, esteMes, antes })),
    movimientos: estado.movimientos.slice(-APUNTES).map(({ id, dia, que, nombre, euros, unidades, exacto }) => ({ id, dia, que, nombre, euros, unidades, exacto })) }; // para el panel
  io.guardarResumen(datos, "cartera");
  return datos;
}

// Lee el Excel y los precios, y escribe lo que haya cambiado. Lo que enseña el widget se guarda antes de escribir: si iOS lo corta a
// mitad, la pasada siguiente termina lo que falte. desde: día de un movimiento recién apuntado o borrado. alSaber: recibe esos datos sin esperar a que se escriban.
async function actualizar({ estado = null, desde = null, alSaber = null } = {}) {
  const ahora = new Date();
  const hoy = inv.diaDe(ahora);
  estado = estado || await leer();
  if (desde) desde = inv.rehacerDesde(estado, desde);
  const series = await leerPrecios(estado, hoy, desde);
  const mesAntes = estado.mes;
  const historia = await leerHistoria();
  const cambian = inv.ponerPrecios(estado, series, hoy, historia);
  guardarHistoria(inv.anotar(historia, estado, hoy));
  const confirmados = inv.confirmarPendientes(estado, series);
  const { nuevas, cambiadas } = inv.planEvolucion(estado, series, hoy, desde, historia);
  const libreAntes = estado.libre[EVOLUCION];
  const filasEvolucion = estado.evolucion.length;
  estado.evolucion.push(...nuevas);
  const datos = guardar(estado, inv.calcular(estado, hoy), Object.keys(series).filter((n) => !series[n]), ahora);
  if (alSaber) alSaber(datos);

  const tocadas = estado.inversiones.filter((x) => cambian.includes(x.nombre) && x.dia);
  await escribirSeguidas(CARTERA, "G", "H", tocadas.map((x) => ({ fila: x.fila, valores: [x.precio, inv.serial(x.dia)] })));
  await escribirSeguidas(CARTERA, "M", "M", tocadas.map((x) => ({ fila: x.fila, valores: [x.inicio] })));
  if (mesAntes !== estado.mes) await graph.escribirRango(CARTERA, CELDA_MES, { values: [[inv.serial(estado.mes)]] });
  await escribirSeguidas(APORTACIONES, "E", "G", confirmados.map((m) => ({ fila: m.fila, valores: [m.euros, m.unidades, m.exacto] })));
  await escribirSeguidas(EVOLUCION, "B", "C", cambiadas.map((e) => ({ fila: e.fila, valores: [e.valor, e.puesto] })));
  if (nuevas.length) {
    // Otro iPhone puede haberlas puesto mientras llegaban los precios.
    const ya = new Set((await graph.leerCuerpo(T.evolucion)).valores.map((v) => inv.diaDeSerial(v[0])));
    await anadir(estado, EVOLUCION, T.evolucion, nuevas.filter((e) => !ya.has(e.dia)).map(filaEvolucion));
    await dibujar(!!libreAntes, filasEvolucion + nuevas.length).catch(() => {}); // sin gráfica, lo demás vale igual
  }
  return datos;
}

async function dibujar(nueva, filas) {
  const datos = `${EVOLUCION}!A4:C${4 + filas}`;
  if (nueva) await graph.crearGrafico(CARTERA, datos, "Desde el principio", { top: 110, left: 5, width: 900, height: 270 });
  else await graph.ajustarGrafico(CARTERA, datos);
}

// ---- Apuntar

// movimiento: { dia, que, nombre, euros, unidades, exacto }. inversion: la fila nueva de Cartera, si es una que no estaba; valor: el
// nuevo de una sin ISIN, que se pone a mano.
async function apuntar(estado, movimiento, { inversion = null, valor = null } = {}) {
  const ahora = new Date();
  const hoy = inv.diaDe(ahora);
  const suya = inversion || estado.inversiones.find((x) => inv.mismoNombre(x.nombre, movimiento.nombre));
  const m = Object.assign({ id: lib.generarId(ahora, Math.random()) }, movimiento);
  if (inversion) await anadir(estado, CARTERA, T.cartera, [filaCartera(inversion)]);
  try {
    await anadir(estado, APORTACIONES, T.movimientos, [filaMovimiento(m, suya.isin)]);
  } catch (e) {
    // A veces se corta la conexión cuando el Excel ya lo ha apuntado.
    const ahi = await leer();
    if (!ahi.movimientos.some((x) => x.id === m.id)) {
      const sola = inversion && ahi.inversiones.find((x) => inv.mismoNombre(x.nombre, m.nombre));
      if (sola) await quitarFila(CARTERA, "N", ahi.inversiones, sola.fila).catch(() => {});
      throw e;
    }
  }
  if (valor !== null) await graph.escribirRango(CARTERA, `G${suya.fila}:H${suya.fila}`, { values: [[valor, inv.serial(hoy)]] });
  return actualizar({ desde: m.dia });
}

// El valor de una sin ISIN, sin nada que apuntar: su fecha pasa a ser la de hoy.
// conHistoria: también cambia lo que valía cada día desde entonces.
async function ponerValor(estado, x, valor, desde = null, conHistoria = false) {
  if (x.isin) return actualizar({ estado });
  await graph.escribirRango(CARTERA, `G${x.fila}:H${x.fila}`, { values: [[valor, inv.serial(inv.diaDe(new Date()))]] });
  if (conHistoria) await corregirHistoria(x.nombre, desde, valor - (x.precio || 0));
  return actualizar({ desde });
}

async function quitarFila(hoja, columnas, lista, fila) {
  const rango = `A${fila}:${columnas}${fila}`;
  if (lista.length > 1) await graph.borrarFilas(hoja, rango);
  else await graph.vaciarRango(hoja, rango);
}

// La fila de Cartera de una inversión que se ha quedado sin apuntes.
async function quitarInversion(nombre, desde = null) {
  const estado = await leer();
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, nombre));
  if (x) await quitarFila(CARTERA, "N", estado.inversiones, x.fila);
  return actualizar({ desde });
}

// Borra un movimiento y, si era el único de esa inversión, también su fila de Cartera.
async function borrar(id) {
  const estado = await leer(); // recién leído: las filas pueden haberse movido
  const m = estado.movimientos.find((x) => x.id === id);
  if (!m) return actualizar({ estado });
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, m.nombre));
  const desde = inv.diaReal(estado, m);
  await quitarFila(APORTACIONES, "H", estado.movimientos, m.fila);
  if (x && estado.movimientos.filter((o) => inv.mismoNombre(o.nombre, m.nombre)).length === 1) await quitarFila(CARTERA, "N", estado.inversiones, x.fila);
  else if (x && !x.isin && (m.que === inv.APORTACION || m.que === inv.VENTA)) {
    await graph.escribirRango(CARTERA, `G${x.fila}`, { values: [[lib.redondear((x.precio || 0) - m.euros)]] });
    await corregirHistoria(x.nombre, m.dia, -m.euros);
  }
  return actualizar({ desde });
}

// Cambia un movimiento: { dia, euros, unidades, exacto }. valor e inicio: los nuevos de una sin ISIN, que no salen de los movimientos.
// dia: el que tenía antes, si se está terminando uno que se cortó con el día ya cambiado.
async function editar(id, cambios, { valor = null, inicio = null } = {}, dia = null) {
  const estado = await leer(); // recién leído: las filas pueden haberse movido
  const m = estado.movimientos.find((x) => x.id === id);
  if (!m) throw new Error("Ese apunte ya no está en el Excel.");
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, m.nombre));
  if (cambios.dia !== m.dia) await graph.escribirRango(APORTACIONES, `A${m.fila}`, { values: [[inv.serial(cambios.dia)]] });
  await graph.escribirRango(APORTACIONES, `E${m.fila}:G${m.fila}`, { values: [[cambios.euros, cambios.unidades, cambios.exacto]] });
  if (x && valor !== null) {
    await graph.escribirRango(CARTERA, `G${x.fila}`, { values: [[valor]] });
    await corregirHistoria(x.nombre, dia || m.dia, valor - (x.precio || 0));
  }
  if (x && inicio !== null) await graph.escribirRango(CARTERA, `M${x.fila}`, { values: [[inicio]] });
  return actualizar({ desde: [m.dia, cambios.dia, dia].filter(Boolean).sort()[0] });
}

// Los movimientos van unidos a su inversión por el nombre: se cambia en los dos sitios o en ninguno.
async function renombrar(antes, { nombre, donde }) {
  const estado = await leer();
  const x = estado.inversiones.find((i) => inv.mismoNombre(i.nombre, antes));
  if (!x) throw new Error("Esa inversión ya no está en el Excel.");
  const suyos = estado.movimientos.filter((m) => inv.mismoNombre(m.nombre, antes));
  const poner = async (n, sitio) => {
    await escribirSeguidas(APORTACIONES, "C", "C", suyos.map((m) => ({ fila: m.fila, valores: [n] })));
    await graph.escribirRango(CARTERA, `A${x.fila}`, { values: [[n]] });
    if (sitio) await graph.escribirRango(CARTERA, `D${x.fila}`, { values: [[sitio]] });
    else await graph.vaciarRango(CARTERA, `D${x.fila}`); // escribir «» no vacía la casilla
  };
  try {
    await poner(nombre, donde);
  } catch (e) {
    await poner(x.nombre, x.donde).catch(() => {});
    throw e;
  }
  const { [x.nombre]: vistos, ...historia } = await leerHistoria();
  if (vistos) guardarHistoria({ ...historia, [nombre]: vistos });
  return actualizar();
}

// ---- Enlazar con la pestaña del año

const RANGO = "A1:N60";

async function leerPestana(hoja) {
  const { formulas, valores } = await graph.leerFormulas(hoja, RANGO);
  return { hoja, formulas, valores };
}

// { hoja, plan } de la pestaña que toca, { hoja, enlazada: true } si ya lo está o { hoja, falta: motivo }.
async function mirarEnlace(hoy) {
  const config = perfilMod.config();
  const { modo } = perfilMod.perfil();
  const { anio, mes } = inv.mesDeEnlace(hoy);
  const hojas = await graph.leerNombresHojas();
  const hoja = lib.hojaDe(config, modo, anio);
  if (!hojas.includes(hoja)) return { hoja, falta: `Tu Excel aún no tiene la pestaña «${hoja}».` };
  const este = await leerPestana(hoja);
  if (inv.estaEnlazada(este.formulas)) return { hoja, enlazada: true, anio, mes };
  const otra = async (n) => (n && n !== hoja && hojas.includes(n) ? leerPestana(n) : null);
  const plan = inv.planPestana({ este, anio, mes, anterior: mes === 1 ? await otra(lib.hojaDe(config, modo, anio - 1)) : null,
    juntas: config.persona2 ? await otra(lib.hojaDe(config, "juntos", anio)) : null });
  return plan ? { hoja, plan, anio, mes } : { hoja, falta: `La pestaña «${hoja}» no tiene las filas de inversión que conozco, así que no la toco.` };
}

async function escribirCambios(cambios, cual) {
  for (const c of cambios) {
    if (c[cual].every((f) => f.every((x) => x === ""))) await graph.vaciarRango(c.hoja, c.rango);
    else {
      if (c[cual].some((f) => f.includes(""))) await graph.vaciarRango(c.hoja, c.rango); // Graph no vacía con «»
      await graph.escribirRango(c.hoja, c.rango, { formulas: c[cual].map((f) => f.map((x) => (x === "" ? null : x))) });
    }
  }
}

// Cambia la pestaña y comprueba que no queda ningún error; si lo hay, la deja como estaba.
async function enlazar({ hoja, plan, anio, mes }) {
  io.guardarResumen({ version: 1, hoja, cambios: plan.cambios, fecha: new Date().toISOString() }, `copia-enlace-${anio}`);
  try {
    await escribirCambios(plan.cambios, "despues");
    const valores = await graph.leerHoja(hoja, RANGO);
    const mal = [plan.fondo, plan.aportado, plan.total].some((f) => valores[f - 1].slice(mes).some((v) => typeof v !== "number"));
    if (mal) throw new Error("las cifras no salían bien");
  } catch (e) {
    try {
      await escribirCambios(plan.cambios, "antes");
    } catch (otro) {
      throw new Error(`Ha fallado (${e.message}) y no he podido dejarlo como estaba (${otro.message}). Las fórmulas de antes están guardadas en Gastos/copia-enlace-${anio}.json.`);
    }
    throw new Error(`No se ha enlazado: ${e.message}. La pestaña está como antes.`);
  }
  io.guardarResumen({ desde: `${anio}-${String(mes).padStart(2, "0")}` }, "enlace");
}

async function enlazadoEn(mes) {
  const e = await io.leerResumen("enlace");
  return !!e && e.desde <= mes;
}

module.exports = { crear, leer, actualizar, apuntar, ponerValor, borrar, quitarInversion, editar, renombrar, mirarEnlace, enlazar, enlazadoEn };

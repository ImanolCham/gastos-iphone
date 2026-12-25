// panel-ajustes.js — lo que se pide desde Ajustes, en el panel: límites, barras, gastos fijos, pausa, Excel, copia y actualizar. Hace lo mismo que
// sus scripts, pero contesta a la página en vez de sacar avisos.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const cambio = importModule("gastos-cambio");
const cartera = importModule("gastos-cartera");
const perfilMod = importModule("gastos-perfil");
const { opcionDe } = importModule("panel-apuntar");
const version = importModule("gastos-version");

const MESES = 3;
const dueno = () => perfilMod.config().soy !== 2;
// Si no se pueden leer, no se guarda nada encima: se perderían los que hay.
const leerFijos = async (deVerdad = true) => ((await io.leerResumen("fijos", deVerdad).catch(() => { throw new Error("No puedo leer tus gastos fijos: están en iCloud y no hay conexión. No he cambiado nada."); })) || {}).fijos || [];
const guardarFijos = (fijos) => io.guardarResumen({ version: 1, fijos }, "fijos");

// Lo que la página necesita saber sin preguntar nada: todo está en el iPhone.
async function locales() {
  const [fijos, copia] = await Promise.all([leerFijos(false).catch(() => []), io.leerResumen("copia", false).catch(() => null)]);
  const pausa = graph.pausa();
  return { pausa: pausa ? lib.horaDatos(pausa.toISOString(), new Date()) : null, dueno: dueno(), version: version.numero, copia: copia && copia.hecha ? lib.fechaLocalIso(new Date(copia.hecha)).slice(0, 10) : null,
    fijos: fijos.slice().sort((a, b) => a.dia - b.dia).map(({ id, dia, pago }) => ({ id, dia, comercio: pago.comercio, importe: pago.importe, moneda: pago.moneda, categoria: pago.categoria, reparto: pago.reparto, forma: opcionDe(pago) })) };
}

// ---- Límites
const prefijo = () => (perfilMod.perfil().modo === "persona2" ? perfilMod.config().prefijoLimite2 : "");

async function limites() {
  const { resumenes, limites: ahora } = await envio.mesesAnteriores(new Date(), MESES);
  const conDatos = resumenes.filter((r) => r.gastos > 0);
  const propuestas = lib.proponerLimites(resumenes, ahora);
  const lista = await Promise.all(lib.BARRAS.map(async (b) => {
    const formula = await graph.leerFormulaNombre(lib.nombreLimite(b.clave, prefijo())).catch((e) => { if (e.estado === 404) return null; throw e; });
    const { propuesta = null } = propuestas.find((p) => p.clave === b.clave) || {};
    return formula === null ? null : { clave: b.clave, etiqueta: b.etiqueta, limite: ahora[b.clave], propuesta, gastos: conDatos.map((r) => r[b.clave].gastado).filter((n) => typeof n === "number"), enlazado: !lib.esCifraFija(formula) };
  }));
  const hay = lista.filter(Boolean);
  if (!hay.length) throw new Error("Tu Excel no tiene las casillas de los límites.");
  return { limites: hay };
}

async function guardarLimites({ cambios }) {
  const hechos = [];
  for (const [clave, texto] of Object.entries(cambios)) {
    const b = lib.BARRAS.find((x) => x.clave === clave);
    const n = lib.parseNumero(texto);
    if (!b || !(n > 0)) throw new Error("Cada límite tiene que ser más de 0.");
    hechos.push([b, n]);
  }
  for (const [b, n] of hechos) await graph.escribirNombre(lib.nombreLimite(b.clave, prefijo()), n); // es una cifra: repetirlo no cambia nada
  return { hecho: hechos.length === 1 ? `Límite de ${hechos[0][0].etiqueta}: ${lib.formatoImporte(hechos[0][1], "EUR")}` : `${hechos.length} límites cambiados`, refrescar: true };
}

// ---- Barras
const quien = (b) => b.clave || b.fila;

async function barras() {
  const hoja = lib.hojaDe(perfilMod.config(), perfilMod.perfil().modo, new Date().getFullYear());
  const opciones = lib.opcionesBarras(await graph.leerHoja(hoja, "A1:N150"));
  const antes = ((await io.leerResumen("barras")) || {}).barras || [];
  const siguen = antes.filter((b) => opciones.some((o) => quien(o) === quien(b)));
  return { maximo: lib.MAXIMO_BARRAS, opciones: opciones.map((o) => ({ ...o, quien: quien(o) })), elegidas: (siguen.length ? siguen : opciones.slice(0, lib.BARRAS.length)).map((b) => ({ ...b, quien: quien(b) })) };
}

async function guardarBarras({ barras: elegidas }) {
  const barrasNuevas = elegidas.slice(0, lib.MAXIMO_BARRAS).map(({ clave, fila, etiqueta, limite }) => {
    if (clave) return { clave, etiqueta };
    const n = String(limite || "").trim() ? lib.parseNumero(String(limite)) : null;
    if (n !== null && !(n > 0)) throw new Error("El límite tiene que ser más de 0, o quedarse en blanco.");
    return { fila, etiqueta, limite: n };
  });
  io.guardarResumen({ version: 1, barras: barrasNuevas }, "barras");
  return { hecho: barrasNuevas.length ? "Barras cambiadas" : "Vuelven las barras de siempre", refrescar: true };
}

// ---- Gastos fijos
// pago: lo del formulario, ya repartido. Devuelve cómo se cuenta.
async function guardarFijo({ id, dia, este, igualmente }, pago, ahora) {
  const n = Number(dia);
  if (!Number.isInteger(n) || n < 1 || n > 31) throw new Error("El día tiene que ser del 1 al 31.");
  const fijos = await leerFijos();
  const antes = id ? fijos.find((f) => f.id === id) : null;
  if (id && !antes) throw new Error("Ese gasto fijo ya no está.");
  const ya = !antes && !igualmente && lib.filaQueYaCuenta(((await io.leerResumen()) || {}).filas, pago.comercio);
  if (ya) throw Object.assign(new Error(`Tu Excel ya cuenta ${lib.formatoImporte(ya.importe, "EUR")} este mes en «${ya.etiqueta}»: contaría dos veces. Si lo quieres igualmente, toca Guardar otra vez.`), { yaCuenta: true });
  const mes = lib.mesDe(ahora);
  const suyo = { ...pago, id: "", origen: "Gasto fijo" };
  // Los cambios valen desde el próximo que toque: lo apuntado no se repite aunque cambie el día.
  const fijo = antes ? { ...antes, dia: n, pago: suyo } : { id: String(Math.floor(Math.random() * 10000)).padStart(4, "0"), dia: n, ultimo: lib.mesAnterior(mes), pago: suyo };
  const [toca] = antes ? [] : lib.vencimientos(fijo, ahora);
  const esHoy = !!toca && toca.toDateString() === ahora.toDateString();
  if (toca && !este && !esHoy) fijo.ultimo = mes; // ya ha pasado: empieza el mes que viene
  guardarFijos(antes ? fijos.map((f) => (f.id === id ? fijo : f)) : fijos.concat([fijo]));
  return `${pago.comercio} · ${lib.formatoImporte(pago.importe, pago.moneda)}, cada día ${n}${esHoy ? ". El de hoy se apunta ahora" : ""}`;
}

async function quitarFijo({ id }) {
  guardarFijos((await leerFijos()).filter((f) => f.id !== id));
  return { hecho: "Ya no se apuntará solo", refrescar: true };
}

// ---- Pantallas de texto y botones: { titulo, parrafos, botones: [[texto, { que… } o { abrir }, estilo, mientras]], lista: [[texto, detalle, { que… }]], campo }
const CANCELAR = null;

async function resumen() {
  const { mes, texto } = await envio.cierreDeMes(new Date());
  return { titulo: lib.nombreMes(mes), parrafos: (texto || "El Excel no tiene datos de ese mes.").split("\n") };
}

// Este iPhone puede no haber leído aún unas inversiones que el Excel ya tiene.
async function yaEmpezadas() {
  try {
    await cartera.leer();
  } catch (e) {
    if (e.codigo === "sinTabla" || e.codigo === "pestana") return null; // según cuál se lea antes
    throw e;
  }
  return { hecho: "Tu Excel ya tiene las inversiones. Están en su pestaña.", refrescar: true, inversiones: true };
}
async function empezar() {
  const ya = await yaEmpezadas();
  if (ya) return ya;
  return { titulo: "Tus inversiones", parrafos: ["Voy a añadir tres pestañas a tu Excel: Cartera, Aportaciones y Evolución. Las que ya tienes no se tocan. Tarda menos de un minuto."], botones: [["Crearlas", { que: "crear" }, CANCELAR, "Creándolas…"]] };
}
async function crear() {
  const ya = await yaEmpezadas();
  if (ya) return ya;
  await cartera.crear(inv.diaDe(new Date()));
  return { hecho: "Hecho. Ya puedes apuntar tu primera inversión.", refrescar: true, inversiones: true };
}

async function enlace() {
  const e = await cartera.mirarEnlace(inv.diaDe(new Date()));
  const titulo = "Enlazar con el año";
  if (e.enlazada) return { titulo, parrafos: [`La pestaña «${e.hoja}» ya coge el total de Cartera. No hay que hacer nada.`] };
  if (e.falta) return { titulo, parrafos: [e.falta] };
  const desde = lib.nombreMes(`${e.anio}-${String(e.mes).padStart(2, "0")}`).toLowerCase();
  return { titulo, parrafos: [`En «${e.hoja}», desde ${desde}, la línea INVERSIONES tendrá el total de Cartera a precio de hoy, y lo que aportes se restará de tus cuentas ese mes.`,
    e.plan.otras.length && `Dejan de sumar, porque ya van en Cartera: ${e.plan.otras.join(", ")}. Comprueba antes que las has apuntado todas.`, "Los meses anteriores no cambian. Guardo las fórmulas de ahora por si hay que volver atrás."].filter(Boolean),
  botones: [["Enlazar", { que: "enlazar" }, CANCELAR, "Enlazando…"]] };
}
async function enlazar() {
  const e = await cartera.mirarEnlace(inv.diaDe(new Date()));
  if (e.falta) throw new Error(e.falta);
  if (!e.enlazada) await cartera.enlazar(e);
  return { hecho: `Enlazado: en «${e.hoja}», INVERSIONES ya sale de Cartera`, refrescar: true };
}

async function pausa() {
  if (!graph.pausa()) {
    return { titulo: "Pausar", parrafos: ["Este iPhone dejará de tocar el Excel. Puedes seguir pagando: los gastos se guardan aquí y se apuntan al reanudar.", "Sirve para cambiar tu Excel por otro.",
      "Si otra persona usa este Excel, tiene que pausarlo también en su iPhone, y hay que cerrarlo en el ordenador."], botones: [["Pausar", { que: "pausar" }, CANCELAR, "Pausando…"]] };
  }
  const n = await envio.cuantosEsperan();
  return { titulo: "En pausa", parrafos: [`Desde: ${lib.horaDatos(graph.pausa().toISOString(), new Date())}. ${n === 0 ? "No hay pagos esperando." : n === 1 ? "Hay 1 pago esperando." : `Hay ${n} pagos esperando.`}`],
    botones: [["Reanudar", { que: "reanudar" }, CANCELAR, "Reanudando…"], ["Cambiar de Excel", { que: "libros" }, "suave", "Buscando…"]] };
}
async function pausar() {
  if (!(await envio.pausar())) throw new Error("Se está enviando un gasto al Excel. Prueba otra vez dentro de un minuto.");
  await ui.programarAvisosPausa(graph.pausa()).catch(() => {}); // sin permiso de avisos, lo dicen los widgets
  return { ...(await pausa()), refrescar: true };
}
async function reanudar() {
  graph.ponerPausa(null);
  await ui.programarAvisosPausa(null).catch(() => {});
  return { hecho: "Reanudado. Lo que esperaba se está enviando a tu Excel.", refrescar: true };
}

// Cambiar de Excel, en pausa. Hasta el final no se guarda nada.
let comprobado = null;
async function libros() {
  if (!dueno()) return { titulo: "Cambiar de Excel", parrafos: ["Pega el enlace del Excel nuevo que te han compartido, con permiso para editar."], campo: "https://1drv.ms/…", botones: [["Comprobarlo", { que: "comprobar" }, CANCELAR, "Comparando los dos Excel…"]] };
  graph.saltarPausa(true);
  try {
    return { titulo: "Cambiar de Excel", parrafos: ["¿A cuál cambias? Antes de cambiar compruebo que no falta nada."], mientras: "Comparando los dos Excel…",
      lista: (await cambio.libros()).map((l) => [l.nombre, l.carpeta.replace(/^\//, "") || "OneDrive", { que: "comprobar", direccion: l.direccion }]) };
  } finally {
    graph.saltarPausa(false);
  }
}
async function comprobar({ direccion, campo }) {
  if (!graph.pausa()) throw new Error("Primero hay que pausar los gastos.");
  comprobado = null;
  let suya = direccion;
  if (!suya) {
    graph.saltarPausa(true);
    try { suya = await graph.libroDeEnlace(String(campo || "").trim()); } finally { graph.saltarPausa(false); }
  }
  const r = await cambio.comprobar(suya);
  if (r.falta) return { titulo: "No lo he cambiado", parrafos: [r.falta, "Sigues en pausa y con el Excel de siempre."], botones: [["Volver", { que: "pausa" }, "suave"]] };
  comprobado = r;
  return { titulo: r.avisos.length ? "Míralo antes" : "Está completo", parrafos: [r.bien, ...r.avisos], botones: [["Cambiar a este", { que: "cambiar" }, CANCELAR, "Cambiando…"]] };
}
async function cambiar() {
  if (!comprobado) throw new Error("Vuelve a elegir el Excel.");
  await cambio.cambiar(comprobado);
  comprobado = null;
  return { titulo: "Cambiado", parrafos: ["Este iPhone ya usa el Excel nuevo. Falta reanudar."], botones: [["Reanudar", { que: "reanudar" }, CANCELAR, "Reanudando…"]], refrescar: true, otroLibro: true };
}

async function compartir() {
  if (!dueno()) return { titulo: "Compartir", parrafos: [`El Excel es de ${perfilMod.config().persona1}: se comparte desde su iPhone.`] };
  return { titulo: "Compartir", parrafos: ["Se creará un enlace para editar. Quien lo tenga podrá ver y cambiar todo el archivo, así que mándaselo solo a esa persona.", "Para dejar de compartirlo, quita el enlace en OneDrive."],
    botones: [["Crear enlace", { que: "crearEnlace" }, CANCELAR, "Creándolo…"]] };
}
async function crearEnlace() {
  let direccion;
  try {
    direccion = await graph.crearEnlace();
  } catch (e) {
    throw e.estado === 401 || e.estado === 403 ? new Error("OneDrive no deja compartirlo desde aquí. Usa el botón Compartir de la app OneDrive.") : e;
  }
  Pasteboard.copy(direccion);
  const texto = encodeURIComponent(direccion);
  return { titulo: "Enlace creado", parrafos: ["Ya está copiado: pégalo donde quieras, o mándalo desde aquí.", direccion], botones: [["Enviar por WhatsApp", { abrir: `whatsapp://send?text=${texto}` }], ["Enviar por Mensajes", { abrir: `sms:&body=${texto}` }, "suave"]] };
}

async function copia() {
  const titulo = "Copia del Excel";
  if (!dueno()) return { titulo, parrafos: [`Las copias se hacen desde el iPhone de ${perfilMod.config().persona1}, que es quien tiene el Excel.`] };
  const { hecha, fallo } = (await io.leerResumen("copia")) || {};
  return { titulo, parrafos: [hecha ? `Última copia: ${lib.fechaLocalIso(new Date(hecha)).replace("T", " ").slice(0, 16)}.` : "Aún no hay ninguna copia comprobada.", fallo && `El último intento falló: ${fallo.texto.replace(/\.$/, "")}.`,
    `Se hace una cada semana en la carpeta «${graph.CARPETA_COPIAS}» de tu OneDrive y se guardan las 8 últimas.`].filter(Boolean), botones: [["Hacer una ahora", { que: "copiar" }, CANCELAR, "Haciéndola…"]] };
}
async function copiar() {
  return { hecho: (await envio.copiaAhora()) ? `Copia hecha, en «${graph.CARPETA_COPIAS}»` : "Copia pedida: OneDrive aún la está haciendo", refrescar: true };
}

// ---- Actualizar. Lo mismo que Gastos-Actualizar, que no puede depender de ningún otro archivo: así sirve para arreglar los demás. Una prueba
// comprueba que estas dos funciones son iguales allí y aquí.
const fm = FileManager.iCloud();
const raiz = fm.documentsDirectory();

async function descargar(origen) {
  const r = new Request(`${origen}/gastos.json`);
  r.timeoutInterval = 30;
  const texto = (await r.load()).toRawString();
  const estado = r.response ? r.response.statusCode : 0;
  if (estado >= 400) throw new Error(`La página de descargas da error ${estado}.`);
  const p = JSON.parse(texto);
  const nombres = Object.keys(p.archivos || {});
  const bien = Number.isInteger(p.version) && nombres.includes("gastos-version.js") &&
    nombres.every((n) => /^[\w-]+\.js$/.test(n) && typeof p.archivos[n] === "string" && p.archivos[n].length > 0);
  if (!bien) throw new Error("La descarga ha llegado incompleta.");
  return p;
}

// Guarda antes lo que había. gastos-version va el último: si se corta a medias, se vuelve a ofrecer la actualización.
async function instalar(archivos) {
  const sello = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const copias = fm.joinPath(fm.joinPath(raiz, "Gastos"), `copia-scripts-${sello}`);
  fm.createDirectory(copias, true);
  const nombres = Object.keys(archivos).filter((n) => n !== "gastos-version.js").concat("gastos-version.js");
  for (const nombre of nombres) {
    const ruta = fm.joinPath(raiz, nombre);
    if (!fm.fileExists(ruta)) continue;
    if (!fm.isFileDownloaded(ruta)) await fm.downloadFileFromiCloud(ruta);
    fm.writeString(fm.joinPath(copias, `${nombre}.txt`), fm.readString(ruta)); // .txt: que no salga como script
  }
  for (const nombre of nombres) fm.writeString(fm.joinPath(raiz, nombre), archivos[nombre]);
}

let paquete = null;
async function actualizar() {
  try {
    paquete = await descargar(version.origen);
  } catch (e) {
    throw new Error(`${e.message} No he cambiado nada. Prueba dentro de un rato.`);
  }
  if (paquete.version <= version.numero) return { titulo: "Todo al día", parrafos: [`Tienes la última versión (${version.numero}).`] };
  return { titulo: `Versión ${paquete.version}`, parrafos: (paquete.novedades || []).filter((n) => n.version > version.numero).map((n) => `• ${n.texto}`), botones: [["Actualizar", { que: "instalar" }, CANCELAR, "Instalando…"]] };
}
async function instalarla() {
  if (!paquete) throw new Error("Vuelve a tocar Actualizar.");
  await instalar(paquete.archivos);
  return { titulo: "Listo", parrafos: [`Ya tienes la versión ${paquete.version}. Tus datos y la conexión con el Excel siguen igual.`, "Para usarla, abre el panel otra vez."], botones: [["Abrir otra vez", { abrir: "scriptable:///run?scriptName=Gastos-Panel" }]] };
}

const QUE = { limites, guardarLimites, barras, guardarBarras, quitarFijo, resumen, empezar, crear, enlace, enlazar, pausa, pausar, reanudar, libros, comprobar, cambiar, compartir, crearEnlace, copia, copiar, actualizar, instalar: instalarla };

// Contesta siempre: con lo que hay que enseñar o con { error }.
async function atender(p) {
  try {
    if (!Object.hasOwn(QUE, p.que)) throw new Error("No sé qué hay que hacer.");
    return await QUE[p.que](p);
  } catch (e) {
    return { error: e.codigo || e.estado ? lib.motivoParada(e).texto.replace(/ · Se reintenta solo$/, ". Prueba dentro de un rato.").replace(/ · Toca.*$/, ".") : e.message };
  }
}

// Lo que se puede abrir desde fuera, con un enlace: solo pantallas que explican y preguntan, nunca algo que ya cambie nada.
const PANTALLAS = ["fijos", "pausa", "actualizar", "resumen", "copia", "empezar"];

module.exports = { PANTALLAS, locales, atender, guardarFijo };

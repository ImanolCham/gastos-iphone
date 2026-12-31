// panel-ajustes.js — lo que se pide desde Ajustes, en el panel: límites, barras, gastos fijos, pausa, Excel, copia, las preguntas del principio y
// actualizar. Hace lo mismo que sus scripts, pero contesta a la página en vez de sacar avisos.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const ui = importModule("gastos-ui");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const cambio = importModule("gastos-cambio");
const cartera = importModule("gastos-cartera");
const perfilMod = importModule("gastos-perfil");
const lector = importModule("gastos-lector");
const cuestionario = importModule("gastos-cuestionario");
const { opcionDe } = importModule("panel-apuntar");
const version = importModule("gastos-version");
const { limpiar } = importModule("panel-estilo");

const MESES = 3;
const dueno = () => perfilMod.config().soy !== 2;
// Si no se pueden leer, no se guarda nada encima: se perderían los que hay.
const leerFijos = async (deVerdad = true) => lib.fijosActuales(((await io.leerResumen("fijos", deVerdad).catch(() => { throw new Error("No puedo leer tus gastos fijos: están en iCloud y no hay conexión. No he cambiado nada."); })) || {}).fijos || []);
const guardarFijos = (fijos) => io.guardarResumen({ version: 1, fijos }, "fijos");

// Lo último que contestaron las pantallas que leen el Excel: se enseña al abrirlas, mientras se vuelve a mirar. Solo si es del mismo Excel.
const VISTAS = "ajustes-vistas";
const deQuien = () => `${graph.baseLibro()} ${perfilMod.perfil().modo}`;
async function vistas() {
  const v = await io.leerResumen(VISTAS, false).catch(() => null);
  const suyas = (v && v.de === deQuien() && v.vistas) || {};
  if (suyas.resumen && suyas.resumen.mes !== lib.mesAnterior(lib.mesDe(new Date()))) delete suyas.resumen;
  return suyas;
}
async function recordarVista(que, r) {
  io.guardarResumen({ version: 1, de: deQuien(), vistas: { ...(await vistas()), [que]: r } }, VISTAS);
  return r;
}

// Lo que la página necesita saber sin preguntar nada: todo está en el iPhone.
async function locales() {
  const [fijos, copia, lasVistas, { sinAtajo, ...preguntas }] = await Promise.all([leerFijos(false).catch(() => []), io.leerResumen("copia", false).catch(() => null), vistas(), cuestionario.enPanel(new Date())]);
  const pausa = graph.pausa();
  return { cuestionario: { ...preguntas, atajo: sinAtajo && version.atajo ? { url: version.atajo, texto: ui.trasElAtajo() } : null, ensayo: !!perfilMod.original() },
    pausa: pausa ? lib.horaDatos(pausa.toISOString(), new Date()) : null, dueno: dueno(), version: version.numero, vistas: lasVistas, copia: copia && copia.hecha ? lib.fechaLocalIso(new Date(copia.hecha)).slice(0, 10) : null,
    fijos: fijos.slice().sort((a, b) => a.dia - b.dia).map(({ id, dia, pago }) => ({ id, dia, comercio: pago.comercio, importe: pago.importe, moneda: pago.moneda, categoria: pago.categoria, reparto: pago.reparto, forma: opcionDe(pago) })) };
}

// ---- El estilo de la app (Personalizar). Es de este iPhone y el Excel no se toca. antes: lo de antes de lo último guardado, para volver.
// Si no se puede leer, no se guarda nada encima.
const leerEstilo = () => io.leerResumen("estilo").catch(() => { throw new Error("No puedo leer tu estilo: está en iCloud y no hay conexión. No he cambiado nada."); });
function escribirEstilo(estilo, antes, hecho) {
  const guardado = { version: 1, estilo, antes };
  io.guardarResumen(guardado, "estilo");
  return { hecho, estilo: guardado };
}
async function guardarEstilo({ estilo }) {
  const g = await leerEstilo();
  const [nuevo, era] = [limpiar(estilo), limpiar(g && g.estilo)];
  const cambia = JSON.stringify(nuevo) !== JSON.stringify(era);
  return escribirEstilo(nuevo, cambia ? era : (g && g.antes) || null, "Guardado");
}
async function volverEstilo() {
  const g = await leerEstilo();
  if (!g || !g.antes) throw new Error("No hay nada a lo que volver.");
  return escribirEstilo(limpiar(g.antes), limpiar(g.estilo), "Como estaba antes");
}

// ---- Las fotos de los botes: de este iPhone, ya reducidas por la página. No van al Excel ni con el estilo.
async function ponerFoto(bote, foto) {
  const g = await io.leerResumen("fotos").catch(() => { throw new Error("No puedo leer tus fotos: están en iCloud y no hay conexión. No he cambiado nada."); });
  const fotos = Object.assign({}, g && g.fotos);
  if (foto) fotos[bote] = foto;
  else delete fotos[bote];
  io.guardarResumen({ version: 1, fotos }, "fotos");
  return { hecho: foto ? "Foto guardada" : "Foto quitada", fotos: { [bote]: foto } };
}
async function guardarFoto({ bote, foto }) {
  if (!bote || !String(foto).startsWith("data:image/jpeg;base64,")) throw new Error("No me ha llegado la foto. Elígela otra vez.");
  return ponerFoto(bote, foto);
}
const quitarFoto = ({ bote }) => ponerFoto(bote, null);

// Lo que se copia para pegárselo a una IA o a otra persona, y lo que se pega de vuelta. La página no puede tocar el portapapeles.
async function copiarTexto({ texto }) {
  Pasteboard.copy(String(texto));
  return { copiado: true };
}
async function pegarTexto() {
  const pegado = Pasteboard.paste();
  if (!pegado || !String(pegado).trim()) throw new Error("No hay nada copiado.");
  return { pegado: String(pegado) };
}

// ---- Límites
const prefijo = () => (perfilMod.perfil().modo === "persona2" ? perfilMod.config().prefijoLimite2 : "");

async function limites() {
  const [{ resumenes, limites: ahora }, formulas] = await Promise.all([envio.mesesAnteriores(new Date(), MESES),
    Promise.all(lib.BARRAS.map((b) => graph.leerFormulaNombre(lib.nombreLimite(b.clave, prefijo())).catch((e) => { if (e.estado === 404) return null; throw e; })))]);
  const conDatos = resumenes.filter((r) => r.gastos > 0);
  const propuestas = lib.proponerLimites(resumenes, ahora);
  const lista = lib.BARRAS.map((b, i) => {
    const formula = formulas[i];
    const { propuesta = null } = propuestas.find((p) => p.clave === b.clave) || {};
    return formula === null ? null : { clave: b.clave, etiqueta: b.etiqueta, limite: ahora[b.clave], propuesta, gastos: conDatos.map((r) => r[b.clave].gastado).filter((n) => typeof n === "number"), enlazado: !lib.esCifraFija(formula) };
  });
  const hay = lista.filter(Boolean);
  if (!hay.length) throw new Error("Tu Excel no tiene las casillas de los límites.");
  return recordarVista("limites", { limites: hay });
}

async function guardarLimites({ cambios }) {
  const hechos = [];
  for (const [clave, texto] of Object.entries(cambios)) {
    const b = lib.BARRAS.find((x) => x.clave === clave);
    const n = String(texto).trim() ? lib.parseNumero(texto) : 0; // 0: sin límite
    if (!b || !(n >= 0)) throw new Error("No entiendo uno de los límites.");
    hechos.push([b, n]);
  }
  for (const [b, n] of hechos) await graph.escribirNombre(lib.nombreLimite(b.clave, prefijo()), n); // es una cifra: repetirlo no cambia nada
  const { limites: vistos } = await vistas();
  if (vistos) await recordarVista("limites", { limites: vistos.limites.map((l) => { const h = hechos.find(([b]) => b.clave === l.clave); return h ? { ...l, limite: h[1], enlazado: false } : l; }) });
  const [[b, n]] = hechos;
  return { hecho: hechos.length > 1 ? `${hechos.length} límites cambiados` : n ? `Límite de ${b.etiqueta}: ${lib.formatoImporte(n, "EUR")}` : `${b.etiqueta}, sin límite`, refrescar: true };
}

// ---- Barras
const quien = (b) => b.clave || b.fila;

async function barras() {
  const hoja = lib.hojaDe(perfilMod.config(), perfilMod.perfil().modo, new Date().getFullYear());
  const valores = await graph.leerHoja(hoja, "A1:N150");
  const opciones = lib.opcionesBarras(valores);
  const antes = lib.barrasActuales(((await io.leerResumen("barras")) || {}).barras);
  const siguen = antes.filter((b) => opciones.some((o) => quien(o) === quien(b)));
  const suyas = (antes.find((b) => b.clave === "fijos") || {}).puestas;
  return recordarVista("barras", { maximo: lib.MAXIMO_BARRAS, fijas: lib.opcionesFijos(valores, suyas), opciones: opciones.map((o) => ({ ...o, quien: quien(o) })), elegidas: (siguen.length ? siguen : opciones.slice(0, lib.BARRAS.length)).map((b) => ({ ...b, quien: quien(b) })) });
}

async function guardarBarras({ barras: elegidas, fijas }) {
  const barrasNuevas = elegidas.slice(0, lib.MAXIMO_BARRAS).map(({ clave, fila, etiqueta, limite }) => {
    if (clave === "fijos" && Array.isArray(fijas)) return { clave, etiqueta, puestas: fijas.map(String) };
    if (clave) return { clave, etiqueta };
    const n = String(limite || "").trim() ? lib.parseNumero(String(limite)) : null;
    if (n !== null && !(n > 0)) throw new Error("El límite tiene que ser más de 0, o quedarse en blanco.");
    return { fila, etiqueta, limite: n };
  });
  io.guardarResumen({ version: 1, barras: barrasNuevas }, "barras");
  const { barras: vista } = await vistas();
  const filasFijas = (barrasNuevas.find((b) => b.clave === "fijos") || {}).puestas;
  if (vista) await recordarVista("barras", { ...vista, ...(filasFijas && vista.fijas ? { fijas: vista.fijas.map((o) => ({ ...o, puesta: filasFijas.includes(o.quien) })) } : {}), elegidas: barrasNuevas.length ? barrasNuevas.map((b) => ({ ...b, quien: quien(b) })) : vista.opciones.slice(0, lib.BARRAS.length) });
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
  return recordarVista("resumen", { mes, titulo: lib.nombreMes(mes), parrafos: (texto || "El Excel no tiene datos de ese mes.").split("\n") });
}

// Las inversiones de quien lleva este iPhone.
const mia = () => cartera.de(perfilMod.perfil().modo);
// Este iPhone puede no haber leído aún unas inversiones que el Excel ya tiene.
async function yaEmpezadas() {
  try {
    await mia().leer();
  } catch (e) {
    if (e.codigo === "sinTabla") return null;
    throw e;
  }
  return { hecho: "Tu Excel ya tiene las inversiones. Están en su pestaña.", refrescar: true, inversiones: true };
}
async function empezar() {
  const ya = await yaEmpezadas();
  if (ya) return ya;
  const { hoja, aportaciones, evolucion } = inv.nombresDe(perfilMod.perfil().modo);
  return { titulo: "Tus inversiones", parrafos: [`Voy a añadir tres pestañas a tu Excel: ${hoja}, ${aportaciones} y ${evolucion}. Las que ya tienes no se tocan. Tarda menos de un minuto.`], botones: [["Crearlas", { que: "crear" }, CANCELAR, "Creándolas…"]] };
}
async function crear() {
  const ya = await yaEmpezadas();
  if (ya) return ya;
  await mia().crear(inv.diaDe(new Date()), { seguir: perfilMod.perfil().modo === "persona2" });
  return { hecho: "Hecho. Ya puedes apuntar tu primera inversión.", refrescar: true, inversiones: true };
}

// Cómo está el enlace de cada persona que lleva inversiones: [{ suya, ...lo de mirarEnlace }].
async function mirarEnlaces() {
  const hojas = perfilMod.config().persona2 ? await graph.leerNombresHojas() : [];
  const con = ["persona1", "persona2"].map(cartera.de).filter((c) => hojas.includes(c.HOJA));
  const r = [];
  for (const suya of con.length ? con : [mia()]) r.push({ suya, ...(await suya.mirarEnlace(inv.diaDe(new Date()))) });
  return r;
}
async function enlace() {
  const todos = await mirarEnlaces();
  const explicar = ({ suya, enlazada, falta, solo, hoja, anio, mes, plan }) => {
    if (enlazada) return [`La pestaña «${hoja}» ya coge el total de ${suya.HOJA}. No hay que hacer nada.`];
    if (falta) return [falta];
    const desde = lib.nombreMes(`${anio}-${String(mes).padStart(2, "0")}`).toLowerCase();
    return [`En «${hoja}», desde ${desde}${solo ? ", y en los años que vienen" : ""}, la línea INVERSIONES tendrá el total de ${suya.HOJA} a precio de hoy, y lo que ${suya.HOJA === mia().HOJA ? "aportes se restará de tus cuentas" : "aporte se restará de sus cuentas"} ese mes.`,
      plan.otras.length && `Dejan de sumar, porque ya van en ${suya.HOJA}: ${plan.otras.join(", ")}. Comprueba antes que las has apuntado todas.`];
  };
  const hay = todos.some((e) => !e.enlazada && !e.falta);
  return { titulo: "Enlazar con el año", parrafos: todos.flatMap(explicar).concat(hay ? "Los meses anteriores no cambian. Guardo las fórmulas de ahora por si hay que volver atrás." : []).filter(Boolean),
    ...(hay ? { botones: [["Enlazar", { que: "enlazar" }, CANCELAR, "Enlazando…"]] } : {}) };
}
async function enlazar() {
  const todos = await mirarEnlaces();
  if (todos.every((e) => e.falta)) throw new Error(todos[0].falta);
  const buenos = todos.filter((e) => !e.falta);
  for (const { suya, ...e } of buenos) if (!e.enlazada) await suya.enlazar(e);
  return { hecho: `Enlazado: en ${buenos.map((e) => `«${e.hoja}»`).join(" y ")}, INVERSIONES ya sale de ${buenos.map((e) => e.suya.HOJA).join(" y ")}`, refrescar: true };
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

// ---- Las preguntas de quien empieza de cero. Ensayarlas no lee ni toca el Excel, ni cambia la conexión o el nombre.
const ENSAYO = "cuestionario-ensayo";
async function preguntas({ ensayo }) {
  if (ensayo) return { preguntas: (await io.leerResumen(ENSAYO).catch(() => null)) || {} };
  let x = await cuestionario.estado();
  if (!x.estado && !x.tocado) x = await cuestionario.mirar(lector.crear());
  const ahora = new Date();
  if (cuestionario.sePuedeRepetir(x, ahora)) {
    const { vacio, respuestas } = cuestionario.respuestasDe(await cuestionario.leer(), `${lib.fechaLocalIso(ahora)}T${[ahora.getHours(), ahora.getMinutes(), ahora.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":")}`);
    return { preguntas: vacio ? {} : { repite: true, respuestas: { ...respuestas, ...(x.invierte ? { inviertes: true } : {}) } } };
  }
  if (x.estado !== "pendiente" && !x.tocado) throw new Error("Tu Excel ya tiene tus cifras. Si quieres cambiar alguna, está en la hoja «Presupuesto».");
  return { preguntas: { paso: x.paso, respuestas: x.respuestas, cuando: x.cuando } };
}
async function guardarPaso({ ensayo, paso, respuestas, cuando }) {
  if (ensayo) io.guardarResumen({ paso, respuestas, cuando }, ENSAYO);
  else await cuestionario.guardarPaso({ paso, respuestas, cuando });
  return {};
}
function ensayar({ respuestas, cuando }) {
  const ensayo = cuestionario.ensayar(respuestas, cuando);
  io.guardarResumen({}, ENSAYO);
  return { ensayo };
}
async function atajoVisto() {
  await cuestionario.guardar({ atajo: true });
  return {};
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
  return { instalado: true, titulo: "Listo", parrafos: [`Ya tienes la versión ${paquete.version}. Tus datos y la conexión con el Excel siguen igual.`, "Para usarla, abre el panel otra vez."], botones: [["Abrir otra vez", { abrir: "scriptable:///run?scriptName=Gastos-Panel" }]] };
}

const QUE = { limites, guardarLimites, barras, guardarBarras, quitarFijo, resumen, empezar, crear, enlace, enlazar, pausa, pausar, reanudar, libros, comprobar, cambiar, compartir, crearEnlace, copia, copiar, actualizar, instalar: instalarla, cuestionario: preguntas, guardarPaso, ensayar, atajoVisto, guardarEstilo, volverEstilo, guardarFoto, quitarFoto, copiarTexto, pegarTexto };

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
const PANTALLAS = ["fijos", "pausa", "actualizar", "resumen", "copia", "empezar", "cuestionario"];

module.exports = { PANTALLAS, locales, atender, guardarFijo };

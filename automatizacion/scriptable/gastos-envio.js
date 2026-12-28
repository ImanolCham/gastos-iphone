// gastos-envio.js — envía al Excel de OneDrive los pagos pendientes y lee los totales del mes.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");
const lector = importModule("gastos-lector");

const DIAS_ARCHIVO = 60;
const HORAS_REINTENTO_CAMBIO = 24;

async function cambioBce(moneda, fechaIso, cache) {
  if (moneda === "EUR") return 1;
  const clave = `${moneda}:${fechaIso}`;
  if (clave in cache) return cache[clave];
  const r = new Request(lib.urlBce(moneda, fechaIso));
  r.timeoutInterval = 15;
  const texto = (await r.load()).toRawString(); // UTF-8 explícito: loadString decodifica mal // sin red: lanza
  const estado = r.response ? r.response.statusCode : 0;
  if (estado === 404) return (cache[clave] = null); // el BCE no publica esa moneda
  if (estado >= 400) throw new Error(`BCE ${estado}`);
  const valor = lib.parseCsvBce(texto, fechaIso);
  if (valor) await recordarCambio(moneda, fechaIso, valor);
  return (cache[clave] = valor);
}

// El último cambio que se ha sabido de cada moneda, para enseñar «≈ 41 €» al apuntar sin esperar a la red. No es del Excel: se queda en el iPhone.
async function recordarCambio(moneda, dia, valor) {
  try {
    const cambios = ((await io.leerResumen("cambios", false)) || {}).cambios || {};
    if (cambios[moneda] && cambios[moneda].dia >= dia) return;
    cambios[moneda] = { cambio: valor, dia };
    io.guardarResumen({ version: 1, cambios }, "cambios");
  } catch (e) {} // es solo una ayuda
}

// Pide el cambio de hoy de las monedas de los viajes y de las que ya se han usado. Sin red no pasa nada: se enseña el último que se supo.
async function refrescarCambios(ahora) {
  const sabidos = ((await io.leerResumen("cambios", false).catch(() => null)) || {}).cambios || {};
  const hoy = lib.fechaLocalIso(ahora);
  const cache = {};
  for (const moneda of new Set([...Object.keys(perfilMod.config().viajes || {}), ...Object.keys(sabidos)])) {
    if (!moneda || moneda === "EUR" || (sabidos[moneda] && sabidos[moneda].dia === hoy)) continue;
    await cambioBce(moneda, hoy, cache).catch(() => {});
  }
}

// Apunta los gastos fijos que tocan ya. Devuelve los apuntados.
async function apuntarFijos(ahora) {
  const guardado = await io.leerResumen("fijos");
  const nuevos = [];
  let cambios = false;
  for (const f of (guardado && guardado.fijos) || []) {
    for (const fecha of lib.vencimientos(f, ahora)) {
      const pago = lib.pagoFijo(f, fecha);
      if (!(await io.leerPendientes(pago.id)).length) {
        io.guardarPago(pago, false);
        nuevos.push(pago);
      }
      f.ultimo = lib.mesDe(fecha);
      cambios = true;
    }
  }
  if (cambios) io.guardarResumen(guardado, "fijos");
  if (!nuevos.length) return nuevos;
  const n = new Notification();
  n.title = nuevos.length === 1 ? "Gasto fijo apuntado" : `${nuevos.length} gastos fijos apuntados`;
  n.body = nuevos.map((p) => `${p.comercio} · ${lib.formatoImporte(p.importe, p.moneda)}`).join("\n");
  n.openURL = lib.enlacePanel({ ajuste: "fijos" });
  await n.schedule().catch(() => {}); // sin permiso de avisos, el gasto se apunta igual
  return nuevos;
}

// Pone un ID propio a las filas copiadas o escritas a mano. Si no puede, devuelve la tabla sin ellas, para que nadie las
// cambie creyendo que son otras.
async function arreglarIds(tabla) {
  const cambios = lib.idsPorArreglar(tabla);
  if (!cambios.length) return tabla;
  try {
    const { ids, rango } = await graph.leerIds();
    if (ids.length !== tabla.length || tabla.some((f, i) => String(f.id || "") !== ids[i])) throw new Error("Movimientos ha cambiado");
    const nuevos = ids.map(() => null);
    for (const { indice, id } of cambios) nuevos[indice] = id;
    await graph.escribirIds(rango, nuevos);
    for (const { indice, id } of cambios) tabla[indice].id = id;
    return tabla;
  } catch (e) {
    return tabla.filter((f, i) => !cambios.some((c) => c.indice === i)); // se reintenta la próxima vez
  }
}

const HORAS_REINTENTO_COPIA = 6; // tras un fallo
const MINUTOS_COPIA = 30; // lo que se espera a que OneDrive la termine
const SEGUNDOS_CORTE = 60; // si en este rato no ha contestado, es que se cortó a mitad

// Copia semanal del Excel en OneDrive, solo desde el iPhone de su dueño. El widget tiene unos segundos, así que cada paso
// (carpeta, encargo, comprobación) se guarda y la pasada siguiente sigue desde ahí. Hasta verla en la carpeta no cuenta como
// hecha ni se borra ninguna antigua. Devuelve el estado.
// De una en una: la de cada semana y una pedida a mano pueden coincidir en el panel, y saldrían dos.
let copiando = Promise.resolve();
function copiaSemanal(ahora, yaMismo = false) {
  const esta = copiando.then(() => llevarCopia(ahora, yaMismo));
  copiando = esta.catch(() => {});
  return esta;
}
async function llevarCopia(ahora, yaMismo) {
  let estado = (await io.leerResumen("copia")) || {};
  if (perfilMod.config().soy === 2 || !graph.haySesion() || graph.pausa()) return estado;
  const hace = (iso) => (iso ? (ahora - new Date(iso)) / 1000 : Infinity);
  const guardar = (cambios) => io.guardarResumen(Object.assign(estado, cambios), "copia");
  const toca = () => yaMismo || (!estado.nombre && lib.copiaCaducada(estado, ahora));
  if (!estado.nombre && !toca()) return estado;
  if (!yaMismo && estado.fallo && hace(estado.fallo.cuando) < HORAS_REINTENTO_COPIA * 3600) return estado;
  guardar({ desde: estado.desde || ahora.toISOString(), pasadas: (estado.pasadas || 0) + 1 });
  const aviso = lib.avisoCopia(estado, ahora);
  if (aviso) {
    guardar({ avisado: ahora.toISOString() });
    await avisarSinCopia(aviso);
  }
  try {
    if (!estado.carpeta) guardar({ carpeta: await graph.carpetaCopias() });
    const { carpeta } = estado;
    if (estado.nombre) {
      const copias = await graph.leerCopias(carpeta);
      if (copias.some((x) => x.name === estado.nombre && x.size > 0)) {
        estado = { hecha: estado.pedida };
        guardar();
        for (const x of lib.copiasSobrantes(copias, carpeta.libro.name)) await graph.borrarCopia(carpeta, x).catch(() => {});
      } else if (estado.aceptada) {
        const motivo = await graph.falloCopia(estado.seguimiento);
        if (motivo) throw new Error(`OneDrive no la ha hecho: ${motivo}`);
        if (hace(estado.pedida) > MINUTOS_COPIA * 60) throw new Error("OneDrive aceptó hacerla, pero no aparece en la carpeta");
      } else if (hace(estado.pedida) > SEGUNDOS_CORTE) {
        guardar({ nombre: null }); // el encargo no llegó: se repite
      }
    }
    if (toca()) {
      // Se anota antes de pedirla: si se corta aquí, la próxima vez se mira si está en vez de pedir otra.
      guardar({ carpeta, pedida: ahora.toISOString(), nombre: lib.nombreCopia(carpeta.libro.name, ahora), aceptada: false, fallo: null });
      guardar({ seguimiento: await graph.pedirCopia(carpeta, estado.nombre), aceptada: true });
    }
  } catch (e) {
    if (e.codigo !== "red") guardar({ fallo: { cuando: ahora.toISOString(), texto: e.message }, carpeta: null, nombre: null });
    throw e;
  }
  return estado;
}

// Hace una copia en el momento y espera un poco a que OneDrive la termine: true si está hecha, false si solo está pedida. Si no se puede, un error.
const ESPERAS_COPIA = 8;
async function copiaAhora() {
  if (graph.pausa()) throw new Error("En pausa no se toca tu Excel, ni para copiarlo. Reanuda, haz la copia y vuelve a pausar.");
  if (!graph.haySesion()) throw Object.assign(new Error("Hay que conectar otra vez con el Excel."), { codigo: "sesion" });
  const desde = new Date();
  let estado = await copiaSemanal(desde, true);
  for (let i = 0; i < ESPERAS_COPIA && estado.nombre; i++) {
    await new Promise((seguir) => Timer.schedule(2000, false, seguir));
    estado = await copiaSemanal(new Date());
  }
  if (estado.nombre) return false;
  if (!estado.hecha || new Date(estado.hecha) < desde) throw new Error("No he podido hacer la copia. Prueba otra vez.");
  return true;
}

async function avisarSinCopia(texto) {
  const n = new Notification();
  n.title = "Tu Excel está sin copia";
  n.body = texto;
  n.openURL = lib.enlacePanel({ ajuste: "copia" });
  await n.schedule().catch(() => {}); // sin permiso de avisos, se sigue intentando igual
}

// Las categorías con su reparto que más repites, para ponerlas arriba del menú sin tener que leer el Excel en ese momento.
function guardarRapidas(tabla, ahora) {
  const { yo, principal } = perfilMod.perfil();
  try {
    io.guardarResumen({ rapidas: lib.masUsadas(tabla, ahora, yo, principal), sitios: lib.sitiosDeSiempre(tabla, ahora, yo, principal) }, "rapidas");
  } catch (e) {
    // sin esto, el menú sale en su orden de siempre: no merece parar un envío
  }
}

const SEGUNDOS_ADELANTO = 60;
let adelanto = null;

// Lee la tabla mientras se rellena un gasto, para que al aceptar solo quede escribirlo. desde: antes de crear el pago.
function adelantar(desde) {
  if (!graph.haySesion() || graph.pausa()) return;
  adelanto = Promise.all([io.leerEnviados(), graph.leerTabla()])
    .then(([enviados, tabla]) => ({ desde, enviados: JSON.stringify(enviados), tabla })).catch(() => null); // sin red: se lee al enviar
}

// La tabla adelantada, si es de hace un momento y desde entonces este iPhone no ha enviado nada; si no, se vuelve a leer. Tampoco
// vale con un pago anterior pendiente: otro script puede haberlo escrito mientras tanto sin llegar a saberlo, y saldría dos veces.
async function tablaParaEnviar(pagos, enviados, ahora) {
  const a = await adelanto;
  adelanto = null;
  const vale = a && ahora - a.desde < SEGUNDOS_ADELANTO * 1000 && a.enviados === JSON.stringify(enviados) &&
    !lib.hayQueEnviar(pagos.filter((p) => new Date(p.fecha) < a.desde), enviados, ahora);
  return vale ? a.tabla : graph.leerTabla();
}

const INTENTOS_CERROJO = 30;
const MS_ENTRE_INTENTOS = 3000; // en total, lo que tarda en caducar el cerrojo de un script que se cortó
// iOS congela los scripts al salir de Scriptable y puede despertarlos mucho después, cuando lo que leyeron ya no vale: otro habrá
// enviado lo mismo, o la otra persona habrá apuntado en esa fila. Pasado este rato no se escribe más y se empieza de cero. Es menos
// que lo que dura el cerrojo, para que la última petición (25 s) acabe antes de que lo pueda tomar otro.
const MS_ENVIO = 60000;

// conPaciencia: si otro script está enviando (dos gastos muy seguidos, o el widget), espera a que acabe, porque puede no haber
// visto este. Es para cuando ya no hay nadie esperando.
async function enviar(conPaciencia = false) {
  const r = await intentarEnvio(conPaciencia);
  return conPaciencia && r.otraVez ? intentarEnvio(true) : r;
}

// El cerrojo de los envíos, o null si lo sigue teniendo otro script.
async function esperarCerrojo(conPaciencia) {
  let cerrojo = await io.tomarCerrojo(new Date());
  for (let i = 0; !cerrojo && conPaciencia && i < INTENTOS_CERROJO; i++) {
    await new Promise((seguir) => Timer.schedule(MS_ENTRE_INTENTOS, false, seguir));
    cerrojo = await io.tomarCerrojo(new Date());
  }
  return cerrojo;
}

// Deja de tocar el Excel, sin cortar un envío a mitad. Devuelve si ha podido.
async function pausar() {
  const cerrojo = await esperarCerrojo(true);
  if (!cerrojo) return false;
  graph.ponerPausa(new Date());
  if (io.tengoCerrojo(cerrojo)) io.soltarCerrojo();
  return true;
}

// Los pagos que esperan en el iPhone a que se pueda enviar.
async function cuantosEsperan() {
  const enviados = await io.leerEnviados();
  const ahora = new Date();
  return new Set((await io.leerPendientes(null)).filter((p) => lib.hayQueEnviar([p], enviados, ahora)).map((p) => p.id)).size;
}

// La configuración que corresponde al Excel de ahora, sin decir de quién es este iPhone. Lanza un error si no es uno de gastos.
async function configDelLibro() {
  const hojas = await graph.leerNombresHojas();
  const nombres = await graph.leerPersonas();
  const movimientos = nombres.FichaGastos ? JSON.parse(nombres.FichaGastos).hoja : "Movimientos";
  if (!hojas.includes(movimientos)) throw new Error("Ese Excel no tiene la hoja «Movimientos»: no es el de gastos.");
  const config = lib.configDesdeLibro(nombres, hojas, perfilMod.original());
  // Los nombres que se cambiaron en las preguntas del principio, si es el Excel que se da para empezar.
  const suyos = !config.ficha && hojas.includes("Empezar") && hojas.includes("Presupuesto") && lib.leerNombresPuestos((await graph.leerHoja(movimientos, lib.CASILLA_NOMBRES))[0][0]);
  return { hojas, config: suyos && Object.keys(suyos).length ? { ...config, nombres: suyos } : config };
}

// Pone en la configuración de quién es el iPhone y comprueba que el Excel tiene su pestaña de este año. Devuelve su perfil.
function ponerPersona({ hojas, config }, soy) {
  config.soy = soy;
  const perfil = lib.perfilDesde(config);
  const hoja = lib.hojaDe(config, perfil.modo, new Date().getFullYear());
  if (!hojas.includes(hoja)) throw new Error(`Al Excel le falta la pestaña «${hoja}».`);
  return perfil;
}

// otraVez: se ha quedado algo sin enviar porque ha pasado demasiado tiempo (MS_ENVIO) o porque su fila ya no es la que se leyó: la
// otra persona acaba de apuntar ahí o se ha tocado el Excel.
async function intentarEnvio(conPaciencia) {
  if (!graph.haySesion()) return { enviados: 0, error: "sin_sesion" };
  if (graph.pausa()) return { enviados: 0, error: "pausa" };
  const cerrojo = await esperarCerrojo(conPaciencia);
  if (!cerrojo) return { enviados: 0, error: "ocupado" };
  const ahora = new Date();
  const limite = Number(ahora) + MS_ENVIO;
  graph.escribirHasta(limite);
  const perfil = perfilMod.perfil();
  await apuntarFijos(ahora).catch(() => {});
  const cache = {};
  let n = 0;
  let otraVez = false;
  let enviados = {};
  let enviadosLeido = false;
  try {
    enviados = await io.leerEnviados();
    enviadosLeido = true;
    const pagos = await io.leerPendientes(null, undefined, true);
    const tabla = await tablaParaEnviar(pagos, enviados, ahora);
    guardarRapidas(tabla, ahora);
    const acciones = lib.planificarEnvio(pagos, tabla, enviados, ahora, 10, 60, perfil.yo, perfil.principal);
    const nuevas = [];
    let conFormulas = !lib.filasSinFormulas(tabla).rotas.length;
    for (const a of acciones) {
      const estadoFinal = lib.estadoEnviado(a.pago);
      if (a.tipo === "marcar") {
        enviados[a.pago.id] = estadoFinal;
        continue;
      }
      if (a.tipo === "borrar") {
        const antes = await graph.leerFila(a.indice);
        if (antes.id !== a.pago.id) {
          otraVez = true;
          continue;
        }
        await graph.vaciarFila(antes.numero);
        enviados[a.pago.id] = estadoFinal;
        n++;
        continue;
      }
      let { pago } = a;
      let antes = null;
      if (a.tipo === "actualizar" && pago.solo_reparto) {
        antes = await graph.leerFila(a.indice);
        if (antes.id !== pago.id) { // la fila ya no es la suya: sin pedir cambios de moneda para nada
          otraVez = true;
          continue;
        }
        pago = lib.repartoSobreFila(antes, pago);
      }
      let cambio = 1;
      if (pago.cambio_fijo) {
        cambio = pago.cambio_fijo; // corrección: el cambio que ya tenía la fila
      } else if (pago.importe !== null && pago.importe !== undefined && pago.moneda && pago.moneda !== "EUR") {
        try {
          cambio = await cambioBce(pago.moneda, lib.fechaLocalIso(new Date(pago.fecha)), cache);
        } catch (e) {
          if (ahora - new Date(pago.fecha) < HORAS_REINTENTO_CAMBIO * 3600000) continue; // se reintenta luego
          cambio = null;
        }
      }
      const fila = lib.filaTabla(pago, cambio, a.duplicado ? [lib.NOTA_DUPLICADO] : [], perfil.yo);
      if (a.tipo === "anadir") {
        nuevas.push({ id: a.pago.id, estado: estadoFinal, fila });
        continue;
      }
      antes = antes || (await graph.leerFila(a.indice));
      if (a.tipo === "rellenar" ? antes.id || !lib.filaVacia(antes) : antes.id !== a.pago.id) {
        otraVez = true;
        continue;
      }
      await graph.rellenarFila(a.indice, fila, antes); // "rellenar" o "actualizar"
      if (!antes.conFormulas) conFormulas = false;
      enviados[a.pago.id] = estadoFinal;
      n++;
    }
    if (nuevas.length) {
      if (!(await graph.anadirFilas(nuevas.map((x) => x.fila)))) conFormulas = false;
      for (const x of nuevas) enviados[x.id] = x.estado;
      n += nuevas.length;
    }
    if (!conFormulas) await lector.repararFormulas(await graph.leerTabla().catch(() => []));
    return { enviados: n, otraVez };
  } catch (e) {
    return { enviados: n, error: e.message, otraVez: Date.now() > limite };
  } finally {
    graph.escribirHasta(Infinity);
    if (io.tengoCerrojo(cerrojo)) { // si no, otro script lo tomó al caducar y lo que ha guardado es más nuevo
      if (enviadosLeido) {
        io.guardarEnviados(enviados);
        io.archivar(enviados, ahora, DIAS_ARCHIVO);
      }
      io.soltarCerrojo();
    }
  }
}

// En lo que sigue, l es un lector (gastos-lector): con el mismo, varias lecturas no piden dos veces lo mismo.

// Límites con nombre en la hoja Movimientos (LimiteOcio… para la primera persona y con prefijo para la segunda);
// si falta uno, el de por defecto.
async function leerLimites(l, factor, prefijo = "") {
  const valores = await Promise.all(lib.BARRAS.map((b) => l.valor(lib.nombreLimite(b.clave, prefijo))));
  return Object.fromEntries(lib.BARRAS.map((b, i) => [b.clave, Number(valores[i] === undefined ? b.limite : valores[i]) * factor]));
}

// El objetivo de ahorro tal como está en el Excel; null si esa casilla no existe.
async function leerObjetivo(l, modo) {
  const v = await l.valor(lector.nombreObjetivo(modo));
  return v === undefined ? null : v;
}

const FILAS_ANIO = 60; // las que miran las gráficas

// Todo lo que hace falta para enseñar un mes, pedido a la vez: así se espera a la red una sola vez. antes: la hoja del año pasado, solo en enero.
async function leerDelMes(l, modo, ahora) {
  const config = perfilMod.config();
  const [valores, tabla, limites, objetivo, antes] = await Promise.all([l.hoja(lib.hojaDe(config, modo, ahora.getFullYear())), l.tabla(),
    leerLimites(l, modo === "juntos" ? 2 : 1, modo === "persona2" ? config.prefijoLimite2 : ""), leerObjetivo(l, modo),
    ahora.getMonth() ? null : l.hoja(lib.hojaDe(config, modo, ahora.getFullYear() - 1), FILAS_ANIO).catch(() => null)]);
  return { valores, tabla, limites, objetivo, antes };
}

// Lo que completa el mes: el objetivo de ahorro, la comparación y el gasto día a día frente al mes pasado.
function completar(resumen, { valores, tabla, objetivo, antes }, ahora, modo, principal) {
  const hoja = ahora.getMonth() ? valores : antes;
  const pasado = hoja && lib.resumenDesdeValores(hoja, lib.mesDe(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1)), {}, [], 0, "").gastos;
  return Object.assign(resumen, { objetivo, comparado: lib.compararMeses(tabla, ahora, modo, principal), ritmo: lib.ritmoMes(tabla, ahora, modo, principal, resumen.gastos, pasado) });
}

async function actualizarResumen(l) {
  const ahora = new Date();
  const perfil = perfilMod.perfil();
  const mes = lib.mesDe(ahora);
  const leido = await leerDelMes(l, perfil.modo, ahora);
  const { tabla } = leido;
  guardarRapidas(tabla, ahora);
  const mias = tabla.filter((f) => (f.quien || perfil.principal) === perfil.yo);
  const incluidos = mias.filter((f) => f.id && typeof f.fecha === "number" && lib.mesDeSerial(f.fecha) === mes)
    .map((f) => String(f.id));
  const sinCategoria = mias.filter((f) => f.categoria === lib.SIN_CATEGORIA).length;
  const resumen = completar(lib.resumenDesdeValores(leido.valores, mes, leido.limites, incluidos, sinCategoria, ahora.toISOString()), leido, ahora, perfil.modo, perfil.principal);
  const enviados = await l.enviados();
  // Lo que ya se había enviado y no cuenta: lo de este mes que no está en él y lo que seguía sin categoría y ya no tiene fila.
  const [cuentan, estan] = [new Set(incluidos), new Set(tabla.map((f) => String(f.id)))];
  resumen.quitados = Object.keys(enviados).filter((id) => (id.startsWith(lib.prefijoMes(ahora)) ? !cuentan.has(id) : enviados[id] === "provisional" && !estan.has(id)));
  resumen.ajenos = resumen.quitados.filter((id) => estan.has(id));
  io.guardarResumen(resumen);
  return Object.assign(resumen, { tabla, enviados }); // para el panel; no se guarda
}

// Lo mismo para el widget, que solo lee una vez: si mientras tanto otro script ha enviado un pago, la hoja y la tabla pueden no ser del mismo momento.
async function resumenAlDia() {
  const l = lector.crear();
  const resumen = await actualizarResumen(l);
  return (await l.seHaEnviado()) ? actualizarResumen(l.siguiente()).catch(() => resumen) : resumen;
}

// Otras pestañas del año para el widget (campo Parameter): "persona1", "persona2" o "juntos".
async function actualizarResumenDe(modo, l = lector.crear()) {
  const ahora = new Date();
  const leido = await leerDelMes(l, modo, ahora);
  const resumen = completar(lib.resumenDesdeValores(leido.valores, lib.mesDe(ahora), leido.limites, [], 0, ahora.toISOString()), leido, ahora, modo, perfilMod.config().persona1);
  io.guardarResumen(resumen, `resumen-${modo}`);
  return Object.assign(resumen, { tabla: leido.tabla, enviados: await l.enviados() });
}

const DIAS_ANIO_CERRADO = 7;
const VERSION_HISTORICO = 3; // la 2 lleva lo gastado en cada fila, y la 3, el dinero líquido; lo guardado con otra se vuelve a leer

// Diciembre se puede tocar durante enero: el año no está cerrado hasta febrero.
const cerradoVale = (x, anio, ahora) => new Date(x.leido) >= new Date(Number(anio) + 1, 1, 1) && ahora - new Date(x.leido) < DIAS_ANIO_CERRADO * 86400000;
// Los años de más allá del que viene son solo previsión: se leen una vez al día, y entre medias se ajustan al dinero con que acaba el anterior.
const esLejano = (anio, ahora) => Number(anio) > ahora.getFullYear() + 1;
const sigueValiendo = (x, anio, ahora) => !!x && (esLejano(anio, ahora) ? new Date(x.leido).toDateString() === ahora.toDateString() : cerradoVale(x, anio, ahora));

// Las hojas de este año ya las pide el mes, con más filas.
const leerHojaDeAnio = (l, hoja, anio, ahora) => (Number(anio) === ahora.getFullYear() ? l.hoja(hoja) : l.hoja(hoja, FILAS_ANIO));

// Las pestañas de cada año. Los widgets, hasta el que viene; el panel, hasta el último que haya (lejos).
function aniosDe(nombres, modo, ahora, lejos) {
  return Object.fromEntries(Object.entries(lib.hojasPorAnio(nombres, perfilMod.config(), modo)).filter(([a]) => lejos || !esLejano(a, ahora)));
}

const historicoGuardado = (l, modo) => l.unaVez(`historico:${modo}`, async () => {
  const guardado = (await io.leerResumen(`historico-${modo}`)) || {};
  return (guardado.version === VERSION_HISTORICO && guardado.hojas) || {};
});

// Pide ya lo que va a leer actualizarHistorico, con las pestañas que había la última vez. Si han cambiado, allí se piden las que falten.
async function pedirHistorico(l, modo, todo, ahora, lejos = true) {
  const [recordadas, anterior] = await Promise.all([l.hojasRecordadas(), historicoGuardado(l, modo).catch(() => ({}))]);
  for (const [anio, hojas] of Object.entries(aniosDe(recordadas, modo, ahora, lejos))) {
    for (const h of hojas) if (todo || !sigueValiendo(anterior[h], anio, ahora)) leerHojaDeAnio(l, h, anio, ahora).catch(() => {});
  }
}

// Todas las pestañas de año, para las gráficas. Las de años pasados apenas cambian: se releen una vez por semana, o
// siempre con «todo».
async function actualizarHistorico(modo, todo, compartido = null) {
  const ahora = new Date();
  const l = compartido || lector.crear();
  // Para una sola casilla no compensa pedir la lista de nombres.
  const objetivo = compartido ? leerObjetivo(l, modo) : graph.leerNombre(lector.nombreObjetivo(modo)).catch(() => null);
  if (!compartido) pedirHistorico(l, modo, todo, ahora, false).catch(() => {});
  const [anterior, nombres] = await Promise.all([historicoGuardado(l, modo), l.nombresHojas()]);
  const anios = aniosDe(nombres, modo, ahora, !!compartido);
  // Un año cerrado vale unos días, pero en Movimientos puede entrar después algo suyo (un pago que esperaba) o quitarse: en el panel, que
  // enseña la lista junto al total, su pestaña se vuelve a leer entonces.
  const tabla = compartido ? await l.tabla().catch(() => null) : null;
  const hojas = {};
  await Promise.all(Object.entries(anios).flatMap(([anio, suyas]) => {
    const huella = tabla ? lib.huellaDelAnio(tabla, anio) : undefined;
    return suyas.map(async (h) => {
      const x = anterior[h];
      if (!todo && sigueValiendo(x, anio, ahora) && (!tabla || x.huella === huella)) return void (hojas[h] = x);
      try {
        hojas[h] = Object.assign({ leido: ahora.toISOString(), huella }, lib.serieDeHoja((await leerHojaDeAnio(l, h, anio, ahora)).slice(0, FILAS_ANIO), anio));
      } catch (e) {
        // De un año cerrado sin cambios en Movimientos vale lo que había: un corte al leerlo no deja sin poner al día este año.
        if (todo || !x || Number(anio) >= ahora.getFullYear() || (tabla && x.huella !== huella)) throw e;
        hojas[h] = x;
      }
    });
  }));
  const historico = { version: VERSION_HISTORICO, generado: ahora.toISOString(), anios, hojas: lib.enlazarLejanos(anios, hojas, ahora.getFullYear() + 1), objetivo: await objetivo };
  if (!compartido) { // un widget no lee los lejanos: que no los borre de lo que enseñará el panel
    const todos = aniosDe(nombres, modo, ahora, true);
    for (const a of Object.keys(todos)) if (!anios[a] && todos[a].every((h) => anterior[h])) Object.assign(historico.anios, { [a]: todos[a] }), todos[a].forEach((h) => { historico.hojas[h] = anterior[h]; });
    historico.hojas = lib.enlazarLejanos(historico.anios, historico.hojas, ahora.getFullYear() + 1);
  }
  io.guardarResumen(historico, `historico-${modo}`);
  if (modo === perfilMod.perfil().modo) await guardarPrevision(lib.hastaElQueViene(lib.unirHistorico(historico), lib.mesDe(ahora)), lib.mesDe(ahora));
  return historico;
}

// Enseña en el Excel los años ya hechos que tocan: siempre los tres que vienen (en 2028, hasta 2031). Solo si el Excel dice que los ha dejado
// ahí alargar.py: una pestaña que haya escondido una persona se queda como está. Devuelve las que ha enseñado.
const { ANIOS_A_LA_VISTA, NOMBRE_ANIOS } = graph;
let mostrando = null;
function mostrarAnios(ahora) {
  const tocan = graph.hojasOcultas().filter((n) => Number(n.match(/\b20\d\d\b/)[0]) <= ahora.getFullYear() + ANIOS_A_LA_VISTA);
  if (!tocan.length) return Promise.resolve([]);
  mostrando = mostrando || (async () => {
    if (!(await graph.hayNombre(NOMBRE_ANIOS))) return [];
    for (const n of tocan) await graph.ensenarHoja(n);
    return tocan;
  })().finally(() => { mostrando = null; });
  return mostrando;
}

// La primera previsión de cada mes, para poder decir cómo ha cambiado.
async function guardarPrevision(puntos, mes) {
  const previsiones = ((await io.leerResumen("previsiones")) || {}).meses || {};
  const ultimo = puntos.filter((p) => p.total !== null).pop();
  if (!ultimo || ultimo.mes <= mes || previsiones[mes]) return;
  io.guardarResumen({ version: 1, meses: Object.assign({}, previsiones, { [mes]: { hasta: ultimo.mes, total: ultimo.total } }) }, "previsiones");
}

// Resumen del último mes cerrado: { mes, texto }.
async function cierreDeMes(ahora) {
  const config = perfilMod.config();
  const { modo } = perfilMod.perfil();
  const mes = lib.mesAnterior(lib.mesDe(ahora));
  const historico = await actualizarHistorico(modo, true);
  const [valores, limites] = await Promise.all([graph.leerHoja(lib.hojaDe(config, modo, mes.slice(0, 4)), "A1:N150"),
    leerLimites(lector.crear(), 1, modo === "persona2" ? config.prefijoLimite2 : "")]);
  const resumen = lib.resumenDesdeValores(valores, mes, limites, [], 0, ahora.toISOString());
  const previsiones = ((await io.leerResumen("previsiones")) || {}).meses || {};
  return { mes, texto: lib.textoCierre(lib.hastaElQueViene(lib.unirHistorico(historico), lib.mesDe(ahora)), resumen, mes, previsiones, lib.mesDe(ahora)) };
}

// Lo gastado en los últimos meses cerrados, con los límites de ahora: [resumen de cada mes].
async function mesesAnteriores(ahora, cuantos) {
  const config = perfilMod.config();
  const { modo } = perfilMod.perfil();
  const hojas = {};
  const meses = lib.mesesCerrados(ahora, cuantos);
  const deMes = (mes) => lib.hojaDe(config, modo, mes.slice(0, 4));
  // Todo a la vez, para esperar a la red lo menos posible. null: ese año aún no se usaba este Excel.
  const [limites] = await Promise.all([leerLimites(lector.crear(), 1, modo === "persona2" ? config.prefijoLimite2 : ""),
    ...[...new Set(meses.map(deMes))].map(async (hoja) => { hojas[hoja] = await graph.leerHoja(hoja, "A1:N150").catch((e) => { if (e.codigo === "pestana") return null; throw e; }); })]);
  const resumenes = [];
  for (const mes of meses) {
    const hoja = deMes(mes);
    if (hojas[hoja]) resumenes.push(lib.resumenDesdeValores(hojas[hoja], mes, limites, [], 0, ahora.toISOString()));
  }
  return { resumenes, limites };
}

module.exports = { refrescarCambios, pausar, cuantosEsperan, configDelLibro, ponerPersona, apuntarFijos, arreglarIds, copiaSemanal, copiaAhora, mesesAnteriores, adelantar, enviar, actualizarResumen, resumenAlDia, actualizarResumenDe, actualizarHistorico, pedirHistorico, mostrarAnios, leerDelMes, cierreDeMes };

// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: th-large;
// El panel: mes, año, botes e inversiones en una página que se toca, y desde ella se apunta y se corrige. Sale al momento con lo
// último guardado y se pone al día solo.
// Cuál es el último que se ha abierto: si se abre otro, el de antes no se vuelve a poner encima. Lo primero, para que se sepa cuanto antes.
const ABIERTO = "gastos-panel-abierto";
const YO = String(Math.random());
if (!config.runsInWidget) Keychain.set(ABIERTO, YO);
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const arreglos = importModule("gastos-arreglos");
const lector = importModule("gastos-lector");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");
const d = importModule("gastos-dibujo");
const cartera = importModule("gastos-cartera");
const mes = importModule("vista-mes");
const P = importModule("panel-datos");
const apuntar = importModule("panel-apuntar");
const invertir = importModule("panel-invertir");
const botes = importModule("panel-botes");
const patrimonio = importModule("gastos-patrimonio");
const seguir = importModule("gastos-seguir");
const pedidos = importModule("panel-cola");
const ajustes = importModule("panel-ajustes");
// Los pagos en otra moneda que se quedaron sin euros porque el BCE no dio el cambio: hay que ponerlo a mano.
const sinCambio = (x) => Object.values(x.formas || {}).filter((f) => f.sinCambio).length;
const SIN_EXCEL = ["guardarEstilo", "volverEstilo", "guardarFoto", "quitarFoto", "copiarTexto", "pegarTexto"]; // no tocan el Excel: van al momento, también en pausa o sin conexión
const cuestionario = importModule("gastos-cuestionario");
const clasificar = importModule("gastos-clasificar");
const { html, json } = importModule("panel-pagina");
const version = importModule("gastos-version");
const { limpiar } = importModule("gastos-limpieza");

let [PERFIL, OTROS] = [];
function leerPerfil() {
  PERFIL = perfilMod.perfil();
  OTROS = PERFIL.otro ? [{ modo: PERFIL.modo, nombre: PERFIL.yo }, { modo: PERFIL.modo === "persona1" ? "persona2" : "persona1", nombre: PERFIL.otro }, { modo: "juntos", nombre: "Juntos" }] : [];
}
leerPerfil();
const suyo = (modo) => (modo === PERFIL.modo ? null : modo); // vista-mes llama null a la pestaña propia
const MS_PINTAR = 300;
const MS_ABRIR = 700; // lo que tarda en salir la página
const FORMATO_PANTALLA = 17; // hay que subirlo si cambia lo que se le da a la página
const MS_DOS_VECES = 5000; // cerrar otra vez en este tiempo es querer salir
const MS_OTRO = 500; // lo que tarda en saberse si se ha cerrado porque se abre otro
const LIMITE = d.TIEMPO_EN_APP_MS;
const MS_PREGUNTAR = 800; // lo que se espera a saber si han tocado el Excel; si tarda más, se lee sin saberlo
const MS_ASENTADO = 2 * 60000; // un cambio de hace menos puede no haberse visto entero al leer: entonces no se da por sabido
const MS_PRECIOS = 30 * 60000; // las inversiones cambian aunque nadie toque el Excel
const MS_TABLA_VALE = 120000; // al corregir se parte de cómo está el gasto en el Excel: si se leyó hace más, se lee otra vez

const HAY_NUEVA = { texto: "Hay versión nueva · Toca", script: "Gastos-Actualizar" };

function leerEstado(texto) {
  try {
    return Object.assign({}, JSON.parse(texto));
  } catch (e) {
    return {};
  }
}

// Lo que guarda el iPhone. Un archivo que solo está en iCloud y no se puede traer no impide abrir el panel.
const guardadoEn = (nombre) => io.leerResumen(nombre).catch(() => null);
// deVerdad: por si otro script ha cambiado alguno con el panel abierto.
const pagosDelIphone = async (deVerdad = false) => ({ pagos: await io.leerPendientes(null, undefined, deVerdad).catch(() => []), enviados: await io.leerEnviados().catch(() => ({})) });

// Movimientos tal como se leyó la última vez: { filas, cuando, enviados }. Lo que se haya enviado después de lo que dice «enviados» puede no estar
// en las filas: de eso manda lo que tiene el iPhone.
let ultimaTabla = null;

// Los gastos con día y, de los que se pueden tocar, lo que necesita el formulario.
async function gastosConDia({ modo, ahora, tabla, guardados, incluidos }, iphone) {
  const todo = { tabla, guardados, incluidos, ...iphone, ahora, modo, propio: modo === PERFIL.modo, yo: PERFIL.yo, principal: PERFIL.principal };
  const leida = !tabla && ultimaTabla ? { tabla: ultimaTabla.filas, enviados: ultimaTabla.enviados } : {};
  return { movs: P.movimientos(todo), formas: await apuntar.formas(P.losRevisables({ ...todo, ...leida })) };
}

// Las inversiones de cada persona: { persona1, persona2 }.
const LAS_DE = () => (OTROS.length ? ["persona1", "persona2"] : ["persona1"]);
const carterasGuardadas = async () => Object.fromEntries(await Promise.all(LAS_DE().map(async (q) => [q, await guardadoEn(cartera.de(q).RESUMEN)])));

// Lo que es igual se mire a quien se mire: los pagos son un archivo cada uno, y leerlos es lo que más tarda.
const comun = async (deVerdad = false) => { const [iphone, propio, carteras] = await Promise.all([pagosDelIphone(deVerdad), guardadoEn(), carterasGuardadas()]); return { iphone, propio, carteras }; };
async function guardado(modo, ahora, { iphone, propio, carteras }) {
  const [resumen, anterior, historico] = await Promise.all([modo === PERFIL.modo ? propio : guardadoEn(`resumen-${modo}`), guardadoEn(`panel-${modo}`), guardadoEn(`historico-${modo}`)]);
  const { movs = [], botes = null, patrimonio: loTenido = null, formas = {} } = anterior || {};
  // Los que ya cuentan sin que se haya vuelto a leer el Excel.
  const incluidos = ((propio && propio.incluidos) || []).concat(lib.sinLeer(iphone.pagos, iphone.enviados, propio, ahora).filter((p) => p.yaEnviado).map((p) => p.id));
  const x = await gastosConDia({ modo, ahora, tabla: null, guardados: movs, incluidos }, iphone);
  // Con lo guardado ya se puede abrir el formulario de cualquiera: al guardar se parte de cómo está en el Excel. Solo este mes y el pasado.
  const desde = `${lib.mesAnterior(lib.mesDe(ahora))}-01`;
  const quitados = new Set(iphone.pagos.filter((p) => p.eliminado).map((p) => p.id)); // hasta que se lea otra vez el Excel
  x.formas = { ...Object.fromEntries(Object.entries(formas).filter(([id, f]) => f.fecha >= desde && !quitados.has(id))), ...x.formas };
  return { t: mes.guardados(ahora, suyo(modo), { resumen, ...iphone }), botes, patrimonio: loTenido, historico, carteras, avisos: {}, esperan: 0,
    ...x };
}


// Una sola a la vez: añade al Excel la línea del día, y dos juntas (al cambiar de persona mientras lee) la añadirían dos veces.
let enMarcha = null;
let pedidas = 0; // lo pedido en el panel que espera su turno
let turno = Promise.resolve(); // leer y apuntar inversiones, de una en una: apuntar mueve filas
const enTurno = (f) => { const suyo = turno.then(f); turno = suyo.catch(() => {}); return suyo; };
// Comparar dos Excel (Ajustes) hace que todo lea del que se está mirando: antes acaba lo que esté en marcha y, mientras, nada más toca el Excel.
let comparando = false;
const tocando = new Set();
function conExcel(f) {
  if (comparando) return Promise.reject(Object.assign(new Error("Espera a que acabe de comparar los dos Excel."), { codigo: "pausa" }));
  const suyo = Promise.resolve().then(f);
  tocando.add(suyo);
  return suyo.finally(() => tocando.delete(suyo));
}
async function aSolas(f) {
  if (comparando) throw new Error("Espera a que acabe de comparar los dos Excel.");
  comparando = true;
  try {
    while (tocando.size) await Promise.allSettled([...tocando]); // al acabar una lectura puede quedar escribiendo lo de las inversiones
    return await f();
  } finally {
    comparando = false;
  }
}

let inversionesLeidas = false; // bien, desde que se ha abierto: se leen las de los dos a la vez y no hace falta otra vez al cambiar de persona
// { datos, escrito }: se enseñan en cuanto se saben, y se siguen escribiendo en el Excel. datos: { carteras: las que se han podido leer, fallo }. l: el
// lector, para no pedir las de quien no tiene pestañas.
function leerInversiones(l = null) {
  if (enMarcha) return enMarcha;
  const avisar = {};
  const sabidos = Object.fromEntries(LAS_DE().map((q) => [q, new Promise((r) => { avisar[q] = r; })]));
  const partes = {};
  const escrito = enTurno(async () => {
    let antes = null; // se leen a la vez y se escriben una detrás de otra
    for (const q of LAS_DE()) {
      const [suya, turnoDe] = [cartera.de(q), antes];
      const lectura = (async () => {
        if (q === "persona2" && !(l ? (await l.nombresHojas()).includes(suya.HOJA) : await guardadoEn(suya.RESUMEN))) return null;
        return suya.actualizar({ alSaber: avisar[q], turno: turnoDe }).catch((e) => { if (e.codigo !== "sinTabla") throw e; return null; });
      })();
      lectura.then(avisar[q], (e) => avisar[q]({ fallo: e }));
      antes = lectura.catch(() => {});
      partes[q] = lectura;
    }
    const fallo = (await Promise.allSettled(Object.values(partes))).find((r) => r.reason);
    if (fallo) throw fallo.reason;
  });
  tocando.add(escrito);
  const acabar = () => { tocando.delete(escrito); enMarcha = null; };
  escrito.then(acabar, acabar);
  const datos = Promise.all(LAS_DE().map(async (q) => [q, await sabidos[q]])).then((todas) => {
    const mal = todas.find(([, c]) => c && c.fallo);
    return { carteras: Object.fromEntries(todas.filter(([, c]) => !c || !c.fallo)), fallo: mal ? mal[1].fallo : null };
  });
  enMarcha = { datos, escrito };
  return enMarcha;
}

// Lo que espera en el iPhone, sea de quien sea y del mes que sea: vista-mes solo mira los dos últimos. De uno en uno, o el segundo se
// encontraría el Excel ocupado por el primero.
let envios = Promise.resolve();
function enviarLoQueEspera(conPaciencia = false) {
  const este = envios.then(async () => ((await envio.cuantosEsperan()) ? envio.enviar(conPaciencia) : { enviados: 0 }));
  envios = este.catch(() => {});
  return este;
}

// Cuál es el Excel que hay ahora mismo: la hora de su último cambio, o null si no se sabe o si es demasiado reciente para fiarse.
async function marcaDelExcel() {
  const cambio = await graph.modificado().catch(() => null);
  return cambio && Date.now() - cambio > MS_ASENTADO ? cambio.toISOString() : null;
}
// Lo mismo, sin retrasar la lectura si no contesta pronto.
const marcaPronto = () => Promise.race([marcaDelExcel(), new Promise((r) => Timer.schedule(MS_PREGUNTAR, false, () => r(null)))]);

// Una pasada: lo que espera en el iPhone va primero al Excel y después se lee, pidiendo cada cosa una vez aunque la usen varias personas.
// Todo se pide de golpe, y lo del mes de quien se mira (el primero de modos), lo primero.
// apuntado: { botes } si viene de apuntar algo: se relee solo lo que eso cambia.
let ultimoLector = null;
function nuevaPasada(ahora, modos, { todo = false, sinInversiones = false, apuntado = null } = {}) {
  const p = { modo: modos[0], todo, nueva: d.hayVersionNueva(ahora), inversiones: null, marca: null };
  p.visto = new Promise((r) => { p.yaSeHaVisto = r; }); // el mes de quien se mira, ya enseñado
  p.lista = conExcel(async () => {
    await envio.apuntarFijos(ahora).catch(() => {});
    const { resumen: intento } = await d.leerExcel(enviarLoQueEspera(), LIMITE);
    if (!apuntado) p.marca = marcaDelExcel(); // antes de leer nada: lo que se cambie después será otra marca. Recién apuntado, no serviría
    const l = ultimoLector = apuntado && ultimoLector ? ultimoLector.siguiente(apuntado) : lector.crear();
    for (const m of modos) envio.leerDelMes(l, m, ahora).catch(() => {});
    for (const m of modos) envio.pedirHistorico(l, m, todo, ahora).catch(() => {});
    l.nombresHojas();
    for (const x of [botes, patrimonio]) x.pedir(l).catch(() => {});
    if (!sinInversiones || enMarcha) p.inversiones = leerInversiones(l);
    return { l, intento };
  });
  p.lista.catch(() => {});
  // Lo tenía otro script, ha fallado o tarda: otra vez y con paciencia, sin que nadie lo espere mirando. Un lector nuevo si desde que se empezó a
  // leer se ha enviado algo, desde aquí o desde otro script.
  let otra = null;
  p.otra = () => (otra = otra || p.lista.then(async ({ l, intento }) => {
    if (!intento || intento.otraVez || ![undefined, "pausa", "sin_sesion"].includes(intento.error)) await enviarLoQueEspera(true);
    return (await l.seHaEnviado()) ? (ultimoLector = l.siguiente()) : null;
  }).catch(() => null));
  return p;
}

async function leerMes(x, modo, ahora, l) {
  const despues = [];
  x.t = await mes.datos(ahora, suyo(modo), LIMITE, despues, l);
  if (!x.t.tabla) return despues;
  const tabla = await l.unaVez("ids", () => envio.arreglarIds(x.t.tabla));
  const { enviados } = x.t;
  ultimaTabla = { filas: tabla, cuando: Date.now(), enviados };
  Object.assign(x, await gastosConDia({ modo, ahora, tabla }, { ...(await pagosDelIphone()), enviados }));
  return despues;
}

// Desde cuándo son las inversiones: las más antiguas.
const deCuando = (carteras) => Object.values(carteras || {}).map((c) => c && c.generado).filter(Boolean).sort()[0] || null;
// Los años que se quedaron sin enlazar con las inversiones. Lo que se haya pedido va antes.
async function enlazarLoQueFalte(ahora) {
  for (const q of LAS_DE()) if (!pedidas && (await cartera.de(q).porSeguir())) await conExcel(() => enTurno(() => cartera.de(q).enlazarSolo(lib.fechaLocalIso(ahora).slice(0, 10))));
}

// El aviso de las 20:00: puede haberse clasificado a mano en el Excel. Sin permiso de avisos, o con un pago solo en iCloud, lo demás se lee igual.
const recordar = () => ui.recordarPendientes(ultimaTabla).catch(() => {});

// Va cambiando x con lo que trae la pasada: primero el mes y después lo demás. Lo que falla se queda como estaba y deja su aviso.
// avance: se llama con el mes ya leído. yaGuardado: cuando ya no va a guardar nada de esta pasada.
async function leer(x, modo, ahora, pasada, avance, yaGuardado) {
  const { l } = await pasada.lista;
  let botesLeidos = null;
  let despues = await leerMes(x, modo, ahora, l);
  // Lo que aún no está en el Excel no se guarda: sale cada vez de los pagos del iPhone.
  const guardar = () => { if (x.t.tabla) io.guardarResumen({ version: 1, movs: x.movs.filter((m) => m.espera !== "nuevo"), botes: x.botes, patrimonio: x.patrimonio, formas: x.formas }, `panel-${modo}`); };
  guardar();
  await avance();
  if (x.t.tabla) await l.unaVez("recordar", recordar);
  const parte = async (nombre, lectura, generado, poner) => {
    const { resumen, motivo } = await d.leerExcel(lectura, LIMITE);
    if (resumen) poner(resumen);
    if (nombre === "inversiones") inversionesLeidas = !!resumen;
    x.avisos[nombre] = [lib.avisoParada(motivo, generado, ahora)].filter(Boolean);
  };
  const delExcel = (de) => Promise.all([
    parte("anio", envio.actualizarHistorico(modo, pasada.todo, de), x.historico && x.historico.generado, (h) => { x.historico = h; }),
    parte("botes", botes.leer(ahora, de, modo), null, (b) => { x.botes = botesLeidos = b; }),
    parte("patrimonio", patrimonio.leerPanel(ahora, de, modo), null, (p) => { x.patrimonio = p; }),
  ]);
  const [otro] = await Promise.all([
    pasada.otra(),
    l.unaVez("cuestionario", () => cuestionario.mirar(l)).catch(() => {}), // si a este Excel le faltan las cifras de quien empieza
    delExcel(l).then(yaGuardado),
    !pasada.inversiones ? null : parte("inversiones", pasada.inversiones.datos.then(({ carteras, fallo }) => { x.carteras = { ...x.carteras, ...carteras }; if (fallo) throw fallo; return true; }), deCuando(x.carteras), () => {}),
  ]);
  if (pasada.inversiones) despues.push(() => pasada.inversiones.escrito.catch(() => { inversionesLeidas = false; })); // se reintenta en la próxima lectura
  if (otro) {
    despues = despues.concat(await leerMes(x, modo, ahora, otro));
    await delExcel(otro);
  }
  if (botesLeidos && (botesLeidos.pendiente || botesLeidos.hayMal || botesLeidos.sinEnlazar)) despues.push(() => conExcel(() => enTurno(() => botes.alDia(botesLeidos, ahora, () => pedidas > 0, modo)))); // si no puede, la próxima vez
  if (pasada.inversiones) despues.push(() => enlazarLoQueFalte(ahora)); // igual
  x.esperan = await envio.cuantosEsperan();
  x.avisos.mes = [x.t.aviso, x.esperan && !x.t.aviso && { texto: `${x.esperan} sin enviar al Excel · Se reintenta solo` }, x.t.sinCategoria && { texto: `${x.t.sinCategoria} sin categoría · Revisar ›`, lista: true },
    sinCambio(x) && { texto: `${sinCambio(x)} sin cambio a euros · Revisar ›`, lista: true },
    (await pasada.nueva) && HAY_NUEVA].filter(Boolean);
  guardar();
  return despues;
}

// El gasto que se va a corregir, tal como está ahora en el Excel; sin conexión, el del iPhone.
async function buscarGasto(id) {
  if (!ultimaTabla || Date.now() - ultimaTabla.cuando > MS_TABLA_VALE) {
    const enviados = await io.leerEnviados().catch(() => ({}));
    const { resumen: filas } = await d.leerExcel(graph.leerTabla().then(envio.arreglarIds), LIMITE);
    ultimaTabla = filas ? { filas, cuando: Date.now(), enviados } : null;
  }
  await io.leerPendientes(id, undefined, true).catch(() => {}); // el suyo, de verdad: se guarda encima
  const iphone = await pagosDelIphone();
  const p = P.losRevisables({ tabla: null, ...iphone, ...(ultimaTabla && { tabla: ultimaTabla.filas, enviados: ultimaTabla.enviados }), ahora: new Date(), yo: PERFIL.yo, principal: PERFIL.principal }).get(id);
  if (!p) throw new Error(ultimaTabla ? "Ese gasto ya no está en tu Excel, o se ha cambiado desde otro sitio." : "Sin conexión no se puede cambiar este gasto.");
  return p;
}

async function main() {
  if (!perfilMod.configurado()) return ui.avisarError("Este iPhone aún no está dado de alta. Ejecuta primero el script Gastos-Alta.");
  const w = new WebView();
  io.recordarLeido();
  const estado = leerEstado((args.queryParameters || {}).en);
  if (!ajustes.PANTALLAS.includes(estado.ajuste)) delete estado.ajuste;
  let [eleccion, suEstilo, seguidos] = await Promise.all([guardadoEn("barras").then((x) => (x || {}).barras), guardadoEn("estilo"), // suEstilo: { version, estilo, antes }
    seguir.vista(new Date()).catch((e) => ({ lista: [], hora: null, fallo: e.message }))]); // seguidos: lo que se sigue sin tenerlo
  let modo = OTROS.some((o) => o.modo === estado.modo) ? estado.modo : PERFIL.modo;
  let vez = 0;
  const ultima = {}; // de cada persona, la última lectura que se ha empezado: lo que llegue de una anterior ya es viejo
  const leyendo = {}; // y la que está en marcha
  let mesLeido = Promise.resolve(); // el de la última lectura, haya podido o no
  let todoGuardado = Promise.resolve(); // y el mes, el año y los botes de todas las empezadas
  let trabajo = Promise.resolve(); // todo lo que no se puede cortar al cerrar
  const alAcabar = (p) => { trabajo = Promise.all([trabajo, p]); };
  // Mandarle algo mientras se abre la dejaba en negro en el iPhone: sin conexión o en pausa se acaba de leer antes de que salga.
  let yaSeVe;
  const seVe = new Promise((r) => { yaSeVe = r; });
  const mandar = async (js) => { await seVe; return w.evaluateJavaScript(`${typeof js === "function" ? js() : js}; 0`).catch(() => {}); }; // ya cerrada
  // Lo de quien se mira se enseña; lo de otra persona solo lo recuerda la página, para cuando se la toque.
  const vistos = {}; // lo último de cada persona, para enseñarlo al abrir la próxima vez
  const firma = () => ({ fija: [version.numero, FORMATO_PANTALLA, JSON.stringify(eleccion || null), graph.baseLibro(), String(graph.pausa()), PERFIL.modo, PERFIL.yo, PERFIL.otro], hoy: [lib.fechaLocalIso(new Date()).slice(0, 10), io.marcaPagos()] });
  // De cada persona, si vistos es todo lo que hay: { marca: con qué Excel se leyó, firma, avisos }.
  let completas = {};
  let cambios = 0; // lo apuntado desde aquí: lo que se estuviera leyendo ya no es todo lo que hay
  let grupo = 0; // cambia al apuntar algo: lo que se estuviera leyendo ya no se guarda como lo último
  function recordarPantalla(lecturas) {
    const suyo = ++grupo;
    completas = {};
    const suya = firma(); // la de ahora: un pago que llegue mientras se lee no está
    alAcabar(Promise.all(lecturas).then(() => { if (suyo === grupo) io.guardarPantalla(suya, vistos, completas); }).catch(() => {}));
  }
  const enviar = (datos) => {
    vistos[datos.modo] = { ...datos, leyendo: true, hecho: null, avisos: {}, alDia: false };
    return mandar(() => `${datos.modo === modo ? "recibir" : "tener"}(${json(datos)})`);
  };
  // Si nadie ha tocado el Excel desde que se leyó entera a esa persona, sirve lo que ya se tiene.
  const vale = (completa, marca) => !!marca && !!completa && completa.marca === marca && JSON.stringify(completa.firma) === JSON.stringify(firma());
  async function darPorBuenas(cuales, ahora) {
    const [apuntarCon, losAjustes, nueva, carteras] = await Promise.all([apuntar.opciones(), ajustes.locales(), d.hayVersionNueva(ahora), carterasGuardadas()]);
    for (const m of cuales) {
      const avisos = { ...completas[m].avisos, mes: (completas[m].avisos.mes || []).filter((a) => a.script !== HAY_NUEVA.script).concat(nueva ? HAY_NUEVA : []) };
      await enviar(P.sinCambios(vistos[m], { avisos, apuntar: apuntarCon, ajustes: losAjustes, carteras, ahora }));
    }
  }
  const montado = async (x, suModo, ahora, mas) => P.montar({ ...x, ahora, modo: suModo, otros: OTROS, eleccion, personas: suModo === "juntos" ? 2 : 1, segunda: suModo === "juntos" ? await guardadoEn("historico-persona2") : null, apuntar: await apuntar.opciones(), ajustes: await ajustes.locales(), ...mas });
  const lasOtras = (menos = modo) => OTROS.map((o) => o.modo).filter((m) => m !== menos);

  // Las demás, con lo guardado: [{ modo, x, datos }]. De las que nunca se han leído no hay datos que dar.
  async function otrasGuardadas(ahora, deTodos, menos, conDatos = true) {
    const lista = [];
    for (const suya of lasOtras(menos)) {
      const x = await guardado(suya, ahora, deTodos);
      lista.push({ modo: suya, x, datos: !conDatos || x.t.sinResumen ? null : await montado(x, suya, ahora, { leyendo: true }) });
    }
    return lista;
  }

  // Lee del Excel lo de una persona y lo manda. Si mientras tanto se toca a otra, queda preparado, pero no se enseña.
  // pasada: la que se comparte con otras personas; sin ella, una suya. antes: lo que hay que esperar para que lo leído antes de apuntar algo
  // no se guarde encima.
  function leerDe(suModo, x, ahora, { todo = false, hecho = null, pasada = null, antes = null } = {}) {
    const esta = ++vez;
    ultima[suModo] = esta;
    let [avisarDelMes, yaGuardado] = [];
    mesLeido = Promise.all([mesLeido, new Promise((r) => { avisarDelMes = r; })]);
    todoGuardado = Promise.all([todoGuardado, new Promise((r) => { yaGuardado = r; })]);
    let datos = null;
    const pintar = async (sigue) => {
      if (suModo !== modo && x.t.sinResumen) return;
      // alDia: todo bien leído. Durante un rato, la página la enseña sin pedir nada.
      datos = await montado(x, suModo, ahora, { leyendo: sigue, hecho, alDia: !sigue && !!x.t.tabla && !["anio", "botes", "patrimonio", "inversiones"].some((n) => (x.avisos[n] || []).length) });
      if (esta === ultima[suModo]) await enviar(datos);
    };
    const susCambios = cambios;
    const suFirma = firma();
    const lectura = (async () => {
      await antes;
      const suya = !pasada || pasada.modo === suModo;
      if (!suya) await pasada.visto; // que preparar lo de los demás no retrase a quien se mira
      const despues = await conExcel(() => {
        pasada = pasada || nuevaPasada(ahora, [suModo], { todo, sinInversiones: inversionesLeidas && !todo });
        return leer(x, suModo, ahora, pasada, async () => { avisarDelMes(); await pintar(true); if (suya) pasada.yaSeHaVisto(); }, yaGuardado);
      }).catch((e) => { x.avisos.mes = [lib.motivoParada(e)]; });
      avisarDelMes();
      yaGuardado();
      if (suya && pasada) pasada.yaSeHaVisto();
      if (esta === ultima[suModo]) leyendo[suModo] = null;
      await pintar(false);
      for (const f of despues || []) await f().catch(() => {});
      if (despues) await conExcel(() => envio.mostrarAnios(ahora)).catch(() => {}); // si no puede, la próxima vez
      if (despues) await conExcel(() => enTurno(() => arreglos.alDia(ahora))).catch(() => {}); // igual
      const marca = pasada && (await pasada.marca);
      if (marca && datos && datos.alDia && !datos.esperan && esta === ultima[suModo] && susCambios === cambios) completas[suModo] = { marca, firma: suFirma, avisos: datos.avisos };
    })();
    leyendo[suModo] = lectura;
    alAcabar(lectura);
    return lectura;
  }

  // Enseña lo guardado (de eso avisa la promesa que devuelve) y sigue leyendo. hecho: lo que se acaba de apuntar, para decirlo. deTodas: también
  // cambia lo de las demás personas, y se leen a la vez. botes: ha cambiado alguno.
  async function refrescar({ todo = false, hecho = null, deTodas = !!hecho, botes = false } = {}) {
    const [suModo, ahora] = [modo, new Date()];
    const deTodos = await comun(todo);
    const x = await guardado(suModo, ahora, deTodos);
    if (deTodas) for (const suya of lasOtras(suModo)) { ultima[suya] = 0; leyendo[suya] = null; } // lo que se esté leyendo de las demás aún no lo cuenta
    await enviar(await montado(x, suModo, ahora, { leyendo: true, hecho }));
    const antes = deTodas ? todoGuardado : null;
    const pasada = deTodas ? nuevaPasada(ahora, [suModo, ...lasOtras(suModo)], { todo, sinInversiones: !!hecho || (inversionesLeidas && !todo), apuntado: hecho && { botes } }) : null;
    const lecturas = [leerDe(suModo, x, ahora, { todo, hecho, pasada, antes })];
    if (!deTodas) return;
    for (const o of await otrasGuardadas(ahora, deTodos, suModo)) {
      if (leyendo[o.modo]) continue;
      if (o.datos) await enviar(o.datos);
      if (!leyendo[o.modo]) lecturas.push(leerDe(o.modo, o.x, ahora, { pasada, antes }));
    }
    recordarPantalla(lecturas);
  }

  // Se ha tocado a alguien que no está al día. Un momento después, para no frenar a la página mientras la pinta: aquí se leen archivos.
  async function cambiarA(suModo) {
    modo = suModo;
    if (leyendo[suModo]) return; // ya viene
    await new Promise((r) => Timer.schedule(MS_PINTAR, false, r));
    if (modo !== suModo || leyendo[suModo]) return;
    const ahora = new Date();
    if (completas[suModo] && io.hayPantalla() && vale(completas[suModo], await marcaPronto())) return darPorBuenas([suModo], ahora);
    if (leyendo[suModo]) return;
    const x = await guardado(suModo, ahora, await comun());
    if (leyendo[suModo]) return;
    if (x.t.sinResumen) await enviar(await montado(x, suModo, ahora, { leyendo: true })); // la página no tiene nada suyo
    if (!leyendo[suModo]) leerDe(suModo, x, ahora);
  }

  // Al abrir sin leer el Excel: los precios de las inversiones sí cambian solos.
  async function soloInversiones(ahora) {
    const antes = deCuando(await carterasGuardadas());
    if (!antes || ahora - new Date(antes) < MS_PRECIOS) return;
    const lectura = leerInversiones();
    lectura.escrito.catch(() => {});
    alAcabar(lectura.escrito.catch(() => {}));
    const { resumen, motivo } = await d.leerExcel(lectura.datos.then(({ fallo }) => { if (fallo) throw fallo; return true; }), LIMITE);
    inversionesLeidas = !!resumen;
    for (const m of Object.keys(completas)) completas[m].avisos = { ...completas[m].avisos, inversiones: [lib.avisoParada(motivo, antes, ahora)].filter(Boolean) };
    if (Object.keys(completas).length) await darPorBuenas(Object.keys(completas), ahora);
  }

  // Lo guarda en el iPhone, lo enseña y sigue enviándolo. Si no vale, la página dice por qué y el formulario se queda abierto.
  let guardando = Promise.resolve();
  function guardar(pedido) {
    grupo++;
    cambios++;
    completas = {};
    guardando = guardando.then(async () => {
      try {
        await empezado;
        if (pedido.id || pedido.varios) await mesLeido;
        if (pedido.fijo) {
          const [pago] = await apuntar.preparar(pedido, null, new Date());
          const dicho = await ajustes.guardarFijo(pedido.fijo, pago, new Date());
          return await refrescar({ hecho: { texto: dicho, n: pedido.n, detalle: "Se apuntará solo" } });
        }
        const p = pedido.id ? await conExcel(() => buscarGasto(pedido.id)) : null;
        const varios = [];
        for (const id of pedido.varios || []) varios.push(await conExcel(() => buscarGasto(id)));
        const dicho = pedido.varios ? { texto: await apuntar.eliminarVarios(varios, new Date()) } : await apuntar.guardar(pedido, p, new Date());
        await refrescar({ hecho: { ...dicho, n: pedido.n } });
        await recordar();
      } catch (e) {
        await mandar(`fallo(${json(e.message)}, ${!!e.yaCuenta}, ${Number(pedido.n) || 0})`);
      }
    });
    alAcabar(guardando);
  }

  // ---- Inversiones, botes y ajustes. Se anotan en el iPhone y se escriben en el Excel mientras se sigue usando el panel.
  const mandarCola = async () => mandar(`cola(${json((await pedidos.cola()).filter((x) => !x.descartado).map(({ clave, pedido, fallo, espera }) => ({ clave, pedido, fallo, espera })))})`);
  async function escribirCola(alEmpezar = () => {}) {
    if (!(await pedidos.cola()).some((x) => !x.fallo)) return;
    const hechos = await conExcel(() => enTurno(() => (alEmpezar(), pedidos.procesar((texto) => mandar(`paso(${json(texto)})`)))));
    if (hechos.relleno) { leerPerfil(); ultimoLector = null; }
    if (hechos.length || hechos.relleno) await refrescar({ botes: true, deTodas: true, hecho: hechos.length ? { texto: hechos.join("\n"), enExcel: Date.now(), detalle: hechos.duda ? "Míralo ahí" : null } : null });
    await mandarCola();
  }
  async function anotar(pedido) {
    grupo++;
    cambios++;
    completas = {};
    pedidas++;
    let espera = true;
    const llega = () => { if (espera) pedidas--; espera = false; };
    try {
      // Se anota ya, aunque se esté preparando el Excel: si se sale antes de su turno, no se pierde. Si corrige otro, cuando nadie lo esté escribiendo.
      if ((await pedidos.cola()).some((x) => x.clave === pedido.clave)) await enTurno(() => pedidos.encolar(pedido));
      else await pedidos.encolar(pedido);
    } catch (e) {
      llega();
      return mandar(`cola(${json([{ clave: pedido.clave, pedido, fallo: `No lo he podido guardar en el iPhone: ${e.message}.`, espera: null }])})`);
    }
    return escribirCola(llega).finally(llega);
  }
  // ---- Ajustes
  async function ajustar({ clave, ...p }) {
    const suyo = () => ajustes.atender(p);
    if (SIN_EXCEL.includes(p.que)) {
      if (p.que === "guardarFoto") p.foto = await w.evaluateJavaScript("laFoto()").catch(() => null); // no cabe en el enlace: se le pide a la página
      const r = await suyo();
      if (r.estilo) suEstilo = r.estilo; // si la página se vuelve a cargar, con este
      return mandar(`ajuste(${json({ ...r, clave })})`);
    }
    const r = await (["libros", "comprobar"].includes(p.que) ? aSolas(suyo) : conExcel(suyo)).catch((e) => ({ error: e.message }));
    if (r.refrescar) ultimoLector = null; // puede haber cambiado un límite
    if (r.instalado) deVerdad = true; // la nueva empieza al abrirlo otra vez
    if (r.otroLibro) [ultimaTabla, inversionesLeidas] = [null, false];
    if (r.inversiones) inversionesLeidas = false;
    if (r.refrescar) eleccion = ((await guardadoEn("barras")) || {}).barras;
    await mandar(`ajuste(${json({ ...r, clave, ajustes: await ajustes.locales() })})`);
    if (r.refrescar) await refrescar({ todo: !!r.otroLibro, deTodas: true });
    await escribirCola(); // lo que esperaba por la pausa o mientras se comparaban
  }
  const buscarFondo = async ({ clave, isin, simbolo, nombre, quien = "persona1" }) => mandar(`encontrado(${json({ clave, ...(await invertir.buscar(isin, ((await guardadoEn(cartera.de(quien).RESUMEN)) || {}).inversiones || [], simbolo ? { simbolo, nombre } : null).catch((e) => ({ error: e.message }))) })})`);

  // ---- Lo que se sigue sin tenerlo (gastos-seguir). Es de este iPhone y el Excel no se toca: va al momento, también en pausa.
  let envios = Promise.resolve(); // de uno en uno: lo último que llega a la página es lo último guardado
  function mandarSeguidos(mas) {
    const este = envios.then(async () => {
      seguidos = await seguir.vista(new Date());
      await mandar(`seguido(${json({ ...seguidos, ...mas })})`);
    });
    envios = este.catch(() => {});
    return este;
  }
  async function ponerPrecios(forzar = false) {
    try {
      const { pedidos: cuantos, fallo } = await seguir.alDia(new Date(), forzar);
      if (cuantos) await mandarSeguidos({ fallo });
    } catch (e) {
      await mandar(`seguido(${json({ fallo: e.message })})`);
    }
  }
  const SEGUIR = { // lo que cambia lo guardado; buscar solo contesta
    anadir: (x, ahora) => seguir.anadir(x, ahora), quitar: (x) => seguir.quitar(x.simbolo), sinPrueba: (x) => seguir.sinPrueba(x.simbolo),
    probar: (x, ahora) => seguir.probar(x.simbolo, x.euros, x.dia, ahora),
  };
  async function atenderSeguir({ clave, que, ...x }) {
    const responder = (mas) => mandar(`seguido(${json({ clave, ...mas })})`);
    if (que !== "buscar" && !Object.hasOwn(SEGUIR, que)) return;
    try {
      if (que === "buscar") return await responder({ resultados: await seguir.buscar(x.texto) });
      await SEGUIR[que](x, new Date());
      await mandarSeguidos({ clave, simbolo: x.simbolo });
    } catch (e) {
      await responder({ error: e.message });
    }
  }

  // Lo que se toque antes de haber empezado a leer espera a eso, para que no quede encima algo de antes.
  let yaHaEmpezado;
  const empezado = new Promise((r) => { yaHaEmpezado = r; });
  let cierre;
  let deVerdad = false; // al cerrarse, no se vuelve a abrir: se ha ido a otro script, o hay una versión nueva
  const alTocar = ({ url }) => {
    const [, que, resto = ""] = url.match(/^gastos-panel:\/\/(\w+)\/(.*)$/) || [];
    if (que === "ver") modo = resto; // la página ya la tiene al día
    else if (que === "leer" && resto !== modo) {
      modo = resto;
      alAcabar(empezado.then(() => cambiarA(resto)).catch(() => {}));
    } else if (que === "leer" && !leyendo[modo]) {
      alAcabar(ponerPrecios(true).catch(() => {}));
      alAcabar(empezado.then(() => refrescar({ todo: true })).then(escribirCola).catch(() => {})); // ↻: también los años cerrados
    }
    else if (que === "guardar") guardar(leerEstado(decodeURIComponent(resto)));
    else if (que === "eliminar") guardar({ ...leerEstado(decodeURIComponent(resto)), eliminar: true });
    else if (que === "anotar") alAcabar(empezado.then(() => anotar(leerEstado(decodeURIComponent(resto)))).catch(() => mandarCola()));
    else if (que === "descartar") alAcabar(empezado.then(() => enTurno(() => pedidos.descartar(leerEstado(decodeURIComponent(resto)).clave))).then(escribirCola).then(mandarCola).catch(() => {}));
    else if (que === "buscar") alAcabar(buscarFondo(leerEstado(decodeURIComponent(resto))).catch(() => {}));
    else if (que === "ajuste") alAcabar(empezado.then(() => ajustar(leerEstado(decodeURIComponent(resto)))).catch(() => {}));
    else if (que === "seguir") alAcabar(atenderSeguir(leerEstado(decodeURIComponent(resto))).catch(() => {}));
    else if (url === version.atajo) Safari.open(url); // el atajo de los pagos: ninguna otra web se abre desde aquí
    else if (/^(scriptable|whatsapp|sms):/.test(url)) {
      if (/^scriptable:/.test(url)) deVerdad = true;
      Safari.open(url);
    }
    return false;
  };
  // Las fotos de los botes, de una en una y con la página ya a la vista, para no retrasarla.
  async function mandarFotos() {
    for (const [bote, foto] of Object.entries(((await guardadoEn("fotos")) || {}).fotos || {})) await mandar(`fotos(${json({ [bote]: foto })})`);
  }
  async function abrir(datos, deOtras) {
    const pagina = html(datos, estado, deOtras, (await pedidos.cola().catch(() => [])).filter((p) => !p.descartado), suEstilo, seguidos);
    await w.loadHTML(pagina);
    w.shouldAllowRequest = alTocar; // después de cargar: contesta que no a todo, y antes cortaba la carga («The loading operation was cancelled»)
    Timer.schedule(MS_ABRIR, false, yaSeVe);
    cierre = w.present(true).then(yaSeVe).then(quedarse);
    alAcabar(mandarFotos().catch(() => {}));
    alAcabar(ponerPrecios().catch(() => {})); // con la página ya a la vista, para no retrasarla
    alAcabar(envio.refrescarCambios(new Date()).catch(() => {})); // el cambio de hoy, para el «≈ euros» del formulario
  }
  // Scriptable no deja quitar la X, y se toca sin querer: al cerrarse, la misma página se vuelve a abrir como estaba. Para salir se desliza
  // hacia arriba, como en cualquier app; para volver a Scriptable, la X dos veces seguidas. Así tampoco puede quedarse abriéndose sin parar.
  async function quedarse() {
    for (let abierta = 0; !deVerdad && Date.now() - abierta > MS_DOS_VECES;) {
      await new Promise((r) => Timer.schedule(MS_OTRO, false, r));
      if (deVerdad || Keychain.get(ABIERTO) !== YO) return;
      abierta = Date.now();
      await w.present(true).catch(() => { deVerdad = true; });
    }
  }

  // Con la página ya abierta, hasta que se cierra.
  async function acabar() {
    if (estado.ajuste && estado.ajuste !== "fijos") alAcabar(ajustar({ que: estado.ajuste, clave: "inicio" }).catch(() => {}));
    trabajo.then(limpiar).catch(() => {}); // al salir deslizando no se llega a lo de abajo
    await cierre;
    for (let antes = null; antes !== trabajo;) await (antes = trabajo); // si se cierra mientras envía, que termine
    limpiar();
  }

  // Si vale lo último que se vio, se abre ya con eso; si no, con lo que haya guardado, en cuanto se lea. Mientras, se pide el Excel.
  const inicial = modo;
  const ahora = new Date();
  const recordada = io.leerPantalla(firma());
  const { deAntes = false } = recordada || {};
  const comoEstaba = (m) => (!recordada || !recordada.personas[m] ? null : deAntes ? P.deAntes(recordada.personas[m], recordada.dia, ahora) : recordada.personas[m]);
  let abierta = comoEstaba(inicial) ? abrir(comoEstaba(inicial), lasOtras(inicial).map(comoEstaba).filter(Boolean)) : null;
  if (abierta && !deAntes) {
    const todas = [inicial, ...lasOtras(inicial)];
    const antes = recordada.completas;
    const marca = todas.every((m) => antes[m] && recordada.personas[m]) ? await marcaPronto() : null;
    if (todas.every((m) => vale(antes[m], marca))) {
      Object.assign(vistos, recordada.personas);
      completas = antes;
      yaHaEmpezado();
      await abierta;
      alAcabar(darPorBuenas(todas, ahora).then(() => soloInversiones(ahora)).catch(() => {}).then(escribirCola).catch(() => {}));
      alAcabar(comun().catch(() => {})); // para que lo primero que se apunte no espere a leer los pagos
      return acabar();
    }
  }
  const deTodos = await comun();
  // Lo que se quedó sin escribir la otra vez también va antes que preparar hojas.
  let deAntesEspera = (await pedidos.cola().catch(() => [])).some((p) => !p.fallo);
  if (deAntesEspera) pedidas++;
  const yaVa = () => { if (deAntesEspera) pedidas--; deAntesEspera = false; };
  const pasada = nuevaPasada(ahora, [inicial, ...lasOtras(inicial)]);
  const x = await guardado(inicial, ahora, deTodos);
  const otras = await otrasGuardadas(ahora, deTodos, inicial, !abierta || deAntes);
  // Lo guardado de todas va ya dentro de la página: mandárselo mientras se abre la dejaba en negro en el iPhone. Leer cambia x: después ya no vale.
  if (!abierta) abierta = abrir(await montado(x, inicial, ahora, { leyendo: true }), otras.map((o) => o.datos).filter(Boolean));
  else if (deAntes) { // lo de antes ya se ve: en cuanto se pueda, lo mismo con lo apuntado desde entonces
    for (const datos of [await montado(x, inicial, ahora, { leyendo: true }), ...otras.map((o) => o.datos)]) if (datos) enviar(datos);
  }
  // Las demás se leen a la vez: al tocarlas ya están al día.
  const primera = leerDe(inicial, x, ahora, { pasada });
  recordarPantalla([primera, ...otras.map((o) => leerDe(o.modo, o.x, ahora, { pasada }))]);
  yaHaEmpezado();
  await abierta;
  alAcabar(primera.then(() => escribirCola(yaVa)).catch(() => {}).finally(yaVa)); // las que se quedaron a medias o sin conexión
  return acabar();
}

if (!config.runsInWidget) await main();
else if (d.soloToque()) await clasificar.tocado(args.widgetAction);
else await d.mostrar(await mes.construir());
Script.complete();

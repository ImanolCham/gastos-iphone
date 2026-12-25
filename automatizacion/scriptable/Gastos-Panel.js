// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: th-large;
// El panel: mes, año, botes e inversiones en una página que se toca, y desde ella se apunta y se corrige. Sale al momento con lo
// último guardado y se pone al día solo.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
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
const pedidos = importModule("panel-cola");
const ajustes = importModule("panel-ajustes");
const clasificar = importModule("gastos-clasificar");
const { html, json } = importModule("panel-pagina");
const version = importModule("gastos-version");
const { limpiar } = importModule("gastos-limpieza");

const PERFIL = perfilMod.perfil();
const OTRA = PERFIL.modo === "persona1" ? "persona2" : "persona1";
const OTROS = PERFIL.otro ? [{ modo: PERFIL.modo, nombre: PERFIL.yo }, { modo: OTRA, nombre: PERFIL.otro }, { modo: "juntos", nombre: "Juntos" }] : [];
const suyo = (modo) => (modo === PERFIL.modo ? null : modo); // vista-mes llama null a la pestaña propia
const MS_PINTAR = 300;
const MS_ABRIR = 700; // lo que tarda en salir la página
const FORMATO_PANTALLA = 1; // hay que subirlo si cambia lo que se le da a la página
const LIMITE = d.TIEMPO_EN_APP_MS;
const MS_TABLA_VALE = 120000; // al corregir se parte de cómo está el gasto en el Excel: si se leyó hace más, se lee otra vez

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

// Movimientos tal como se leyó la última vez: { filas, cuando }.
let ultimaTabla = null;

// Los gastos con día y, de los que se pueden tocar, lo que necesita el formulario.
async function gastosConDia({ modo, ahora, tabla, guardados, incluidos }, iphone) {
  const todo = { tabla, guardados, incluidos, ...iphone, ahora, modo, propio: modo === PERFIL.modo, yo: PERFIL.yo, principal: PERFIL.principal };
  return { movs: P.movimientos(todo), formas: await apuntar.formas(P.losRevisables({ ...todo, tabla: tabla || (ultimaTabla && ultimaTabla.filas) })) };
}

// Lo que es igual se mire a quien se mire: los pagos son un archivo cada uno, y leerlos es lo que más tarda.
const comun = async (deVerdad = false) => { const [iphone, propio, inversiones] = await Promise.all([pagosDelIphone(deVerdad), guardadoEn(), guardadoEn("cartera")]); return { iphone, propio, inversiones }; };
async function guardado(modo, ahora, { iphone, propio, inversiones }) {
  const [resumen, anterior, historico] = await Promise.all([modo === PERFIL.modo ? propio : guardadoEn(`resumen-${modo}`), guardadoEn(`panel-${modo}`), guardadoEn(`historico-${modo}`)]);
  const { movs = [], botes = [], formas = {} } = anterior || {};
  const x = await gastosConDia({ modo, ahora, tabla: null, guardados: movs, incluidos: (propio && propio.incluidos) || [] }, iphone);
  // Con lo guardado ya se puede abrir el formulario de cualquiera: al guardar se parte de cómo está en el Excel. Solo este mes y el pasado.
  const desde = `${lib.mesAnterior(lib.mesDe(ahora))}-01`;
  const quitados = new Set(iphone.pagos.filter((p) => p.eliminado).map((p) => p.id)); // hasta que se lea otra vez el Excel
  x.formas = { ...Object.fromEntries(Object.entries(formas).filter(([id, f]) => f.fecha >= desde && !quitados.has(id))), ...x.formas };
  return { t: mes.guardados(ahora, suyo(modo), { resumen, ...iphone }), botes, historico, cartera: inversiones, avisos: {}, esperan: 0,
    ...x };
}

// Los botes son de la primera persona. Un Excel sin esa hoja no tiene botes.
const leerBotes = async (l, modo, ahora) => (modo === "persona1" ? botes.leer(lib.mesDe(ahora), l) : []);

// Una sola a la vez: añade al Excel la línea del día, y dos juntas (al cambiar de persona mientras lee) la añadirían dos veces.
let enMarcha = null;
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

let inversionesLeidas = false; // bien, desde que se ha abierto: son las mismas para todos y no hace falta leerlas otra vez al cambiar de persona
// { datos, escrito }: se enseñan en cuanto se saben, y se siguen escribiendo en el Excel.
function leerInversiones() {
  if (enMarcha) return enMarcha;
  let alSaber;
  const sabidos = new Promise((r) => { alSaber = r; });
  const escrito = enTurno(() => cartera.actualizar({ alSaber }));
  tocando.add(escrito);
  const acabar = () => { tocando.delete(escrito); enMarcha = null; };
  escrito.then(acabar, acabar);
  enMarcha = { datos: Promise.race([sabidos, escrito]), escrito };
  enMarcha.datos.catch(() => {});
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

// Una pasada: lo que espera en el iPhone va primero al Excel y después se lee, pidiendo cada cosa una vez aunque la usen varias personas.
// Todo se pide de golpe, y lo del mes de quien se mira (el primero de modos), lo primero.
// apuntado: { botes } si viene de apuntar algo: se relee solo lo que eso cambia.
let ultimoLector = null;
function nuevaPasada(ahora, modos, { todo = false, sinInversiones = false, apuntado = null } = {}) {
  const p = { modo: modos[0], todo, nueva: d.hayVersionNueva(ahora), inversiones: null };
  p.visto = new Promise((r) => { p.yaSeHaVisto = r; }); // el mes de quien se mira, ya enseñado
  p.lista = conExcel(async () => {
    await envio.apuntarFijos(ahora).catch(() => {});
    const { resumen: intento } = await d.leerExcel(enviarLoQueEspera(), LIMITE);
    const l = ultimoLector = apuntado && ultimoLector ? ultimoLector.siguiente(apuntado) : lector.crear();
    for (const m of modos) envio.leerDelMes(l, m, ahora).catch(() => {});
    for (const m of modos) envio.pedirHistorico(l, m, todo, ahora).catch(() => {});
    l.nombresHojas();
    if (modos.includes("persona1")) botes.pedir(l).catch(() => {});
    if (!sinInversiones || enMarcha) p.inversiones = leerInversiones();
    return { l, intento };
  });
  p.lista.catch(() => {});
  // Lo tenía otro script, o ha fallado: otra vez y con paciencia, sin que nadie lo espere mirando. Un lector nuevo si se ha enviado algo.
  let otra = null;
  p.otra = () => (otra = otra || p.lista.then(async ({ l, intento }) => {
    if (intento && !intento.otraVez && [undefined, "pausa", "sin_sesion"].includes(intento.error)) return null;
    return (await enviarLoQueEspera(true)).enviados ? (ultimoLector = l.siguiente()) : null;
  }).catch(() => null));
  return p;
}

async function leerMes(x, modo, ahora, l) {
  const despues = [];
  x.t = await mes.datos(ahora, suyo(modo), LIMITE, despues, l);
  if (!x.t.tabla) return despues;
  const tabla = await l.unaVez("ids", () => envio.arreglarIds(x.t.tabla));
  ultimaTabla = { filas: tabla, cuando: Date.now() };
  Object.assign(x, await gastosConDia({ modo, ahora, tabla }, await pagosDelIphone()));
  return despues;
}

// El aviso de las 20:00, solo mientras quede algo por clasificar: puede haberse clasificado a mano en el Excel.
async function recordar() {
  try {
    await ui.programarRecordatorio(lib.pendientesDeClasificar(await io.leerPendientes(null), ultimaTabla && ultimaTabla.filas).length > 0);
  } catch (e) {} // sin permiso de avisos, o con un pago solo en iCloud: lo demás se lee igual
}

// Va cambiando x con lo que trae la pasada: primero el mes y después lo demás. Lo que falla se queda como estaba y deja su aviso.
// avance: se llama con el mes ya leído. yaGuardado: cuando ya no va a guardar nada de esta pasada.
async function leer(x, modo, ahora, pasada, avance, yaGuardado) {
  const { l } = await pasada.lista;
  let despues = await leerMes(x, modo, ahora, l);
  // Lo que aún no está en el Excel no se guarda: sale cada vez de los pagos del iPhone.
  const guardar = () => { if (x.t.tabla) io.guardarResumen({ version: 1, movs: x.movs.filter((m) => m.espera !== "nuevo"), botes: x.botes, formas: x.formas }, `panel-${modo}`); };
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
    parte("botes", leerBotes(de, modo, ahora), null, (b) => { x.botes = b; }),
  ]);
  const [otro] = await Promise.all([
    pasada.otra(),
    delExcel(l).then(yaGuardado),
    !pasada.inversiones ? null : parte("inversiones", pasada.inversiones.datos.catch((e) => { if (e.codigo !== "sinTabla") throw e; return { inversiones: [] }; }), x.cartera && x.cartera.generado, (c) => { x.cartera = c; }),
  ]);
  if (pasada.inversiones) despues.push(() => pasada.inversiones.escrito.catch((e) => { if (e.codigo !== "sinTabla") inversionesLeidas = false; })); // se reintenta en la próxima lectura
  if (otro) {
    despues = despues.concat(await leerMes(x, modo, ahora, otro));
    await delExcel(otro);
  }
  x.esperan = await envio.cuantosEsperan();
  x.avisos.mes = [x.t.aviso, x.esperan && !x.t.aviso && { texto: `${x.esperan} sin enviar al Excel · Se reintenta solo` }, x.t.sinCategoria && { texto: `${x.t.sinCategoria} sin categoría · Revisar ›`, lista: true },
    (await pasada.nueva) && { texto: "Hay versión nueva · Toca", script: "Gastos-Actualizar" }].filter(Boolean);
  guardar();
  return despues;
}

// El gasto que se va a corregir, tal como está ahora en el Excel; sin conexión, el del iPhone.
async function buscarGasto(id) {
  if (!ultimaTabla || Date.now() - ultimaTabla.cuando > MS_TABLA_VALE) {
    const { resumen: filas } = await d.leerExcel(graph.leerTabla().then(envio.arreglarIds), LIMITE);
    ultimaTabla = filas ? { filas, cuando: Date.now() } : null;
  }
  await io.leerPendientes(id, undefined, true).catch(() => {}); // el suyo, de verdad: se guarda encima
  const p = P.losRevisables({ tabla: ultimaTabla && ultimaTabla.filas, ...(await pagosDelIphone()), ahora: new Date(), yo: PERFIL.yo, principal: PERFIL.principal }).get(id);
  if (!p) throw new Error(ultimaTabla ? "Ese gasto ya no está en tu Excel, o se ha cambiado desde otro sitio." : "Sin conexión no se puede cambiar este gasto.");
  return p;
}

async function main() {
  if (!perfilMod.configurado()) return ui.avisarError("Este iPhone aún no está dado de alta. Ejecuta primero el script Gastos-Alta.");
  const w = new WebView();
  io.recordarLeido();
  const estado = leerEstado((args.queryParameters || {}).en);
  if (!ajustes.PANTALLAS.includes(estado.ajuste)) delete estado.ajuste;
  let eleccion = ((await guardadoEn("barras")) || {}).barras;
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
  const mandar = async (js) => { await seVe; return w.evaluateJavaScript(`${js}; 0`).catch(() => {}); }; // ya cerrada
  // Lo de quien se mira se enseña; lo de otra persona solo lo recuerda la página, para cuando se la toque.
  const vistos = {}; // lo último de cada persona, para enseñarlo al abrir la próxima vez
  const firma = () => [version.numero, FORMATO_PANTALLA, lib.fechaLocalIso(new Date()).slice(0, 10), graph.baseLibro(), String(graph.pausa()), io.marcaPagos(), PERFIL.modo, PERFIL.yo, PERFIL.otro];
  let grupo = 0; // cambia al apuntar algo: lo que se estuviera leyendo ya no se guarda como lo último
  function recordarPantalla(lecturas) {
    const suyo = ++grupo;
    const suya = firma(); // la de ahora: un pago que llegue mientras se lee no está
    alAcabar(Promise.all(lecturas).then(() => { if (suyo === grupo) io.guardarPantalla(suya, vistos); }).catch(() => {}));
  }
  const enviar = (datos) => {
    vistos[datos.modo] = { ...datos, leyendo: true, hecho: null, avisos: {}, alDia: false };
    return mandar(`${datos.modo === modo ? "recibir" : "tener"}(${json(datos)})`);
  };
  const montado = async (x, suModo, ahora, mas) => P.montar({ ...x, ahora, modo: suModo, otros: OTROS, eleccion, personas: suModo === "juntos" ? 2 : 1, apuntar: await apuntar.opciones(), ajustes: await ajustes.locales(), ...mas });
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
    const pintar = async (sigue) => {
      if (suModo !== modo && x.t.sinResumen) return;
      // alDia: todo bien leído. Durante un rato, la página la enseña sin pedir nada.
      const datos = await montado(x, suModo, ahora, { leyendo: sigue, hecho, alDia: !sigue && !!x.t.tabla && !["anio", "botes", "inversiones"].some((n) => (x.avisos[n] || []).length) });
      if (esta === ultima[suModo]) await enviar(datos);
    };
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
    const x = await guardado(suModo, ahora, await comun());
    if (leyendo[suModo]) return;
    if (x.t.sinResumen) await enviar(await montado(x, suModo, ahora, { leyendo: true })); // la página no tiene nada suyo
    if (!leyendo[suModo]) leerDe(suModo, x, ahora);
  }

  // Lo guarda en el iPhone, lo enseña y sigue enviándolo. Si no vale, la página dice por qué y el formulario se queda abierto.
  let guardando = Promise.resolve();
  function guardar(pedido) {
    grupo++;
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
        const texto = pedido.varios ? await apuntar.eliminarVarios(varios, new Date()) : await apuntar.guardar(pedido, p, new Date());
        await refrescar({ hecho: { texto, n: pedido.n } });
        await recordar();
      } catch (e) {
        await mandar(`fallo(${json(e.message)}, ${!!e.yaCuenta})`);
      }
    });
    alAcabar(guardando);
  }

  // ---- Inversiones, botes y ajustes. Se anotan en el iPhone y se escriben en el Excel mientras se sigue usando el panel.
  const mandarCola = async () => mandar(`cola(${json((await pedidos.cola()).filter((x) => !x.descartado).map(({ clave, pedido, fallo, espera }) => ({ clave, pedido, fallo, espera })))})`);
  async function escribirCola() {
    if (!(await pedidos.cola()).some((x) => !x.fallo)) return;
    const hechos = await conExcel(() => enTurno(pedidos.procesar));
    if (hechos.length) await refrescar({ botes: true, hecho: { texto: hechos.join("\n"), enExcel: Date.now(), detalle: hechos.duda ? "Míralo ahí" : null } });
    await mandarCola();
  }
  async function anotar(pedido) {
    grupo++;
    try {
      await enTurno(() => pedidos.encolar(pedido));
    } catch (e) {
      return mandar(`cola(${json([{ clave: pedido.clave, pedido, fallo: `No lo he podido guardar en el iPhone: ${e.message}.`, espera: null }])})`);
    }
    return escribirCola();
  }
  // ---- Ajustes
  async function ajustar({ clave, ...p }) {
    const suyo = () => ajustes.atender(p);
    const r = await (["libros", "comprobar"].includes(p.que) ? aSolas(suyo) : conExcel(suyo)).catch((e) => ({ error: e.message }));
    if (r.refrescar) ultimoLector = null; // puede haber cambiado un límite
    if (r.otroLibro) [ultimaTabla, inversionesLeidas] = [null, false];
    if (r.inversiones) inversionesLeidas = false;
    if (r.refrescar) eleccion = ((await guardadoEn("barras")) || {}).barras;
    await mandar(`ajuste(${json({ ...r, clave, ajustes: await ajustes.locales() })})`);
    if (r.refrescar) await refrescar({ todo: !!r.otroLibro, deTodas: true });
    await escribirCola(); // lo que esperaba por la pausa o mientras se comparaban
  }
  const buscarFondo = async ({ clave, isin }) => mandar(`encontrado(${json({ clave, ...(await invertir.buscar(isin, ((await guardadoEn("cartera")) || {}).inversiones || []).catch((e) => ({ error: e.message }))) })})`);

  // Lo que se toque antes de haber empezado a leer espera a eso, para que no quede encima algo de antes.
  let yaHaEmpezado;
  const empezado = new Promise((r) => { yaHaEmpezado = r; });
  let cierre;
  const alTocar = ({ url }) => {
    const [, que, resto = ""] = url.match(/^gastos-panel:\/\/(\w+)\/(.*)$/) || [];
    if (que === "ver") modo = resto; // la página ya la tiene al día
    else if (que === "leer" && resto !== modo) {
      modo = resto;
      alAcabar(empezado.then(() => cambiarA(resto)).catch(() => {}));
    } else if (que === "leer" && !leyendo[modo]) alAcabar(empezado.then(() => refrescar({ todo: true })).then(escribirCola).catch(() => {})); // ↻: también los años cerrados
    else if (que === "guardar") guardar(leerEstado(decodeURIComponent(resto)));
    else if (que === "eliminar") guardar({ ...leerEstado(decodeURIComponent(resto)), eliminar: true });
    else if (que === "anotar") alAcabar(empezado.then(() => anotar(leerEstado(decodeURIComponent(resto)))).catch(() => mandarCola()));
    else if (que === "descartar") alAcabar(empezado.then(() => enTurno(() => pedidos.descartar(leerEstado(decodeURIComponent(resto)).clave))).then(escribirCola).then(mandarCola).catch(() => {}));
    else if (que === "buscar") alAcabar(buscarFondo(leerEstado(decodeURIComponent(resto))).catch(() => {}));
    else if (que === "ajuste") alAcabar(empezado.then(() => ajustar(leerEstado(decodeURIComponent(resto)))).catch(() => {}));
    else if (/^(scriptable|whatsapp|sms):/.test(url)) Safari.open(url);
    return false;
  };
  async function abrir(datos, deOtras) {
    const pagina = html(datos, estado, deOtras, (await pedidos.cola().catch(() => [])).filter((p) => !p.descartado));
    await w.loadHTML(pagina);
    w.shouldAllowRequest = alTocar; // después de cargar: contesta que no a todo, y antes cortaba la carga («The loading operation was cancelled»)
    Timer.schedule(MS_ABRIR, false, yaSeVe);
    cierre = w.present(true).then(yaSeVe);
  }

  // Si vale lo último que se vio, se abre ya con eso; si no, con lo que haya guardado, en cuanto se lea. Mientras, se pide el Excel.
  const inicial = modo;
  const ahora = new Date();
  const recordadas = io.leerPantalla(firma());
  let abierta = recordadas && recordadas[inicial] ? abrir(recordadas[inicial], lasOtras(inicial).map((m) => recordadas[m]).filter(Boolean)) : null;
  const deTodos = await comun();
  const pasada = nuevaPasada(ahora, [inicial, ...lasOtras(inicial)]);
  const x = await guardado(inicial, ahora, deTodos);
  const otras = await otrasGuardadas(ahora, deTodos, inicial, !abierta);
  // Lo guardado de todas va ya dentro de la página: mandárselo mientras se abre la dejaba en negro en el iPhone. Leer cambia x: después ya no vale.
  if (!abierta) abierta = abrir(await montado(x, inicial, ahora, { leyendo: true }), otras.map((o) => o.datos).filter(Boolean));
  // Las demás se leen a la vez: al tocarlas ya están al día.
  const primera = leerDe(inicial, x, ahora, { pasada });
  recordarPantalla([primera, ...otras.map((o) => leerDe(o.modo, o.x, ahora, { pasada }))]);
  yaHaEmpezado();
  await abierta;
  alAcabar(primera.then(escribirCola).catch(() => {})); // las que se quedaron a medias o sin conexión
  if (estado.ajuste && estado.ajuste !== "fijos") alAcabar(ajustar({ que: estado.ajuste, clave: "inicio" }).catch(() => {}));
  await cierre;
  for (let antes = null; antes !== trabajo;) await (antes = trabajo); // si se cierra mientras envía, que termine
  limpiar();
}

if (!config.runsInWidget) await main();
else if (d.soloToque()) await clasificar.tocado(args.widgetAction);
else await d.mostrar(await mes.construir());
Script.complete();

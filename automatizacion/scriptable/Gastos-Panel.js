// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: th-large;
// El panel: mes, año, botes e inversiones en una página que se toca, y desde ella se apunta y se corrige. Sale al momento con lo
// último guardado y se pone al día solo.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");
const d = importModule("gastos-dibujo");
const cartera = importModule("gastos-cartera");
const mes = importModule("vista-mes");
const P = importModule("panel-datos");
const apuntar = importModule("panel-apuntar");
const { html, json } = importModule("panel-pagina");

const PERFIL = perfilMod.perfil();
const OTRA = PERFIL.modo === "persona1" ? "persona2" : "persona1";
const OTROS = PERFIL.otro ? [{ modo: PERFIL.modo, nombre: PERFIL.yo }, { modo: OTRA, nombre: PERFIL.otro }, { modo: "juntos", nombre: "Juntos" }] : [];
const suyo = (modo) => (modo === PERFIL.modo ? null : modo); // vista-mes llama null a la pestaña propia
const MS_PINTAR = 300;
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
const pagosDelIphone = async () => ({ pagos: await io.leerPendientes(null).catch(() => []), enviados: await io.leerEnviados().catch(() => ({})) });

// Movimientos tal como se leyó la última vez: { filas, cuando }.
let ultimaTabla = null;

// Los gastos con día y, de los que se pueden tocar, lo que necesita el formulario.
async function gastosConDia({ modo, ahora, tabla, guardados, incluidos }, iphone) {
  const todo = { tabla, guardados, incluidos, ...iphone, ahora, modo, propio: modo === PERFIL.modo, yo: PERFIL.yo, principal: PERFIL.principal };
  return { movs: P.movimientos(todo), formas: await apuntar.formas(P.losRevisables({ ...todo, tabla: tabla || (ultimaTabla && ultimaTabla.filas) })) };
}

// Lo que es igual se mire a quien se mire: los pagos son un archivo cada uno, y leerlos es lo que más tarda.
const comun = async () => { const [iphone, propio, inversiones] = await Promise.all([pagosDelIphone(), guardadoEn(), guardadoEn("cartera")]); return { iphone, propio, inversiones }; };
async function guardado(modo, ahora, { iphone, propio, inversiones }) {
  const [resumen, anterior, historico] = await Promise.all([modo === PERFIL.modo ? propio : guardadoEn(`resumen-${modo}`), guardadoEn(`panel-${modo}`), guardadoEn(`historico-${modo}`)]);
  const { movs = [], botes = [] } = anterior || {};
  return { t: mes.guardados(ahora, suyo(modo), { resumen, ...iphone }), botes, historico, cartera: inversiones, avisos: {}, esperan: 0,
    ...(await gastosConDia({ modo, ahora, tabla: null, guardados: movs, incluidos: (propio && propio.incluidos) || [] }, iphone)) };
}

// Los botes son de la primera persona. Un Excel sin esa hoja no tiene botes.
async function leerBotes(modo, ahora) {
  if (modo !== "persona1") return [];
  const hoja = (await graph.leerNombresHojas()).find((n) => /^botes$/i.test(n));
  return hoja ? P.leerBotes(await graph.leerHoja(hoja, "A1:CV40"), lib.mesDe(ahora)) : [];
}

// Una sola a la vez: añade al Excel la línea del día, y dos juntas (al cambiar de persona mientras lee) la añadirían dos veces.
let enMarcha = null;
let inversionesLeidas = false; // bien, desde que se ha abierto: son las mismas para todos y no hace falta leerlas otra vez al cambiar de persona
const leerInversiones = () => (enMarcha = enMarcha || cartera.actualizar().finally(() => { enMarcha = null; }));

// Lo que espera en el iPhone, sea de quien sea y del mes que sea: vista-mes solo mira los dos últimos. De uno en uno, o el segundo se
// encontraría el Excel ocupado por el primero.
let envios = Promise.resolve();
function enviarLoQueEspera(conPaciencia = false) {
  const este = envios.then(async () => ((await envio.cuantosEsperan()) ? envio.enviar(conPaciencia) : { enviados: 0 }));
  envios = este.catch(() => {});
  return este;
}

async function leerMes(x, modo, ahora) {
  const despues = [];
  x.t = await mes.datos(ahora, suyo(modo), LIMITE, despues);
  if (!x.t.tabla) return despues;
  const tabla = await envio.arreglarIds(x.t.tabla);
  ultimaTabla = { filas: tabla, cuando: Date.now() };
  Object.assign(x, await gastosConDia({ modo, ahora, tabla }, await pagosDelIphone()));
  return despues;
}

// Lee el Excel y va cambiando x. Primero envía lo pendiente y lee el mes; después, lo demás a la vez. Lo que falla se queda como
// estaba y deja su aviso. sinInversiones: no han cambiado (se acaba de apuntar un gasto) o ya se han leído. avance: se llama con el mes ya leído.
async function leer(x, modo, ahora, { todo, sinInversiones }, avance) {
  const nueva = d.hayVersionNueva(ahora);
  const { resumen: intento } = await d.leerExcel(enviarLoQueEspera(), LIMITE);
  let despues = await leerMes(x, modo, ahora);
  // Lo que aún no está en el Excel no se guarda: sale cada vez de los pagos del iPhone.
  const guardar = () => { if (x.t.tabla) io.guardarResumen({ version: 1, movs: x.movs.filter((m) => m.espera !== "nuevo"), botes: x.botes }, `panel-${modo}`); };
  guardar();
  await avance();
  const parte = async (nombre, lectura, generado, poner) => {
    const { resumen, motivo } = await d.leerExcel(lectura, LIMITE);
    if (resumen) poner(resumen);
    if (nombre === "inversiones") inversionesLeidas = !!resumen;
    x.avisos[nombre] = [lib.avisoParada(motivo, generado, ahora)].filter(Boolean);
  };
  // Lo tenía otro script, o se ha quedado a medias: ahora con paciencia, sin que nadie lo espere mirando.
  const insistir = async () => {
    if (!intento || !(intento.error === "ocupado" || intento.otraVez)) return;
    if ((await enviarLoQueEspera(true)).enviados) despues = despues.concat(await leerMes(x, modo, ahora));
  };
  await Promise.all([
    insistir(),
    parte("anio", envio.actualizarHistorico(modo, todo), x.historico && x.historico.generado, (h) => { x.historico = h; }),
    parte("botes", leerBotes(modo, ahora), null, (b) => { x.botes = b; }),
    sinInversiones && !enMarcha ? null : parte("inversiones", leerInversiones().catch((e) => { if (e.codigo !== "sinTabla") throw e; return { inversiones: [] }; }), x.cartera && x.cartera.generado, (c) => { x.cartera = c; }),
  ]);
  x.esperan = await envio.cuantosEsperan();
  x.avisos.mes = [x.t.aviso, x.esperan && !x.t.aviso && { texto: `${x.esperan} sin enviar al Excel · Se reintenta solo` }, x.t.sinCategoria && { texto: `${x.t.sinCategoria} sin categoría · Revisar ›`, script: "Gastos-Revisar", lista: true },
    (await nueva) && { texto: "Hay versión nueva · Toca", script: "Gastos-Actualizar" }].filter(Boolean);
  guardar();
  return despues;
}

// El gasto que se va a corregir, tal como está ahora en el Excel; sin conexión, el del iPhone.
async function buscarGasto(id) {
  if (!ultimaTabla || Date.now() - ultimaTabla.cuando > MS_TABLA_VALE) {
    const { resumen: filas } = await d.leerExcel(graph.leerTabla().then(envio.arreglarIds), LIMITE);
    ultimaTabla = filas ? { filas, cuando: Date.now() } : null;
  }
  const p = P.losRevisables({ tabla: ultimaTabla && ultimaTabla.filas, ...(await pagosDelIphone()), ahora: new Date(), yo: PERFIL.yo, principal: PERFIL.principal }).get(id);
  if (!p) throw new Error(ultimaTabla ? "Ese gasto ya no está en tu Excel, o se ha cambiado desde otro sitio." : "Sin conexión no se puede cambiar este gasto.");
  return p;
}

async function main() {
  if (!perfilMod.configurado()) return ui.avisarError("Este iPhone aún no está dado de alta. Ejecuta primero el script Gastos-Alta.");
  const estado = leerEstado((args.queryParameters || {}).en);
  const eleccion = ((await guardadoEn("barras")) || {}).barras;
  let modo = OTROS.some((o) => o.modo === estado.modo) ? estado.modo : PERFIL.modo;
  let vez = 0;
  const ultima = {}; // de cada persona, la última lectura que se ha empezado: lo que llegue de una anterior ya es viejo
  const leyendo = {}; // y la que está en marcha
  let abierta = true;
  let mesLeido = Promise.resolve(); // el de la última lectura, haya podido o no
  let trabajo = Promise.resolve(); // todo lo que no se puede cortar al cerrar
  const alAcabar = (p) => { trabajo = Promise.all([trabajo, p]); };
  const w = new WebView();
  const mandar = (js) => w.evaluateJavaScript(`${js}; 0`).catch(() => {}); // ya cerrada
  // Lo de quien se mira se enseña; lo de otra persona solo lo recuerda la página, para cuando se la toque.
  const enviar = (datos) => mandar(`${datos.modo === modo ? "recibir" : "tener"}(${json(datos)})`);
  const montado = async (x, suModo, ahora, mas) => P.montar({ ...x, ahora, modo: suModo, otros: OTROS, eleccion, personas: suModo === "juntos" ? 2 : 1, apuntar: await apuntar.opciones(), ...mas });
  const lasOtras = () => OTROS.map((o) => o.modo).filter((m) => m !== modo);

  // Las demás, con lo guardado. De las que nunca se han leído no hay nada que dar.
  async function otrasGuardadas(ahora, deTodos) {
    const datos = [];
    for (const suya of lasOtras()) {
      const x = await guardado(suya, ahora, deTodos);
      if (!x.t.sinResumen) datos.push(await montado(x, suya, ahora, { leyendo: true }));
    }
    return datos;
  }

  // Lee del Excel lo de una persona y lo manda. Si mientras tanto se toca a otra, queda preparado, pero no se enseña.
  function leerDe(suModo, x, ahora, { todo = false, hecho = null } = {}) {
    const esta = ++vez;
    ultima[suModo] = esta;
    const antes = mesLeido;
    let avisarDelMes;
    mesLeido = new Promise((r) => { avisarDelMes = r; });
    const pintar = async (sigue) => {
      if (suModo !== modo && x.t.sinResumen) return;
      // alDia: todo bien leído. Durante un rato, la página la enseña sin pedir nada.
      const datos = await montado(x, suModo, ahora, { leyendo: sigue, hecho, alDia: !sigue && !!x.t.tabla && !["anio", "botes", "inversiones"].some((n) => (x.avisos[n] || []).length) });
      if (esta === ultima[suModo]) await enviar(datos);
    };
    const lectura = (async () => {
      if (hecho) await antes; // que lo leído antes de apuntarlo no se guarde encima
      const despues = await leer(x, suModo, ahora, { todo, sinInversiones: !!hecho || (inversionesLeidas && !todo) }, () => { avisarDelMes(); return pintar(true); }).catch((e) => { x.avisos.mes = [lib.motivoParada(e)]; });
      avisarDelMes();
      if (esta === ultima[suModo]) leyendo[suModo] = null;
      await pintar(false);
      for (const f of despues || []) await f().catch(() => {});
    })();
    leyendo[suModo] = lectura;
    alAcabar(lectura);
    return lectura;
  }

  // Enseña lo guardado (de eso avisa la promesa que devuelve) y sigue leyendo. hecho: lo que se acaba de apuntar, para decirlo.
  async function refrescar({ todo = false, hecho = null } = {}) {
    const [suModo, ahora] = [modo, new Date()];
    const deTodos = await comun();
    const x = await guardado(suModo, ahora, deTodos);
    if (hecho) for (const suya of lasOtras()) { ultima[suya] = 0; leyendo[suya] = null; } // lo que se esté leyendo de las demás aún no lo cuenta
    await enviar(await montado(x, suModo, ahora, { leyendo: true, hecho }));
    leerDe(suModo, x, ahora, { todo, hecho });
    if (hecho) for (const datos of await otrasGuardadas(ahora, deTodos)) if (!leyendo[datos.modo]) await enviar(datos);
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
    guardando = guardando.then(async () => {
      try {
        if (pedido.id) await mesLeido;
        const p = pedido.id ? await buscarGasto(pedido.id) : null;
        const texto = await apuntar.guardar(pedido, p, new Date());
        await refrescar({ hecho: { texto, n: pedido.n } });
        await ui.programarRecordatorio(lib.pendientesDeClasificar(await io.leerPendientes(null), ultimaTabla && ultimaTabla.filas).length > 0).catch(() => {});
      } catch (e) {
        await mandar(`fallo(${json(e.message)})`);
      }
    });
    alAcabar(guardando);
  }

  // Lo guardado de todas va ya dentro de la página: mandárselo mientras se abre la dejaba en negro en el iPhone.
  const ahora = new Date();
  const deTodos = await comun();
  const x = await guardado(modo, ahora, deTodos);
  await w.loadHTML(html(await montado(x, modo, ahora, { leyendo: true }), estado, await otrasGuardadas(ahora, deTodos)));
  const primera = leerDe(modo, x, ahora);
  // Después, sin prisa y de una en una, las demás: al tocarlas ya están al día.
  alAcabar(primera.then(async () => {
    for (const suya of lasOtras()) {
      if (!abierta || ultima[suya] !== undefined) continue;
      const cuando = new Date();
      const suyo = await guardado(suya, cuando, await comun());
      if (ultima[suya] === undefined && !leyendo[suya]) await leerDe(suya, suyo, cuando);
    }
  }).catch(() => {}));
  w.shouldAllowRequest = ({ url }) => {
    const [, que, resto = ""] = url.match(/^gastos-panel:\/\/(\w+)\/(.*)$/) || [];
    if (que === "ver") modo = resto; // la página ya la tiene al día
    else if (que === "leer" && resto !== modo) alAcabar(cambiarA(resto).catch(() => {}));
    else if (que === "leer" && !leyendo[modo]) alAcabar(refrescar({ todo: true }).catch(() => {})); // ↻: también los años cerrados
    else if (que === "guardar") guardar(leerEstado(decodeURIComponent(resto)));
    else if (que === "eliminar") guardar({ ...leerEstado(decodeURIComponent(resto)), eliminar: true });
    else if (url.startsWith("scriptable:")) Safari.open(url);
    return false;
  };
  await w.present(true);
  abierta = false;
  for (let antes = null; antes !== trabajo;) await (antes = trabajo); // si se cierra mientras envía, que termine
}

if (!config.runsInWidget) await main();
else if (!d.soloToque()) await d.mostrar(await mes.construir());
Script.complete();

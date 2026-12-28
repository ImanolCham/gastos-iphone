// gastos-io.js — archivos del iPhone en la carpeta de iCloud de Scriptable (Gastos/). El iPhone es el único escritor.
const fm = FileManager.iCloud();
const RAIZ = fm.joinPath(fm.documentsDirectory(), "Gastos");
const PENDIENTES = fm.joinPath(RAIZ, "pendientes");
const PROCESADOS = fm.joinPath(RAIZ, "procesados");

function asegurarCarpetas() {
  for (const carpeta of [RAIZ, PENDIENTES]) if (!fm.fileExists(carpeta)) fm.createDirectory(carpeta, true);
}

// El panel está abierto un rato y mira muchas veces los mismos archivos: recuerda lo ya leído, { ruta: texto }. Los demás scripts leen siempre.
// Siempre se mira qué archivos hay; lo que se guarda desde aquí se recuerda ya cambiado, y se dan copias porque quien las pide las cambia.
// deVerdad: se abre el archivo aunque se recuerde, por si lo ha cambiado otro script. Obligado antes de enviar o de guardar encima.
let recuerdo = null;
const ABIERTOS_SEGUIDOS = 20;
const recordarLeido = () => { recuerdo = new Map(); };

async function leerJSON(ruta, porDefecto, deVerdad = true) {
  if (!fm.fileExists(ruta)) return porDefecto;
  if (!deVerdad && recuerdo && recuerdo.has(ruta)) return JSON.parse(recuerdo.get(ruta));
  if (!fm.isFileDownloaded(ruta)) await fm.downloadFileFromiCloud(ruta);
  try {
    const texto = fm.readString(ruta);
    const objeto = JSON.parse(texto);
    if (recuerdo && (!deVerdad || recuerdo.has(ruta))) recuerdo.set(ruta, texto);
    return objeto;
  } catch (e) {
    return porDefecto;
  }
}

function escribirJSON(ruta, objeto) {
  asegurarCarpetas();
  const texto = JSON.stringify(objeto, null, 2);
  fm.writeString(ruta, texto);
  if (recuerdo && recuerdo.has(ruta)) recuerdo.set(ruta, texto);
}

async function leerReglas(deVerdad = true) {
  return (await leerJSON(fm.joinPath(RAIZ, "reglas.json"), { reglas: {} }, deVerdad)).reglas || {};
}

function guardarReglas(reglas) {
  escribirJSON(fm.joinPath(RAIZ, "reglas.json"), { version: 1, reglas });
}

// Cómo se repartió la última vez en cada comercio.
async function leerRepartos(deVerdad = true) {
  return (await leerJSON(fm.joinPath(RAIZ, "repartos.json"), {}, deVerdad)).repartos || {};
}

function guardarRepartos(repartos) {
  escribirJSON(fm.joinPath(RAIZ, "repartos.json"), { version: 1, repartos });
}

// Lo último que enseñó el panel, para que salga al abrirlo mientras se lee lo demás. Al apuntar algo, desde donde sea, queda aparte como
// «de antes»: se enseña igual, diciéndolo, mientras se cuenta lo nuevo.
const PANTALLA = fm.joinPath(RAIZ, "panel-pantalla.json");
const DE_ANTES = fm.joinPath(RAIZ, "panel-pantalla-antes.json");
const hayPantalla = () => fm.fileExists(PANTALLA);
function olvidarPantalla() {
  if (!hayPantalla()) return;
  try {
    if (fm.fileExists(DE_ANTES)) fm.remove(DE_ANTES);
    fm.move(PANTALLA, DE_ANTES);
  } catch (e) {
    fm.remove(PANTALLA); // que nunca quede como buena
  }
}
// firma: { fija, hoy: [día, marca de los pagos] }. fija tiene que ser igual, y el mes también: null si no, o si habría que bajarla de iCloud.
// Devuelve { personas, completas, dia, deAntes }; deAntes: le falta algo de lo apuntado, o es de otro día.
function leerPantalla(firma) {
  for (const ruta of [PANTALLA, DE_ANTES]) {
    try {
      if (!fm.fileExists(ruta) || !fm.isFileDownloaded(ruta)) continue;
      const { firma: suya, personas, completas = {} } = JSON.parse(fm.readString(ruta));
      if (JSON.stringify(suya.fija) !== JSON.stringify(firma.fija) || suya.hoy[0].slice(0, 7) !== firma.hoy[0].slice(0, 7)) continue;
      return { personas, completas, dia: suya.hoy[0], deAntes: ruta === DE_ANTES || JSON.stringify(suya.hoy) !== JSON.stringify(firma.hoy) };
    } catch (e) {} // rota, o de otra versión
  }
  return null;
}
// completas: de cada persona, con qué Excel se leyó todo bien (Gastos-Panel).
function guardarPantalla(firma, personas, completas) {
  fm.writeString(PANTALLA, JSON.stringify({ firma, personas, completas }));
  if (fm.fileExists(DE_ANTES)) fm.remove(DE_ANTES);
}

// Cambia al llegar un pago nuevo, también de otro script.
function marcaPagos() {
  const nombres = fm.fileExists(PENDIENTES) ? fm.listContents(PENDIENTES) : [];
  return `${nombres.length} ${nombres.reduce((a, b) => (b > a ? b : a), "")}`;
}

function guardarPago(pago, provisional) {
  olvidarPantalla(); // antes: si se corta aquí, que no quede una sin este pago
  escribirJSON(fm.joinPath(PENDIENTES, `${pago.id}${provisional ? ".raw.json" : ".json"}`), pago);
}

// Los pagos guardados. prefijo: solo los de ese mes. menos: ids que ya se sabe que no hacen falta, para no abrir sus archivos.
async function leerPendientes(prefijo, menos = new Set(), deVerdad = false) {
  if (!fm.fileExists(PENDIENTES)) return [];
  const pagos = [];
  let abiertos = 0;
  for (const nombre of fm.listContents(PENDIENTES)) {
    if (!nombre.endsWith(".json") || (prefijo && !nombre.startsWith(prefijo)) || menos.has(nombre.split(".")[0])) continue;
    // Al abrir el panel, que leer muchos seguidos no impida que la página salga.
    if (!deVerdad && recuerdo && !recuerdo.has(fm.joinPath(PENDIENTES, nombre)) && ++abiertos % ABIERTOS_SEGUIDOS === 0) await new Promise((r) => Timer.schedule(0, false, r));
    const pago = await leerJSON(fm.joinPath(PENDIENTES, nombre), null, deVerdad);
    if (pago && pago.otra_incluida === undefined) { // guardado cuando este campo llevaba el nombre de la persona
      const viejo = Object.keys(pago).find((k) => k.endsWith("_incluida"));
      if (viejo) pago.otra_incluida = pago[viejo];
    }
    if (pago && pago.id) pagos.push(Object.assign(pago, { provisional: nombre.endsWith(".raw.json") }));
  }
  return pagos;
}

async function leerResumen(nombre = "resumen", deVerdad = true) {
  return leerJSON(fm.joinPath(RAIZ, `${nombre}.json`), null, deVerdad);
}

// Para lo que solo está en el iPhone: si el archivo no se entiende, se aparta con otro nombre en vez de escribir encima.
function apartarResumen(nombre) {
  const [ruta, roto] = [fm.joinPath(RAIZ, `${nombre}.json`), fm.joinPath(RAIZ, `${nombre}-roto.json`)];
  if (!fm.fileExists(ruta)) return false;
  if (fm.fileExists(roto)) fm.remove(roto);
  fm.move(ruta, roto);
  return true;
}

function guardarResumen(resumen, nombre = "resumen") {
  if (nombre === "panel-cola") olvidarPantalla(); // inversiones y botes pedidos desde el panel
  escribirJSON(fm.joinPath(RAIZ, `${nombre}.json`), resumen);
}

// Lo leído del Excel, que se enseña mientras se vuelve a leer. Con otro Excel no vale nada; con el mismo, solo lo de quien lo miraba, si es otra persona.
const DE_QUIEN_MIRA = ["resumen", "rapidas", "previsiones", "panel-pantalla", "panel-pantalla-antes"];
const DEL_EXCEL = DE_QUIEN_MIRA.concat("cartera", "cartera-valores", "enlace", "cartera-2", "cartera-valores-2", "enlace-2", "botes-apuntes", ...["persona1", "persona2", "juntos"].map((m) => [`resumen-${m}`, `historico-${m}`, `panel-${m}`]));
function olvidarLeido(otroExcel) {
  for (const nombre of otroExcel ? DEL_EXCEL : DE_QUIEN_MIRA) {
    const ruta = fm.joinPath(RAIZ, `${nombre}.json`);
    if (fm.fileExists(ruta)) fm.remove(ruta);
  }
}

async function leerEnviados() {
  const ruta = fm.joinPath(RAIZ, "enviados.json");
  if (!fm.fileExists(ruta)) return {};
  const leer = async (r) => {
    if (!fm.isFileDownloaded(r)) await fm.downloadFileFromiCloud(r);
    return JSON.parse(fm.readString(r)).enviados || {};
  };
  try {
    return await leer(ruta);
  } catch (e) {
    // Dañado: se usa la copia para no dejar de enviar para siempre. Lo que falte en ella se reconoce por su ID.
    const copia = `${ruta}.bak`;
    if (!fm.fileExists(copia)) throw e;
    return leer(copia);
  }
}

function guardarEnviados(enviados) {
  const ruta = fm.joinPath(RAIZ, "enviados.json");
  if (fm.fileExists(ruta)) {
    const anterior = fm.readString(ruta);
    try {
      JSON.parse(anterior);
      fm.writeString(`${ruta}.bak`, anterior);
    } catch (e) {
      // dañado: no se pisa la copia buena
    }
  }
  escribirJSON(ruta, { version: 1, enviados });
}

// Devuelve la marca con la que se ha tomado, o null si lo tiene otro script. A los 90 segundos lo puede tomar otro.
async function tomarCerrojo(ahora) {
  asegurarCarpetas();
  const ruta = fm.joinPath(RAIZ, "envio.lock");
  if (fm.fileExists(ruta)) {
    if (!fm.isFileDownloaded(ruta)) await fm.downloadFileFromiCloud(ruta);
    const anterior = new Date(fm.readString(ruta));
    if (!isNaN(anterior) && Math.abs(ahora - anterior) < 90000) return null; // uno del futuro es de cuando el reloj estaba mal
  }
  const marca = ahora.toISOString();
  fm.writeString(ruta, marca);
  return marca;
}

function tengoCerrojo(marca) {
  try {
    return fm.readString(fm.joinPath(RAIZ, "envio.lock")) === marca;
  } catch (e) {
    return false; // ya no está
  }
}

function soltarCerrojo() {
  fm.remove(fm.joinPath(RAIZ, "envio.lock"));
}

function archivar(enviados, ahora, dias) {
  if (!fm.fileExists(PENDIENTES)) return;
  for (const nombre of fm.listContents(PENDIENTES)) {
    const id = nombre.split(".")[0];
    const m = id.match(/^(\d{4})(\d{2})(\d{2})-/);
    if (!m || !String(enviados[id] || "").startsWith("final")) continue;
    const fecha = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (ahora - fecha <= dias * 86400000) continue;
    const destino = fm.joinPath(PROCESADOS, `${m[1]}-${m[2]}`);
    if (!fm.fileExists(destino)) fm.createDirectory(destino, true);
    fm.move(fm.joinPath(PENDIENTES, nombre), fm.joinPath(destino, nombre));
  }
}

module.exports = { marcaPagos, hayPantalla, leerPantalla, guardarPantalla, recordarLeido, asegurarCarpetas, leerReglas, guardarReglas, leerRepartos, guardarRepartos, guardarPago, leerPendientes, leerResumen,
  guardarResumen, apartarResumen, olvidarLeido, leerEnviados, guardarEnviados, archivar, tomarCerrojo, tengoCerrojo, soltarCerrojo };

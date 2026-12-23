// gastos-io.js — archivos del iPhone en la carpeta de iCloud de Scriptable (Gastos/). El iPhone es el único escritor.
const fm = FileManager.iCloud();
const RAIZ = fm.joinPath(fm.documentsDirectory(), "Gastos");
const PENDIENTES = fm.joinPath(RAIZ, "pendientes");
const PROCESADOS = fm.joinPath(RAIZ, "procesados");

function asegurarCarpetas() {
  for (const carpeta of [RAIZ, PENDIENTES]) if (!fm.fileExists(carpeta)) fm.createDirectory(carpeta, true);
}

async function leerJSON(ruta, porDefecto) {
  if (!fm.fileExists(ruta)) return porDefecto;
  if (!fm.isFileDownloaded(ruta)) await fm.downloadFileFromiCloud(ruta);
  try {
    return JSON.parse(fm.readString(ruta));
  } catch (e) {
    return porDefecto;
  }
}

function escribirJSON(ruta, objeto) {
  asegurarCarpetas();
  fm.writeString(ruta, JSON.stringify(objeto, null, 2));
}

async function leerReglas() {
  return (await leerJSON(fm.joinPath(RAIZ, "reglas.json"), { reglas: {} })).reglas || {};
}

function guardarReglas(reglas) {
  escribirJSON(fm.joinPath(RAIZ, "reglas.json"), { version: 1, reglas });
}

// Cómo se repartió la última vez en cada comercio.
async function leerRepartos() {
  return (await leerJSON(fm.joinPath(RAIZ, "repartos.json"), {})).repartos || {};
}

function guardarRepartos(repartos) {
  escribirJSON(fm.joinPath(RAIZ, "repartos.json"), { version: 1, repartos });
}

function guardarPago(pago, provisional) {
  escribirJSON(fm.joinPath(PENDIENTES, `${pago.id}${provisional ? ".raw.json" : ".json"}`), pago);
}

// Los pagos guardados. prefijo: solo los de ese mes. menos: ids que ya se sabe que no hacen falta, para no abrir sus archivos.
async function leerPendientes(prefijo, menos = new Set()) {
  if (!fm.fileExists(PENDIENTES)) return [];
  const pagos = [];
  for (const nombre of fm.listContents(PENDIENTES)) {
    if (!nombre.endsWith(".json") || (prefijo && !nombre.startsWith(prefijo)) || menos.has(nombre.split(".")[0])) continue;
    const pago = await leerJSON(fm.joinPath(PENDIENTES, nombre), null);
    if (pago && pago.otra_incluida === undefined) { // guardado cuando este campo llevaba el nombre de la persona
      const viejo = Object.keys(pago).find((k) => k.endsWith("_incluida"));
      if (viejo) pago.otra_incluida = pago[viejo];
    }
    if (pago && pago.id) pagos.push(Object.assign(pago, { provisional: nombre.endsWith(".raw.json") }));
  }
  return pagos;
}

async function leerResumen(nombre = "resumen") {
  return leerJSON(fm.joinPath(RAIZ, `${nombre}.json`), null);
}

function guardarResumen(resumen, nombre = "resumen") {
  escribirJSON(fm.joinPath(RAIZ, `${nombre}.json`), resumen);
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
    if (!isNaN(anterior) && ahora - anterior < 90000) return null;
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

module.exports = { asegurarCarpetas, leerReglas, guardarReglas, leerRepartos, guardarRepartos, guardarPago, leerPendientes, leerResumen,
  guardarResumen, leerEnviados, guardarEnviados, archivar, tomarCerrojo, tengoCerrojo, soltarCerrojo };

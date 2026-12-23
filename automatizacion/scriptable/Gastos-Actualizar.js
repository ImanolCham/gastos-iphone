// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: cloud-download-alt;
// Descarga la última versión de los scripts. Solo depende de gastos-version: así sirve para arreglar los demás si fallan.
const fm = FileManager.iCloud();
const raiz = fm.documentsDirectory();

async function mostrar(titulo, mensaje, boton, cancelar) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  a.addAction(boton);
  if (cancelar) a.addCancelAction(cancelar);
  return (await a.presentAlert()) === 0;
}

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

async function main() {
  const actual = importModule("gastos-version");
  let paquete;
  try {
    paquete = await descargar(actual.origen);
  } catch (e) {
    return mostrar("No he podido actualizar", `${e.message} No he cambiado nada. Prueba dentro de un rato.`, "Vale");
  }
  if (paquete.version <= actual.numero) return mostrar("Todo al día", `Tienes la última versión (${actual.numero}).`, "Vale");
  const novedades = (paquete.novedades || []).filter((n) => n.version > actual.numero).map((n) => `• ${n.texto}`).join("\n");
  if (!(await mostrar(`Versión ${paquete.version}`, novedades, "Actualizar", "Luego"))) return;
  await instalar(paquete.archivos);
  await mostrar("Listo", `Ya tienes la versión ${paquete.version}. Tus datos y la conexión con el Excel siguen igual.`, "Vale");
}

await main();
Script.complete();

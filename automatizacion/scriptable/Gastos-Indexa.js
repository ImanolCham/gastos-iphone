// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: chart-line;
// Conecta con Indexa Capital para poder leer lo que valen tus inversiones allí. La clave se queda solo en este iPhone y solo se lee.
const indexa = importModule("gastos-indexa-api");

async function avisar(titulo, mensaje, botones = ["Vale"]) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  for (const b of botones) a.addAction(b);
  return a.presentAlert();
}

async function pedirClave() {
  let error = "";
  for (;;) {
    const a = new Alert();
    a.title = "Conectar con Indexa";
    a.message = `${error ? `${error}\n\n` : ""}Pega tu clave de Indexa. Se queda solo en este iPhone, no sale a ningún otro sitio y solo se usa para leer.`;
    a.addTextField("Tu clave", "");
    a.addAction("Guardar");
    a.addCancelAction("Cancelar");
    if ((await a.presentAlert()) === -1) return false;
    try {
      indexa.guardarClave(a.textFieldValue(0));
      return true;
    } catch (e) {
      error = e.message;
    }
  }
}

async function main() {
  if (!indexa.hayClave() && !(await pedirClave())) return;
  let cuentas;
  try {
    ({ cuentas } = await indexa.comprobar());
  } catch (e) {
    if (e.codigo !== "clave") return avisar("No he podido conectar", e.message);
    const i = await avisar("Indexa no acepta la clave", `${e.message}\n\n¿La quito para poner otra?`, ["Quitar la clave", "Dejarla"]);
    if (i === 0) indexa.quitarClave();
    return;
  }
  const i = await avisar("Indexa conectado", `Tienes ${cuentas.length} ${cuentas.length === 1 ? "cuenta" : "cuentas"}. La clave solo lee: no puede mover dinero.`,
    ["Copiar cómo son sus datos (sin cifras)", "Quitar la clave", "Cerrar"]);
  if (i === 0) {
    try {
      Pasteboard.copy(await indexa.retrato());
      await avisar("Copiado", "Está en el portapapeles, sin cifras ni nombres: solo cómo se llaman los campos. Pégalo donde te lo pidan.");
    } catch (e) {
      await avisar("No he podido copiarlo", e.message);
    }
  } else if (i === 1) {
    indexa.quitarClave();
    await avisar("Clave quitada", "Indexa ya no está conectado en este iPhone.");
  }
}

await main();

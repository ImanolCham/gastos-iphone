// gastos-limpieza.js — quita del iPhone lo que dejó de usarse. Se llama cuando lo nuevo ya se ha ejecutado, así que funciona sin ello.
const fm = FileManager.iCloud();
const RAIZ = fm.documentsDirectory();
const DATOS = fm.joinPath(RAIZ, "Gastos");
const COPIAS = 2; // cuántas copias de los scripts se guardan

// Los que iban sueltos hasta la versión 13 (y las pruebas de la 14): ahora van dentro de gastos-todo. gastos-lib, el último: mientras esté, queda algo por quitar.
const SUELTOS = ["gastos-bolsa", "gastos-cambio", "gastos-cartera", "gastos-dibujo", "gastos-envio", "gastos-fondos", "gastos-graph", "gastos-io", "gastos-perfil", "gastos-ui",
  "panel-ajustes", "panel-apuntar", "panel-botes", "panel-cola", "panel-datos", "panel-formulario", "panel-formulario-ajustes", "panel-formulario-bote", "panel-formulario-inv", "panel-invertir", "panel-pagina",
  "vista-anual", "vista-dinero", "vista-inversiones", "vista-mes", "gastos-lib"];

// Van a la copia que se hizo al instalar, que no los lleva: así se puede volver a la versión anterior.
function apartarSueltos(copia) {
  let falta = false;
  for (const n of SUELTOS) {
    const ruta = fm.joinPath(RAIZ, `${n}.js`);
    if (!fm.fileExists(ruta) || (falta && n === "gastos-lib")) continue;
    try {
      const destino = fm.joinPath(copia, `${n}.js.txt`); // .txt: que no salga como script
      if (fm.fileExists(destino)) fm.remove(ruta);
      else fm.move(ruta, destino);
    } catch (e) {
      falta = true; // solo está en iCloud: otra vez será
    }
  }
}

// El instalador ya usado, se llame como se llame. Él mismo no puede: borrarlo con el editor abierto da un error al cerrarlo. Por eso tampoco se
// hace desde un widget, que se refresca sin que nadie toque nada, ni en el primer minuto.
const USADO = fm.joinPath(DATOS, "instalador.txt"); // cuándo se instaló
const MARCA = "// Instala o actualiza los scripts de Gastos sin el PC.";
function quitarInstalador() {
  if (!config.runsInApp || !fm.fileExists(USADO) || !(Date.now() - Date.parse(fm.readString(USADO)) > 60000)) return;
  let falta = false;
  for (const n of fm.listContents(RAIZ).filter((x) => x.endsWith(".js") && !/^gastos-/i.test(x))) {
    const ruta = fm.joinPath(RAIZ, n);
    try {
      if (!fm.isFileDownloaded(ruta)) falta = true;
      else if (fm.readString(ruta).slice(0, 600).includes(MARCA)) fm.remove(ruta);
    } catch (e) {
      falta = true;
    }
  }
  if (!falta) fm.remove(USADO);
}

function limpiar() {
  try {
    quitarInstalador();
  } catch (e) {} // otra vez será
  try {
    // La versión es lo último que se instala: si aún es la de antes, queda algún script viejo que usa los sueltos.
    if (!importModule("gastos-version").junto || !fm.fileExists(fm.joinPath(RAIZ, "gastos-todo.js")) || !fm.fileExists(DATOS)) return;
    const copias = fm.listContents(DATOS).filter((n) => /^copia-scripts-\d+$/.test(n)).sort();
    if (fm.fileExists(fm.joinPath(RAIZ, "gastos-lib.js"))) {
      if (!copias.length) copias.push("copia-scripts-000000000000");
      const ultima = fm.joinPath(DATOS, copias[copias.length - 1]);
      if (!fm.fileExists(ultima)) fm.createDirectory(ultima, true);
      apartarSueltos(ultima);
    }
    for (const n of copias.slice(0, -COPIAS)) fm.remove(fm.joinPath(DATOS, n));
  } catch (e) {} // solo es orden: nunca puede impedir lo demás
}

module.exports = { limpiar, SUELTOS };

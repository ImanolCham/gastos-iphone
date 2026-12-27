// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: user-plus;
// Alta de este iPhone: inicia sesión con Microsoft, elige el Excel y, si es de dos personas, pregunta quién eres.
// Se puede repetir para cambiar de Excel; si algo falla, se queda como estaba.
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");
const lib = importModule("gastos-lib");
const lector = importModule("gastos-lector");
const botes = importModule("gastos-botes");
const cuestionario = importModule("gastos-cuestionario");
const version = importModule("gastos-version");

async function elegir(titulo, mensaje, opciones) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  for (const o of opciones) a.addAction(o);
  a.addCancelAction("Cancelar");
  return a.presentAlert(); // -1 si se cancela
}

async function pedirTexto(titulo, mensaje, ejemplo, valor) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  a.addTextField(ejemplo, valor);
  a.addAction("Aceptar");
  a.addCancelAction("Cancelar");
  return (await a.presentAlert()) === -1 ? null : a.textFieldValue(0).trim();
}

async function elegirLibroPropio() {
  for (;;) {
    const nombre = await pedirTexto("Tu Excel", "¿Cómo se llama el archivo en tu OneDrive?", "Gastos", "Gastos");
    if (!nombre) return null;
    const libros = (await graph.buscarLibros(nombre.replace(/\.xlsx$/i, ""))).slice(0, 10);
    if (!libros.length) {
      const correo = await graph.cuenta();
      await ui.avisarError(`No encuentro ningún Excel con «${nombre}» en el OneDrive de ${correo || "la cuenta con la que has entrado"}. ` +
        "Si está en otra cuenta, cancela y repite el alta entrando con ella. Si lo acabas de subir, espera un minuto.");
      continue;
    }
    const i = await elegir("¿Cuál es?", "", libros.map((l) => (l.carpeta ? `${l.nombre} (${l.carpeta})` : l.nombre)));
    return i === -1 ? null : libros[i].direccion;
  }
}

// ---- Empiezo de cero
// El Excel vacío, del repositorio público. Va como texto dentro de un JSON: { nombre, bytes, base64 }.
async function bajarVacio() {
  const r = new Request(`${version.origen}/excel-vacio.json`);
  r.timeoutInterval = 60;
  const mal = (e) => { throw new Error(`No he podido descargar el Excel vacío: ${e}. Mira si tienes conexión y repite el alta. No se ha creado nada.`); };
  const texto = await r.load().then((d) => d.toRawString()).catch((e) => mal(e.message));
  if (r.response.statusCode !== 200) mal(`GitHub ha contestado ${r.response.statusCode}`);
  let x = null;
  try { x = JSON.parse(texto); } catch (e) { mal("ha llegado a medias"); }
  const datos = Data.fromBase64String(x.base64 || "");
  const bytes = datos ? datos.getBytes() : [];
  if (!bytes.length || bytes.length !== x.bytes || bytes[0] !== 80 || bytes[1] !== 75) mal("ha llegado a medias"); // un .xlsx empieza por «PK»
  return datos;
}

// Nunca sustituye un archivo que ya esté.
async function crearLibroPropio() {
  let nombre = "Gastos";
  let datos = null;
  for (;;) {
    const archivo = `${nombre}.xlsx`;
    let hay = await graph.hayLibro(archivo);
    if (!hay) {
      datos = datos || (await bajarVacio());
      try {
        const direccion = await graph.crearLibro(archivo, datos);
        graph.fijarLibro(direccion);
        await graph.esperarLibro();
        return direccion;
      } catch (e) {
        if (e.estado !== 409) throw e;
        hay = await graph.hayLibro(archivo); // ha llegado mientras tanto
      }
    }
    const i = await elegir(`Ya hay un «${archivo}»`, "Está en tu OneDrive. Puedes usarlo o crear otro con otro nombre: el que hay no se toca.", ["Usar ese", "Crear otro"]);
    if (i === -1) return null;
    if (i === 0) return hay;
    const otro = await pedirTexto("Nombre del Excel", "Cómo se llamará en tu OneDrive.", "Gastos 2", "Gastos 2");
    if (otro === null) return null;
    nombre = otro.replace(/\.xlsx$/i, "").replace(/["*:<>?/\\|#%]/g, " ").replace(/\s+/g, " ").replace(/^[ .~]+|[ .]+$/g, "") || "Gastos 2";
  }
}

async function elegirLibroCompartido() {
  const enlace = await pedirTexto("Enlace del Excel", "Pega el enlace que te han compartido, con permiso para editar.",
    "https://1drv.ms/…", "");
  return enlace ? graph.libroDeEnlace(enlace) : null;
}

async function elegirPersona(config) {
  if (!config.persona2) return 1;
  const i = await elegir("¿Quién eres?", "", [config.persona1, config.persona2]);
  return i === -1 ? null : i + 1;
}

// De qué Excel es lo que hay guardado en este iPhone; null si no se sabe.
async function libroDeAntes() {
  try {
    return graph.baseLibro();
  } catch (e) {
    return ((await io.leerResumen("libro").catch(() => null)) || {}).direccion || null; // lo apunta gastos-lector
  }
}

// Una copia del Excel de antes puede tener ya juntos los botes de la hoja BOTES con los demás: tiene que seguir constando, o los años sin preparar
// contarían dos veces lo que apartan. Devuelve cómo apuntarlo.
async function losJuntos(libro) {
  const lista = [];
  for (const b of [botes, botes.de("persona2")]) {
    const apuntar = await b.llevarJuntos(libro);
    if (apuntar && (await b.hayJuntos())) lista.push(apuntar);
  }
  return lista;
}

async function main() {
  if (graph.pausa()) return ui.avisarError("El Excel está en pausa. Ejecuta Gastos-Pausa para reanudar o para cambiar de Excel.");
  const deQuien = await elegir("Alta de Gastos", "¿Dónde está el Excel?", ["En mi OneDrive", "Me lo han compartido", "Empiezo de cero"]);
  if (deQuien === -1) return;
  const conexionAnterior = graph.copiarConexion();
  const deAntes = { libro: await libroDeAntes(), soy: perfilMod.configurado() ? perfilMod.config().soy : null };
  // Antes de iniciar sesión: así, si se corta a medias, este iPhone no pasa por uno ya dado de alta.
  if (!perfilMod.configurado()) perfilMod.guardarConfig(perfilMod.config());
  let filas = null;
  let perfil = null;
  try {
    await graph.iniciarSesion(deQuien === 1 ? "compartido" : "propio");
    const direccion = await [elegirLibroPropio, elegirLibroCompartido, crearLibroPropio][deQuien]();
    if (!direccion) return;
    graph.fijarLibro(direccion);
    const libro = await envio.configDelLibro();
    const { config } = libro;
    const soy = await elegirPersona(config);
    if (!soy) return;
    perfil = envio.ponerPersona(libro, soy);
    const n = (await graph.leerTabla()).filter((f) => f.id).length;
    const otroExcel = !graph.esElMismo(deAntes.libro, graph.baseLibro());
    const juntos = otroExcel && deAntes.libro ? await losJuntos(deAntes.libro) : [];
    perfilMod.guardarConfig(config);
    for (const apuntar of juntos) apuntar();
    if (otroExcel || soy !== deAntes.soy) io.olvidarLeido(otroExcel);
    io.guardarResumen({}, "copia"); // puede ser otro Excel: su copia semanal empieza de cero
    filas = n;
  } catch (e) {
    await ui.avisarError(e.message);
  } finally {
    if (filas === null) graph.restaurarConexion(conexionAnterior);
  }
  if (filas === null) return;
  const ok = new Alert();
  const { estado } = await cuestionario.mirar(lector.crear()).catch(() => ({}));
  if (estado === "pendiente") { // el Excel vacío: el atajo de los pagos se da al acabar las preguntas
    ok.title = "Ya tienes tu Excel";
    ok.message = "Ahora, nueve preguntas y se rellena solo. Se puede dejar a medias y seguir otro rato.";
    ok.addAction("Empezar");
    ok.addCancelAction("Ahora no");
    if ((await ok.presentAlert()) !== 0) return false;
    Safari.open(lib.enlacePanel({ ajuste: "cuestionario" }));
    return true;
  }
  ok.title = `Listo, ${perfil.yo}`;
  ok.message = `Conectado al Excel (${filas} pagos en Movimientos).`;
  ok.addAction("Cerrar");
  const { atajo } = version;
  if (atajo) {
    ok.message += `\n\nPara que salte al pagar, añade el atajo. ${ui.trasElAtajo()}`;
    ok.addAction("Añadir el atajo de los pagos");
  }
  if ((await ok.presentAlert()) !== 1) return false;
  Safari.open(atajo);
  return true;
}

if (!(await main())) ui.volver();
Script.complete();

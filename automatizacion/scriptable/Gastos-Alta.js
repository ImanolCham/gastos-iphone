// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: user-plus;
// Alta de este iPhone: inicia sesión con Microsoft, elige el Excel y, si es de dos personas, pregunta quién eres.
// Se puede repetir para cambiar de Excel; si algo falla, se queda como estaba.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");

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

async function main() {
  const deQuien = await elegir("Alta de Gastos", "¿Dónde está el Excel?", ["En mi OneDrive", "Me lo han compartido"]);
  if (deQuien === -1) return;
  const conexionAnterior = graph.copiarConexion();
  // Antes de iniciar sesión: así, si se corta a medias, este iPhone no pasa por uno ya dado de alta.
  if (!perfilMod.configurado()) perfilMod.guardarConfig(perfilMod.config());
  let filas = null;
  let perfil = null;
  try {
    await graph.iniciarSesion(deQuien === 0 ? "propio" : "compartido");
    const direccion = deQuien === 0 ? await elegirLibroPropio() : await elegirLibroCompartido();
    if (!direccion) return;
    graph.fijarLibro(direccion);
    const hojas = await graph.leerNombresHojas();
    const nombres = await graph.leerPersonas();
    const movimientos = nombres.FichaGastos ? JSON.parse(nombres.FichaGastos).hoja : "Movimientos";
    if (!hojas.includes(movimientos)) throw new Error("Ese Excel no tiene la hoja «Movimientos»: no es el de gastos.");
    const config = lib.configDesdeLibro(nombres, hojas, perfilMod.original());
    const soy = await elegirPersona(config);
    if (!soy) return;
    config.soy = soy;
    perfil = lib.perfilDesde(config);
    const hoja = lib.hojaDe(config, perfil.modo, new Date().getFullYear());
    if (!hojas.includes(hoja)) throw new Error(`Al Excel le falta la pestaña «${hoja}».`);
    const n = (await graph.leerTabla()).filter((f) => f.id).length;
    perfilMod.guardarConfig(config);
    io.guardarResumen({}, "copia"); // puede ser otro Excel: su copia semanal empieza de cero
    filas = n;
  } catch (e) {
    await ui.avisarError(e.message);
  } finally {
    if (filas === null) graph.restaurarConexion(conexionAnterior);
  }
  if (filas === null) return;
  const ok = new Alert();
  ok.title = `Listo, ${perfil.yo}`;
  ok.message = `Conectado al Excel (${filas} pagos en Movimientos).`;
  ok.addAction("Cerrar");
  const { atajo } = importModule("gastos-version");
  if (atajo) {
    const trae = parseInt(Device.systemVersion(), 10) >= 27; // desde iOS 27 la automatización va dentro del atajo
    ok.message += "\n\nPara que salte al pagar, añade el atajo. Después " + (trae
      ? "ábrelo, toca la flecha del bloque de Wallet y enciende «Automatización»."
      : "crea su automatización: está en el paso 4 de la guía.") + " Si al pagar ya te pregunta, no lo añadas: cada pago se apuntaría dos veces.";
    ok.addAction("Añadir el atajo de los pagos");
  }
  if ((await ok.presentAlert()) === 1) Safari.open(atajo);
}

await main();
Script.complete();

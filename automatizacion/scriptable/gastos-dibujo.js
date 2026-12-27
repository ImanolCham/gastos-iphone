// gastos-dibujo.js — lo que comparten los widgets: colores, textos, avisos y lectura del Excel con límite de tiempo.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");
const { limpiar } = importModule("gastos-limpieza");

const TINTA = Color.dynamic(new Color("#18201C"), new Color("#E3E8E5"));
const TENUE = Color.dynamic(new Color("#59635E"), new Color("#97A29C"));
const FONDO = Color.dynamic(new Color("#FFFFFF"), new Color("#171D1A"));
const COLOR_PASTILLA = Color.dynamic(new Color("#D08A1E", 0.22), new Color("#E3A546", 0.28));
// Para lo que va dentro de una imagen, que no cambia con el modo oscuro: se leen sobre blanco y sobre negro.
const GRIS = "#7D8882";
const VERDE = "#3FA56B";
const ROJO = "#C8402F";
const AZUL = "#3B82D0";

function texto(pila, contenido, tamano, color, negrita) {
  const t = pila.addText(contenido);
  t.font = negrita ? Font.boldSystemFont(tamano) : Font.systemFont(tamano);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

// Un enlace propio por zona solo funciona en mediano y grande; en pequeño manda el del widget entero.
function pastilla(w, contenido, url) {
  const fila = w.addStack();
  const p = fila.addStack();
  if (url) p.url = url;
  p.backgroundColor = COLOR_PASTILLA;
  p.cornerRadius = 10;
  p.setPadding(4, 10, 4, 10);
  texto(p, contenido, 11, TINTA, true);
  fila.addSpacer();
}

// Botón con la hora de los datos. Desde Scriptable 1.8 el propio widget se vuelve a cargar al tocarlo. Las versiones
// anteriores no pueden: abren un atajo con este nombre y la acción «Refresh All Widgets», que en la 1.8 ya no está.
const URL_ACTUALIZAR = `shortcuts://run-shortcut?name=${encodeURIComponent("Actualizar gastos")}`;

function botonActualizar(pila, hora) {
  const p = pila.addStack();
  if (typeof p.setAction === "function") p.setAction("Actualizar", { id: "actualizar" });
  else p.url = URL_ACTUALIZAR;
  p.backgroundColor = new Color(GRIS, 0.22);
  p.cornerRadius = 9;
  p.setPadding(3, 8, 3, 8);
  texto(p, `↻ ${hora}`, 10, TINTA, false);
}

// iOS corta el widget si tarda demasiado («Received timeout when running script»): pasado este tiempo
// se dibuja con los últimos totales guardados y el Excel se vuelve a leer en la siguiente actualización.
const TIEMPO_RED_MS = 10000;
const TIEMPO_EN_APP_MS = 40000; // al abrirlo a mano no hay prisa

// { resumen } si se ha leído el Excel; { motivo } si no.
async function leerExcel(lectura, limite = TIEMPO_RED_MS) {
  try {
    const agotado = new Promise((resolve) => Timer.schedule(limite, false, () => resolve(null)));
    const resumen = await Promise.race([lectura, agotado]);
    return resumen ? { resumen } : { motivo: lib.motivoParada({ codigo: "tiempo" }) };
  } catch (e) {
    return { motivo: lib.motivoParada(e, perfilMod.configurado()) };
  }
}

const HORAS_ENTRE_CONSULTAS = 24;

// ¿Hay una versión más nueva de los scripts? Se pregunta una vez al día; si falla, se calla.
async function hayVersionNueva(ahora) {
  try {
    const { numero, origen } = importModule("gastos-version");
    let ultima = await io.leerResumen("version");
    if (!ultima || ahora - new Date(ultima.consultado) > HORAS_ENTRE_CONSULTAS * 3600000) {
      const r = new Request(`${origen}/version.json`);
      r.timeoutInterval = 4;
      const { version } = JSON.parse((await r.load()).toRawString());
      ultima = { version, consultado: ahora.toISOString() };
      io.guardarResumen(ultima, "version");
    }
    return ultima.version > numero;
  } catch (e) {
    return false;
  }
}

// grande: hay sitio para todo (también al abrirlo en la app). alta: el grande vertical, que existe desde iOS 27.
function tamano() {
  const alta = config.widgetFamily === "extraLargePortrait";
  return { alta, grande: alta || config.widgetFamily === "large" || !config.runsInWidget };
}

// Abre el panel en esa pestaña, con la persona que enseña el widget (modo; null: la propia).
const urlPanel = (pestana, modo) => lib.enlacePanel(modo ? { pestana, modo } : { pestana });

// El widget vacío y su tamaño por dentro. url: lo que se abre al tocarlo.
function marco(url) {
  const w = new ListWidget();
  w.backgroundColor = FONDO;
  w.setPadding(12, 12, 12, 12);
  w.url = url;
  w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  const pantalla = Math.min(Device.screenSize().width, Device.screenSize().height); // el widget crece con ella
  const { grande, alta } = tamano();
  return { w, grande, alta, ancho: Math.floor(pantalla * 0.84) - 24, alto: Math.floor(pantalla * (alta ? 1.36 : grande ? 0.88 : 0.385)) - 24 };
}

// Lo común de las gráficas: qué se pide en Parameter, los datos y el widget con su cabecera. Devuelve null si no hay datos.
async function prepararGrafica() {
  const CONFIG = perfilMod.config();
  const { anio, desde, modo } = lib.parametroGrafica(CONFIG, args.widgetParameter);
  const suModo = modo || perfilMod.perfil().modo;
  const enWidget = config.runsInWidget;
  const ahora = new Date();
  const { resumen, motivo } = await leerExcel(envio.actualizarHistorico(suModo, !enWidget), enWidget ? TIEMPO_RED_MS : TIEMPO_EN_APP_MS);
  const historico = resumen || (await io.leerResumen(`historico-${suModo}`));
  const generado = historico ? historico.generado : null;
  return {
    ...marco(urlPanel("anio", modo)), modo: suModo, anio, desde, ahora, puntos: lib.unirHistorico(historico), objetivo: lib.objetivoAhorro(historico && historico.objetivo), aviso: lib.avisoParada(motivo, generado, ahora),
    quien: modo ? { juntos: " · JUNTOS", persona1: ` · ${CONFIG.persona1.toUpperCase()}`, persona2: ` · ${CONFIG.persona2.toUpperCase()}` }[modo] : "",
    hora: generado ? `act. ${lib.horaDatos(generado, ahora)}` : "sin datos",
  };
}

function trazo(dc, puntos, color, grosor) {
  if (puntos.length < 2) return;
  const p = new Path();
  p.move(new Point(...puntos[0]));
  for (const q of puntos.slice(1)) p.addLine(new Point(...q));
  dc.addPath(p);
  dc.setStrokeColor(color);
  dc.setLineWidth(grosor);
  dc.strokePath();
}

// DrawContext no tiene línea discontinua: se corta la línea en tramos de 4 puntos con huecos de 3.
function discontinua(dc, puntos, color, grosor) {
  let recorrido = 0;
  for (let i = 1; i < puntos.length; i++) {
    const [x0, y0] = puntos[i - 1];
    const [x1, y1] = puntos[i];
    const largo = Math.hypot(x1 - x0, y1 - y0);
    let hecho = 0;
    while (hecho < largo) {
      const enCiclo = (recorrido + hecho) % 7;
      const fin = Math.min(largo, hecho + (enCiclo < 4 ? 4 : 7) - enCiclo + 0.001);
      const en = (k) => [x0 + ((x1 - x0) * k) / largo, y0 + ((y1 - y0) * k) / largo];
      if (enCiclo < 4) trazo(dc, [en(hecho), en(fin)], color, grosor);
      hecho = fin;
    }
    recorrido += largo;
  }
}

function etiqueta(dc, contenido, x, y, ancho, alinear) {
  dc.setFont(Font.systemFont(9));
  dc.setTextColor(new Color(GRIS));
  if (alinear === "derecha") dc.setTextAlignedRight();
  else dc.setTextAlignedCenter();
  dc.drawTextInRect(contenido, new Rect(x, y, ancho, 12));
}

// Al tocar ↻ el script se ejecuta dos veces: una por el toque, en la que no hay nada que hacer, y otra para dibujar.
const soloToque = () => !!args.widgetAction;

async function mostrar(w) {
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentLarge();
  limpiar();
}

function lienzo(ancho, alto) {
  const dc = new DrawContext();
  dc.size = new Size(ancho, alto);
  dc.opaque = false;
  dc.respectScreenScale = true;
  return dc;
}

// Qué es cada línea de una gráfica: [[color, nombre]].
function leyenda(w, partes) {
  const f = w.addStack();
  f.centerAlignContent();
  partes.forEach(([color, nombre], i) => {
    if (i) f.addSpacer(10);
    texto(f, "━ ", 9, new Color(color), true);
    texto(f, nombre, 10, TENUE, false);
  });
  f.addSpacer();
}

function imagen(pila, dc, ancho, alto) {
  const dibujo = dc.getImage();
  if (dibujo) {
    pila.addImage(dibujo).imageSize = new Size(ancho, alto);
  } else { // sin nada pintado (un mes sin datos) no hay imagen: se deja su hueco
    const hueco = pila.addStack();
    hueco.size = new Size(ancho, alto);
    hueco.addSpacer();
  }
}

module.exports = { COLOR_PASTILLA, TINTA, TENUE, FONDO, GRIS, VERDE, ROJO, AZUL, texto, pastilla, botonActualizar, leerExcel, hayVersionNueva, TIEMPO_RED_MS, TIEMPO_EN_APP_MS, tamano, urlPanel, marco, trazo, discontinua, etiqueta, prepararGrafica, soloToque, mostrar, lienzo, imagen, leyenda };

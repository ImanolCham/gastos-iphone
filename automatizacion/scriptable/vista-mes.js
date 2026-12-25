// vista-mes.js — el widget del mes: ingresos, gastos y % de ahorro del mes, y barras de ocio y ropa.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");
const d = importModule("gastos-dibujo");
const { TINTA, TENUE, FONDO, texto, pastilla, botonActualizar, leerExcel, hayVersionNueva, tamano } = d;

const TIEMPO_COPIA_MS = 5000;
const PISTA = new Color("#8A948F", 0.25);
const URL_REVISAR = "scriptable:///run?scriptName=Gastos-Revisar";
const URL_ANADIR = "scriptable:///run?scriptName=Gastos-Anadir";
// Campo Parameter del widget: vacío = tu pestaña; «juntos» = las dos personas; un nombre = la de esa persona.
const CONFIG = perfilMod.config();
const MODO = lib.parametroGrafica(CONFIG, args.widgetParameter).modo;
const SUFIJO = { juntos: " · JUNTOS", persona1: ` · ${CONFIG.persona1.toUpperCase()}`, persona2: ` · ${CONFIG.persona2.toUpperCase()}` };

// La pista es una pila que se estira hasta el borde; solo la parte llena necesita saber cuánto mide.
function barra(pila, ratio, ancho, alto) {
  const lleno = new Color(lib.colorBarra(ratio));
  const pista = pila.addStack();
  pista.size = new Size(0, alto);
  pista.cornerRadius = alto / 2;
  pista.backgroundColor = ratio >= 1 ? lleno : PISTA;
  if (ratio > 0 && ratio < 1) {
    const parte = pista.addStack();
    parte.size = new Size(Math.max(alto, ratio * ancho), alto);
    parte.cornerRadius = alto / 2;
    parte.backgroundColor = lleno;
  }
  pista.addSpacer();
}

function kpi(pila, etiqueta, valor) {
  const s = pila.addStack();
  s.layoutVertically();
  texto(s, etiqueta.toUpperCase(), 9, TENUE, false);
  texto(s, valor, 15, TINTA, true);
}

function cifras(pila, datos) {
  texto(pila, lib.formatoNumero(datos.gastado, 0), 12, TINTA, true);
  texto(pila, datos.limite === null ? " €" : ` / ${lib.formatoNumero(datos.limite, 0)} €`, 12, TENUE, false);
}

// Grande: nombre y cifras arriba y la barra debajo, de lado a lado. Mediano: todo en una línea, que no hay alto.
// Sin límite no hay barra que llenar: solo la cifra. Al tocarla se añade un gasto en sus categorías, si las tiene.
function filaBarra(w, datos, ancho, grande, columna) {
  const ratio = datos.limite > 0 ? datos.gastado / datos.limite : 0;
  const s = w.addStack();
  if (datos.categorias.length) s.url = `${URL_ANADIR}&categorias=${encodeURIComponent(datos.categorias.join(","))}`;
  if (grande) {
    s.layoutVertically();
    const linea = s.addStack();
    texto(linea, datos.etiqueta, 12, TINTA, false);
    const mas = Math.round(datos.diferencia || 0); // frente al mes pasado a estas alturas
    if (mas) texto(linea, `  ${mas > 0 ? "▲" : "▼"} ${lib.formatoNumero(Math.abs(mas), 0)} €`, 10, TENUE, false);
    linea.addSpacer();
    cifras(linea, datos);
    if (datos.limite === null) return s;
    s.addSpacer(3);
    barra(s, ratio, ancho, 6);
    return s;
  }
  s.centerAlignContent();
  const e = s.addStack();
  e.size = new Size(columna, 0);
  texto(e, datos.etiqueta, 12, TINTA, false);
  e.addSpacer(); // sin esto iOS centra el texto en la columna
  if (datos.limite === null) s.addSpacer();
  else barra(s, ratio, ancho - columna - 84, 8);
  const c = s.addStack();
  c.size = new Size(84, 0);
  c.addSpacer();
  cifras(c, datos);
  return s;
}

// ---- Grande vertical: cuánto llevas, la gráfica del mes y las categorías, primero las pasadas del límite.

// El gasto de cada día, el del mes pasado y el tope: lo que se puede gastar para ahorrar el objetivo.
function grafica(t, ritmo, tope, dias, ancho, alto) {
  const dc = d.lienzo(ancho, alto);
  const [derecha, abajo] = [30, 14];
  const { actual, anterior } = ritmo;
  const marcas = lib.marcasEje(0, Math.max(tope, ...actual, ...(anterior || [])) * 1.02, 4);
  const max = marcas[marcas.length - 1];
  const x = (dia) => ((dia - 1) / (dias - 1)) * (ancho - derecha - 6) + 1;
  const y = (v) => 6 + (1 - v / max) * (alto - abajo - 8);
  for (const m of marcas) {
    d.trazo(dc, [[0, y(m)], [ancho - derecha, y(m)]], new Color(d.GRIS, m === 0 ? 0.6 : 0.22), 0.5);
    d.etiqueta(dc, lib.formatoCorto(m), ancho - derecha + 2, y(m) - 6, derecha - 2, "derecha");
  }
  for (const dia of [1, 10, 20, dias]) d.etiqueta(dc, String(dia), Math.max(-4, x(dia) - 9), alto - 11, 18, "centro");
  const puntos = (serie) => serie.map((v, i) => [x(i + 1), y(v)]);
  if (anterior) d.discontinua(dc, puntos(anterior.slice(0, dias)), new Color(d.GRIS), 1.5);
  if (tope > 0) d.trazo(dc, [[0, y(tope)], [ancho - derecha, y(tope)]], new Color(d.AZUL), 1.5);
  const tono = new Color(d.ROJO);
  d.trazo(dc, puntos(actual), tono, 2.5);
  const [cx, cy] = puntos(actual)[actual.length - 1];
  dc.setFillColor(tono);
  dc.fillEllipse(new Rect(cx - 4, cy - 4, 8, 8));
  return dc;
}

function filaVertical(w, b, ancho) {
  const s = w.addStack();
  s.centerAlignContent();
  if (b.categorias.length) s.url = `${URL_ANADIR}&categorias=${encodeURIComponent(b.categorias.join(","))}`;
  const e = s.addStack();
  e.size = new Size(96, 0);
  texto(e, b.etiqueta, 12, TINTA, false);
  e.addSpacer();
  if (b.limite > 0) barra(s, b.gastado / b.limite, ancho - 96 - 96, 6);
  else s.addSpacer();
  const c = s.addStack();
  c.size = new Size(96, 0);
  c.addSpacer();
  const queda = Math.round(b.limite || 0) - Math.round(b.gastado);
  if (!(b.limite > 0)) texto(c, `${lib.formatoNumero(b.gastado, 0)} €`, 12, TINTA, true);
  else if (queda < 0) texto(c, `${lib.formatoNumero(-queda, 0)} € de más`, 12, new Color(d.ROJO), true);
  else texto(c, `quedan ${lib.formatoNumero(queda, 0)} €`, 12, TINTA, true);
}

function vertical(w, t, ahora, barras, avisos) {
  const pantalla = Math.min(Device.screenSize().width, Device.screenSize().height);
  const [ancho, alto] = [Math.floor(pantalla * 0.86) - 32, Math.floor(pantalla * 1.36) - 28];
  const dias = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
  // Lo que aún no está en el Excel se suma hoy, para que la línea acabe en la cifra de arriba.
  const actual = t.ritmo ? t.ritmo.actual.slice(0, ahora.getDate()) : [];
  while (actual.length && actual.length < ahora.getDate()) actual.push(actual[actual.length - 1]);
  if (actual.length) actual[actual.length - 1] = t.gastos;
  const anterior = t.ritmo && t.ritmo.anterior;
  const tope = t.ingresos * (1 - t.objetivo / 100);

  const fila = () => {
    const f = w.addStack();
    f.centerAlignContent();
    return f;
  };
  const nombres = fila();
  texto(nombres, "Gastos", 12, TENUE, false);
  nombres.addSpacer();
  texto(nombres, "Ingresos", 12, TENUE, false);
  const cifras = fila();
  texto(cifras, lib.formatoImporte(Math.round(t.gastos), "EUR"), 27, new Color(d.ROJO), true);
  cifras.addSpacer();
  texto(cifras, lib.formatoImporte(Math.round(t.ingresos), "EUR"), 27, new Color(d.VERDE), true);
  w.addSpacer(3);
  const g = fila();
  if (anterior) {
    const mas = Math.round(t.gastos - anterior[Math.min(ahora.getDate(), anterior.length) - 1]);
    const mes = lib.mesCorto(lib.mesDe(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1))).slice(0, 3);
    texto(g, mas ? `${lib.formatoNumero(Math.abs(mas), 0)} € ${mas > 0 ? "más" : "menos"} que en ${mes}.` : `Igual que en ${mes}.`, 12, TENUE, false);
  }
  g.addSpacer();
  if (t.ahorroPct !== null) {
    texto(g, "Ahorro ", 12, TENUE, false);
    texto(g, `${Math.round(t.ahorroPct)} %`, 12, new Color(t.ahorroPct >= t.objetivo ? d.VERDE : d.ROJO), true);
    texto(g, `  objetivo ${lib.formatoNumero(t.objetivo, Number.isInteger(t.objetivo) ? 0 : 1)} %`, 12, TENUE, false);
  }

  const pasada = (b) => b.limite > 0 && Math.round(b.gastado) > Math.round(b.limite);
  const llena = (b) => (b.limite > 0 ? b.gastado / b.limite : 0);
  const orden = barras.slice().sort((a, b) => llena(b) - llena(a));
  const grupos = [["PASADAS DEL LÍMITE", orden.filter(pasada)], ["VAN BIEN", orden.filter((b) => !pasada(b))]].filter(([, x]) => x.length);
  const queda = alto - 24 - 82 - 24 - grupos.length * 24 - barras.length * 23 - avisos * 32;
  if (actual.length && queda >= 70) {
    const altura = Math.min(queda, 190);
    w.addSpacer(8);
    d.imagen(w, grafica(t, { actual, anterior }, tope, dias, ancho, altura), ancho, altura);
    const partes = [[d.ROJO, "este mes"]];
    if (anterior) partes.push([d.GRIS, "mes pasado"]);
    if (tope > 0) partes.push([d.AZUL, `tope para ahorrar: ${lib.formatoNumero(tope, 0)} €`]);
    d.leyenda(w, partes);
  }
  for (const [titulo, suyas] of grupos) {
    w.addSpacer();
    texto(w, titulo, 10, TENUE, false);
    suyas.forEach((b, i) => {
      if (i) w.addSpacer();
      else w.addSpacer(5);
      filaVertical(w, b, ancho);
    });
  }
}

async function leerEnviados() {
  try {
    return await io.leerEnviados();
  } catch (e) {
    return {};
  }
}

async function enLinea(ahora, delMes) {
  // También el mes pasado: sus gastos se pueden cambiar desde «Revisar pagos».
  const anterior = await io.leerPendientes(lib.prefijoMes(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1)));
  if (lib.hayQueEnviar(delMes.concat(anterior), await leerEnviados(), ahora)) await envio.enviar();
  return envio.actualizarResumen();
}

async function datosDe(modo, ahora, limite) {
  const { resumen, motivo } = await leerExcel(envio.actualizarResumenDe(modo), limite);
  const t = lib.totalesWidget(resumen || (await io.leerResumen(`resumen-${modo}`)), [], lib.mesDe(ahora));
  return Object.assign(t, { aviso: lib.avisoParada(motivo, t.generado, ahora), tabla: resumen && resumen.tabla });
}

// modo: null para la pestaña propia. tabla: Movimientos tal como se acaba de leer; sin ella, no se ha podido.
// despues: lista donde dejar lo que no hace falta para enseñar el mes; sin ella, se espera.
async function datos(ahora, modo = MODO, limite = d.TIEMPO_RED_MS, despues = null) {
  await envio.apuntarFijos(ahora).catch(() => {});
  if (modo) return datosDe(modo, ahora, limite);
  const delMes = await io.leerPendientes(lib.prefijoMes(ahora));
  const { resumen, motivo } = await leerExcel(enLinea(ahora, delMes), limite);
  // Lo ya enviado como definitivo no es pendiente aunque no esté en el Excel: si falta, es que se borró a propósito.
  const enviados = await leerEnviados();
  const pagos = delMes.filter((p) => !lib.esFinal(enviados[p.id]));
  const t = lib.totalesWidget(resumen || (await io.leerResumen()), pagos, lib.mesDe(ahora));
  const luego = async () => {
    if (!resumen) return;
    await ui.programarCierre(t, ahora).catch(() => {}); // sin permiso de avisos, el widget sale igual
    await leerExcel(envio.copiaSemanal(ahora), TIEMPO_COPIA_MS); // si falla o tarda, se reintenta otro rato
  };
  if (despues) despues.push(luego);
  else await luego();
  return Object.assign(t, { aviso: lib.avisoParada(motivo, t.generado, ahora), tabla: resumen && resumen.tabla });
}

// Lo mismo con lo último guardado, ya leído del iPhone.
function guardados(ahora, modo, { resumen, pagos, enviados }) {
  return lib.totalesWidget(resumen, modo ? [] : pagos.filter((p) => !lib.esFinal(enviados[p.id])), lib.mesDe(ahora));
}

async function construir() {
  const ahora = new Date();
  const [t, nueva] = await Promise.all([datos(ahora), hayVersionNueva(ahora)]);
  const w = new ListWidget();
  w.backgroundColor = FONDO;
  w.setPadding(14, 16, 14, 16);
  w.url = URL_ANADIR;
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);

  const cabecera = w.addStack();
  cabecera.centerAlignContent();
  const nombre = cabecera.addStack(); // en el mediano y los grandes, tocar el nombre del mes abre el panel; el resto, apuntar un gasto
  nombre.url = d.urlPanel("mes", MODO);
  texto(nombre, `${lib.nombreMes(t.mes)}${MODO ? SUFIJO[MODO] : ""} ›`, 13, TINTA, true);
  cabecera.addSpacer();
  botonActualizar(cabecera, t.sinResumen ? "sin datos" : `act. ${lib.horaDatos(t.generado, ahora)}`);
  w.addSpacer(8);

  const { grande, alta } = tamano();
  const eleccion = ((await io.leerResumen("barras")) || {}).barras;
  const barras = lib.barrasVisibles(eleccion, t, grande, MODO === "juntos" ? 2 : 1);
  if (alta) {
    vertical(w, t, ahora, barras, [t.aviso, t.pendientes, t.sinCategoria, nueva].filter(Boolean).length);
    return pie(w, t, nueva, true);
  }

  const kpis = w.addStack();
  kpi(kpis, "Ingresos", lib.formatoImporte(Math.round(t.ingresos), "EUR"));
  kpis.addSpacer();
  kpi(kpis, "Gastos", lib.formatoImporte(Math.round(t.gastos), "EUR"));
  kpis.addSpacer();
  kpi(kpis, "Ahorro", t.ahorroPct === null ? "–" : `${Math.round(t.ahorroPct)} %`);

  // Mediano: las dos primeras (ocio y ropa si no se ha elegido otra cosa). Grande: todas.
  w.addSpacer(grande ? 12 : 8);
  const ancho = Math.floor(Math.min(Device.screenSize().width, Device.screenSize().height) * 0.86) - 32;
  const columna = barras.some((b) => b.etiqueta.length > 6) ? 84 : 40; // la misma para que las barras empiecen a la vez
  barras.forEach((b, i) => {
    if (i && !grande) w.addSpacer(4);
    const fila = filaBarra(w, b, ancho, grande, columna);
    if (grande && i < barras.length - 1) fila.addSpacer(); // se reparten por todo el alto; dentro de la fila, el hueco también se toca
  });
  return pie(w, t, nueva, grande);
}

// Avisos de abajo.
function pie(w, t, nueva, grande) {
  if (t.aviso) {
    w.addSpacer(6);
    pastilla(w, t.aviso.texto, t.aviso.script && `scriptable:///run?scriptName=${t.aviso.script}`);
    if (!grande) return w; // en el mediano no cabe nada más
  }
  if (t.pendientes) {
    w.addSpacer(6);
    texto(w, `${t.pendientes} ${t.pendientes === 1 ? "pago" : "pagos"} aún no en Excel`, 10, TENUE, false);
  }
  if (t.sinCategoria) {
    w.addSpacer(6);
    pastilla(w, `${t.sinCategoria} sin categoría · Revisar ›`, URL_REVISAR);
    if (!grande) return w;
  }
  if (nueva) {
    w.addSpacer(6);
    pastilla(w, "Hay versión nueva · Toca", "scriptable:///run?scriptName=Gastos-Actualizar");
  }
  return w;
}

module.exports = { construir, datos, guardados };

// vista-mes.js — el widget del mes: ingresos, gastos y % de ahorro del mes, y barras de ocio y ropa.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");
const ui = importModule("gastos-ui");
const { TINTA, TENUE, FONDO, texto, pastilla, botonActualizar, leerExcel, hayVersionNueva } = importModule("gastos-dibujo");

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

async function datosDe(modo, ahora) {
  const { resumen, motivo } = await leerExcel(envio.actualizarResumenDe(modo));
  const t = lib.totalesWidget(resumen || (await io.leerResumen(`resumen-${modo}`)), [], lib.mesDe(ahora));
  return Object.assign(t, { aviso: lib.avisoParada(motivo, t.generado, ahora) });
}

async function datos(ahora) {
  await envio.apuntarFijos(ahora).catch(() => {});
  if (MODO) return datosDe(MODO, ahora);
  const delMes = await io.leerPendientes(lib.prefijoMes(ahora));
  const { resumen, motivo } = await leerExcel(enLinea(ahora, delMes));
  // Lo ya enviado como definitivo no es pendiente aunque no esté en el Excel: si falta, es que se borró a propósito.
  const enviados = await leerEnviados();
  const pagos = delMes.filter((p) => !lib.esFinal(enviados[p.id]));
  const t = lib.totalesWidget(resumen || (await io.leerResumen()), pagos, lib.mesDe(ahora));
  if (resumen) {
    await ui.programarCierre(t, ahora).catch(() => {}); // sin permiso de avisos, el widget sale igual
    await leerExcel(envio.copiaSemanal(ahora), TIEMPO_COPIA_MS); // si falla o tarda, se reintenta otro rato
  }
  return Object.assign(t, { aviso: lib.avisoParada(motivo, t.generado, ahora) });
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
  texto(cabecera, lib.nombreMes(t.mes) + (MODO ? SUFIJO[MODO] : ""), 13, TINTA, true);
  cabecera.addSpacer();
  botonActualizar(cabecera, t.sinResumen ? "sin datos" : `act. ${lib.horaDatos(t.generado, ahora)}`);
  w.addSpacer(8);

  const kpis = w.addStack();
  kpi(kpis, "Ingresos", lib.formatoImporte(Math.round(t.ingresos), "EUR"));
  kpis.addSpacer();
  kpi(kpis, "Gastos", lib.formatoImporte(Math.round(t.gastos), "EUR"));
  kpis.addSpacer();
  kpi(kpis, "Ahorro", t.ahorroPct === null ? "–" : `${Math.round(t.ahorroPct)} %`);

  // Mediano: las dos primeras (ocio y ropa si no se ha elegido otra cosa). Grande: todas.
  const grande = config.widgetFamily === "large" || !config.runsInWidget;
  w.addSpacer(grande ? 12 : 8);
  const eleccion = ((await io.leerResumen("barras")) || {}).barras;
  const barras = lib.barrasVisibles(eleccion, t, grande, MODO === "juntos" ? 2 : 1);
  const ancho = Math.floor(Math.min(Device.screenSize().width, Device.screenSize().height) * 0.86) - 32;
  const columna = barras.some((b) => b.etiqueta.length > 6) ? 84 : 40; // la misma para que las barras empiecen a la vez
  barras.forEach((b, i) => {
    if (i && !grande) w.addSpacer(4);
    const fila = filaBarra(w, b, ancho, grande, columna);
    if (grande && i < barras.length - 1) fila.addSpacer(); // se reparten por todo el alto; dentro de la fila, el hueco también se toca
  });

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

module.exports = { construir };

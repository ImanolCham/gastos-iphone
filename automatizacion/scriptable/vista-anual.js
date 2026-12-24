// vista-anual.js — dibujo del widget Gastos-Anual.
const lib = importModule("gastos-lib");
const d = importModule("gastos-dibujo");

const ANCHO_TOTALES = 62;
const CLARO = 0.45;

function columnas(m, maximo, ancho, alto) {
  const dc = d.lienzo(ancho, alto);
  const una = Math.floor((ancho - 4) / 2);
  const y = (v) => alto - (v / maximo) * alto;
  [[m.ingresos, d.VERDE], [m.gastos, d.ROJO]].forEach(([v, color], i) => {
    const h = maximo > 0 ? (Math.max(0, v) / maximo) * alto : 0;
    if (h < 0.5) return;
    const x = 1 + i * (una + 2);
    const r = Math.min(2, h / 2);
    const p = new Path();
    p.addRoundedRect(new Rect(x, alto - h, una, h), r, r);
    if (h > r * 2) p.addRect(new Rect(x, alto - r, una, r)); // base recta
    dc.addPath(p);
    dc.setFillColor(new Color(color, m.previsto ? CLARO : 1));
    dc.fillPath();
  });
  if (m.tope > 0) d.trazo(dc, [[0, y(m.tope)], [ancho - 1, y(m.tope)]], new Color(d.AZUL, m.previsto ? CLARO : 1), 2);
  return dc;
}

function centrado(pila, contenido, tamano, color, negrita, ancho, alto) {
  const s = pila.addStack();
  s.size = new Size(ancho, alto);
  s.centerAlignContent();
  // Sin huecos a los lados: iOS ya lo centra, y cada hueco mide al menos 8 puntos y no deja sitio al texto.
  d.texto(s, contenido, tamano, color, negrita).minimumScaleFactor = 0.6;
}

function clave(pila, color, nombre, antes = 8) {
  const dc = d.lienzo(7, 7);
  const p = new Path();
  p.addRoundedRect(new Rect(0, 0, 7, 7), 2, 2);
  dc.addPath(p);
  dc.setFillColor(new Color(color));
  dc.fillPath();
  if (antes) pila.addSpacer(antes);
  d.imagen(pila, dc, 7, 7);
  pila.addSpacer(3);
  d.texto(pila, nombre, 10, d.TENUE, false);
}

function total(pila, nombre, valor) {
  d.texto(pila, nombre, 8, d.TENUE, false);
  d.texto(pila, valor, 11, d.TINTA, true);
}

// ---- Grande vertical: totales, el ahorro frente al objetivo y las columnas con el % ahorrado encima.
function barraObjetivo(t, ancho) {
  const [alto, grueso] = [15, 9];
  const dc = d.lienzo(ancho, alto);
  const tramo = (largo, color) => {
    if (largo < grueso) return;
    const p = new Path();
    p.addRoundedRect(new Rect(0, 3, largo, grueso), grueso / 2, grueso / 2);
    dc.addPath(p);
    dc.setFillColor(color);
    dc.fillPath();
  };
  const maximo = Math.max(t.ahorro, t.meta);
  tramo(ancho, new Color(d.GRIS, 0.25));
  tramo((Math.max(0, t.ahorro) / maximo) * ancho, new Color(t.ahorro >= t.meta ? d.VERDE : d.ROJO));
  const x = Math.min(ancho - 1.5, (t.meta / maximo) * ancho);
  d.trazo(dc, [[x, 0], [x, alto]], new Color(d.AZUL), 2.5);
  return { dc, alto };
}

function linea(w, izquierda, derecha) {
  const f = w.addStack();
  f.centerAlignContent();
  d.texto(f, ...izquierda);
  f.addSpacer();
  d.texto(f, ...derecha);
}

function vertical(g, t) {
  const largo = g.ancho + 10; // el vertical es algo más ancho que los demás
  const euros = (n) => `${lib.formatoNumero(n, 0)} €`;
  const cifras = g.w.addStack();
  [["Ingresos", euros(t.ingresos)], ["Gastos", euros(t.gastos)], ["Ahorro", lib.formatoSigno(t.ahorro)]].forEach(([nombre, valor], i) => {
    if (i) cifras.addSpacer();
    const s = cifras.addStack();
    s.layoutVertically();
    d.texto(s, nombre, 10, d.TENUE, false);
    d.texto(s, valor, 16, d.TINTA, true);
  });
  if (t.meta > 0) {
    g.w.addSpacer(12);
    const falta = Math.round(t.meta - t.ahorro);
    const pct = lib.formatoNumero(t.objetivo, Number.isInteger(t.objetivo) ? 0 : 1);
    linea(g.w, [t.anio ? "Ahorro del año" : "Ahorro de los 12 meses", 12, d.TINTA, false], [`${Math.round((t.ahorro / t.ingresos) * 100)} % de lo ingresado`, 12, d.TINTA, true]);
    g.w.addSpacer(4);
    const { dc, alto } = barraObjetivo(t, largo);
    d.imagen(g.w, dc, largo, alto);
    g.w.addSpacer(3);
    linea(g.w, [`Objetivo ${pct} %: ${euros(t.meta)}`, 11, new Color(d.AZUL), false],
      [falta > 0 ? `faltan ${euros(falta)}` : `${euros(-falta)} más`, 11, new Color(falta > 0 ? d.ROJO : d.VERDE), true]);
  }
  g.w.addSpacer(12);
  const leyenda = g.w.addStack();
  leyenda.centerAlignContent();
  clave(leyenda, d.VERDE, "Ingresos", 0);
  clave(leyenda, d.ROJO, "Gastos");
  clave(leyenda, d.AZUL, "Tope de gasto");
  leyenda.addSpacer();
  d.texto(leyenda, "% ahorrado", 10, d.TENUE, false);
  g.w.addSpacer(6);

  const cuerpo = g.w.addStack();
  cuerpo.bottomAlignContent();
  const ancho = Math.floor((largo - 11) / 12);
  const hueco = (largo - ancho * 12) / 11; // con medida: uno flexible ocupa al menos 8 puntos y la gráfica se saldría
  const alto = g.alto - (t.meta > 0 ? 180 : 116) - (g.aviso ? 32 : 0);
  for (const m of t.meses) {
    if (m !== t.meses[0]) cuerpo.addSpacer(hueco);
    const col = cuerpo.addStack();
    col.layoutVertically();
    const mayor = Math.max(m.ingresos, m.gastos);
    const suya = Math.max(1, Math.round((mayor / t.maximo) * alto));
    centrado(col, m.ingresos > 0 ? `${Math.round((m.ahorro / m.ingresos) * 100)}%`.replace("-", "−") : " ", 9, m.previsto ? d.TENUE : d.TINTA, !m.previsto, ancho, 12);
    d.imagen(col, columnas(m, mayor, ancho, suya), ancho, suya);
    centrado(col, m.letra, 10, d.TENUE, false, ancho, 12);
  }
}

async function construir() {
  const g = await d.prepararGrafica("Gastos-Anual");
  const t = lib.datosAnuales(g.puntos, g.anio, lib.mesDe(g.ahora), g.objetivo);

  const cabecera = g.w.addStack();
  cabecera.centerAlignContent();
  d.texto(cabecera, `${t.anio || (g.alta ? "ÚLTIMOS 12 MESES" : "12 meses")}${g.quien}`, 13, d.TINTA, true);
  if (!g.alta) {
    clave(cabecera, d.VERDE, "Ingresos");
    clave(cabecera, d.ROJO, "Gastos");
    if (g.grande) clave(cabecera, d.AZUL, "Tope");
  }
  cabecera.addSpacer();
  d.botonActualizar(cabecera, g.hora);
  g.w.addSpacer(g.alta ? 10 : 6);

  if (!t.maximo) {
    if (!g.aviso) d.texto(g.w, `No hay ingresos ni gastos ${t.anio ? `de ${t.anio}` : "de los últimos 12 meses"} en el Excel.`, 12, d.TENUE, false);
  } else if (g.alta) {
    vertical(g, t);
  } else {
    const cuerpo = g.w.addStack();
    const ancho = Math.floor((g.ancho - ANCHO_TOTALES - 6) / 12);
    const alto = g.alto - 26 - 22 - (g.aviso ? 28 : 0); // cabecera; cifras y letra del mes; aviso
    for (const m of t.meses) {
      const col = cuerpo.addStack();
      col.layoutVertically();
      centrado(col, m.hay ? lib.formatoMiles(m.ahorro) : " ", 8, m.previsto ? d.TENUE : d.TINTA, !m.previsto, ancho, 11);
      d.imagen(col, columnas(m, t.maximo, ancho, alto), ancho, alto);
      centrado(col, m.letra, 9, d.TENUE, false, ancho, 11);
    }
    cuerpo.addSpacer(6);
    const totales = cuerpo.addStack();
    totales.layoutVertically();
    totales.size = new Size(ANCHO_TOTALES, 0);
    d.texto(totales, "miles de €", 8, d.TENUE, false); // a la altura de las cifras de ahorro, que van en miles
    totales.addSpacer(g.grande ? 16 : 3);
    total(totales, "Ingresos", `${lib.formatoNumero(t.ingresos, 0)} €`);
    totales.addSpacer(2);
    total(totales, "Gastos", `${lib.formatoNumero(t.gastos, 0)} €`);
    totales.addSpacer(2);
    total(totales, "Ahorro", lib.formatoSigno(t.ahorro));
    totales.addSpacer(2);
    if (t.meta > 0 && g.alto >= 115) total(totales, `Objetivo ${lib.formatoNumero(t.objetivo, 0)} %`, `${lib.formatoNumero(t.meta, 0)} €`);
  }
  if (g.aviso) {
    g.w.addSpacer(6);
    d.pastilla(g.w, g.aviso.texto, g.aviso.script && `scriptable:///run?scriptName=${g.aviso.script}`);
  }
  return g.w;
}

module.exports = { construir };

// vista-anual.js — dibujo del widget Gastos-Anual.
const lib = importModule("gastos-lib");
const d = importModule("gastos-dibujo");

const ANCHO_TOTALES = 62;
const CLARO = 0.45;

function columnas(m, maximo, ancho, alto) {
  const dc = d.lienzo(ancho, alto);
  const una = Math.floor((ancho - 4) / 2);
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
  return dc;
}

function centrado(pila, contenido, tamano, color, negrita, ancho, alto) {
  const s = pila.addStack();
  s.size = new Size(ancho, alto);
  s.centerAlignContent();
  s.addSpacer();
  d.texto(s, contenido, tamano, color, negrita).minimumScaleFactor = 0.6;
  s.addSpacer();
}

function clave(pila, color, nombre) {
  const dc = d.lienzo(7, 7);
  const p = new Path();
  p.addRoundedRect(new Rect(0, 0, 7, 7), 2, 2);
  dc.addPath(p);
  dc.setFillColor(new Color(color));
  dc.fillPath();
  pila.addSpacer(8);
  d.imagen(pila, dc, 7, 7);
  pila.addSpacer(3);
  d.texto(pila, nombre, 10, d.TENUE, false);
}

function total(pila, nombre, valor) {
  d.texto(pila, nombre, 8, d.TENUE, false);
  d.texto(pila, valor, 11, d.TINTA, true);
}

async function construir() {
  const g = await d.prepararGrafica("Gastos-Anual");
  const t = lib.datosAnuales(g.puntos, g.anio || g.ahora.getFullYear(), lib.mesDe(g.ahora));

  const cabecera = g.w.addStack();
  cabecera.centerAlignContent();
  d.texto(cabecera, `${t.anio}${g.quien}`, 13, d.TINTA, true);
  clave(cabecera, d.VERDE, "Ingresos");
  clave(cabecera, d.ROJO, "Gastos");
  cabecera.addSpacer();
  d.botonActualizar(cabecera, g.hora);
  g.w.addSpacer(6);

  if (!t.maximo) {
    if (!g.aviso) d.texto(g.w, `No hay ingresos ni gastos de ${t.anio} en el Excel.`, 12, d.TENUE, false);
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
  }
  if (g.aviso) {
    g.w.addSpacer(6);
    d.pastilla(g.w, g.aviso.texto, g.aviso.script && `scriptable:///run?scriptName=${g.aviso.script}`);
  }
  return g.w;
}

module.exports = { construir };

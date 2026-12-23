// vista-dinero.js — dibujo del widget Gastos-Dinero.
const lib = importModule("gastos-lib");
const d = importModule("gastos-dibujo");

const EJE_Y = 26;
const EJE_X = 14;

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

function etiqueta(dc, texto, x, y, ancho, alinear) {
  dc.setFont(Font.systemFont(9));
  dc.setTextColor(new Color(d.GRIS));
  if (alinear === "derecha") dc.setTextAlignedRight();
  else dc.setTextAlignedCenter();
  dc.drawTextInRect(texto, new Rect(x, y, ancho, 12));
}

function grafica(t, ancho, alto) {
  const dc = d.lienzo(ancho, alto);
  const totales = t.puntos.map((p) => p.total);
  const marcas = lib.marcasEje(Math.min(0, ...totales), Math.max(...totales), alto > 120 ? 5 : 3);
  const [min, max] = [marcas[0], marcas[marcas.length - 1]];
  const x = (i) => EJE_Y + 4 + (i / Math.max(1, t.puntos.length - 1)) * (ancho - EJE_Y - 10);
  const y = (v) => 6 + (1 - (v - min) / (max - min)) * (alto - EJE_X - 8);
  for (const m of marcas) {
    trazo(dc, [[EJE_Y, y(m)], [ancho, y(m)]], new Color(d.GRIS, m === 0 ? 0.6 : 0.22), 0.5);
    etiqueta(dc, lib.formatoCorto(m), 0, y(m) - 6, EJE_Y - 4, "derecha");
  }
  // Con muchos años, una marca por trimestre y el año en enero; con pocos, todos los meses con su letra.
  const pocos = t.puntos.length <= 26;
  let libre = 0;
  t.puntos.forEach((p, i) => {
    const mes = Number(p.mes.slice(5));
    const largo = mes === 1 ? 5 : 2.5;
    if (pocos || mes % 3 === 1) trazo(dc, [[x(i), y(min)], [x(i), y(min) + largo]], new Color(d.GRIS, 0.8), 0.7);
    const rotulo = mes === 1 ? (pocos ? `’${p.mes.slice(2, 4)}` : p.mes.slice(0, 4)) : pocos ? lib.nombreMes(p.mes)[0] : null;
    const medio = mes === 1 && !pocos ? 13 : 6;
    if (!rotulo || x(i) - medio < libre) return;
    const izquierda = Math.min(x(i) - medio, ancho - medio * 2);
    etiqueta(dc, rotulo, izquierda, alto - 11, medio * 2, "centro");
    libre = izquierda + medio * 2;
  });
  const linea = t.puntos.map((p, i) => [x(i), y(p.total)]);
  const azul = new Color(d.AZUL);
  trazo(dc, linea.slice(0, t.hoy + 1), azul, 2);
  discontinua(dc, linea.slice(Math.max(0, t.hoy)), azul, 2);
  if (t.hoy >= 0) {
    const [cx, cy] = linea[t.hoy];
    dc.setFillColor(azul);
    dc.fillEllipse(new Rect(cx - 4, cy - 4, 8, 8));
  }
  return dc;
}

async function construir() {
  const g = await d.prepararGrafica("Gastos-Dinero");
  const t = lib.datosDinero(g.puntos, lib.mesDe(g.ahora), g.desde);

  const cabecera = g.w.addStack();
  cabecera.centerAlignContent();
  d.texto(cabecera, `DINERO TOTAL${g.quien}`, 13, d.TINTA, true);
  cabecera.addSpacer();
  d.botonActualizar(cabecera, g.hora);

  if (t.puntos.length < 2) {
    g.w.addSpacer(6);
    if (!g.aviso) d.texto(g.w, "Todavía no hay totales en el Excel.", 12, d.TENUE, false);
  } else {
    const cifras = g.w.addStack();
    cifras.centerAlignContent();
    const ahora = t.puntos[t.hoy];
    const ultimo = t.puntos[t.puntos.length - 1];
    if (ahora) {
      d.texto(cifras, `${lib.formatoNumero(ahora.total, 0)} €`, 15, d.TINTA, true);
      d.texto(cifras, `  el 1 ${lib.mesCorto(ahora.mes).slice(0, 3)}`, 10, d.TENUE, false);
    }
    cifras.addSpacer();
    if (t.hoy < t.puntos.length - 1) {
      d.texto(cifras, `previsto ${lib.mesCorto(ultimo.mes)}  `, 10, d.TENUE, false);
      d.texto(cifras, `${lib.formatoNumero(ultimo.total, 0)} €`, 12, d.TINTA, true);
    }
    g.w.addSpacer(4);
    const alto = g.alto - 42 - (g.aviso ? 28 : 0);
    d.imagen(g.w, grafica(t, g.ancho, alto), g.ancho, alto);
  }
  if (g.aviso) {
    g.w.addSpacer(6);
    d.pastilla(g.w, g.aviso.texto, g.aviso.script && `scriptable:///run?scriptName=${g.aviso.script}`);
  }
  return g.w;
}

module.exports = { construir };

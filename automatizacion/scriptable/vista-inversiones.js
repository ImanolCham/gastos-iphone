// vista-inversiones.js — dibujo del widget Gastos-Inversiones.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const d = importModule("gastos-dibujo");
const cartera = importModule("gastos-cartera");

const DIAS_VIEJO = 6; // un fondo tarda hasta cinco días en publicar su precio
const signo = (n) => `${n < 0 ? "−" : "+"}${lib.formatoNumero(Math.abs(n), 1)} %`;
const color = (n) => (Math.round(n) === 0 ? d.TENUE : new Color(n < 0 ? d.ROJO : d.VERDE));

function resultado(w, titulo, cifra, pct, letra) {
  const f = w.addStack();
  f.centerAlignContent();
  d.texto(f, titulo, letra, d.TENUE, false);
  f.addSpacer();
  d.texto(f, lib.formatoSigno(cifra), letra + 1, color(cifra), true);
  if (pct !== null) d.texto(f, `  ${signo(pct * 100)}`, letra, color(cifra), false);
}

function linea(w, x, hoy, letra, detalle) {
  const f = w.addStack();
  f.centerAlignContent();
  d.texto(f, x.nombre, letra, d.TINTA, false);
  f.addSpacer(6);
  // Lo puesto a mano, y un precio que no se ha podido poner al día, llevan su fecha.
  const viejo = !x.isin || inv.diasEntre(x.dia, hoy) > DIAS_VIEJO;
  if (viejo) d.texto(f, `al ${inv.diaCorto(x.dia)}`, letra - 2, d.TENUE, false);
  f.addSpacer();
  d.texto(f, `${lib.formatoNumero(x.valor, 0)} €`, letra, d.TINTA, true);
  const pct = x.isin && x.antes > 0 ? signo((x.esteMes / x.antes) * 100) : "";
  if (!detalle) {
    if (pct) d.texto(f, `  ${pct}`, letra - 1, color(x.esteMes), false);
    return;
  }
  const g = w.addStack();
  g.centerAlignContent();
  if (x.esteMes !== null) {
    d.texto(g, "Último mes ", letra - 3, d.TENUE, false);
    d.texto(g, `${lib.formatoSigno(x.esteMes)}${pct && `  ${pct}`}`, letra - 3, color(x.esteMes), false);
  }
  g.addSpacer();
  d.texto(g, "En total ", letra - 3, d.TENUE, false);
  d.texto(g, lib.formatoSigno(x.ganado), letra - 3, color(x.ganado), false);
}

function grafica(evolucion, ancho, alto) {
  const dc = d.lienzo(ancho, alto);
  const cifras = evolucion.flatMap((e) => [e.valor, e.puesto]);
  const menor = Math.min(...cifras);
  const marcas = lib.marcasEje(menor, Math.max(...cifras, menor + 3), 3); // al menos de euro en euro
  const etiquetas = lib.etiquetasEje(marcas);
  const [izquierda, abajo] = [Math.max(30, ...etiquetas.map((t) => t.length * 5 + 6)), 14];
  const [min, max] = [marcas[0], marcas[marcas.length - 1]];
  const x = (i) => izquierda + 4 + (i / (evolucion.length - 1)) * (ancho - izquierda - 10);
  const y = (v) => 6 + (1 - (v - min) / (max - min || 1)) * (alto - abajo - 8);
  marcas.forEach((m, i) => {
    d.trazo(dc, [[izquierda, y(m)], [ancho, y(m)]], new Color(d.GRIS, 0.22), 0.5);
    d.etiqueta(dc, etiquetas[i], 0, y(m) - 6, izquierda - 4, "derecha");
  });
  d.trazo(dc, evolucion.map((e, i) => [x(i), y(e.puesto)]), new Color(d.GRIS), 1.5);
  d.trazo(dc, evolucion.map((e, i) => [x(i), y(e.valor)]), new Color(d.AZUL), 2);
  d.etiqueta(dc, inv.diaCorto(evolucion[0].dia), izquierda, alto - 11, 44, "centro");
  d.etiqueta(dc, inv.diaCorto(evolucion[evolucion.length - 1].dia), ancho - 46, alto - 11, 44, "derecha");
  return dc;
}

async function construir() {
  const { w, grande, alta, ancho, alto } = d.marco(d.urlPanel("inversiones"));
  const ahora = new Date();
  const hoy = inv.diaDe(ahora);
  let faltan = false;
  const lectura = cartera.actualizar().catch((e) => {
    faltan = e.codigo === "sinTabla";
    throw e;
  });
  const { resumen, motivo } = await d.leerExcel(lectura, config.runsInWidget ? d.TIEMPO_RED_MS : d.TIEMPO_EN_APP_MS);
  const t = resumen || (faltan ? null : await io.leerResumen("cartera"));
  const aviso = faltan ? { texto: "Aún no hay inversiones · Toca para empezar", script: "Gastos-Invertir" } : lib.avisoParada(motivo, t && t.generado, ahora);

  const cabecera = w.addStack();
  cabecera.centerAlignContent();
  d.texto(cabecera, "INVERSIONES", 13, d.TINTA, true);
  cabecera.addSpacer();
  d.botonActualizar(cabecera, t ? `act. ${lib.horaDatos(t.generado, ahora)}` : "sin datos");

  if (t && t.inversiones.length) {
    const vivas = t.inversiones.filter((x) => x.valor > 0.005).sort((a, b) => b.valor - a.valor);
    const letra = alta ? 13 : 11;
    const detalle = alta && vivas.length <= 7; // con más, una línea cada una
    const caben = alta ? 12 : (grande ? 8 : 3) - (aviso && !grande ? 2 : 0);
    const hayGrafica = grande && t.evolucion.length > 1;
    d.texto(w, `${lib.formatoNumero(t.valor, 0)} €`, alta ? 28 : 20, d.TINTA, true);
    resultado(w, "Desde el principio", t.ganado, t.pct, letra);
    resultado(w, "Último mes", t.esteMes, t.mesPct, letra);
    w.addSpacer(alta ? 10 : 5);
    const visibles = vivas.length > caben ? vivas.slice(0, caben - 1) : vivas;
    visibles.forEach((x, i) => {
      if (i && alta && hayGrafica) w.addSpacer(5);
      else if (i && alta) w.addSpacer(); // sin gráfica, se reparten por todo el alto
      linea(w, x, hoy, letra, detalle);
    });
    if (vivas.length > visibles.length) {
      const resto = vivas.slice(visibles.length);
      if (alta) w.addSpacer(5);
      const f = w.addStack();
      d.texto(f, `y ${resto.length} más`, letra, d.TENUE, false);
      f.addSpacer();
      d.texto(f, `${lib.formatoNumero(resto.reduce((s, x) => s + x.valor, 0), 0)} €`, letra, d.TENUE, false);
    }
    if (hayGrafica) {
      w.addSpacer(alta ? 12 : 8);
      const lineas = Math.min(vivas.length, caben) * (detalle ? 34 : alta ? 22 : 15);
      const queda = alto - (alta ? 106 : 118) - lineas - (aviso ? 28 : 0);
      d.imagen(w, grafica(t.evolucion, ancho, queda), ancho, queda);
      w.addSpacer(4);
      d.leyenda(w, [[d.AZUL, "lo que valen"], [d.GRIS, "lo que has puesto"]]);
    } else if (grande) {
      w.addSpacer(10);
      d.texto(w, "La gráfica saldrá mañana, con dos días apuntados.", 11, d.TENUE, false);
    }
  } else if (!aviso) {
    w.addSpacer(6);
    d.texto(w, "Toca para apuntar tu primera inversión.", 12, d.TENUE, false);
  }
  if (aviso) {
    w.addSpacer(6);
    d.pastilla(w, aviso.texto, (faltan ? lib.enlacePanel({ ajuste: "empezar" }) : aviso.script && lib.enlaceAviso(aviso.script)));
  }
  w.addSpacer();
  return w;
}

module.exports = { construir };

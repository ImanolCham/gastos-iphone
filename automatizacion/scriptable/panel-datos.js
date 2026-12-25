// panel-datos.js — lo que enseña el panel, calculado con las mismas funciones que los widgets. Sin iPhone ni red.
const lib = typeof importModule === "function" ? importModule("gastos-lib") : require("./gastos-lib.js");
const tipoDe = (c) => (c === lib.INGRESO_EXTRA ? "ingreso" : !c || c === lib.SIN_CATEGORIA ? "sin" : lib.CATEGORIAS_APARTE.includes(c) ? "aparte" : "gasto");

// Los que se pueden corregir, clasificar o eliminar desde aquí: Map de id a pago, tal como está ahora mismo.
function losRevisables({ tabla, pagos = [], enviados = {}, ahora, yo, principal }) {
  const { pendientes, apuntados } = lib.listaRevision(pagos, tabla, enviados, ahora, yo, principal);
  return new Map(pendientes.concat(apuntados).map((p) => [p.id, p]));
}

// Los gastos con día de los últimos 12 meses, del más reciente al más antiguo. tabla: Movimientos recién leído; null, sin Excel a mano:
// valen los guardados la última vez. espera: "nuevo", aún no está en el Excel; "cambio", se ha corregido y allí sigue como antes.
// incluidos: los que ya contaban en el Excel la última vez que se leyó el mes.
function movimientos({ tabla, guardados = [], pagos = [], enviados = {}, incluidos = [], ahora, modo, propio, yo, principal }) {
  const revisables = losRevisables({ tabla, pagos, enviados, ahora, yo, principal });
  const limite = lib.mesesCerrados(ahora, 11)[0];
  const lista = tabla ? [] : guardados.filter((m) => m.mes >= limite).map((m) => Object.assign({}, m, { espera: false }));
  const enExcel = new Set((tabla || guardados).map((f) => String(f.id)));
  for (const f of tabla || []) {
    if (!f.id || typeof f.fecha !== "number" || f.categoria === lib.RECHAZADO) continue;
    const mes = lib.mesDeSerial(f.fecha);
    const parte = lib.parteDe(f, modo, principal);
    const tipo = tipoDe(f.categoria);
    const suya = modo === "juntos" || (f.quien || principal) === principal === (modo === "persona1"); // la pagó quien se mira
    if (mes < limite || mes > lib.mesDe(ahora) || (tipo === "sin" ? !suya : Math.abs(parte) < 0.005)) continue;
    lista.push({ id: String(f.id), mes, dia: new Date(Math.round((f.fecha - 25569) * 86400000)).getUTCDate(), comercio: String(f.comercio), categoria: f.categoria,
      parte, total: Number(f.importe) || 0, moneda: "EUR", tipo, editable: revisables.has(String(f.id)), espera: false });
  }
  const porEnviar = new Set(pagos.filter((p) => lib.hayQueEnviar([p], enviados, ahora)).map((p) => p.id));
  for (const m of lista) if (porEnviar.has(m.id)) m.espera = "cambio";
  if (propio) {
    for (const p of revisables.values()) {
      const d = new Date(p.fecha);
      if (enExcel.has(p.id) || lib.mesDe(d) > lib.mesDe(ahora) || p.categoria === lib.RECHAZADO) continue;
      const enviado = lib.esFinal(enviados[p.id]) && !porEnviar.has(p.id);
      if (enviado && !incluidos.includes(p.id)) continue; // si no está allí es que se borró, o no se sabe
      const enEuros = !p.moneda || p.moneda === "EUR";
      const tipo = lib.faltaCategoria(p) ? "sin" : tipoDe(p.categoria);
      const { miParte } = lib.calcularPartes(p);
      if (tipo !== "sin" && p.importe !== null && Math.abs(miParte) < 0.005) continue; // todo de la otra persona
      lista.push({ id: p.id, mes: lib.mesDe(d), dia: d.getDate(), comercio: p.comercio, categoria: p.categoria, parte: enEuros ? miParte : 0,
        total: p.importe, moneda: p.moneda || "EUR", tipo, editable: true,
        espera: enviado ? false : lib.esFinal(enviados[p.id]) ? "cambio" : "nuevo" }); // ya enviado y corregido después: el Excel lo cuenta como estaba
    }
  }
  return lista.sort((a, b) => (a.mes === b.mes ? b.dia - a.dia : a.mes < b.mes ? 1 : -1));
}

const suma = (xs) => xs.reduce((a, b) => a + b, 0);

function mesDelPanel(mes, r, { eleccion, movs, ahora, personas, objetivo }) {
  const [a, m] = mes.split("-").map(Number);
  const dias = new Date(a, m, 0).getDate();
  const suyos = movs.filter((x) => x.mes === mes);
  const gastos = suyos.filter((x) => x.tipo === "gasto");
  const porDia = Array(dias).fill(0);
  for (const x of gastos) porDia[x.dia - 1] += x.parte;
  const barras = [];
  const cubiertas = new Set();
  for (const e of (eleccion && eleccion.length ? eleccion : lib.BARRAS).slice(0, lib.MAXIMO_BARRAS)) {
    const b = lib.barrasVisibles([e], r, true, personas)[0];
    if (!b) continue;
    const usadas = lib.filasDeBarra(e, r.filas);
    const filas = usadas.filter((f) => r.filas[f]);
    usadas.forEach((f) => cubiertas.add(f));
    const resto = b.gastado - suma(suyos.filter((x) => (x.tipo === "gasto" || x.tipo === "aparte") && b.categorias.includes(x.categoria)).map((x) => x.parte));
    const lineas = !b.categorias.length ? (e.fila ? [] : filas.map((f) => ({ etiqueta: lib.etiquetaFila(f), importe: r.filas[f] })))
      : Math.abs(resto) > 0.01 ? [{ etiqueta: "Escrito en el Excel, sin día", importe: resto }] : [];
    barras.push(Object.assign(b, { lineas }));
  }
  const filas = Object.entries(r.filas || {}).filter(([, v]) => v);
  const deBarras = new Set(barras.flatMap((b) => b.categorias));
  const demas = filas.filter(([f]) => !cubiertas.has(f) && !lib.esFilaAparte(f)).map(([f, v]) => ({ etiqueta: lib.etiquetaFila(f), importe: v }));
  const enEspera = Object.entries(r.porEnviar || {});
  const fuera = suma(enEspera.filter(([c]) => !deBarras.has(c)).map(([, v]) => v));
  if (Math.abs(fuera) > 0.01) demas.push({ etiqueta: "Aún no en el Excel", importe: fuera });
  // Una fila aparte (viajes) solo sale si ese mes el Excel la ha contado en el total.
  const falta = (r.gastos || 0) - suma(filas.filter(([f]) => !lib.esFilaAparte(f)).map(([, v]) => v)) - suma(enEspera.map(([, v]) => v));
  const [aparte] = filas.find(([f, v]) => lib.esFilaAparte(f) && Math.abs(v - falta) < 0.01) || [];
  if (Math.abs(falta) > 0.01) demas.push({ etiqueta: aparte ? lib.etiquetaFila(aparte) : "Otros", importe: falta });
  const conDia = suma(porDia);
  return { mes, sinDatos: !!r.sinResumen && !r.pendientes, ingresos: r.ingresos || 0, gastos: r.gastos || 0, objetivo, ahorroPct: r.ingresos > 0 ? ((r.ingresos - r.gastos) / r.ingresos) * 100 : null,
    tope: (r.ingresos || 0) * (1 - objetivo / 100), hoy: mes === lib.mesDe(ahora) ? ahora.getDate() : null, hueco: (new Date(a, m - 1, 1).getDay() + 6) % 7,
    dias: suyos.length ? porDia : null, sinDia: (r.gastos || 0) - conDia, entero: movs.some((x) => x.mes < mes || (x.mes === mes && x.dia < 5)), barras, demas, movimientos: suyos };
}

function mesesDelPanel({ t, eleccion, puntos, movs, ahora, personas, objetivo }) {
  const actual = lib.mesDe(ahora);
  const limites = Object.fromEntries(lib.BARRAS.map((b) => [b.clave, t[b.clave].limite]));
  return [...lib.mesesCerrados(ahora, 11), actual].map((mes) => {
    if (mes === actual) return mesDelPanel(mes, t, { eleccion, movs, ahora, personas, objetivo });
    const p = puntos.find((x) => x.mes === mes && (x.ingresos !== null || x.gastos !== null) && x.filas);
    if (!p) return null;
    const g = lib.gastadoPorBarra(p.filas);
    // Lo de ese mes que aún no está en el Excel, sumado como hace totalesWidget con el mes en curso.
    const porEnviar = {};
    const nuevos = movs.filter((x) => x.mes === mes && x.espera === "nuevo");
    const deTipo = (tipo) => suma(nuevos.filter((x) => x.tipo === tipo).map((x) => x.parte));
    for (const x of nuevos) if (x.tipo === "gasto") porEnviar[x.categoria] = (porEnviar[x.categoria] || 0) + x.parte;
    const r = Object.assign({}, p, { porEnviar, comparado: null, ingresos: (p.ingresos || 0) + deTipo("ingreso"), gastos: (p.gastos || 0) + deTipo("gasto") },
      Object.fromEntries(lib.BARRAS.map((b) => [b.clave, { gastado: g[b.clave] + suma(b.categorias.map((c) => porEnviar[c] || 0)), limite: limites[b.clave] }])));
    return mesDelPanel(mes, r, { eleccion, movs, ahora, personas, objetivo });
  }).filter(Boolean);
}

function anioDelPanel({ puntos, objetivo, mesActual }) {
  const de = (mes) => puntos.find((p) => p.mes === mes) || {};
  const vista = (nombre, anio) => {
    const d = lib.datosAnuales(puntos, anio, mesActual, objetivo);
    const grupos = d.meses.map((m) => (m.hay && !m.previsto && de(m.mes).filas ? lib.gastadoPorBarra(de(m.mes).filas) : null));
    const mapa = lib.BARRAS.map((b) => ({ etiqueta: b.etiqueta, valores: grupos.map((g) => (g ? g[b.clave] : null)) }));
    mapa.push({ etiqueta: "Lo demás", valores: grupos.map((g, i) => (g ? Math.max(0, d.meses[i].gastos - suma(Object.values(g))) : null)) });
    return Object.assign({ nombre }, d, { mapa: mapa.filter((f) => f.valores.some((v) => v > 0.5)) });
  };
  const anios = [...new Set(puntos.filter((p) => p.gastos).map((p) => p.mes.slice(0, 4)))].filter((a) => a <= mesActual.slice(0, 4)).sort().reverse();
  return { vistas: [vista("12 meses", null), ...anios.map((a) => vista(a, Number(a)))], dinero: lib.datosDinero(puntos, mesActual, null) };
}

const esFecha = (x) => typeof x === "number" && x > 36526 && x < 73051;
const filaMeses = (valores) => valores.findIndex((x) => x.slice(1).filter(esFecha).length > 1);

// Dónde está un bote en un mes: { fila, columna, celda }, o null.
function casillaBote(valores, nombre, mes) {
  const f = filaMeses(valores);
  if (f < 0) return null;
  const fila = valores.findIndex((x, i) => i > f && String(x[0]).trim() === nombre);
  const columna = valores[f].findIndex((d, c) => c && esFecha(d) && lib.mesDeSerial(d) === mes);
  return fila < 0 || columna < 0 ? null : { fila, columna, celda: `${lib.letraColumna(columna + 1)}${fila + 1}` };
}

function leerBotes(valores, mesActual) {
  const f = filaMeses(valores);
  if (f < 0) return [];
  const hasta = `${Number(mesActual.slice(0, 4)) + 1}-12`;
  return valores.slice(f + 1).filter((x) => /^BOTE/.test(lib.normalizarEtiqueta(x[0]))).map((x) => {
    const puntos = [];
    valores[f].forEach((d, c) => { if (c && esFecha(d) && lib.mesDeSerial(d) <= hasta && typeof x[c] === "number") puntos.push({ mes: lib.mesDeSerial(d), total: x[c] }); });
    return { nombre: String(x[0]).trim(), puntos, hoy: puntos.filter((p) => p.mes <= mesActual).length - 1 };
  }).filter((b) => b.puntos.length > 1);
}

function montar({ ahora, modo = "persona1", otros = [], t, eleccion = null, historico, movs = [], botes = [], cartera = null, personas = 1, avisos = {}, leyendo = false, formas = {}, apuntar = null, esperan = 0, hecho = null, alDia = false, ajustes = null }) {
  const puntos = lib.unirHistorico(historico);
  const mesActual = lib.mesDe(ahora);
  const objetivo = t.objetivo;
  const hora = (iso) => lib.horaDatos(iso, ahora);
  const datosAnio = anioDelPanel({ puntos, objetivo, mesActual });
  return { version: 1, modo, otros, leyendo, avisos, formas, apuntar, esperan, hecho, alDia, ajustes,
    mes: { hora: hora(t.generado), meses: mesesDelPanel({ t, eleccion, puntos, movs, ahora, personas, objetivo }) },
    anio: datosAnio.vistas[0].meses.some((m) => m.hay) ? Object.assign({ hora: hora(historico.generado) }, datosAnio) : null,
    botes: botes.length ? { hora: hora(t.generado), botes } : null,
    inversiones: cartera && (cartera.inversiones.length || cartera.generado) ? Object.assign({ hora: hora(cartera.generado) }, cartera) : null };
}
module.exports = { losRevisables, movimientos, leerBotes, casillaBote, montar };

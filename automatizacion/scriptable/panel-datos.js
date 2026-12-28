// panel-datos.js — lo que enseña el panel, calculado con las mismas funciones que los widgets. Sin iPhone ni red.
const lib = typeof importModule === "function" ? importModule("gastos-lib") : require("./gastos-lib.js");
const { juntar } = typeof importModule === "function" ? importModule("gastos-fondos") : require("./gastos-fondos.js");
const tipoDe = (c) => (c === lib.INGRESO_EXTRA ? "ingreso" : !c || c === lib.SIN_CATEGORIA ? "sin" : lib.CATEGORIAS_APARTE.includes(c) ? "aparte" : "gasto");

// Los que se pueden corregir, clasificar o eliminar desde aquí: Map de id a pago, tal como está ahora mismo.
function losRevisables({ tabla, pagos = [], enviados = {}, ahora, yo, principal }) {
  const { pendientes, apuntados } = lib.listaRevision(pagos, tabla, enviados, ahora, yo, principal);
  return new Map(pendientes.concat(apuntados).map((p) => [p.id, p]));
}

// Los gastos con día de los últimos 12 meses, del más reciente al más antiguo. tabla: Movimientos recién leído; null, sin Excel a mano:
// valen los guardados la última vez. espera: "nuevo", aún no está en el Excel; "cambio", se ha corregido y allí sigue como antes.
// quien: quién lo pagó. compartido: una parte es de otra persona. incluidos: los que ya contaban en el Excel la última vez que se leyó el mes.
function movimientos({ tabla, guardados = [], pagos = [], enviados = {}, incluidos = [], ahora, modo, propio, yo, principal }) {
  const revisables = losRevisables({ tabla, pagos, enviados, ahora, yo, principal });
  const compartido = (total, una) => Math.abs((Number(total) || 0) - una) > 0.01 && Math.abs(una) > 0.004;
  const limite = lib.mesesCerrados(ahora, 11)[0];
  const lista = tabla ? [] : guardados.filter((m) => m.mes >= limite).map((m) => Object.assign({}, m, { espera: false, categoria: lib.categoriaActual(m.categoria) }));
  const enExcel = new Set((tabla || guardados).map((f) => String(f.id)));
  for (const f of tabla || []) {
    if (!f.id || typeof f.fecha !== "number" || f.categoria === lib.RECHAZADO) continue;
    const mes = lib.mesDeSerial(f.fecha);
    const parte = lib.parteDe(f, modo, principal);
    const tipo = tipoDe(f.categoria);
    const suya = modo === "juntos" || (f.quien || principal) === principal === (modo === "persona1"); // la pagó quien se mira
    if (mes < limite || mes > lib.mesDe(ahora) || (tipo === "sin" ? !suya : Math.abs(parte) < 0.005)) continue;
    lista.push({ id: String(f.id), mes, dia: new Date(Math.round((f.fecha - 25569) * 86400000)).getUTCDate(), comercio: String(f.comercio), categoria: f.categoria,
      parte, total: Number(f.importe) || 0, moneda: "EUR", tipo, editable: revisables.has(String(f.id)), espera: false, quien: f.quien || principal, compartido: compartido(f.importe, Number(f.miParte) || 0) });
  }
  const porEnviar = new Set(pagos.filter((p) => lib.hayQueEnviar([p], enviados, ahora)).map((p) => p.id));
  for (const m of lista) if (porEnviar.has(m.id)) m.espera = "cambio";
  if (propio) {
    for (const p of revisables.values()) {
      const d = new Date(p.fecha);
      if (enExcel.has(p.id) || lib.mesDe(d) > lib.mesDe(ahora) || p.categoria === lib.RECHAZADO) continue;
      const enviado = !!enviados[p.id] && !porEnviar.has(p.id);
      if (enviado && !incluidos.includes(p.id)) continue; // si no está allí es que se borró, o no se sabe
      const enEuros = !p.moneda || p.moneda === "EUR";
      const tipo = lib.faltaCategoria(p) ? "sin" : tipoDe(p.categoria);
      const { miParte } = lib.calcularPartes(p);
      if (tipo !== "sin" && p.importe !== null && Math.abs(miParte) < 0.005) continue; // todo de la otra persona
      lista.push({ id: p.id, mes: lib.mesDe(d), dia: d.getDate(), comercio: p.comercio, categoria: p.categoria, quien: lib.titular(p, yo), compartido: compartido(p.importe, miParte), parte: enEuros ? miParte : 0,
        total: p.importe, moneda: p.moneda || "EUR", tipo, editable: true,
        espera: enviado ? false : lib.esFinal(enviados[p.id]) ? "cambio" : "nuevo" }); // ya enviado y corregido después: el Excel lo cuenta como estaba
    }
  }
  return lista.sort((a, b) => (a.mes === b.mes ? b.dia - a.dia : a.mes < b.mes ? 1 : -1));
}

// La pestaña de inversiones de quien se mira; juntos, las de los dos. carteras: { persona1, persona2 }, lo que guarda gastos-cartera. Sale si alguna de
// las dos personas las lleva. empezar: esta aún no tiene sus pestañas en el Excel.
function inversionesDe(carteras, modo, ahora) {
  const hay = (c) => !!c && !!c.inversiones && (c.inversiones.length > 0 || !!c.generado);
  const alguna = Object.values(carteras || {}).find(hay);
  if (!alguna) return null;
  const suya = modo === "juntos" ? juntar(carteras) : carteras[modo];
  const hora = lib.horaDatos((hay(suya) ? suya : alguna).generado, ahora);
  return hay(suya) ? { hora, ...suya } : { hora, inversiones: [], evolucion: [], movimientos: [], empezar: modo !== "juntos" };
}

const suma = (xs) => xs.reduce((a, b) => a + b, 0);

// Las filas del Excel que salen de categorías, con lo que aún no se ha enviado: [{ categorias, importe }]. Con ellas, un recuadro propio de Inicio
// da la misma cifra que su barra, también con lo escrito a mano. Las que una barra lee sin ser de ninguna (un Excel adaptado) van con las suyas.
function porFilas(r) {
  const filas = r.filas || {};
  const lista = [];
  for (const b of lib.BARRAS.filter((x) => x.categorias.length)) {
    for (const k of b.filas) {
      const nombre = lib.FILAS_RESUMEN[k].map(lib.normalizarEtiqueta).find((f) => f in filas);
      const una = lib.CATEGORIA_DE_FILA[k];
      lista.push({ categorias: b.filas.length > 1 && una ? [una] : b.categorias.slice(), importe: nombre ? filas[nombre] : 0 });
    }
  }
  for (const [c, v] of Object.entries(r.porEnviar || {})) {
    const f = lista.find((x) => x.categorias.includes(c));
    if (f) f.importe += v;
    else lista.push({ categorias: [c], importe: v });
  }
  return lista;
}

function mesDelPanel(mes, r, { eleccion, movs, ahora, personas, objetivo, antes }) {
  const [a, m] = mes.split("-").map(Number);
  const dias = new Date(a, m, 0).getDate();
  const suyos = movs.filter((x) => x.mes === mes);
  const gastos = suyos.filter((x) => x.tipo === "gasto");
  const porDia = Array(dias).fill(0);
  for (const x of gastos) porDia[x.dia - 1] += x.parte;
  const barras = [];
  const cubiertas = new Set();
  for (const e of (eleccion && eleccion.length ? lib.barrasActuales(eleccion) : lib.BARRAS).slice(0, lib.MAXIMO_BARRAS)) {
    const b = lib.barrasVisibles([e], r, true, personas)[0];
    if (!b) continue;
    const usadas = lib.filasDeBarra(e, r.filas);
    const filas = usadas.filter((f) => r.filas[f]);
    usadas.forEach((f) => cubiertas.add(f));
    const resto = b.gastado - suma(suyos.filter((x) => (x.tipo === "gasto" || x.tipo === "aparte") && b.categorias.includes(x.categoria)).map((x) => x.parte));
    const lineas = !b.categorias.length ? (e.fila ? [] : filas.map((f) => ({ etiqueta: lib.etiquetaFila(f), importe: r.filas[f] })))
      : Math.abs(resto) > 0.01 ? [{ etiqueta: "Escrito en el Excel, sin día", importe: resto }] : [];
    // Lo mismo, el año pasado (solo meses cerrados): con la misma barra, y sin cifra si entonces no había nada en ella.
    const deAntes = antes && lib.barrasVisibles([e], antes, true, personas)[0];
    barras.push(Object.assign(b, { lineas }, deAntes && deAntes.gastado > 0.005 ? { antes: lib.redondear(deAntes.gastado) } : {}));
  }
  const filas = Object.entries(r.filas || {}).filter(([, v]) => v);
  const deBarras = new Set(barras.flatMap((b) => b.categorias));
  const demas = filas.filter(([f]) => !cubiertas.has(f) && !lib.esFilaAparte(f)).map(([f, v]) => ({ etiqueta: lib.etiquetaFila(f), importe: v }));
  const enEspera = Object.entries(r.porEnviar || {});
  const fuera = suma(enEspera.filter(([c]) => !deBarras.has(c)).map(([, v]) => v));
  if (Math.abs(fuera) > 0.01) demas.push({ etiqueta: r.pendientes ? "Aún no en el Excel" : "Recién apuntado", importe: fuera });
  // Una fila aparte (viajes) solo sale si ese mes el Excel la ha contado en el total.
  const falta = (r.gastos || 0) - suma(filas.filter(([f]) => !lib.esFilaAparte(f)).map(([, v]) => v)) - suma(enEspera.map(([, v]) => v));
  const [aparte] = filas.find(([f, v]) => lib.esFilaAparte(f) && Math.abs(v - falta) < 0.01) || [];
  if (Math.abs(falta) > 0.01) demas.push({ etiqueta: aparte ? lib.etiquetaFila(aparte) : "Otros", importe: falta });
  const conDia = suma(porDia);
  return { mes, sinDatos: !!r.sinResumen && !r.pendientes, ingresos: r.ingresos || 0, gastos: r.gastos || 0, objetivo, ahorroPct: r.ingresos > 0 ? ((r.ingresos - r.gastos) / r.ingresos) * 100 : null,
    tope: (r.ingresos || 0) * (1 - objetivo / 100), hoy: mes === lib.mesDe(ahora) ? ahora.getDate() : null, hueco: (new Date(a, m - 1, 1).getDay() + 6) % 7, anioPasado: antes ? { mes: antes.mes, gastos: lib.redondear(antes.gastos) } : null,
    dias: suyos.length ? porDia : null, sinDia: (r.gastos || 0) - conDia, entero: movs.some((x) => x.mes < mes || (x.mes === mes && x.dia < 5)), barras, porFilas: porFilas(r), demas, movimientos: suyos };
}

// El mismo mes del año pasado, como lo lee mesDelPanel, o null: sin ese año, sin gastos entonces o sin lo de cada fila, no hay con qué comparar.
function delAnioPasado(puntos, mes, limites) {
  const antes = `${Number(mes.slice(0, 4)) - 1}${mes.slice(4)}`;
  const p = puntos.find((x) => x.mes === antes);
  if (!p || !p.filas || typeof p.gastos !== "number" || !(p.gastos > 0.005)) return null;
  const g = lib.gastadoPorBarra(p.filas);
  return Object.assign({}, p, { porEnviar: {} }, Object.fromEntries(lib.BARRAS.map((b) => [b.clave, { gastado: g[b.clave], limite: limites[b.clave] }])));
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
    return mesDelPanel(mes, r, { eleccion, movs, ahora, personas, objetivo, antes: delAnioPasado(puntos, mes, limites) });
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
  const anios = [...new Set(puntos.filter((p) => p.gastos).map((p) => p.mes.slice(0, 4)))].sort();
  // Primero este año y los que vienen, y después los pasados.
  const este = mesActual.slice(0, 4);
  return { este, vistas: [vista("12 meses", null), ...anios.filter((a) => a >= este).concat(anios.filter((a) => a < este).reverse()).map((a) => vista(a, Number(a)))], dinero: lib.datosDinero(puntos, mesActual, null) };
}

const esFecha = (x) => typeof x === "number" && x > 36526 && x < 73051;
const filaMeses = (valores) => valores.findIndex((x) => x.slice(1).filter(esFecha).length > 1);

const filaDeMeses = (valores) => valores[filaMeses(valores)];

// Dónde está un bote en un mes: { fila, columna, celda }, o null.
function casillaBote(valores, nombre, mes) {
  const f = filaMeses(valores);
  if (f < 0) return null;
  const fila = valores.findIndex((x, i) => i > f && String(x[0]).trim() === nombre);
  const columna = valores[f].findIndex((d, c) => c && esFecha(d) && lib.mesDeSerial(d) === mes);
  return fila < 0 || columna < 0 ? null : { fila, columna, celda: `${lib.letraColumna(columna + 1)}${fila + 1}` };
}

// Los meses de la hoja BOTES, por columna (0 es la de los nombres, que no tiene).
function mesesDe(valores) {
  const f = filaMeses(valores);
  return f < 0 ? [] : valores[f].map((d, columna) => ({ columna, mes: columna && esFecha(d) ? lib.mesDeSerial(d) : null }));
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

// Quien no tiene ninguno también ve la pestaña: dice cómo crear el primero.
function losBotes(x, hora) {
  const suyos = Array.isArray(x) ? { botes: x } : x; // así se guardaban hasta la versión 14
  return suyos && (suyos.botes.length || suyos.crear) ? { hora, ...suyos } : null;
}

// ---- El patrimonio entero: lo que ha puesto la persona (gastos-patrimonio), el dinero líquido y las inversiones.
// El dinero, hasta este mes: [{ mes, total, liquido }]. «total» ya lleva dentro las inversiones: nunca se suman las dos cosas.
function dineroHasta(puntos, mesActual) {
  const lista = puntos.filter((p) => p.mes <= mesActual && p.total !== null);
  const primero = lista.findIndex((p) => p.total !== 0);
  return (primero < 0 ? [] : lista.slice(primero)).map((p) => ({ mes: p.mes, total: p.total, liquido: typeof p.liquido === "number" ? p.liquido : null }));
}
const invertido = (d) => (d.liquido === null ? 0 : d.total - d.liquido);
const MESES_PATRIMONIO = 120;
const finDe = (mes) => { const [a, m] = mes.split("-").map(Number); return lib.fechaLocalIso(new Date(a, m, 0, 12)).slice(0, 10); }; // su último día
// carteras: lo que vale hoy lo de cada persona. aparte: lo que tiene invertido la segunda según el Excel, por si falta la suya en lo de los dos.
// partes: las que salen solas, con su gráfica como las demás. Cada mes lleva la cifra que le da el Excel, como en Año, y lo que valían
// las cosas al acabarlo: así un pago y lo que se compra con él caen en el mismo mes. El último es el de ahora.
function conDinero(p, carteras, ahora) {
  if (!p) return null;
  const { dinero = [], cosas, modo = "persona1", aparte = null } = p;
  const hoy = lib.fechaLocalIso(ahora).slice(0, 10);
  const suyo = suma(cosas.map((c) => c.valor));
  const enDia = (dia) => suma(cosas.map((c) => { const x = c.valores.find((v) => v.dia <= dia); return x ? x.valor : 0; })); // el más nuevo va primero
  const partes = [];
  if (dinero.length) {
    const ultimo = dinero[dinero.length - 1];
    const parte = (id, nombre, valor, de) => {
      const lista = dinero.map((d) => ({ dia: finDe(d.mes), total: de(d) }));
      const primero = lista.findIndex((x) => x.total);
      partes.push({ id, nombre, valor: lib.redondear(valor), porMeses: true, puntos: (primero < 0 ? [] : lista.slice(primero, -1)).concat({ dia: hoy, total: valor }).slice(-MESES_PATRIMONIO).map((x) => ({ ...x, total: lib.redondear(x.total) })) });
    };
    if (ultimo.liquido === null) parte("dinero", "Dinero total", ultimo.total, (d) => d.total); // un Excel sin esa fila: no se puede separar
    else {
      const vale = (quien) => { const c = (carteras || {})[quien]; return c && c.inversiones && c.inversiones.length && typeof c.valor === "number" ? c.valor : null; };
      const [una, otra] = [vale("persona1"), vale("persona2")];
      const delExcel = invertido(ultimo);
      const sinLaOtra = otra === null ? aparte : otra;
      const hoyVale = modo !== "juntos" ? vale(modo) : una !== null ? (sinLaOtra === null ? null : una + sinLaOtra) : otra !== null && aparte !== null ? delExcel - aparte + otra : null; // null: no se sabe, y vale lo del Excel
      parte("liquido", "Dinero líquido", ultimo.liquido, (d) => (d.liquido === null ? d.total : d.liquido));
      if (hoyVale !== null || Math.abs(delExcel) > 0.005) parte("inversiones", "Inversiones", hoyVale !== null ? hoyVale : delExcel, invertido);
    }
  }
  const total = lib.redondear(suyo + suma(partes.map((x) => x.valor)));
  const puntos = !dinero.length ? null : dinero.slice(0, -1).map((d) => { const dia = finDe(d.mes); return { dia, total: lib.redondear(d.total + enDia(dia)) }; }).concat({ dia: hoy, total }).slice(-MESES_PATRIMONIO);
  return { ...p, partes, total, ...(puntos ? { puntos, porMeses: true } : {}) };
}

function montar({ ahora, modo = "persona1", otros = [], t, eleccion = null, historico, movs = [], botes = null, patrimonio = null, carteras = null, segunda = null, personas = 1, avisos = {}, leyendo = false, formas = {}, apuntar = null, esperan = 0, hecho = null, alDia = false, ajustes = null }) {
  const puntos = lib.unirHistorico(historico);
  const mesActual = lib.mesDe(ahora);
  const objetivo = t.objetivo;
  const hora = (iso) => lib.horaDatos(iso, ahora);
  const dinero = dineroHasta(puntos, mesActual);
  const suyo = segunda && dineroHasta(lib.unirHistorico(segunda), mesActual).pop();
  const datosAnio = anioDelPanel({ puntos, objetivo, mesActual });
  return { version: 1, modo, otros, leyendo, avisos, formas, apuntar, esperan, hecho, alDia, ajustes,
    mes: { hora: hora(t.generado), meses: mesesDelPanel({ t, eleccion, puntos, movs, ahora, personas, objetivo }) },
    anio: datosAnio.vistas[0].meses.some((m) => m.hay) ? Object.assign({ hora: hora(historico.generado) }, datosAnio) : null,
    botes: losBotes(botes, hora(t.generado)),
    patrimonio: patrimonio && (patrimonio.cosas.length || patrimonio.crear || dinero.length) ? conDinero({ hora: hora(t.generado), ...patrimonio, dinero, modo, aparte: suyo ? invertido(suyo) : null }, carteras, ahora) : null,
    inversiones: inversionesDe(carteras, modo, ahora) };
}

const PARTES_CON_HORA = ["mes", "anio", "botes", "patrimonio"];
const conHora = (datos, f, partes = PARTES_CON_HORA) => Object.assign({}, datos, Object.fromEntries(partes.filter((p) => datos[p]).map((p) => [p, Object.assign({}, datos[p], { hora: f(datos[p].hora) })])));
// Una pantalla guardada a la que le falta lo último. dia: de cuándo es («2026-12-17»); si no es de hoy, sus horas llevan también la fecha.
const deAntes = (datos, dia, ahora) => Object.assign(conHora(datos, (hora) => (dia !== lib.fechaLocalIso(ahora).slice(0, 10) && /^\d\d:\d\d$/.test(hora) ? `${dia.slice(8)}/${dia.slice(5, 7)} ${hora}` : hora), [...PARTES_CON_HORA, "inversiones"]), { deAntes: true });
// Una que sigue valiendo entera: nadie ha tocado el Excel desde que se leyó. Lo que no sale de él se pone de ahora.
const sinCambios = (datos, { avisos, apuntar, ajustes, carteras, ahora }) => Object.assign(conHora(datos, () => lib.horaDatos(ahora.toISOString(), ahora)),
  { avisos, apuntar, ajustes, leyendo: false, alDia: true, hecho: null, deAntes: false }, datos.inversiones ? { inversiones: inversionesDe(carteras, datos.modo, ahora) || datos.inversiones } : {}, datos.patrimonio ? { patrimonio: { ...conDinero(datos.patrimonio, carteras, ahora), hora: lib.horaDatos(ahora.toISOString(), ahora) } } : {});
module.exports = { losRevisables, movimientos, mesesDe, filaDeMeses, leerBotes, casillaBote, montar, deAntes, sinCambios, dineroHasta, conDinero };

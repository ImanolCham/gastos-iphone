// gastos-fondos.js — cálculos de las inversiones: precios, valor, ganancias y lo que hay que escribir en el Excel.
// Sin iPhone ni red. Los días van como «2026-12-23» y todos los precios, en euros.
const lib = typeof importModule === "function" ? importModule("gastos-lib") : require("./gastos-lib.js");

const APORTACION = "Aportación";
const VENTA = "Venta";
const INICIAL = "Inicial"; // lo que ya se tenía al empezar
const CORRECCION = "Corrección";
const EXACTO = "Sí";
const ESTIMADO = { unidades: "≈ participaciones", euros: "≈ euros" };
const PENDIENTE = " (falta el precio de ese día)";

// ---- Días
const dos = (n) => String(n).padStart(2, "0");
const diaDe = (fecha) => lib.fechaLocalIso(fecha).slice(0, 10);
const serial = (dia) => Date.parse(`${dia}T00:00:00Z`) / 86400000 + 25569;
const diaDeSerial = (n) => (typeof n === "number" && n > 0 ? new Date(Math.round((Math.floor(n) - 25569) * 86400000)).toISOString().slice(0, 10) : null);
const sumarDias = (dia, n) => diaDeSerial(serial(dia) + n);
const diasEntre = (a, b) => serial(b) - serial(a);
// El último mes empieza al día siguiente de hoy hace un mes: el 23 de diciembre, el 24 de noviembre. El 31 de marzo, el 1 de marzo.
function inicioUltimoMes(dia) {
  const anterior = lib.mesAnterior(dia.slice(0, 7));
  const [a, m] = anterior.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return sumarDias(`${anterior}-${dos(Math.min(Number(dia.slice(8)), ultimo))}`, 1);
}
const diaCorto = (dia) => `${Number(dia.slice(8))} ${lib.mesCorto(dia.slice(0, 7)).slice(0, 3)}`;
const diaLargo = (dia) => dia.split("-").reverse().join("/");

// «3/12», «3/12/26» o «03-12-2026» → día. Sin año, la última vez que fue ese día. null si no es una fecha o es futura.
function leerDia(texto, hoy) {
  const m = String(texto || "").trim().match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
  if (!m) return null;
  const hacer = (a) => {
    const dia = `${a}-${dos(m[2])}-${dos(m[1])}`;
    return !isNaN(Date.parse(`${dia}T00:00:00Z`)) && diaDeSerial(serial(dia)) === dia ? dia : null;
  };
  if (m[3]) {
    const dia = hacer(m[3].length === 2 ? `20${m[3]}` : m[3]);
    return dia && dia <= hoy ? dia : null;
  }
  const anio = Number(hoy.slice(0, 4));
  const este = hacer(anio);
  return este && este <= hoy ? este : hacer(anio - 1);
}

// ---- ISIN y nombres
const limpiarIsin = (t) => String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Comprueba también la última cifra, que es de control: así se ve si está mal copiado.
function esIsin(isin) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
  const cifras = [...isin].map((c) => parseInt(c, 36)).join("");
  const suma = [...cifras].reverse().reduce((t, c, i) => {
    const n = Number(c) * (i % 2 ? 2 : 1);
    return t + (n > 9 ? n - 9 : n);
  }, 0);
  return suma % 10 === 0;
}

// El nombre une las tres pestañas con SUMIFS: fuera lo que Excel tomaría por fórmula, comparación o comodín.
const limpiarNombre = (t) => String(t || "").replace(/[*?~"]/g, "").replace(/\s+/g, " ").trim().replace(/^[=<>+@'-]+/, "").trim().slice(0, 45).trim();
const mismoNombre = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// ---- Precios. Una serie: { moneda, nombre, puntos: [{ dia, precio }] }, de más antiguo a más nuevo.
const CENTIMOS = { GBp: "GBP", GBX: "GBP", ILA: "ILS", ZAc: "ZAR" };

// Respuesta de la gráfica de Yahoo → serie en su moneda, o null si no trae ningún precio.
function leerSerie(json) {
  const r = json && json.chart && json.chart.result && json.chart.result[0];
  if (!r || !r.meta) return null;
  const { meta } = r;
  const entre = CENTIMOS[meta.currency] ? 100 : 1;
  const dia = (t) => new Date((t + (meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10);
  const cierres = (((r.indicators || {}).quote || [])[0] || {}).close || [];
  const porDia = new Map();
  (r.timestamp || []).forEach((t, i) => { if (cierres[i] > 0) porDia.set(dia(t), cierres[i] / entre); });
  if (meta.regularMarketPrice > 0 && meta.regularMarketTime) porDia.set(dia(meta.regularMarketTime), meta.regularMarketPrice / entre);
  if (!porDia.size) return null;
  return { moneda: CENTIMOS[meta.currency] || meta.currency, nombre: String(meta.longName || meta.shortName || "").trim(),
    puntos: [...porDia].map(([d, precio]) => ({ dia: d, precio })).sort((a, b) => (a.dia < b.dia ? -1 : 1)) };
}

const puntoEn = (serie, dia) => (serie ? serie.puntos.filter((p) => p.dia <= dia).pop() || null : null);
const puntoDesde = (serie, dia) => (serie ? serie.puntos.find((p) => p.dia >= dia) || null : null);

// cambio: serie de cuántas unidades de esa moneda vale un euro.
function aEuros(serie, cambio) {
  if (!serie || serie.moneda === "EUR") return serie;
  if (!cambio) return null;
  return Object.assign({}, serie, { moneda: "EUR", original: serie.moneda,
    puntos: serie.puntos.map(({ dia, precio }) => ({ dia, precio: precio / (puntoEn(cambio, dia) || cambio.puntos[0]).precio })) });
}

// Entre varias bolsas del mismo fondo: la que tenga histórico y, si puede ser, en euros. candidatas: [{ simbolo, serie }] en euros.
function mejorBolsa(candidatas) {
  const nota = ({ serie }) => (serie.puntos.length >= 5 ? 2 : 0) + (serie.original ? 0 : 1);
  return candidatas.filter((c) => c.serie).reduce((x, y) => (!x || nota(y) > nota(x) ? y : x), null);
}

const PARECIDO = 0.015;

// Las encontradas por el nombre pueden ser otra clase del mismo fondo: solo valen si además cuestan lo mismo.
function mismaClase(referencia, candidatas) {
  const [a] = referencia.puntos.slice(-1);
  const nombre = referencia.nombre.toLowerCase();
  return candidatas.filter(({ serie }) => {
    const b = serie && puntoEn(serie, a.dia);
    return b && serie.nombre.toLowerCase().startsWith(nombre) && Math.abs(b.precio / a.precio - 1) < PARECIDO;
  });
}

// ---- Lo que hay en el Excel
const TABLAS = { cartera: "tblCartera", movimientos: "tblAportaciones", evolucion: "tblEvolucion" };
// Cómo se llaman las pestañas y las tablas de cada persona. en: la hoja del total, como va en una fórmula.
const DE_LA_PRIMERA = { hoja: "Cartera", en: "Cartera", aportaciones: "Aportaciones", evolucion: "Evolución", tablas: TABLAS };
const DE_LA_SEGUNDA = { hoja: "Cartera 2", en: "'Cartera 2'", aportaciones: "Aportaciones 2", evolucion: "Evolución 2", tablas: Object.fromEntries(Object.entries(TABLAS).map(([k, t]) => [k, `${t}2`])) };
const nombresDe = (quien) => (quien === "persona2" ? DE_LA_SEGUNDA : DE_LA_PRIMERA);
const num = (v) => (typeof v === "number" ? v : null);

// { cartera, movimientos, evolucion }: las filas de cada tabla; primera: número de su primera fila en la hoja; mes: día en que empieza
// el último mes.
// La bolsa abrevia los nombres: «Vanguard Glb Bd Idx Ins Pl € H Acc».
const ABREVIADO = { Glb: "Global", Gbl: "Global", Stk: "Stock", Bd: "Bond", Idx: "Index", Ins: "Institutional", Pl: "Plus", Em: "Emerging", Mkts: "Markets", "S/T": "Short-Term", H: "Hedged", "€": "EUR", $: "USD", "£": "GBP" };
const nombreLargo = (n) => String(n || "").split(/\s+/).map((x) => (Object.hasOwn(ABREVIADO, x) ? ABREVIADO[x] : x)).join(" ").trim();

// El nombre que se propone: sin las palabras que no ayudan a reconocer el fondo.
const SOCIEDAD = /,?\s+(S\.?A\.?|N\.?V\.?|Inc\.?|Corporation|Corp\.?|plc|Ltd\.?|SE|AG|Société Européenne)$/i; // «Nestlé S.A.», «Apple Inc.»
const nombreCorto = (n) => nombreLargo(n).replace(SOCIEDAD, "").split(" ").filter((x) => !/^(Index|Institutional|Plus|Investor|EUR|USD|GBP|Hedged|Acc|Dist|Inc|UCITS|ETF|Fund|A|\(Acc\)|\(Dist\))$/i.test(x)).join(" ") || nombreLargo(n);

function leerEstado({ cartera, movimientos, evolucion, mes }) {
  const filas = (t, hacer) => t.valores.map((v, i) => Object.assign(hacer(v), { fila: t.primera + i }));
  return {
    mes: diaDeSerial(mes),
    inversiones: filas(cartera, (v) => ({ nombre: String(v[0]).trim(), isin: limpiarIsin(v[2]), donde: String(v[3]).trim(), precio: num(v[6]),
      dia: diaDeSerial(v[7]), inicio: num(v[12]), simbolo: String(v[13]).trim() })).filter((x) => x.nombre),
    movimientos: lib.conIdPropio(filas(movimientos, (v) => ({ dia: diaDeSerial(v[0]), que: String(v[1]).trim(), nombre: String(v[2]).trim(), euros: num(v[4]) || 0,
      unidades: num(v[5]) || 0, exacto: String(v[6]).trim(), id: String(v[7]) })).filter((m) => m.nombre && m.dia), (m) => [m.dia, m.que, m.nombre.toLowerCase(), m.euros, m.unidades]),
    evolucion: filas(evolucion, (v) => ({ dia: diaDeSerial(v[0]), valor: num(v[1]), puesto: num(v[2]) })).filter((e) => e.dia),
  };
}

const deEsta = (estado, x) => estado.movimientos.filter((m) => mismoNombre(m.nombre, x.nombre));
const suma = (lista, clave) => lista.reduce((t, x) => t + x[clave], 0);
const esAportado = (m) => m.que === APORTACION || m.que === VENTA;
const limpio = (n) => (Math.abs(n) < 1e-7 ? 0 : n);

// Lo que vale y lo que ha ganado cada inversión. esteMes: en el último mes. Son las mismas cuentas que las fórmulas de Cartera (gastos-cartera.js).
function calcular(estado, hoy) {
  const mes = inicioUltimoMes(hoy);
  const inversiones = estado.inversiones.map((x) => {
    const suyos = deEsta(estado, x);
    const delMes = suyos.filter((m) => m.dia >= mes && esAportado(m));
    const unidades = limpio(suma(suyos, "unidades"));
    const puesto = lib.redondear(suma(suyos, "euros"));
    const valor = lib.redondear(x.isin ? unidades * (x.precio || 0) : x.precio || 0);
    const antes = x.inicio === null ? null : x.isin ? (unidades - suma(delMes, "unidades")) * x.inicio : x.inicio;
    const esteMes = antes === null ? null : lib.redondear(valor - antes - suma(delMes, "euros"));
    return Object.assign({}, x, { unidades, puesto, valor, ganado: lib.redondear(valor - puesto), pct: puesto > 0 ? (valor - puesto) / puesto : null, antes, esteMes });
  });
  return Object.assign(totales(inversiones, estado.movimientos.filter((m) => m.dia >= mes && esAportado(m) && m.euros > 0)), { inversiones });
}

function totales(inversiones, aportado) {
  const valor = suma(inversiones, "valor");
  const puesto = suma(inversiones, "puesto");
  const conMes = inversiones.filter((x) => x.esteMes !== null);
  const base = suma(conMes, "antes") + suma(aportado, "euros");
  const esteMes = suma(conMes, "esteMes");
  return { valor, puesto, ganado: lib.redondear(valor - puesto), pct: puesto > 0 ? (valor - puesto) / puesto : null, esteMes, mesPct: base > 0 ? esteMes / base : null, base };
}

// Las de las dos personas como si fueran una, solo para mirar: cada inversión dice de quién es. carteras: lo que guarda gastos-cartera, { persona1, persona2 }.
function juntar(carteras) {
  const suyas = Object.entries(carteras).filter(([, c]) => c && c.inversiones && c.inversiones.length);
  if (!suyas.length) return null;
  const todas = suyas.map(([, c]) => c);
  const sumar = (k) => lib.redondear(todas.reduce((n, c) => n + (c[k] || 0), 0));
  const [valor, puesto, esteMes] = ["valor", "puesto", "esteMes"].map(sumar);
  // De una guardada antes de que llevara su base, el tanto por ciento del mes no se sabe.
  const base = todas.every((c) => typeof c.base === "number") ? sumar("base") : 0;
  const dias = [...new Set(todas.flatMap((c) => (c.evolucion || []).map((e) => e.dia)))].sort();
  const por = todas.map(() => 0); // por dónde va cada una: entre dos días apuntados vale el anterior
  const evolucion = dias.map((dia) => {
    const de = todas.map((c, i) => { while (por[i] < (c.evolucion || []).length && c.evolucion[por[i]].dia <= dia) por[i]++; return por[i] ? c.evolucion[por[i] - 1] : { valor: 0, puesto: 0 }; });
    return { dia, valor: lib.redondear(suma(de, "valor")), puesto: lib.redondear(suma(de, "puesto")) };
  });
  return { version: 1, generado: todas.map((c) => c.generado).filter(Boolean).sort()[0], fallan: todas.flatMap((c) => c.fallan || []), valor, puesto, ganado: lib.redondear(valor - puesto), pct: puesto > 0 ? (valor - puesto) / puesto : null,
    esteMes, mesPct: base > 0 ? esteMes / base : null, base, evolucion, inversiones: suyas.flatMap(([de, c]) => c.inversiones.map((x) => ({ ...x, de }))), movimientos: [] };
}

// ---- Lo que cambia con precios nuevos. series: { nombre: serie en euros }.

// Lo que valía una sin ISIN un día pasado: lo último visto hasta entonces y lo aportado después. null si no se vio.
function valorVisto(estado, x, historia, dia) {
  const visto = Object.hasOwn(historia, x.nombre) ? puntoEn({ puntos: historia[x.nombre] }, dia) : null;
  return visto && lib.redondear(visto.precio + suma(deEsta(estado, x).filter((m) => esAportado(m) && m.dia > visto.dia && m.dia <= dia), "euros"));
}

// Pone en el estado el último precio y el de hace un mes. Devuelve los nombres de las inversiones que han cambiado.
// historia: { nombre: [{ dia, precio }] }, lo que se ha ido viendo; hace falta si no hay ISIN o si la bolsa no contesta.
function ponerPrecios(estado, series, hoy, historia = {}) {
  const mes = inicioUltimoMes(hoy);
  const hace = sumarDias(mes, -1);
  const cambian = [];
  for (const x of estado.inversiones) {
    const serie = x.isin ? series[x.nombre] : null;
    const antes = [x.precio, x.dia, x.inicio].join();
    const visto = Object.hasOwn(historia, x.nombre) ? puntoEn({ puntos: historia[x.nombre] }, hace) : null;
    const anterior = puntoEn(serie, hace) || visto;
    // Sin nada de hace un mes, se queda el que hubiera.
    if (anterior) x.inicio = anterior.precio;
    if (visto && !x.isin) x.inicio = valorVisto(estado, x, historia, hace);
    const ultimo = puntoEn(serie, hoy);
    if (ultimo && (!x.dia || ultimo.dia >= x.dia)) Object.assign(x, { precio: ultimo.precio, dia: ultimo.dia });
    if (x.inicio === null) x.inicio = x.precio;
    if ([x.precio, x.dia, x.inicio].join() !== antes) cambian.push(x.nombre);
  }
  estado.mes = mes;
  return cambian;
}

// Añade a la historia los precios de hoy que hayan cambiado y quita lo que ya no hace falta.
function anotar(historia, estado, hoy) {
  const hace = sumarDias(inicioUltimoMes(hoy), -1);
  const nueva = {};
  for (const x of estado.inversiones) {
    const puntos = (Object.hasOwn(historia, x.nombre) ? historia[x.nombre] : []).slice();
    const ultimo = puntos[puntos.length - 1];
    if (x.precio !== null && (!ultimo || ultimo.precio !== x.precio)) {
      if (ultimo && ultimo.dia === hoy) puntos.pop();
      puntos.push({ dia: hoy, precio: x.precio });
    }
    while (puntos.length > 1 && puntos[1].dia <= hace) puntos.shift();
    nueva[x.nombre] = puntos;
  }
  return nueva;
}

// Euros y participaciones de un movimiento: lo que falte sale del precio de ese día o, si aún no se sabe, del último.
// Devuelve null si no hay ningún precio.
function completarMovimiento({ euros, unidades, dia }, serie, precio = null) {
  if (euros !== null && unidades !== null) return { euros, unidades, exacto: EXACTO };
  const suyo = puntoDesde(serie, dia);
  const usado = suyo || puntoEn(serie, dia) || (precio ? { dia: null, precio } : null);
  if (!usado) return null;
  const falta = unidades === null ? "unidades" : "euros";
  return { euros: falta === "euros" ? lib.redondear(unidades * usado.precio) : euros,
    unidades: falta === "unidades" ? Math.round((euros / usado.precio) * 1e6) / 1e6 : unidades,
    exacto: ESTIMADO[falta] + (suyo ? "" : PENDIENTE), precio: usado.precio, diaPrecio: usado.dia };
}

// Los movimientos apuntados con un precio provisional para los que ya ha salido el bueno. Los cambia y los devuelve.
function confirmarPendientes(estado, series) {
  return estado.movimientos.filter((m) => {
    if (!m.exacto.endsWith(PENDIENTE)) return false;
    const x = estado.inversiones.find((i) => mismoNombre(i.nombre, m.nombre));
    if (!x || !puntoDesde(series[x.nombre], m.dia)) return false;
    const porEuros = m.exacto.startsWith(ESTIMADO.unidades);
    const { euros, unidades, exacto } = completarMovimiento({ dia: m.dia, euros: porEuros ? m.euros : null, unidades: porEuros ? null : m.unidades }, series[x.nombre]);
    Object.assign(m, { euros, unidades, exacto });
    return true;
  });
}

const DIAS_REPASO = 10; // los fondos publican su precio con unos días de retraso
const MAXIMO_DIAS = 1500;

// Una corrección no es una subida ni una bajada de ese día: el dato ya estaba mal. Cuenta desde el apunte anterior de esa inversión.
function diaReal(estado, m) {
  if (m.que !== CORRECCION) return m.dia;
  const antes = estado.movimientos.filter((o) => o.que !== CORRECCION && mismoNombre(o.nombre, m.nombre) && o.dia <= m.dia).map((o) => o.dia).sort();
  return antes.pop() || m.dia;
}

// Desde qué día hay que rehacer la evolución si ha cambiado algo de ese día: las correcciones posteriores pueden contar desde antes.
const rehacerDesde = (estado, dia) => [dia, ...estado.movimientos.filter((m) => m.dia >= dia).map((m) => diaReal(estado, m))].sort()[0];

// Lo que falta en Evolución y lo que hay que corregir: { nuevas: [{ dia, valor, puesto }], cambiadas: [filas] }.
// desde: día de un movimiento recién apuntado o borrado, para rehacer desde ahí. Solo entonces se mira la historia: cada iPhone tiene la suya.
function planEvolucion(estado, series, hoy, desde = null, historia = {}) {
  if (!estado.movimientos.length) return { nuevas: [], cambiadas: [] };
  const movimientos = estado.movimientos.map((m) => Object.assign({}, m, { dia: diaReal(estado, m) }));
  const valorEn = (dia) => {
    let valor = 0;
    let seguro = true;
    for (const x of estado.inversiones) {
      const suyos = deEsta({ movimientos }, x).filter((m) => m.dia <= dia);
      if (!suyos.length) continue;
      if (!x.isin) {
        const visto = desde && x.dia > dia ? valorVisto(estado, x, historia, dia) : null;
        if (x.dia > dia && visto === null) seguro = false; // lo que valía entonces ya no se sabe
        valor += visto === null ? x.precio || 0 : visto;
      } else {
        const p = dia === hoy ? x : puntoEn(series[x.nombre], dia);
        if (!p) seguro = false;
        valor += suma(suyos, "unidades") * ((p || x).precio || 0);
      }
    }
    return { dia, valor: lib.redondear(valor), puesto: lib.redondear(suma(movimientos.filter((m) => m.dia <= dia), "euros")), seguro };
  };
  const repaso = [sumarDias(hoy, -DIAS_REPASO), desde].filter(Boolean).sort()[0];
  const cambiadas = estado.evolucion.filter((e) => e.dia >= repaso && e.dia <= hoy).filter((e) => {
    const { valor, puesto, seguro } = valorEn(e.dia);
    if ((!seguro && e.dia !== hoy) || (Math.abs(valor - e.valor) < 0.005 && Math.abs(puesto - e.puesto) < 0.005)) return false;
    Object.assign(e, { valor, puesto });
    return true;
  });
  const ultimo = estado.evolucion.length ? estado.evolucion[estado.evolucion.length - 1].dia : null;
  const primero = ultimo ? sumarDias(ultimo, 1) : estado.movimientos.map((m) => m.dia).sort()[0];
  const nuevas = [];
  for (let dia = diasEntre(primero, hoy) > MAXIMO_DIAS ? sumarDias(hoy, -MAXIMO_DIAS) : primero; dia <= hoy; dia = sumarDias(dia, 1)) nuevas.push(valorEn(dia));
  return { nuevas, cambiadas };
}

// Cuánto histórico pedir para rellenar desde ese día: siempre llega al mes pasado.
function rangoDesde(dia, hoy) {
  const dias = dia ? diasEntre(dia, hoy) : 0;
  return dias <= 50 ? "3mo" : dias <= 330 ? "1y" : dias <= 1700 ? "5y" : "10y";
}

// ---- La pestaña del año

const REF = /\$?([A-Z]{1,2})\$?(\d+)/g;
const refs = (formula) => [...String(formula).replace(/'[^']*'![$A-Z0-9]+/g, "").matchAll(REF)].map((m) => ({ col: m[1], fila: Number(m[2]) }));

// Desde qué mes se enlaza: el de ahora o, en diciembre, enero. Así cada año empieza limpio.
function mesDeEnlace(hoy) {
  const [anio, mes] = hoy.split("-").map(Number);
  return mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes };
}

// Las filas de inversión de una pestaña del año, o null si no son las de siempre.
function filasDeInversion({ formulas }, mes) {
  const etiqueta = (f) => lib.normalizarEtiqueta(formulas[f - 1] && formulas[f - 1][0]);
  const fila = (prueba) => formulas.findIndex((_, i) => prueba(etiqueta(i + 1))) + 1;
  const aportado = fila((t) => /^DINERO INVERTIDO/.test(t));
  const total = fila((t) => t === "TOTAL");
  const liquido = fila((t) => /^LIQUIDO/.test(t));
  if (!aportado || !total || !liquido) return null;
  const fondo = aportado - 1;
  const col = mes === 1 ? "C" : lib.letraColumna(mes + 1); // la de un mes que no enlaza con el año anterior
  const c = col.charCodeAt(0) - 65;
  const sumandos = refs(formulas[total - 1][c]).filter((r) => r.col === col).map((r) => r.fila);
  const restados = refs(formulas[liquido - 1][c]).filter((r) => r.col === col).map((r) => r.fila);
  if (!sumandos.includes(fondo) || !sumandos.includes(liquido) || !restados.includes(aportado)) return null;
  const otras = sumandos.filter((f) => f !== fondo && f !== liquido && !/DIVIDENDO/.test(etiqueta(f)));
  const otrosAportes = restados.filter((f) => f !== aportado && !otras.includes(f));
  return { etiqueta, fondo, aportado, total, otras, otrosAportes };
}

// Las dos filas, desde ese mes. previsto(m): lo que se prevé aportar. inicio: lo que habrá al acabar el primer mes, mientras no llegue.
function formulasDeInversion({ anio, mes, fondo, aportado, nombres, previsto, inicio = `${nombres.en}!$A$5+${lib.letraColumna(mes + 1)}${aportado}` }) {
  const { evolucion, movimientos } = nombres.tablas;
  const [nInversiones, nAportado] = [[], []];
  for (let m = mes; m <= 13; m++) {
    const dia = m === 13 ? `DATE(${anio + 1},1,1)` : `DATE(${anio},${m},1)`;
    const siguiente = m === 13 ? `DATE(${anio + 1},2,1)` : `DATE(${anio},${m + 1},1)`;
    const seria = m === mes ? inicio : `${lib.letraColumna(m)}${fondo}+${lib.letraColumna(m + 1)}${aportado}`;
    nInversiones.push(`=IF(${dia}>TODAY(),${seria},IF(${siguiente}>TODAY(),${nombres.en}!$A$5,` +
      `IFERROR(INDEX(${evolucion}[Valor total],MATCH(${siguiente}-1,${evolucion}[Fecha],1)),${seria})))`);
    const sumar = (que) => `SUMIFS(${movimientos}[Euros],${movimientos}[Fecha],">="&${dia},${movimientos}[Fecha],"<"&${siguiente},${movimientos}[Qué],"${que}")`;
    nAportado.push(`=IF(${dia}>TODAY(),${previsto(m)},${sumar(APORTACION)}+${sumar(VENTA)})`);
  }
  return [nInversiones, nAportado];
}
const ROTULOS = [["INVERSIONES"], ["DINERO INVERTIDO en el mes"]];
const filaAportado = (formulas) => formulas.findIndex((x) => /^DINERO INVERTIDO/.test(lib.normalizarEtiqueta(x[0]))) + 1;

// Los cambios para que la pestaña del año coja las inversiones de Cartera: [{ hoja, rango, antes, despues }] con la matriz de fórmulas
// de cada rango («» = casilla vacía). null si la pestaña no tiene las filas de siempre.
// este, anterior y juntas: { hoja, formulas, valores } de A1:N60; las dos últimas pueden faltar. nombres: los de nombresDe.
function planPestana({ este, anterior, juntas, anio, mes, nombres = DE_LA_PRIMERA }) {
  const { formulas } = este;
  const suyas = filasDeInversion(este, mes);
  if (!suyas) return null;
  const { etiqueta, fondo, aportado, total, otras, otrosAportes } = suyas;
  if ([...otras, ...otrosAportes].some((f) => !etiqueta(f))) return null;

  const cambios = [];
  const poner = (hoja, rango, antes, despues) => cambios.push({ hoja, rango, antes: [].concat(antes).map((x) => (Array.isArray(x) ? x : [x])), despues });
  const A = lib.letraColumna(mes + 1);
  const previa = mes === 1 && anterior ? anterior : null;
  const nuevas = formulasDeInversion({ anio, mes, fondo, aportado, nombres, previsto: (m) => {
    const suyo = formulas[aportado - 1][m];
    // La de enero mira al año anterior, que desde ahora mirará aquí: se deja la cifra.
    return String(suyo).startsWith("=") && !(m === mes && previa) ? String(suyo).slice(1) : Number(este.valores[aportado - 1][m]) || 0;
  } });
  const trozo = (origen, f) => origen[f - 1].slice(mes);
  poner(este.hoja, `${A}${fondo}:N${aportado}`, [trozo(formulas, fondo), trozo(formulas, aportado)], nuevas);
  for (const f of [...otras, ...otrosAportes]) {
    const antes = trozo(formulas, f);
    if (antes.some((x) => x !== "")) poner(este.hoja, `${A}${f}:N${f}`, [antes], [antes.map(() => "")]);
  }
  if (previa) {
    // Una fila más o menos que esta, si solo una de las dos tiene la de los botes.
    const baja = (filaAportado(previa.formulas) || aportado) - aportado;
    const suya = (f) => previa.formulas[f + baja - 1][13];
    poner(previa.hoja, `N${fondo + baja}:N${aportado + baja}`, [[suya(fondo)], [suya(aportado)]], [[`='${este.hoja}'!B${fondo}`], [`='${este.hoja}'!B${aportado}`]]);
    for (const f of [...otras, ...otrosAportes]) if (suya(f) !== "") poner(previa.hoja, `N${f + baja}`, [[suya(f)]], [[""]]);
  }
  for (const h of [este, juntas].filter(Boolean)) {
    const suya = (f) => h.formulas[f - 1][0];
    if (h !== este && suya(aportado) !== formulas[aportado - 1][0]) continue;
    poner(h.hoja, `A${fondo}:A${aportado}`, [[suya(fondo)], [suya(aportado)]], ROTULOS);
    for (const f of otras) if (suya(f)) poner(h.hoja, `A${f}`, [[suya(f)]], [[`${suya(f)} (ahora en ${nombres.hoja})`]]);
  }
  return { cambios, fondo, aportado, total, columna: A, otras: otras.map((f) => String(formulas[f - 1][0]).trim()) };
}

// Lo mismo cuando no hay nada que perder: las filas de inversión de esa pestaña, desde ese mes, están vacías o a cero. Así se puede hacer sin
// preguntar. null si hay algo o si no son las de siempre. seguido: { hoja, fondo, aportado } del año anterior si ya está enlazado: este sigue de él.
// El rango que dice que ya está enlazada va el último: si se corta antes, se repite entera.
const esCero = (x) => x === "" || Number(String(x).replace(/^=/, "")) === 0;
function planSolo({ este, anterior = null, seguido = null, anio, mes, nombres = DE_LA_PRIMERA }) {
  const suyas = filasDeInversion(este, mes);
  if (!suyas) return null;
  const { fondo, aportado, total, otras, otrosAportes } = suyas;
  const { formulas } = este;
  if ([fondo, aportado, ...otras, ...otrosAportes].some((f) => !formulas[f - 1].slice(mes).every(esCero))) return null;
  const cambios = [];
  const poner = (hoja, rango, antes, despues) => { if (antes.some((f, i) => f.some((x, j) => x !== despues[i][j]))) cambios.push({ hoja, rango, antes, despues }); };
  if (!seguido && mes === 1 && anterior) {
    const f = filaAportado(anterior.formulas);
    if (!f) return null;
    const antes = [f - 1, f].map((n) => [anterior.formulas[n - 1][13]]);
    const despues = [fondo, aportado].map((n) => [`='${este.hoja}'!B${n}`]);
    if (!antes.every(([x], i) => esCero(x) || x === despues[i][0])) return null;
    poner(anterior.hoja, `N${f - 1}:N${f}`, antes, despues);
  }
  poner(este.hoja, `A${fondo}:A${aportado}`, [fondo, aportado].map((f) => [formulas[f - 1][0]]), ROTULOS);
  const deAntes = seguido && ((f) => `'${seguido.hoja}'!N${f}`);
  poner(este.hoja, `${lib.letraColumna(mes + 1)}${fondo}:N${aportado}`, [fondo, aportado].map((f) => formulas[f - 1].slice(mes)),
    formulasDeInversion({ anio, mes, fondo, aportado, nombres, previsto: (m) => (seguido && m === 1 ? deAntes(seguido.aportado) : 0), ...(seguido ? { inicio: deAntes(seguido.fondo) } : {}) }));
  return { cambios, fondo, aportado, total, otras: [] };
}

const estaEnlazada = (formulas, nombres = DE_LA_PRIMERA) => formulas.some((f) => String(f[13]).includes(`${nombres.en}!`) || String(f[13]).includes(`${nombres.tablas.evolucion}[`));

module.exports = { APORTACION, VENTA, INICIAL, CORRECCION, EXACTO, ESTIMADO, PENDIENTE, TABLAS, diaDe, serial, diaDeSerial, sumarDias, inicioUltimoMes, diaCorto, diaLargo, leerDia,
  limpiarIsin, esIsin, limpiarNombre, mismoNombre, leerSerie, aEuros, puntoEn, mejorBolsa, mismaClase, leerEstado, nombreLargo, nombreCorto, calcular, ponerPrecios, anotar, completarMovimiento,
  confirmarPendientes, diaReal, rehacerDesde, planEvolucion, rangoDesde, mesDeEnlace, planPestana, planSolo, filaAportado, estaEnlazada, nombresDe, juntar, diasEntre };

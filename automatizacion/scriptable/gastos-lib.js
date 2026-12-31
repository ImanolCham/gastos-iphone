// gastos-lib.js — lógica pura compartida por los scripts de Scriptable.
// No usa APIs de Scriptable: se prueba con Node (node --test scriptable/test/).

const VERSION = 1;
const SIN_CATEGORIA = "Sin categoría";
// No es un gasto (prueba, duplicado…): la fila se queda en el Excel, pero esta categoría no suma en ninguna pestaña.
const RECHAZADO = "Rechazado";
const INGRESO_EXTRA = "Ingreso extra";
// Configuración de un libro: quién lo usa y cómo se llaman sus pestañas. «soy» es la persona de este iPhone (1 o 2);
// persona2 vacía = una sola persona, sin nada compartido.
// iPhone recién instalado: apunta los pagos como de una sola persona hasta que se hace el alta.
const CONFIG_NUEVA = { persona1: "Yo", persona2: "", sufijo1: "I", sufijo2: "P", prefijoLimite2: "Persona2",
  hojasJuntos: {}, viajes: {}, soy: 1, completa: false };

function perfilDesde(config) {
  const segunda = config.soy === 2 && !!config.persona2;
  return {
    yo: segunda ? config.persona2 : config.persona1,
    otro: (segunda ? config.persona1 : config.persona2) || null,
    principal: config.persona1, // las filas sin «Quién» son suyas
    modo: segunda ? "persona2" : "persona1",
  };
}

// modo: "persona1", "persona2" o "juntos".
function hojaDe(config, modo, anio) {
  if (modo === "persona1") return `${anio} ${config.sufijo1}`;
  if (modo === "persona2") return `${anio} ${config.sufijo2}`;
  return (config.hojasJuntos || {})[anio] || `${anio} ${config.sufijo1} + ${anio} ${config.sufijo2}`;
}

// Campo Parameter del widget → modo, o null para la pestaña propia. Con una sola persona siempre es la propia.
function modoWidget(config, parametro) {
  const p = normalizarComercio(parametro);
  if (!p || !config.persona2) return null;
  if (p === "COMPARTIDA" || p === "JUNTOS") return "juntos";
  if (p === normalizarComercio(config.persona2)) return "persona2";
  if (p === normalizarComercio(config.persona1)) return "persona1";
  return null;
}

// nombres: lo que dicen las celdas con nombre del libro. El primer libro no las tiene: su configuración («original») la
// deja en el iPhone su instalador (gastos-perfil).
function configDesdeLibro(nombres, hojas, original = null) {
  const ficha = nombres.FichaGastos ? JSON.parse(nombres.FichaGastos) : null; // solo en un Excel adaptado (automatizacion/adaptar)
  const texto = (v) => String(v === null || v === undefined ? "" : v).trim();
  const hojasJuntos = {};
  for (const h of ficha ? [] : hojas || []) {
    const m = h.match(/^(\d{4})\b.*\+/);
    if (m && !hojasJuntos[m[1]]) hojasJuntos[m[1]] = h;
  }
  const persona1 = texto(nombres.Persona1);
  if (!persona1 && "Persona1" in nombres) throw new Error("Escribe tu nombre en la hoja «Empezar» del Excel y repite el alta.");
  if (!persona1 && !original) throw new Error("Al Excel le falta la celda con tu nombre (Persona1): no puedo saber de quién es.");
  if (!persona1) return Object.assign({}, original, { hojasJuntos: Object.assign({}, original.hojasJuntos, hojasJuntos) });
  const persona2 = texto(nombres.Persona2);
  if (normalizarComercio(persona1) === normalizarComercio(persona2)) {
    throw new Error("En el Excel, Persona1 y Persona2 tienen el mismo nombre. Pon nombres distintos.");
  }
  return Object.assign({}, CONFIG_NUEVA, { persona1, persona2, hojasJuntos, completa: true,
    sufijo1: texto(nombres.SufijoPersona1) || "I", sufijo2: texto(nombres.SufijoPersona2) || "P" }, ficha ? { ficha } : {});
}

// Id. de recurso de Graph para un enlace de compartir: «u!» + base64url sin relleno.
function codificarEnlace(enlace) {
  return "u!" + btoa(String(enlace).trim()).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const CATEGORIAS_CASA = ["Compra comida", "Limpieza", "Cosas de la casa"];
const CATEGORIAS_REPARTO = ["Ocio", "Extras", "Viajes"];
const CATEGORIAS_MENU = ["Compra comida", "Limpieza", "Cosas de la casa", "Ocio", "Extras", "Viajes",
  "Gasolina", "Transporte", "Ropa", "Cuidado personal", "Peluquería"];
const CATEGORIAS_APARTE = ["Viajes"]; // se apuntan, pero no cuentan en el gasto del mes
let equivale = {}; // categoría de siempre → la suya, en un Excel adaptado: para aprovechar las reglas iniciales
const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO",
  "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
// El orden importa: los símbolos de varias letras antes que "$"
const SIMBOLOS = [["R$", "BRL"], ["CA$", "CAD"], ["C$", "CAD"], ["AU$", "AUD"], ["A$", "AUD"], ["NZ$", "NZD"], ["HK$", "HKD"],
  ["MX$", "MXN"], ["S$", "SGD"], ["US$", "USD"], ["лв", "BGN"], ["zł", "PLN"], ["Kč", "CZK"], ["Ft", "HUF"], ["Fr", "CHF"],
  ["₾", "GEL"], ["₺", "TRY"], ["₹", "INR"], ["฿", "THB"], ["₪", "ILS"], ["₫", "VND"], ["€", "EUR"], ["£", "GBP"],
  ["¥", "JPY"], ["₩", "KRW"], ["$", "USD"]];

const MONEDAS = [...new Set(["EUR", "USD", "GBP", "JPY", ...SIMBOLOS.map(([, m]) => m)])];

function redondear(n) {
  return Math.round(n * 100) / 100;
}

function parseNumero(texto) {
  if (typeof texto === "number") return texto;
  // El punto pegado a unas letras es de la abreviatura de la moneda («Fr. 14.30», «14.30 Fr.»), no un separador.
  let s = String(texto).replace(/\p{L}+\.?/gu, "").replace(/[^\d,.-]/g, "");
  const coma = s.lastIndexOf(",");
  const punto = s.lastIndexOf(".");
  if (coma >= 0 && punto >= 0) {
    const decimal = coma > punto ? "," : ".";
    const miles = decimal === "," ? "." : ",";
    s = s.split(miles).join("").replace(decimal, ".");
  } else if (coma >= 0 || punto >= 0) {
    // Con un solo tipo de separador son miles si agrupa de tres en tres («1.234»); si no, decimales («15,7333» de la calculadora).
    const separador = coma >= 0 ? "," : ".";
    const [entero, ...grupos] = s.split(separador);
    const miles = grupos.length > 1 || (/^-?[1-9]\d{0,2}$/.test(entero) && grupos[0].length === 3);
    s = miles ? s.split(separador).join("") : s.replace(separador, ".");
  }
  const n = Number(s);
  if (s === "" || s === "-" || !isFinite(n)) throw new Error(`Importe no reconocido: ${texto}`);
  return n;
}

function detectarMoneda(texto) {
  const iso = String(texto).toUpperCase().match(/\b([A-Z]{3})\b/);
  if (iso) return iso[1];
  // Los de letras van en orden: «US$» contiene «S$», así que se exige que no haya otra letra delante.
  for (const [simbolo, codigo] of SIMBOLOS) {
    const i = String(texto).indexOf(simbolo);
    if (i >= 0 && !(/^\p{L}/u.test(simbolo) && /\p{L}/u.test(String(texto).charAt(i - 1)))) return codigo;
  }
  // Mejor «Revisar importe» que contar 100 kr como 100 €.
  const resto = String(texto).replace(/euros?/gi, "").match(/[^\d\s\p{Cf}.,'’+\-\u2212]+/u);
  if (resto) throw new Error(`Moneda no reconocida: ${resto[0]}`);
  return "EUR";
}

function parseImporte(texto) {
  if (typeof texto === "number") return { importe: redondear(texto), moneda: "EUR" };
  return { importe: redondear(parseNumero(texto)), moneda: detectarMoneda(texto) };
}

function normalizarComercio(texto) {
  return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function claveRegla(texto) {
  return normalizarComercio(texto).split(" ").filter((p) => p && !/\d/.test(p)).join(" ");
}

function suCategoria(categoria) {
  return CATEGORIAS_MENU.includes(categoria) ? categoria : equivale[categoria] || categoria;
}

function buscarSugerencia(reglas, comercio) {
  const n = ` ${claveRegla(comercio)} `;
  const claves = Object.keys(reglas || {}).sort((a, b) => b.length - a.length);
  for (const clave of claves) if (clave && n.includes(` ${clave} `)) return suCategoria(reglas[clave]);
  return null;
}

function recordarCategoria(reglas, comercio, categoria) {
  const copia = Object.assign({}, reglas || {});
  const clave = claveRegla(comercio);
  if (clave && categoria !== SIN_CATEGORIA && categoria !== RECHAZADO) copia[clave] = categoria;
  return copia;
}

function esCasa(categoria) {
  return CATEGORIAS_CASA.includes(categoria);
}

function necesitaReparto(categoria) {
  return CATEGORIAS_REPARTO.includes(categoria);
}

// Pago eliminado: no se apunta en el Excel, y si ya estaba (sin categoría) se borra de su fila.
// Su archivo se queda en el iPhone para que el original sin contestar no vuelva a enviarse.
function eliminar(pago) {
  return Object.assign({}, pago, { categoria: RECHAZADO, eliminado: true }, repartoPorDefecto(RECHAZADO));
}

// ¿Se pregunta «¿Cómo lo reparto?»? Con Apple Pay, solo en ocio, extras y viajes; al añadir a mano, en todo lo que
// no sea casa (siempre a medias entre los dos) ni un ingreso, ni lo que aún no tiene categoría.
function permiteReparto(categoria, manual) {
  if (!manual) return necesitaReparto(categoria);
  return !esCasa(categoria) && ![INGRESO_EXTRA, SIN_CATEGORIA, RECHAZADO].includes(categoria);
}

// Algunas gasolineras avisan con 0 € antes de repostar, y otros pagos llegan sin importe.
function faltaImporte(p) {
  return p.origen === "Apple Pay" && !p.importe;
}

// Lo pagado con una tarjeta de transporte (viajes y compras) ya se contó al recargarla con la tarjeta del banco.
function esTarjetaTransporte(tarjeta) {
  return /\b(suica|pasmo|icoca)\b/i.test(String(tarjeta || ""));
}

// Sin preguntar solo si el reparto no depende de con quién pagas (Ocio, Extras y Viajes se preguntan siempre)
// y el comercio coincide entero con uno ya confirmado: el parecido (p. ej. «DIA» en «CAFETERIA DEL DIA») solo sugiere.
function categoriaAutomatica(reglas, comercio, moneda) {
  if (moneda && moneda !== "EUR") return null;
  const categoria = suCategoria((reglas || {})[claveRegla(comercio)]);
  if (!categoria || !CATEGORIAS_MENU.includes(categoria) || necesitaReparto(categoria)) return null;
  return categoria;
}

const OTRO_REPARTO = " · otro reparto…";
const DIAS_USOS = 120;
const USOS_MINIMOS = 2;
const MAXIMO_RAPIDAS = 4;
const MAXIMO_DIRECTAS = 3;

// Una categoría con su reparto, para elegirla de un toque: { etiqueta, categoria, reparto }, con reparto null si es el normal.
function opcionDirecta(r, otro, manual) {
  const normal = repartoPorDefecto(r.categoria, !otro);
  return !permiteReparto(r.categoria, manual) && r.reparto === normal.reparto && r.personas === normal.personas
    ? { etiqueta: r.categoria, categoria: r.categoria, reparto: null }
    : { etiqueta: etiquetaReparto(r, otro), categoria: r.categoria, reparto: r };
}

// Al añadir desde una barra del widget: lo que se apunta de un toque. Cada categoría de la barra con el reparto que más usas en
// ella y, si caben, sus otros repartos.
function opcionesBarra(categorias, rapidas, otro) {
  const suyas = categorias.map(categoriaActual).filter((c) => CATEGORIAS_MENU.includes(c));
  const normales = suyas.flatMap((categoria) => (permiteReparto(categoria, true)
    ? ["todo", ...(otro ? ["medias", "suyo"] : [])].map((o) => ({ categoria, ...repartoDesdeOpcion(o, { otro }) }))
    : [{ categoria, ...repartoPorDefecto(categoria, !otro) }]));
  const opciones = rapidas.map(conCategoriaActual).filter((r) => suyas.includes(r.categoria) && repartoVale(r, otro)).concat(normales)
    .map((r) => opcionDirecta(r, otro, true))
    .filter((o, i, todas) => todas.findIndex((x) => x.etiqueta === o.etiqueta) === i);
  const primeras = opciones.filter((o, i) => opciones.findIndex((x) => x.categoria === o.categoria) === i);
  return primeras.concat(opciones.filter((o) => !primeras.includes(o))).slice(0, MAXIMO_DIRECTAS);
}

// Menú de categorías: [{ etiqueta, categoria, reparto }], con reparto null si es el normal o si aún hay que preguntarlo.
// Arriba, lo que se resuelve de un toque: lo de la última vez en ese sitio (ultimo, o sugerida si solo se sabe la categoría)
// y lo que más repites (rapidas). Debajo, el resto en su orden de siempre.
function opcionesMenu({ sugerida = null, ultimo = null, rapidas = [], manual = false, otro = null } = {}) {
  const todas = manual ? CATEGORIAS_MENU.concat([INGRESO_EXTRA]) : CATEGORIAS_MENU;
  const sola = (categoria, detalle = "") => ({ etiqueta: categoria + detalle, categoria, reparto: null });
  const arriba = [];
  const clave = (o) => (o.reparto ? o.etiqueta : o.categoria);
  const poner = (o) => { if (!arriba.some((x) => clave(x) === clave(o))) arriba.push(o); };
  const primera = ultimo ? opcionDirecta(ultimo, otro, manual) : sugerida ? sola(sugerida) : null;
  if (primera && todas.includes(primera.categoria)) {
    poner(primera.reparto ? primera : sola(primera.categoria, " (última vez)"));
    if (primera.reparto && permiteReparto(primera.categoria, manual)) poner(sola(primera.categoria, OTRO_REPARTO));
  }
  for (const r of rapidas.map(conCategoriaActual).filter((x) => repartoVale(x, otro)).slice(0, MAXIMO_RAPIDAS)) poner(opcionDirecta(r, otro, manual));
  const conReparto = new Set(arriba.map((o) => o.categoria));
  for (const c of todas) poner(sola(c, conReparto.has(c) && permiteReparto(c, manual) ? OTRO_REPARTO : ""));
  return arriba;
}

// Las combinaciones de categoría y reparto que repites, de más a menos, según tus filas de Movimientos.
function masUsadas(tabla, ahora, quien = "", principal = quien) {
  const hoy = serialExcel(ahora);
  const veces = new Map();
  for (const f of tabla) {
    if (!f.id || typeof f.fecha !== "number" || f.fecha > hoy || f.fecha < hoy - DIAS_USOS || (f.quien || principal) !== quien) continue;
    const { categoria, reparto, personas, otra_incluida } = pagoDesdeFila(f);
    if (!CATEGORIAS_MENU.includes(categoria) || reparto === "Mi parte fija") continue; // esa cantidad cambia cada vez
    const clave = JSON.stringify({ categoria, reparto, personas, otra_incluida });
    veces.set(clave, (veces.get(clave) || 0) + 1);
  }
  return [...veces].filter(([, n]) => n >= USOS_MINIMOS).sort((a, b) => b[1] - a[1]).map(([clave]) => JSON.parse(clave));
}

const USOS_SITIO = 3;
const MAXIMO_SITIOS = 8;

// Los sitios donde más apuntas, para ponerlos de un toque: [{ comercio, categoria, reparto, personas, otra_incluida, importe }]. Primero los que
// apuntas a mano, que los de Apple Pay ya vienen puestos. importe: si las últimas veces ha sido siempre el mismo; si no, null.
function sitiosDeSiempre(tabla, ahora, quien = "", principal = quien) {
  const hoy = serialExcel(ahora);
  const sitios = new Map();
  for (const f of tabla) {
    if (!f.id || typeof f.fecha !== "number" || f.fecha > hoy || f.fecha < hoy - DIAS_USOS || (f.quien || principal) !== quien || f.origen === "Gasto fijo") continue;
    const p = pagoDesdeFila(f);
    const clave = claveRegla(p.comercio);
    if (!clave || !(p.importe > 0) || p.moneda !== "EUR" || !CATEGORIAS_MENU.includes(p.categoria) || clave === claveRegla(p.categoria) || p.reparto === "Mi parte fija") continue;
    sitios.set(clave, (sitios.get(clave) || []).concat([{ ...p, fecha: f.fecha }]));
  }
  const aMano = (veces) => veces.filter((p) => p.origen !== "Apple Pay").length;
  return [...sitios.values()].filter((veces) => veces.length >= USOS_SITIO).sort((a, b) => aMano(b) - aMano(a) || b.length - a.length).slice(0, MAXIMO_SITIOS).map((veces) => {
    const orden = veces.sort((a, b) => b.fecha - a.fecha);
    const combinacion = ({ categoria, reparto, personas, otra_incluida }) => JSON.stringify({ categoria, reparto, personas, otra_incluida });
    const cuantas = (c) => orden.filter((p) => combinacion(p) === c).length;
    const [comun] = [...new Set(orden.map(combinacion))].sort((a, b) => cuantas(b) - cuantas(a)); // si empatan, la última
    const iguales = orden.slice(0, USOS_SITIO).every((p) => p.importe === orden[0].importe);
    return { comercio: orden[0].comercio.trim(), ...JSON.parse(comun), importe: iguales ? orden[0].importe : null };
  });
}

// solo: el libro es de una persona, así que la casa no se divide.
function repartoPorDefecto(categoria, solo = false) {
  if (esCasa(categoria) && !solo) return { reparto: "Casa", personas: 2, otra_incluida: true, mi_parte_fija: null };
  return { reparto: "Todo mío", personas: 1, otra_incluida: false, mi_parte_fija: null };
}

// «Todo de Ana», apuntado desde el iPhone de Luis: en el Excel es una fila como las que apunta ella, con su nombre en «Quién»
// y «Todo mío». Así cuenta solo en su pestaña sin tocar ninguna fórmula.
const DE_OTRO = "Todo de ";

// De quién es la fila de un pago apuntado en el iPhone de «quien».
function titular(pago, quien) {
  const reparto = String(pago.reparto || "");
  return reparto.startsWith(DE_OTRO) ? reparto.slice(DE_OTRO.length) : quien;
}

function repartoDesdeOpcion(opcion, datos = {}) {
  if (opcion === "todo") return { reparto: "Todo mío", personas: 1, otra_incluida: false, mi_parte_fija: null };
  if (opcion === "medias") return { reparto: datos.otro ? `Con ${datos.otro}` : "A medias", personas: 2, otra_incluida: true, mi_parte_fija: null };
  if (opcion === "suyo") return { reparto: DE_OTRO + datos.otro, personas: 1, otra_incluida: false, mi_parte_fija: null };
  if (opcion === "varios") {
    const personas = parseInt(datos.personas, 10);
    if (!(personas >= 2)) throw new Error("Tienen que ser al menos 2 personas");
    return { reparto: "Entre N", personas, otra_incluida: !!datos.otraIncluida, mi_parte_fija: null };
  }
  if (opcion === "fija") {
    return { reparto: "Mi parte fija", personas: 1, otra_incluida: false, mi_parte_fija: parseNumero(datos.miParte) };
  }
  throw new Error(`Opción de reparto desconocida: ${opcion}`);
}

// ¿Sigue valiendo un reparto guardado? Solo con la misma pareja.
function repartoVale(r, otro) {
  return !(r.otra_incluida && !otro) && !(/^Con /.test(r.reparto) && r.reparto !== `Con ${otro}`);
}

// Categoría y reparto de la última vez en ese comercio, si siguen valiendo; con categoria, solo si era esa.
function repartoRecordado(repartos, comercio, otro, categoria = null) {
  const suyo = (repartos || {})[claveRegla(comercio)];
  const r = suyo && Object.assign({}, suyo, { categoria: categoriaActual(suyo.categoria) });
  return r && (!categoria || r.categoria === categoria) && repartoVale(r, otro) ? r : null;
}

// «Pongo mi parte» no se recuerda: la cantidad cambia cada vez. Lo de la otra persona tampoco: por voz se le apuntaría sin preguntar.
function recordarReparto(repartos, comercio, pago) {
  const clave = claveRegla(comercio);
  if (!clave || pago.reparto === "Mi parte fija" || titular(pago, null)) return repartos || {};
  const { categoria, reparto, personas, otra_incluida } = pago;
  return Object.assign({}, repartos, { [clave]: { categoria, reparto, personas, otra_incluida } });
}

function etiquetaReparto(r, otro) {
  if (r.reparto === "Entre N") return `${r.categoria} · entre ${r.personas}${r.otra_incluida ? `, con ${otro}` : ""}`;
  if (titular(r, null)) return `${r.categoria} · todo de ${otro}`;
  return `${r.categoria} · ${r.reparto === "Todo mío" ? "todo mío" : `a medias con ${otro}`}`;
}

function calcularPartes(pago) {
  const importe = Number(pago.importe) || 0;
  if (titular(pago, null)) return { miParte: 0, parteOtra: importe };
  if (esCasa(pago.categoria) && pago.personas !== 1) return { miParte: importe / 2, parteOtra: importe / 2 };
  if (pago.mi_parte_fija !== null && pago.mi_parte_fija !== undefined) {
    return { miParte: Number(pago.mi_parte_fija), parteOtra: 0 };
  }
  const n = Math.max(1, parseInt(pago.personas, 10) || 1);
  return { miParte: importe / n, parteOtra: pago.otra_incluida ? importe / n : 0 };
}

// El pago con otro importe. Si alguien puso su parte a mano se queda como estaba, con el signo del total: no puede ser más que él.
function conImporte(pago, importe) {
  const fija = pago.mi_parte_fija;
  if (fija === null || fija === undefined) return { ...pago, importe };
  if (Math.abs(fija) > Math.abs(importe)) throw new Error(`Tu parte (${formatoImporte(Math.abs(fija), pago.moneda || "EUR")}) no puede ser más que el total. Cambia antes cómo se reparte.`);
  return { ...pago, importe, mi_parte_fija: importe < 0 ? -Math.abs(fija) : Math.abs(fija) };
}

function dos(n) {
  return String(n).padStart(2, "0");
}

function generarId(fecha, aleatorio) {
  const d = fecha;
  return `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}-` +
    `${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}-` +
    String(Math.floor(aleatorio * 10000)).padStart(4, "0");
}

function mesDe(fecha) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}`;
}

function prefijoMes(fecha) {
  return `${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}`;
}

function construirPago(c) {
  return {
    version: VERSION, id: c.id, fecha: c.fecha.toISOString(), comercio: c.comercio, importe: c.importe,
    moneda: c.moneda, importe_texto: c.importe_texto || "", categoria: c.categoria, reparto: c.reparto,
    personas: c.personas, otra_incluida: c.otra_incluida, mi_parte_fija: c.mi_parte_fija,
    origen: c.origen, tarjeta: c.tarjeta || "",
  };
}

// ---- Un gasto repartido en varios meses: una fila por mes, el mismo día (o el último, si el mes es más corto).
const MAXIMO_MESES = 12;

function sePuedeRepartir(p) {
  return !!p.importe && (p.moneda || "EUR") === "EUR" && !faltaCategoria(p);
}

// La primera parte sigue siendo el mismo pago y se lleva los céntimos que sobren.
function repartirEnMeses(pago, meses, aleatorio = Math.random) {
  const f = new Date(pago.fecha);
  const partir = (total) => {
    const centimos = Math.round(total * 100);
    const parte = Math.trunc(centimos / meses);
    return Array.from({ length: meses }, (_, i) => (i ? parte : centimos - parte * (meses - 1)) / 100);
  };
  const importes = partir(pago.importe);
  const fijas = pago.mi_parte_fija === null || pago.mi_parte_fija === undefined ? null : partir(pago.mi_parte_fija);
  return importes.map((importe, i) => {
    const ultimoDia = new Date(f.getFullYear(), f.getMonth() + i + 1, 0).getDate();
    const fecha = i ? new Date(f.getFullYear(), f.getMonth() + i, Math.min(f.getDate(), ultimoDia), f.getHours(), f.getMinutes(), f.getSeconds()) : f;
    const parte = Object.assign({}, pago, { id: i ? generarId(fecha, aleatorio()) : pago.id, fecha: fecha.toISOString(), importe,
      mi_parte_fija: fijas ? fijas[i] : null,
      nota: [`Parte ${i + 1} de ${meses} (${formatoImporte(pago.importe, pago.moneda)})`, pago.nota].filter(Boolean).join("; ") });
    if (i) delete parte.enExcel; // las demás son filas nuevas
    return parte;
  });
}

function fusionarPagos(lista) {
  const porId = new Map();
  for (const p of lista || []) {
    const actual = porId.get(p.id);
    if (!actual || (actual.provisional && !p.provisional)) porId.set(p.id, p);
  }
  return Array.from(porId.values(), (p) => (deAntes[p.categoria] ? Object.assign({}, p, { categoria: deAntes[p.categoria] }) : p));
}

function formatoNumero(n, decimales) {
  const cifra = Math.abs(n).toFixed(decimales);
  const signo = n < 0 && Number(cifra) ? "-" : ""; // -0,3 sin decimales es 0, no -0
  const [entero, dec] = cifra.split(".");
  return signo + entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (dec ? `,${dec}` : "");
}

function formatoImporte(importe, moneda) {
  if (importe === null || importe === undefined) return "¿importe?";
  const texto = formatoNumero(importe, Number.isInteger(importe) ? 0 : 2);
  return !moneda || moneda === "EUR" ? `${texto} €` : `${texto} ${moneda}`;
}

function textoConfirmacion(p, otro = null) {
  let texto = `✓ ${formatoImporte(p.importe, p.moneda)} · ${p.categoria}`;
  if (esCasa(p.categoria) && p.personas !== 1) return `${texto} · casa (mitad cada uno)`;
  if (titular(p, null)) return `${texto} · ${p.categoria === INGRESO_EXTRA ? "" : "todo "}de ${titular(p, null)}`;
  if (p.reparto && p.reparto !== "Todo mío") {
    const { miParte, parteOtra } = calcularPartes(p);
    texto += ` · tú ${formatoImporte(redondear(miParte), p.moneda)}`;
    if (parteOtra > 0) texto += `, ${otro || "la otra persona"} ${formatoImporte(redondear(parteOtra), p.moneda)}`;
  }
  return texto;
}

function nombreMes(mes) {
  const [anio, m] = mes.split("-");
  return `${MESES[Number(m) - 1]} ${anio}`;
}

// Hora de las cifras del widget. Fija y no «hace 5 min»: si iOS deja de redibujarlo, ese texto se queda mintiendo.
function horaDatos(isoGenerado, ahora) {
  if (!isoGenerado) return "sin datos";
  const d = new Date(isoGenerado);
  const hora = `${dos(d.getHours())}:${dos(d.getMinutes())}`;
  return d.toDateString() === ahora.toDateString() ? hora : `${dos(d.getDate())}/${dos(d.getMonth() + 1)} ${hora}`;
}

// Abre el panel tal como diga estado: { pestana, modo, mes }, o en lo que se va a hacer: { apuntar: [categorías] }, { editar: id }, { revisar: true } o
// { ajuste: pantalla }.
const enlacePanel = (estado) => `scriptable:///run?scriptName=Gastos-Panel&en=${encodeURIComponent(JSON.stringify(estado))}`;
const EN_EL_PANEL = { "Gastos-Pausa": { ajuste: "pausa" }, "Gastos-Actualizar": { ajuste: "actualizar" }, "Gastos-Invertir": { pestana: "inversiones" }, "Gastos-Revisar": { revisar: true } };
// Lo que abre un aviso (motivoParada). El alta y conectar, que tienen pantallas de Microsoft, son su propio script.
const enlaceAviso = (script) => (EN_EL_PANEL[script] ? enlacePanel(EN_EL_PANEL[script]) : `scriptable:///run?scriptName=${script}`);

// Por qué no se ha podido leer el Excel: { texto, script } con el script que lo arregla, o sin script si se arregla solo.
function motivoParada(error, dadoDeAlta = true) {
  const codigo = error && error.codigo;
  const estado = error && error.estado;
  if (!dadoDeAlta || codigo === "libro") return { texto: "Falta el alta · Toca para hacerla", script: "Gastos-Alta" };
  if (codigo === "sesion") return { texto: "Sesión caducada · Toca para conectar", script: "Gastos-Anadir" };
  if (codigo === "pausa") return { texto: "En pausa · Toca para reanudar", script: "Gastos-Pausa" };
  if (codigo === "pestana") return { texto: `Al Excel le falta la pestaña «${error.pestana}»`, script: null, siempre: true };
  if (estado === 404) return { texto: "No encuentro el Excel · Toca para elegirlo", script: "Gastos-Alta" };
  if (estado === 401 || estado === 403) return { texto: "Sin permiso en el Excel · Toca", script: "Gastos-Alta" };
  if (codigo === "red") return { texto: "Sin conexión · Se reintenta solo", script: null };
  if (codigo === "acceso") return { texto: "Microsoft no responde bien · Se reintenta solo", script: null };
  if (codigo === "tiempo") return { texto: "El Excel tarda en responder · Se reintenta solo", script: null };
  if (estado) return { texto: `El Excel da error ${estado} · Se reintenta solo`, script: null };
  return { texto: `Error: ${String((error && error.message) || error).slice(0, 60)}`, script: null };
}

// Filas de una tabla que no están igual en la otra, contando las repetidas. Los números, sin los restos del redondeo.
function filasQueFaltan(antes, despues) {
  const clave = (f) => JSON.stringify(f.map((v) => (typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v === null || v === undefined ? "" : v)));
  const quedan = new Map();
  for (const f of despues) quedan.set(clave(f), (quedan.get(clave(f)) || 0) + 1);
  return antes.filter((f) => {
    const n = quedan.get(clave(f)) || 0;
    quedan.set(clave(f), n - 1);
    return n <= 0;
  });
}

const MINUTOS_AVISO_PARADA = 60;

// Lo que exige hacer algo se avisa siempre; un corte pasajero, solo si las cifras ya son viejas.
function avisoParada(motivo, isoGenerado, ahora) {
  if (!motivo) return null;
  const viejas = !isoGenerado || ahora - new Date(isoGenerado) > MINUTOS_AVISO_PARADA * 60000;
  return motivo.script || motivo.siempre || viejas ? motivo : null;
}

// El semáforo de una barra según lo que lleva de su límite. La página lo pinta con sus colores; los widgets, con los de colorBarra.
function nivelBarra(ratio) {
  return ratio < 0.8 ? "holgado" : ratio <= 1 ? "justo" : "pasado";
}
function colorBarra(ratio) {
  return { holgado: "#2E8B57", justo: "#D08A1E", pasado: "#C0392B" }[nivelBarra(ratio)];
}

// Barras del widget: clave del resumen, etiqueta, categorías de tblMov que suman, filas del Excel (FILAS_RESUMEN) y límite por defecto.
const BARRAS = [
  { clave: "ocio", etiqueta: "Ocio", categorias: ["Ocio"], filas: ["ocio"], limite: 200 },
  { clave: "ropa", etiqueta: "Ropa", categorias: ["Ropa"], filas: ["ropa"], limite: 50 },
  { clave: "comida", etiqueta: "Comida", categorias: ["Compra comida"], filas: ["comida"], limite: 75 },
  { clave: "hogar", etiqueta: "Hogar", categorias: ["Limpieza", "Cosas de la casa"], filas: ["hogar"], limite: 50 },
  { clave: "transporte", etiqueta: "Coche y transp.", categorias: ["Gasolina", "Transporte"], filas: ["gasolina", "coche"], limite: 110 },
  { clave: "extras", etiqueta: "Extras", categorias: ["Extras"], filas: ["extras"], limite: 50 },
  { clave: "cuidado", etiqueta: "Cuidado", categorias: ["Cuidado personal", "Peluquería"], filas: ["cuidado", "peluqueria"], limite: 30 },
  { clave: "fijos", etiqueta: "Fijos", categorias: [], filas: ["alquiler", "wifi", "luz", "movil"], limite: 170 },
];

// Viajes al extranjero: partidas por las que se pregunta. La moneda → nombre del viaje va en la configuración.
const PARTIDAS_VIAJE = ["Transporte", "Comida", "Ocio", "Alojamiento", "Regalos", "Otros"];

function viajeDeMoneda(moneda, viajes) {
  return (viajes || {})[moneda] || null;
}

// Los pagos que faltan en lo último que se leyó del Excel: los que esperan en el iPhone y los que se enviaron después (yaEnviado), que si no
// desaparecerían hasta volver a leerlo. resumen.quitados: los que entonces ya se habían enviado y no contaban, porque se borraron a propósito.
// resumen.ajenos: de esos, los que seguían en él como de la otra persona; si después se han cambiado, vuelven a contar.
function sinLeer(pagos, enviados, resumen, ahora) {
  const { quitados, ajenos, generado } = resumen || {}; // lo guardado por una versión anterior no lo dice
  const devuelto = (p) => (ajenos || []).includes(p.id) && p.correccion > generado;
  const despues = (p) => !!quitados && (!quitados.includes(p.id) || devuelto(p)) && p.id.startsWith(prefijoMes(ahora)) && mesDe(new Date(p.fecha)) === mesDe(ahora);
  return pagos.map((p) => (!estaEnviado(p, (enviados || {})[p.id]) ? p : despues(p) ? Object.assign({}, p, { yaEnviado: true }) : null)).filter(Boolean);
}

// pagos: los de sinLeer.
function totalesWidget(resumen, pagos, mes) {
  const r = resumen && resumen.mes === mes ? resumen : null;
  const ultimo = resumen || {}; // al empezar un mes, hasta que se lee: los límites y el objetivo son los de siempre, no los de fábrica
  const numero = (v) => (v === null || v === undefined ? 0 : Number(v));
  const t = {
    mes, sinResumen: !r, generado: r ? r.generado : null,
    ingresos: r ? numero(r.ingresos) : 0,
    gastos: r ? numero(r.gastos) : 0,
    sinCategoria: r ? numero(r.sin_categoria) : 0,
    pendientes: 0,
    ritmo: (r && r.ritmo) || null, objetivo: objetivoAhorro(ultimo.objetivo),
    comparado: (r && r.comparado) || null, filas: (r && r.filas) || {}, porEnviar: {}, // por fila del Excel, y por categoría lo que aún no está en él
  };
  for (const b of BARRAS) {
    const x = ultimo[b.clave] || {};
    const limite = x.limite === null || x.limite === undefined ? NaN : Number(x.limite);
    t[b.clave] = { gastado: r ? numero(x.gastado) : 0, limite: Number.isFinite(limite) ? limite : b.limite }; // 0: sin límite
  }
  const incluidos = new Set(r ? r.incluidos || [] : []);
  for (const p of fusionarPagos(pagos)) {
    if (p.eliminado || !p.fecha || mesDe(new Date(p.fecha)) !== mes || incluidos.has(p.id)) continue;
    if (!p.yaEnviado) t.pendientes += 1;
    if (p.categoria === SIN_CATEGORIA) {
      t.sinCategoria += 1;
      continue; // en el aire: no cuenta en ningún sitio hasta que se clasifique
    }
    if ((p.moneda && p.moneda !== "EUR") || p.importe === null || p.importe === undefined) continue;
    if (p.categoria === INGRESO_EXTRA) {
      t.ingresos += calcularPartes(p).miParte;
      continue;
    }
    if (CATEGORIAS_APARTE.includes(p.categoria) || p.categoria === RECHAZADO) continue;
    const { miParte } = calcularPartes(p);
    t.gastos += miParte;
    t.porEnviar[p.categoria] = (t.porEnviar[p.categoria] || 0) + miParte;
    for (const b of BARRAS) if (b.categorias.includes(p.categoria)) t[b.clave].gastado += miParte;
  }
  t.ahorroPct = t.ingresos > 0 ? ((t.ingresos - t.gastos) / t.ingresos) * 100 : null;
  return t;
}

// Al apuntar un gasto: si su barra va por el 80 % del límite o más, cómo queda; si no, null.
function avisoLimite(resumen, pagos, pago, enviados, ahora) {
  const mes = mesDe(ahora);
  const b = BARRAS.find((x) => x.categorias.includes(pago.categoria));
  if (!b || !resumen || resumen.mes !== mes || mesDe(new Date(pago.fecha)) !== mes) return null;
  if (pago.eliminado || titular(pago, null) || !(pago.importe > 0) || (pago.moneda && pago.moneda !== "EUR")) return null;
  const cuentan = pagos.filter((p) => p.id === pago.id).concat(sinLeer(pagos.filter((p) => p.id !== pago.id), enviados, resumen, ahora));
  const { gastado, limite } = totalesWidget(resumen, cuentan, mes)[b.clave];
  if (!(limite > 0) || gastado < limite * 0.8) return null;
  const euros = (n) => formatoImporte(Math.round(n), "EUR");
  return Math.round(gastado) > Math.round(limite) ? `Llevas ${euros(gastado)} de ${euros(limite)} en ${b.etiqueta}`
    : `Te quedan ${euros(limite - gastado)} de ${b.etiqueta} este mes`;
}

// A este paso, cómo acabará el mes. hoy: el día de hoy (null si no es el mes en curso); diasMes: los que tiene el mes; gastos: lo gastado hasta ahora;
// tope: lo máximo que se puede gastar para ahorrar lo que se quería (0 si no hay ingresos); fijos: [{ dia, parte }] en euros, tu parte de cada uno.
// Los fijos se cuentan aparte: los que ya han llegado ya están en lo gastado y los que faltan se suman enteros, y solo el resto se proyecta al ritmo
// de los días pasados. Hasta el día 5 no se dice cifra. Sin dependencias: también se ejecuta dentro de la página del panel.
function ritmoDelMes({ hoy, diasMes, gastos, tope, fijos }) {
  if (!(hoy >= 1) || !(diasMes >= 28) || hoy > diasMes) return null;
  if (hoy < 5) return { como: "pronto" };
  if (!(gastos > 0)) return { como: "sinGastos" };
  const lista = fijos || [];
  const suma = (xs) => xs.reduce((s, f) => s + (Number(f.parte) || 0), 0);
  const pagados = suma(lista.filter((f) => Math.min(f.dia, diasMes) <= hoy));
  const variable = Math.max(0, gastos - pagados);
  const final = Math.ceil(Math.max(gastos, suma(lista) + (variable / hoy) * diasMes) - 1e-6); // hacia arriba: nunca se promete ahorro que no hay
  if (!(tope > 0)) return { como: "ritmo", final, cmp: null };
  const resto = tope - final;
  return { como: "ritmo", final, cmp: resto >= 1 ? { tipo: "debajo", cuanto: Math.floor(resto) } : resto <= -1 ? { tipo: "encima", cuanto: Math.ceil(-resto) } : { tipo: "justo", cuanto: 0 } };
}

// La frase de ritmoDelMes. euros: cómo se escribe una cifra en euros. corta: para el widget, que no tiene sitio.
function fraseRitmo(r, euros, corta) {
  if (!r || r.como === "sinGastos") return "";
  if (r.como === "pronto") return corta ? "" : "Aún es pronto para saber cómo acabará el mes";
  const c = r.cmp;
  if (corta) return `Ritmo: acabarás en ${euros(r.final)}${c && c.tipo !== "justo" ? ` (${euros(c.cuanto)} ${c.tipo === "debajo" ? "menos" : "más"} que el tope)` : ""}`;
  const cuanto = !c ? "" : c.tipo === "justo" ? ", justo lo que querías" : `, unos ${euros(c.cuanto)} por ${c.tipo === "debajo" ? "debajo" : "encima"} de lo que querías`;
  return `A este paso acabarás el mes en ${euros(r.final)}${cuanto}`;
}

// Los gastos fijos guardados en el iPhone ([{ dia, pago }]) como los quiere ritmoDelMes: solo los de euros y tu parte de cada uno.
function fijosParaRitmo(lista) {
  return (lista || []).filter((f) => f && f.pago && (f.pago.moneda || "EUR") === "EUR").map((f) => ({ dia: f.dia, parte: calcularPartes(f.pago).miParte }));
}

// «Gastaste un 12 % más que en noviembre 2025». gastos y antes: lo de este mes y el del año pasado; cuando: cómo se dice ese mes. Vacío si no hay con qué comparar.
// Sin dependencias: también se ejecuta dentro de la página del panel.
function fraseAnioPasado(gastos, antes, cuando) {
  if (!(antes > 0.005) || !Number.isFinite(gastos)) return "";
  const pct = Math.round(((gastos - antes) / antes) * 100);
  return pct === 0 ? `Gastaste lo mismo que en ${cuando}` : `Gastaste un ${Math.abs(pct)} % ${pct > 0 ? "más" : "menos"} que en ${cuando}`;
}

function pasadas(t) {
  return BARRAS.filter((b) => t[b.clave] && t[b.clave].limite > 0 && Math.round(t[b.clave].gastado) > Math.round(t[b.clave].limite));
}

function fraseAhorro(ingresos, gastos) {
  const ahorro = Math.round(ingresos - gastos);
  const pct = ingresos > 0 && ahorro > 0 ? ` (${Math.round((ahorro / ingresos) * 100)} %)` : "";
  return ahorro >= 0 ? `Ahorraste ${formatoImporte(ahorro, "EUR")}${pct}` : `Gastaste ${formatoImporte(-ahorro, "EUR")} más de lo que ingresaste`;
}

// Aviso del día 1, que se deja programado con las últimas cifras del mes. t: totalesWidget.
function avisoCierre(t) {
  if (t.sinResumen || !t.ingresos && !t.gastos) return null;
  const p = pasadas(t).map((b) => b.etiqueta);
  return `${fraseAhorro(t.ingresos, t.gastos)}.${p.length ? ` Te pasaste en ${p.join(", ")}.` : ""} Toca para verlo.`;
}

function mesAnterior(mes) {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${dos(m - 1)}`;
}

// Resumen de un mes cerrado. puntos: unirHistorico; resumen: el de ese mes; previsiones: { mes: { hasta, total } }.
function textoCierre(puntos, resumen, mes, previsiones, mesActual) {
  const de = (m) => puntos.find((p) => p.mes === m && typeof p.ingresos === "number" && typeof p.gastos === "number");
  const p = de(mes);
  if (!p) return null;
  const euros = (n) => formatoImporte(Math.round(n), "EUR");
  const comparado = (n, que) => (Math.round(n) === 0 ? `igual que ${que}` : `${euros(Math.abs(n))} ${n > 0 ? "más" : "menos"} que ${que}`);
  const lineas = [`Ingresos: ${euros(p.ingresos)}`, `Gastos: ${euros(p.gastos)}`, fraseAhorro(p.ingresos, p.gastos)];
  const antes = de(mesAnterior(mes));
  if (antes) lineas.push(`Ahorro: ${comparado(p.ingresos - p.gastos - (antes.ingresos - antes.gastos), `en ${nombreMes(antes.mes).split(" ")[0].toLowerCase()}`)}`);
  const mal = pasadas(resumen);
  lineas.push("", mal.length ? "Te pasaste en:" : "No te pasaste en nada.");
  for (const b of mal) lineas.push(`• ${b.etiqueta}: ${euros(resumen[b.clave].gastado)} de ${euros(resumen[b.clave].limite)}`);
  const ahora = previsiones[mesActual];
  if (ahora) {
    const vieja = previsiones[mesAnterior(mesActual)];
    lineas.push("", `Previsión para ${mesCorto(ahora.hasta)}: ${euros(ahora.total)}` +
      (vieja && vieja.hasta === ahora.hasta ? ` (${comparado(ahora.total - vieja.total, "hace un mes")})` : ""));
  }
  return lineas.join("\n");
}

// M2 additions
const COLUMNAS = ["ID", "Fecha", "Comercio", "Categoría", "Importe €", "Reparto", "Personas", "Otra persona incluida",
  "Mi parte fija €", "Mi parte €", "Parte del otro €", "Va a", "Moneda", "Importe original", "Origen", "Nota", "Mes",
  "Quién"];
const CALCULADAS = ["Mi parte €", "Parte del otro €", "Va a", "Mes"];
const NOTA_PROVISIONAL = "Provisional: sin respuesta en el iPhone";
const NOTA_DUPLICADO = "¿Duplicado?";
const NOTA_CAMBIO = "≈ cambio BCE";
const NOTA_CAMBIO_MANUAL = "cambio puesto a mano";
const NOTA_REVISAR_CAMBIO = "Revisar cambio";
const NOTA_REVISAR_IMPORTE = "Revisar importe";
const NOTA_RECHAZADO = "Rechazado en el iPhone: no cuenta";
const FILAS_RESUMEN = {
  ingresos: ["INGRESOS"], gastos: ["TOTAL GASTO"], ocio: ["GASTOS OCIO MEDIA"], ropa: ["GASTOS ROPA"],
  comida: ["GASTO COMIDA"], hogar: ["GASTO COSAS DEL HOGAR", "GASTOS DEL HOGAR"], gasolina: ["GASTOS GASOLINA"],
  coche: ["GASTO COCHE Y TRANSPORTE", "GASTO BONO TRANSPORTE", "GASTO COCHE"], extras: ["GASTOS EXTRA"],
  cuidado: ["GASTOS CUIDADO PERSONAL", "GASTOS CUIDADO PERSONAL Y LASER"], peluqueria: ["GASTOS PELUQUERIA/PELO"],
  alquiler: ["GASTO ALQUILER"], wifi: ["GASTOS WIFI"], luz: ["GASTOS ELEC Y AGUA", "GASTOS ELEC, AGUA Y LUZ"],
  movil: ["GASTO MOVIL REV", "GASTO MOVIL"],
};

function serialExcel(fecha) {
  const utc = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(),
    fecha.getHours(), fecha.getMinutes(), fecha.getSeconds());
  return utc / 86400000 + 25569;
}

function mesDeSerial(serial) {
  const d = new Date(Math.round((serial - 25569) * 86400000));
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}`;
}

function fechaLocalIso(fecha) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

function urlBce(moneda, fechaIso) {
  const [a, m, d] = fechaIso.split("-").map(Number);
  const desde = fechaLocalIso(new Date(a, m - 1, d - 10));
  return `https://data-api.ecb.europa.eu/service/data/EXR/D.${moneda}.EUR.SP00.A` +
    `?startPeriod=${desde}&endPeriod=${fechaIso}&format=csvdata`;
}

function parseCsvBce(texto, fechaIso) {
  const lineas = String(texto).trim().split(/\r?\n/);
  const cab = lineas[0].split(",");
  const iT = cab.indexOf("TIME_PERIOD");
  const iV = cab.indexOf("OBS_VALUE");
  if (iT < 0 || iV < 0) return null;
  let mejor = null;
  for (const linea of lineas.slice(1)) {
    const c = linea.split(",");
    const dia = c[iT];
    const valor = Number(c[iV]);
    if (!dia || c[iV] === "" || !isFinite(valor)) continue;
    if (dia <= fechaIso && (!mejor || dia > mejor[0])) mejor = [dia, valor];
  }
  return mejor ? mejor[1] : null;
}

// ¿Excel lo tomaría por una fórmula, una fecha, una hora o una cifra? Un «24/7» acaba siendo 46227. Un número entero da igual: se lee como se escribió.
// Va también dentro de la página (losNombres): solo puede usar lo de aquí.
function noEsTexto(texto) {
  const MES = "(?:ene(?:ro)?|jan(?:uary)?|feb(?:rero|ruary)?|mar(?:zo|ch)?|a[bp]r(?:il)?|mayo?|jun(?:io|e)?|jul(?:io|y)?|ago(?:sto)?|aug(?:ust)?|sep(?:t|tiembre|tember)?|oct(?:ubre|ober)?|nov(?:iembre|ember)?|dic(?:iembre)?|dec(?:ember)?)";
  const Y = "(?:[\\s/.,-]|\\bde\\b)*";
  return new RegExp(`^\\s*(?:[=+\\-@]|(?:0\\d+|(?!\\d+\\s*$)[^\\p{L}]*\\d[^\\p{L}]*|\\d+e\\d+|\\d[\\d:.]*\\s?[ap]\\.?\\s?m?\\.?|(?=.*\\d)(?:\\d+${Y})?${MES}(?:${Y}\\d+)*|true|false|verdadero|falso)\\s*$)`, "iu").test(texto);
}
// El apóstrofo hace que se quede como texto.
function textoCelda(texto) {
  const s = String(texto === null || texto === undefined ? "" : texto);
  return noEsTexto(s) ? `'${s}` : s;
}

function filaTabla(pago, cambio, notasExtra = [], quien = "") {
  // La etiqueta del viaje va la primera en la nota: el resumen del viaje la busca con "Destino · Comida*".
  const notas = [...(pago.etiqueta_viaje ? [pago.etiqueta_viaje] : []), ...(pago.nota ? [pago.nota] : []), ...notasExtra];
  if (pago.provisional) notas.push(NOTA_PROVISIONAL);
  if (pago.categoria === RECHAZADO) notas.push(NOTA_RECHAZADO);
  let importe = "";
  let fija = "";
  if (pago.importe === null || pago.importe === undefined) {
    notas.push(NOTA_REVISAR_IMPORTE + (pago.importe_texto ? `: ${pago.importe_texto}` : ""));
  } else if (cambio === null || cambio === undefined) {
    notas.push(NOTA_REVISAR_CAMBIO);
  } else {
    importe = redondear(pago.importe / cambio);
    if (pago.mi_parte_fija !== null && pago.mi_parte_fija !== undefined) fija = redondear(pago.mi_parte_fija / cambio);
    if (pago.moneda && pago.moneda !== "EUR") notas.push(pago.cambio_a_mano ? NOTA_CAMBIO_MANUAL : NOTA_CAMBIO);
  }
  const v = {
    "ID": pago.id, "Fecha": serialExcel(new Date(pago.fecha)), "Comercio": textoCelda(pago.comercio), "Categoría": pago.categoria,
    "Importe €": importe, "Reparto": titular(pago, null) ? "Todo mío" : pago.reparto, "Personas": pago.personas,
    "Otra persona incluida": pago.otra_incluida ? "Sí" : "No", "Mi parte fija €": fija, "Moneda": pago.moneda || "EUR",
    "Importe original": pago.importe === null || pago.importe === undefined ? "" : pago.importe,
    "Origen": pago.origen, "Nota": textoCelda(notas.join("; ")), "Quién": textoCelda(titular(pago, quien)),
  };
  return COLUMNAS.map((c) => (CALCULADAS.includes(c) ? null : v[c]));
}

function esDuplicado(p, fila, segundos, quien = "", principal = quien) {
  if ((fila.quien || principal) !== quien) return false;
  if (typeof fila.fecha !== "number") return false;
  if (p.importe === null || p.importe === undefined) return false;
  return normalizarComercio(p.comercio) === normalizarComercio(fila.comercio) &&
    (fila.moneda || "EUR") === (p.moneda || "EUR") &&
    Math.abs(Number(p.importe) - Number(fila.importeOriginal ?? fila.importe)) < 0.005 &&
    Math.abs(serialExcel(new Date(p.fecha)) - fila.fecha) * 86400 <= segundos;
}

// En enviados.json: "provisional", "final", o "final:<correccion>" si lo enviado es una corrección.
function esFinal(estado) {
  return String(estado || "").startsWith("final");
}

// Está en el Excel o lo estuvo, aunque sea sin categoría porque aún no se ha contestado.
function estaEnviado(p, estado) {
  return esFinal(estado) || (!!estado && !!p.provisional);
}

function estadoEnviado(pago) {
  if (pago.provisional) return "provisional";
  return pago.correccion ? `final:${pago.correccion}` : "final";
}

function necesitaEnvio(p, estado, ahora, minutosHuerfano = 10) {
  const corregir = !p.provisional && !!p.correccion && estado !== estadoEnviado(p);
  if ((esFinal(estado) && !corregir) || (estado === "provisional" && p.provisional)) return false;
  return !(p.provisional && ahora - new Date(p.fecha) < minutosHuerfano * 60000);
}

// Falta en el Excel, o allí está como antes de cambiarlo en el iPhone. También los que aún están esperando a que se conteste.
function porEnviar(p, enviados) {
  const estado = (enviados || {})[p.id];
  return !estado || necesitaEnvio(p, estado, 0);
}

function hayQueEnviar(pagos, enviados, ahora) {
  return fusionarPagos(pagos).some((p) => necesitaEnvio(p, (enviados || {})[p.id], ahora));
}

function planificarEnvio(pagos, tabla, enviados, ahora, minutosHuerfano = 10, segundosDup = 60, quien = "",
  principal = quien) {
  const porId = new Map();
  let libre = null;
  tabla.forEach((f, i) => {
    if (!f.id) {
      if (libre === null && filaVacia(f)) libre = i;
    } else if (!porId.has(String(f.id))) {
      porId.set(String(f.id), i); // si está repetido (fila copiada a mano), el pago es la primera
    }
  });
  const vistas = tabla.filter((f) => f.id);
  const acciones = [];
  const lista = fusionarPagos(pagos).sort((a, b) => new Date(a.fecha) - new Date(b.fecha) || (a.id < b.id ? -1 : 1));
  for (const p of lista) {
    const estado = (enviados || {})[p.id];
    if (!necesitaEnvio(p, estado, ahora, minutosHuerfano)) continue;
    const corregir = !p.provisional && !!p.correccion && estado !== estadoEnviado(p);
    if (p.eliminado) {
      acciones.push({ tipo: porId.has(p.id) ? "borrar" : "marcar", pago: p, indice: porId.get(p.id) ?? null, duplicado: false });
      continue;
    }
    if (porId.has(p.id)) {
      const i = porId.get(p.id);
      const fila = tabla[i];
      // Con la nota de provisional y ya con la categoría que se contestó: se cortó la conexión al reescribirla, y se termina (rellenarFila).
      const filaProvisional = String(fila.nota || "").includes(NOTA_PROVISIONAL) &&
        (fila.categoria === SIN_CATEGORIA || (estado === "provisional" && fila.categoria === p.categoria));
      const tipo = !p.provisional && (filaProvisional || corregir) ? "actualizar" : "marcar";
      acciones.push({ tipo, pago: p, indice: i, duplicado: false });
      continue;
    }
    // Estuvo en el Excel y ya no está: alguien lo ha quitado de allí a propósito, y corregirlo no lo vuelve a apuntar. Sin tabla no se sabe.
    if (tabla.length && (estado !== undefined || p.enExcel)) {
      acciones.push({ tipo: "marcar", pago: p, indice: null, duplicado: false });
      continue;
    }
    const duplicado = vistas.some((f) => esDuplicado(p, f, segundosDup, titular(p, quien), principal));
    if (libre !== null) {
      acciones.push({ tipo: "rellenar", pago: p, indice: libre, duplicado });
      libre = null;
    } else {
      acciones.push({ tipo: "anadir", pago: p, indice: null, duplicado });
    }
    vistas.push({ id: p.id, quien: titular(p, quien), fecha: serialExcel(new Date(p.fecha)), comercio: p.comercio, importe: p.importe, moneda: p.moneda || "EUR", importeOriginal: p.importe });
  }
  return acciones;
}

function filaVacia(f) {
  return [f.fecha, f.comercio, f.importe].every((v) => v === "" || v === null || v === undefined);
}

// Filas copiadas o escritas a mano en el Excel: repiten el ID de otra o no tienen, y al cambiar una se tocaría la que no es.
// [{ indice, antes, id }]. El ID nuevo sale de la propia fila: si dos iPhone lo arreglan a la vez, ponen el mismo.
function idsPorArreglar(tabla) {
  const usados = new Set(tabla.filter((f) => f.id).map((f) => String(f.id)));
  const vistos = new Set();
  const cambios = [];
  for (const [indice, f] of tabla.entries()) {
    const antes = String(f.id || "");
    const suya = antes && !vistos.has(antes);
    vistos.add(antes);
    if (suya || (!antes && (filaVacia(f) || typeof f.fecha !== "number"))) continue;
    const base = antes || generarId(fechaDeSerial(f.fecha), 0);
    let id = base;
    for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
    usados.add(id);
    cambios.push({ indice, antes, id });
  }
  return cambios;
}

// En las demás tablas (botes, inversiones y patrimonio), lo mismo pero sin escribir nada: al leerlas, a la fila que no tiene ID o repite el de otra se
// le da uno, que sale de lo que dice (dice) y es siempre el mismo mientras nadie la cambie. sinId: falta escribírselo, antes de tocar nada (gastos-cartera).
const huella = (t) => ([...t].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) | 0, 7) >>> 0).toString(36);
// Lo que Movimientos tiene de un año: si cambia, lo que se guardó de su pestaña ya no vale (actualizarHistorico).
const huellaDelAnio = (tabla, anio) => huella(JSON.stringify(tabla.filter((f) => typeof f.fecha === "number" && mesDeSerial(f.fecha).startsWith(anio))
  .map((f) => [f.fecha, f.categoria, f.miParte, f.parteOtra, f.quien])));
function conIdPropio(filas, dice) {
  const usados = new Set(filas.map((x) => x.id));
  const vistos = new Set([""]);
  return filas.map((x) => {
    const suyo = !vistos.has(x.id);
    vistos.add(x.id);
    if (suyo) return x;
    const base = x.id || `mano${huella(JSON.stringify(dice(x)))}`;
    let n = x.id ? 2 : 1;
    while (usados.has(`${base}-${n}`)) n++;
    usados.add(`${base}-${n}`);
    return Object.assign({}, x, { id: `${base}-${n}`, sinId: true });
  });
}

// Filas con pago pero sin la columna calculada «Mes», y una buena (la última) de la que copiar las fórmulas.
function filasSinFormulas(tabla) {
  let origen = null;
  const rotas = [];
  tabla.forEach((f, i) => {
    if (!f.id || typeof f.fecha !== "number") return;
    if (typeof f.mes === "number") origen = i;
    else rotas.push(i);
  });
  return { origen, rotas };
}

// Al abrir el panel se comparan los mismos rótulos miles de veces: cada uno se limpia una sola.
const yaLimpias = new Map();
function normalizarEtiqueta(t) {
  let limpia = yaLimpias.get(t);
  if (limpia === undefined) {
    limpia = String(t === null || t === undefined ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toUpperCase().trim().replace(/:$/, "").trim().replace(/\s+/g, " ");
    if (yaLimpias.size > 5000) yaLimpias.clear();
    yaLimpias.set(t, limpia);
  }
  return limpia;
}

function buscarFila(valores, candidatos) {
  for (const c of candidatos) {
    const objetivo = normalizarEtiqueta(c);
    for (let i = 0; i < valores.length; i++) if (normalizarEtiqueta(valores[i][0]) === objetivo) return i;
  }
  return -1;
}

function columnaMes(fila0, mes) {
  const nombre = MESES[mes - 1];
  for (let c = 1; c <= 12; c++) if (normalizarEtiqueta(fila0[c]) === nombre) return c;
  return -1;
}

function nombreLimite(clave, prefijo = "") {
  return "Limite" + prefijo + clave.charAt(0).toUpperCase() + clave.slice(1);
}

// La casilla a la que apunta un nombre del Excel («='Mi hoja'!$B$2»), o null si es otra cosa: un rango, un número, un error.
function sitioDeNombre(formula) {
  const m = String(formula || "").match(/^=(?:'((?:[^']|'')+)'|([^'!:+*/#(),;\s-]+))!\$?([A-Z]{1,3})\$?(\d+)$/);
  return m ? { hoja: m[1] ? m[1].replace(/''/g, "'") : m[2], celda: `${m[3]}${m[4]}` } : null;
}

function resumenDesdeValores(valores, mesTxt, limites, incluidos, sinCategoria, generado) {
  const col = columnaMes(valores[0], Number(mesTxt.split("-")[1]));
  const valor = (clave) => {
    const f = buscarFila(valores, FILAS_RESUMEN[clave]);
    const x = f >= 0 && col >= 0 ? valores[f][col] : null;
    return typeof x === "number" ? x : null;
  };
  const suma = (...claves) => {
    const xs = claves.map(valor).filter((x) => x !== null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) : null;
  };
  const lim = (clave) => (limites[clave] === undefined ? null : limites[clave]);
  return {
    version: VERSION, generado, mes: mesTxt, ingresos: valor("ingresos"), gastos: valor("gastos"),
    ...Object.fromEntries(BARRAS.map((b) => [b.clave, { gastado: suma(...b.filas), limite: lim(b.clave) }])),
    sin_categoria: sinCategoria, incluidos,
    // Una celda en blanco es un mes sin gasto: cuenta como 0 para que la fila no desaparezca del widget.
    filas: Object.fromEntries((col >= 0 ? filasDeGasto(valores) : []).map((f) => [f, Number(valores[buscarFila(valores, [f])][col]) || 0])),
  };
}

// ---- Qué barras salen en el widget del mes (Gastos-Barras). Sin elegir nada, las de BARRAS.
const MAXIMO_BARRAS = 8;
const CATEGORIA_DE_FILA = { gasolina: "Gasolina", coche: "Transporte", cuidado: "Cuidado personal", peluqueria: "Peluquería" };

// Nombres de las filas de gasto de una pestaña de año: las que hay entre INGRESOS y TOTAL GASTO.
function filasDeGasto(valores) {
  const [desde, hasta] = [buscarFila(valores, FILAS_RESUMEN.ingresos), buscarFila(valores, FILAS_RESUMEN.gastos)];
  if (desde < 0 || hasta < 0) return [];
  const nombres = valores.slice(desde + 1, hasta).map((f) => normalizarEtiqueta(f[0]));
  return [...new Set(nombres)].filter((n) => n && !/^GASTOS?$/.test(n));
}

// «GASTO COSAS DEL HOGAR» → «Cosas del hogar»; las siglas se quedan como están («IA»).
function etiquetaFila(nombre) {
  const suya = escritas[normalizarEtiqueta(nombre)];
  if (suya) return suya;
  const palabras = nombre.trim().replace(/:$/, "").toUpperCase().replace(/^GASTOS? /, "").trim().split(/\s+/);
  const t = palabras.map((p) => (p.length <= 3 && !["Y", "A", "E", "O", "DE", "DEL", "LA", "EL", "EN", "LUZ", "REV"].includes(p) ? p : p.toLowerCase())).join(" ");
  return t === "icloud" ? "iCloud" : t.charAt(0).toUpperCase() + t.slice(1);
}

// Las filas del Excel que se pueden poner en «Fijos» (las de gasto, sin la de viajes) y las que cuentan ahora: [{ quien, etiqueta, puesta }].
function opcionesFijos(valores, elegidas) {
  const nombres = filasDeGasto(valores).filter((n) => !esFilaAparte(n));
  const puestas = Array.isArray(elegidas) ? elegidas : filasDeBarra({ clave: "fijos" }, Object.fromEntries(nombres.map((n) => [n, 0]))); // sin elegir: la casa
  return nombres.map((n) => ({ quien: n, etiqueta: etiquetaFila(String(valores[buscarFila(valores, [n])][0])), puesta: puestas.includes(n) }));
}

// De qué filas de un mes sale lo gastado de una barra (la elegida en Gastos-Barras o una de BARRAS). Como en resumenDesdeValores,
// de cada grupo de nombres vale el primero que esté.
function filasDeBarra(e, filas) {
  if (e.fila) return [e.fila];
  if (e.clave === "fijos" && Array.isArray(e.puestas)) return e.puestas.filter((f) => f in filas); // e.puestas: las que ha puesto él
  return ((BARRAS.find((b) => b.clave === e.clave) || {}).filas || []).map((k) => FILAS_RESUMEN[k].map(normalizarEtiqueta).find((f) => f in filas)).filter(Boolean);
}

// { ocio: 120, … }: lo gastado en cada barra de BARRAS según las filas guardadas de un mes.
function gastadoPorBarra(filas) {
  return Object.fromEntries(BARRAS.map((b) => [b.clave, filasDeBarra(b, filas).reduce((s, f) => s + filas[f], 0)]));
}

// ¿Es la fila de una categoría que se apunta pero no cuenta (los viajes, que salen del bote)?
const esFilaAparte = (fila) => CATEGORIAS_APARTE.some((c) => fila.replace(/^GASTOS? /, "") === normalizarEtiqueta(c));

// Lo que se puede elegir: las barras de siempre y las filas del Excel que no son ya una de ellas.
function opcionesBarras(valores) {
  const solas = BARRAS.filter((b) => b.filas.length === 1).flatMap((b) => FILAS_RESUMEN[b.filas[0]].map(normalizarEtiqueta));
  return BARRAS.map((b) => ({ clave: b.clave, etiqueta: b.etiqueta }))
    .concat(filasDeGasto(valores).filter((f) => !solas.includes(f)).map((f) => ({ fila: f, etiqueta: etiquetaFila(String(valores[buscarFila(valores, [f])][0])), limite: null })));
}

// De una fila de Movimientos, lo que le toca a quien mira el widget.
function parteDe(f, modo, principal) {
  const [mia, otra] = [Number(f.miParte) || 0, Number(f.parteOtra) || 0];
  const esDeLaPrimera = (f.quien || principal) === principal;
  return modo === "juntos" ? mia + otra : esDeLaPrimera === (modo === "persona1") ? mia : otra;
}

// ---- Comparación con el mes pasado: lo apuntado en Movimientos hasta el mismo día, por categoría.
// Devuelve { categoría: { ahora, antes } }, o null si el mes pasado no se apuntó entero.
function compararMeses(tabla, ahora, modo, principal) {
  const filas = tabla.filter((f) => f.id && typeof f.fecha === "number");
  const inicio = serialExcel(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1));
  if (!filas.some((f) => f.fecha < inicio + 4)) return null;
  const [mes, antes] = [mesDe(ahora), mesAnterior(mesDe(ahora))];
  const r = {};
  for (const f of filas) {
    const suyo = mesDeSerial(f.fecha);
    if ((suyo !== mes && suyo !== antes) || fechaDeSerial(f.fecha).getDate() > ahora.getDate()) continue;
    const parte = parteDe(f, modo, principal);
    const x = r[f.categoria] = r[f.categoria] || { ahora: 0, antes: 0 };
    x[suyo === mes ? "ahora" : "antes"] += parte;
  }
  return r;
}

// { diferencia }: cuánto más (o menos) que el mes pasado a estas alturas. Vacío si no se puede comparar.
function diferencia(t, categorias) {
  if (!t.comparado || !categorias.length) return {};
  return { diferencia: categorias.reduce((s, c) => {
    const x = t.comparado[c] || { ahora: 0, antes: 0 };
    return s + x.ahora + (t.porEnviar[c] || 0) - x.antes;
  }, 0) };
}

// ---- La gráfica del mes: gasto acumulado día a día, y el del mes pasado para comparar.
const OBJETIVO_AHORRO = 40; // % de los ingresos, si el Excel no dice otro

// Lo que se escriba en la casilla del objetivo: 40, 40 % (que Excel guarda como 0,4) o nada.
function objetivoAhorro(v) {
  if (typeof v !== "number" || !(v > 0)) return OBJETIVO_AHORRO;
  const p = redondear(v < 1 ? v * 100 : v);
  return p < 100 ? p : OBJETIVO_AHORRO;
}

// { actual, anterior }: lo gastado al acabar cada día. Lo que no está en Movimientos (alquiler, wifi…) cuenta desde el día 1.
// gastos y gastosAntes: el total de cada mes según el Excel. anterior es null si el mes pasado no se apuntó entero.
function ritmoMes(tabla, ahora, modo, principal, gastos, gastosAntes) {
  const filas = tabla.filter((f) => f.id && typeof f.fecha === "number");
  const fuera = [...CATEGORIAS_APARTE, RECHAZADO, INGRESO_EXTRA, SIN_CATEGORIA];
  const serie = (mes, hasta, total) => {
    const dias = Array(hasta).fill(0);
    let suma = 0;
    for (const f of filas) {
      if (mesDeSerial(f.fecha) !== mes || fuera.includes(f.categoria)) continue;
      const parte = parteDe(f, modo, principal);
      suma += parte;
      dias[Math.min(hasta, fechaDeSerial(f.fecha).getDate()) - 1] += parte;
    }
    let lleva = Math.max(0, total - suma);
    return dias.map((x) => redondear(lleva += x));
  };
  const mes = mesDe(ahora);
  const inicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const entero = typeof gastosAntes === "number" && filas.some((f) => f.fecha < serialExcel(inicio) + 4);
  return { actual: serie(mes, ahora.getDate(), Number(gastos) || 0),
    anterior: entero ? serie(mesAnterior(mes), new Date(ahora.getFullYear(), ahora.getMonth(), 0).getDate(), gastosAntes) : null };
}

// ---- Límites a partir de lo gastado (Gastos-Limites).
function mesesCerrados(ahora, cuantos) {
  const meses = [];
  for (let m = mesAnterior(mesDe(ahora)); meses.length < cuantos; m = mesAnterior(m)) meses.unshift(m);
  return meses;
}

// resumenes: resumenDesdeValores de cada mes cerrado. Propone la mediana, para que un mes raro no cuente, redondeada a 5 €.
function proponerLimites(resumenes, limites) {
  const conDatos = resumenes.filter((r) => r.gastos > 0);
  return BARRAS.map((b) => {
    const gastos = conDatos.map((r) => r[b.clave].gastado).filter((x) => typeof x === "number");
    const orden = gastos.slice().sort((x, y) => x - y);
    const n = orden.length;
    const mediana = n ? (orden[(n - 1) >> 1] + orden[n >> 1]) / 2 : 0;
    return { clave: b.clave, etiqueta: b.etiqueta, limite: limites[b.clave], gastos, propuesta: Math.ceil(redondear(mediana) / 5) * 5 };
  }).filter((x) => x.propuesta > 0 && x.propuesta !== x.limite);
}

// «150» o «=10+40», frente a una fórmula que toma el límite de otra celda.
function esCifraFija(formula) {
  return /^=?[\d\s+\-*/.,()]*$/.test(String(formula));
}

// ---- Gastos fijos (Gastos-Fijos): { id, dia, ultimo: "2026-11", pago }.
// Fechas que tocan ya y aún no se han apuntado. El 31 pasa al último día en los meses cortos.
function vencimientos(fijo, ahora) {
  const fechas = [];
  let [a, m] = String(fijo.ultimo).split("-").map(Number);
  if (!a || !m || !(fijo.dia >= 1)) return fechas;
  for (;;) {
    m += 1;
    if (m > 12) [a, m] = [a + 1, 1];
    const f = new Date(a, m - 1, Math.min(fijo.dia, new Date(a, m, 0).getDate()), 9, 0, 0);
    if (f > ahora) return fechas;
    fechas.push(f);
  }
}

// El id sale del fijo y del día: aunque lo apunten a la vez el widget y la app, es el mismo pago.
function pagoFijo(fijo, fecha) {
  return construirPago(Object.assign({}, fijo.pago, { id: `${generarId(fecha, 0).slice(0, 16)}F${fijo.id}`, fecha, origen: "Gasto fijo" }));
}

let filasDeMovimientos = ["ocio", "ropa", "comida", "hogar", "extras", "gasolina", "coche", "cuidado", "peluqueria"];

// Fila del Excel que ya cuenta ese gasto por su cuenta (alquiler, Spotify…), o null. filas: las del último resumen.
function filaQueYaCuenta(filas, concepto) {
  const palabras = normalizarComercio(concepto).split(" ").filter((p) => p.length > 1 && !["DE", "DEL", "LA", "EL", "EN", "GASTO"].includes(p));
  const deMovimientos = filasDeMovimientos.flatMap((k) => FILAS_RESUMEN[k].map(normalizarEtiqueta));
  const fila = Object.keys(filas || {}).find((f) => filas[f] > 0 && !deMovimientos.includes(f) &&
    normalizarComercio(etiquetaFila(f)).split(" ").some((p) => palabras.includes(p)));
  return fila ? { etiqueta: etiquetaFila(fila), importe: filas[fila] } : null;
}

// ---- Lo que manda un atajo. Según la acción de Scriptable llega como objeto, como texto JSON o en la lista de textos.
function leerEntrada(args) {
  const candidatos = [args.shortcutParameter, ...(args.plainTexts || [])];
  for (let x of candidatos) {
    if (typeof x === "string" && /^\s*[[{]/.test(x)) {
      try {
        x = JSON.parse(x);
      } catch (e) {
        // no era JSON: se deja como texto
      }
    }
    if (Array.isArray(x)) x = x[0];
    if (x !== null && x !== undefined && x !== "") return x;
  }
  return null;
}

// Con un solo dato ya es un pago, aunque falten los demás. Sin ninguno, alguien ha tocado el atajo o el script sin pagar.
function entradaVacia(entrada) {
  return Object.values(entrada).every((v) => String(v ?? "").trim() === "");
}

const NUMEROS = { UN: 1, UNO: 1, UNA: 1, DOS: 2, TRES: 3, CUATRO: 4, CINCO: 5, SEIS: 6, SIETE: 7, OCHO: 8, NUEVE: 9, DIEZ: 10, ONCE: 11,
  DOCE: 12, TRECE: 13, CATORCE: 14, QUINCE: 15, DIECISEIS: 16, DIECISIETE: 17, DIECIOCHO: 18, DIECINUEVE: 19, VEINTE: 20, VEINTIUN: 21,
  VEINTIUNO: 21, VEINTIDOS: 22, VEINTITRES: 23, VEINTICUATRO: 24, VEINTICINCO: 25, VEINTISEIS: 26, VEINTISIETE: 27, VEINTIOCHO: 28,
  VEINTINUEVE: 29, TREINTA: 30, CUARENTA: 40, CINCUENTA: 50, SESENTA: 60, SETENTA: 70, OCHENTA: 80, NOVENTA: 90, CIEN: 100, CIENTO: 100,
  DOSCIENTOS: 200, TRESCIENTOS: 300, CUATROCIENTOS: 400, QUINIENTOS: 500 };
const MONEDAS_HABLADAS = [[/^(€|EUROS?|EUR)$/, "EUR"], [/^(\$|DOLAR(ES)?|USD)$/, "USD"], [/^(£|LIBRAS?|GBP)$/, "GBP"], [/^(¥|YEN(ES)?|JPY)$/, "JPY"]];

// «12 euros con 50 en cena a medias» → { importe, moneda, comercio, medias }. null si no hay importe.
function gastoHablado(texto) {
  const palabras = String(texto || "").replace(/(\d)([€$£¥])/g, "$1 $2").replace(/([€$£¥])(\d)/g, "$2 $1").trim().split(/\s+/);
  const sinTilde = (p) => String(p || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[.,;:]+$/, "");
  const monedaDe = (p) => (MONEDAS_HABLADAS.find(([re]) => re.test(sinTilde(p))) || [])[1];
  const cifra = (p) => (/^\d[\d.,:]*$/.test(p || "") ? parseNumero(p.replace(/[.,:]+$/, "").replace(":", ",")) : null);
  // Desde i: { valor, fin } del número que empieza ahí, en cifras o en palabras.
  const numeroEn = (i) => {
    if (cifra(palabras[i]) !== null) return { valor: cifra(palabras[i]), fin: i + 1 };
    let [valor, j] = [0, i];
    while (sinTilde(palabras[j]) in NUMEROS || (j > i && sinTilde(palabras[j]) === "Y" && sinTilde(palabras[j + 1]) in NUMEROS)) {
      valor += NUMEROS[sinTilde(palabras[j])] || 0;
      j += 1;
    }
    return j > i ? { valor, fin: j } : null;
  };
  let mejor = null;
  for (let i = 0; i < palabras.length && !mejor; i++) { // primero un número con su moneda…
    const n = numeroEn(i);
    if (n && monedaDe(palabras[n.fin])) mejor = { desde: i, valor: n.valor, fin: n.fin + 1, moneda: monedaDe(palabras[n.fin]) };
  }
  for (let i = 0; i < palabras.length && !mejor; i++) { // …y si no, la primera cifra
    if (cifra(palabras[i]) !== null) mejor = { desde: i, valor: cifra(palabras[i]), fin: i + 1, moneda: "EUR" };
  }
  if (!mejor || !(mejor.valor > 0)) return null;
  const nexo = sinTilde(palabras[mejor.fin]);
  if ((nexo === "CON" || nexo === "Y") && Number.isInteger(mejor.valor)) {
    const c = numeroEn(mejor.fin + 1);
    const dicho = c && /^(CENTIMOS?|CENTS?)$/.test(sinTilde(palabras[c.fin]));
    // «con 50» son céntimos; «con 3 amigos» o «y 2 cañas», no.
    const alFinal = c && (c.fin === palabras.length || /^(EN|DE|POR|PARA|A)$/.test(sinTilde(palabras[c.fin])));
    if (c && c.valor < 100 && (dicho || (nexo === "CON" && c.valor >= 10 && alFinal))) {
      mejor.valor += c.valor / 100;
      mejor.fin = c.fin + (dicho ? 1 : 0);
    }
  }
  palabras.splice(mejor.desde, mejor.fin - mejor.desde);
  let resto = palabras.join(" ").replace(/[.,;]+$/, "");
  const medias = /(^|\s)a medias(\s|$)/i.test(resto);
  resto = resto.replace(/(^|\s)a medias( con \S+)?(?=\s|$)/i, " ").trim();
  resto = resto.replace(/^(he gastado|he pagado|gast[eé]|pagu[eé]|apunta|a[ñn]ade|gasto)(\s|$)/i, "").trim();
  while (/^(en|de|del|por|para|a|un|una|el|la|los|las)\s/i.test(resto)) resto = resto.replace(/^\S+\s+/, "");
  resto = resto.replace(/(^|\s)(en|de|del|por|para|a)$/i, "").trim();
  return { importe: redondear(mejor.valor), moneda: mejor.moneda, medias, comercio: resto ? resto.charAt(0).toUpperCase() + resto.slice(1) : "Sin concepto" };
}

const PISTAS = [["Compra comida", /\b(SUPER|SUPERMERCADO|MERCADONA|CARREFOUR|LIDL|ALDI|ALCAMPO|FRUTERIA|PANADERIA|CARNICERIA)\b/],
  ["Ocio", /\b(CENAS?|COMIDA|COMER|CENAR|RESTAURANTE|BAR|CANAS?|CERVEZAS?|COPAS?|CINE|CONCIERTO|DESAYUNO|CAFE|TAPAS|PIZZA)\b/],
  ["Gasolina", /\b(GASOLINA|GASOIL|DIESEL|GASOLINERA)\b/], ["Transporte", /\b(METRO|BUS|AUTOBUS|TREN|TAXI|UBER|CABIFY|PARKING|PEAJE)\b/],
  ["Peluquería", /\b(PELUQUERIA|PELUQUERO|BARBERIA)\b/], ["Ropa", /\b(ROPA|ZAPATOS|ZAPATILLAS|CAMISETAS?|PANTALON(ES)?)\b/]];

// ---- Excel adaptado: sus categorías y sus barras en lugar de las de siempre. La ficha va en una celda del propio libro (nombre
// FichaGastos), la escribe automatizacion/adaptar/adaptar.py y el alta la guarda en la configuración:
// { hoja, categorias: [{ nombre, tipo, equivale, pistas }], barras: [{ clave, etiqueta, categorias, leidas, limite }] }.
let hojaMov = "Movimientos";

function usarFicha(ficha) {
  if (!ficha) return;
  hojaMov = ficha.hoja || "Movimientos";
  const cambiar = (lista, nueva) => lista.splice(0, lista.length, ...nueva);
  const cats = ficha.categorias;
  const de = (tipo) => cats.filter((c) => c.tipo === tipo).map((c) => c.nombre);
  equivale = {};
  for (const c of cats) if (c.equivale && !equivale[c.equivale]) equivale[c.equivale] = c.nombre;
  const suyas = cats.filter((c) => (c.pistas || []).length)
    .map((c) => [c.nombre, new RegExp(`\\b(${c.pistas.map(normalizarComercio).filter(Boolean).join("|")})\\b`)]);
  cambiar(PISTAS, suyas.concat(PISTAS.filter(([c]) => equivale[c]).map(([c, re]) => [equivale[c], re])));
  cambiar(CATEGORIAS_MENU, cats.map((c) => c.nombre));
  cambiar(CATEGORIAS_CASA, de("casa"));
  cambiar(CATEGORIAS_REPARTO, de("reparto").concat(de("aparte")));
  cambiar(CATEGORIAS_APARTE, de("aparte"));
  for (const o of [FILAS_RESUMEN, CATEGORIA_DE_FILA]) for (const k of Object.keys(o)) if (k !== "ingresos" && k !== "gastos") delete o[k];
  const fila = (nombre) => `f${normalizarEtiqueta(nombre)}`;
  for (const c of cats) {
    FILAS_RESUMEN[fila(c.nombre)] = [c.nombre];
    CATEGORIA_DE_FILA[fila(c.nombre)] = c.nombre;
  }
  filasDeMovimientos = cats.map((c) => fila(c.nombre));
  for (const b of ficha.barras) for (const l of b.leidas || []) FILAS_RESUMEN[fila(l)] = [l];
  cambiar(BARRAS, ficha.barras.map((b) => ({ clave: b.clave, etiqueta: b.etiqueta, categorias: b.categorias,
    filas: b.categorias.concat(b.leidas || []).map(fila), limite: b.limite || null })));
}

// ---- Los nombres que cada uno cambia en las preguntas del principio (gastos-cuestionario): { campo: { nombre: null si es el de siempre,
// antes: [los que tuvo] } }. En el Excel las fórmulas suman también los de siempre y los de antes, así que lo ya apuntado cuenta igual.
const CAMPOS = {
  comida: { categoria: "Compra comida", rotulo: "GASTO COMIDA", fila: "comida", barra: "comida" }, ocio: { categoria: "Ocio", rotulo: "GASTOS OCIO MEDIA", fila: "ocio", barra: "ocio" },
  gasolina: { categoria: "Gasolina", rotulo: "GASTOS GASOLINA", fila: "gasolina" }, transporte: { categoria: "Transporte", rotulo: "GASTO COCHE Y TRANSPORTE", fila: "coche" },
  casa: { categoria: "Cosas de la casa", rotulo: "GASTO COSAS DEL HOGAR", fila: "hogar", barra: "hogar" }, ropa: { categoria: "Ropa", rotulo: "GASTOS ROPA", fila: "ropa", barra: "ropa" },
  cuidado: { categoria: "Cuidado personal", rotulo: "GASTOS CUIDADO PERSONAL", fila: "cuidado" }, peluqueria: { categoria: "Peluquería", rotulo: "GASTOS PELUQUERÍA/PELO", fila: "peluqueria" },
  extras: { categoria: "Extras", rotulo: "GASTOS EXTRA", fila: "extras", barra: "extras" }, viajes: { categoria: "Viajes", rotulo: "GASTO FUTURO VIAJE", gastado: "GASTOS VIAJES" },
  alquiler: { rotulo: "GASTO ALQUILER", fila: "alquiler" }, internet: { rotulo: "GASTOS WIFI", fila: "wifi" }, luz: { rotulo: "GASTOS ELEC Y AGUA", fila: "luz" }, movil: { rotulo: "GASTO MOVIL", fila: "movil" },
};
const DE_SIEMPRE = [CATEGORIAS_MENU, CATEGORIAS_CASA, CATEGORIAS_REPARTO, CATEGORIAS_APARTE, PISTAS].map((lista) => [lista, lista.slice()]);
const [BARRAS_DE_SIEMPRE, FILAS_DE_SIEMPRE, CATEGORIAS_DE_SIEMPRE] = [BARRAS.map((b) => ({ ...b })), { ...FILAS_RESUMEN }, { ...CATEGORIA_DE_FILA }];
let nombrados = {}; // los que están puestos
let deAntes = {}; // categoría de siempre, o de antes → la de ahora
let escritas = {}; // fila del Excel → su nombre, tal como se escribió
let [filasDeAntes, botesDeAntes] = [{}, {}]; // como deAntes, con las filas del Excel y los dos botes de siempre

const CASILLA_NOMBRES = "T2"; // en Movimientos, encima del resumen por mes
function leerNombresPuestos(texto) {
  try { return Object.fromEntries(Object.entries(JSON.parse(texto)).filter(([campo, x]) => CAMPOS[campo] && x && Array.isArray(x.antes))); } catch (e) { return {}; }
}
const suNombre = (campo, nombres = nombrados) => ((nombres || {})[campo] || {}).nombre || null;
const enFila = (nombre, delante = "GASTO") => `${delante} ${nombre.toUpperCase()}`;
// La fila de un campo en las hojas de año y en Presupuesto. gastado: la de lo que se paga con el bote de viajes.
function rotuloDe(campo, nombres = nombrados, gastado = false) {
  const nombre = suNombre(campo, nombres);
  if (gastado) return nombre ? enFila(nombre, "GASTOS") : CAMPOS[campo].gastado;
  return nombre ? enFila(nombre, campo === "viajes" ? "GASTO FUTURO" : "GASTO") : CAMPOS[campo].rotulo;
}
// El de viajes y el de móvil, en la hoja «Botes».
function boteDe(campo, nombres = nombrados) {
  const n = suNombre(campo, nombres);
  return !n ? `Bote de ${campo === "viajes" ? "viajes" : "móvil"}` : /^BOTE\b/.test(normalizarEtiqueta(n)) ? n : `Bote de ${n}`;
}
const comoSeLlamo = (campo, nombres) => [CAMPOS[campo].categoria, suNombre(campo, nombres), ...(((nombres || {})[campo] || {}).antes || [])].filter(Boolean);
// Todas las categorías que son ese campo: la de siempre, la de ahora y las de antes. Para las sumas del Excel, que no distingue mayúsculas: «Ocio» y «ocio» son una.
const mismoTexto = (a, b) => a.toUpperCase() === b.toUpperCase();
const categoriasDe = (campo, nombres = nombrados) => comoSeLlamo(campo, nombres).filter((c, i, todas) => todas.findIndex((x) => mismoTexto(x, c)) === i);
const categoriaDe = (campo, nombres = nombrados) => suNombre(campo, nombres) || CAMPOS[campo].categoria;
const categoriaActual = (categoria) => deAntes[categoria] || categoria;
const boteActual = (nombre) => botesDeAntes[nombre] || nombre;
// Lo que guarda el iPhone con el nombre que tenía entonces, con el de ahora: así da igual cuándo se guardó y si algo se cortó.
const conCategoriaActual = (r) => (deAntes[r.categoria] ? { ...r, categoria: deAntes[r.categoria] } : r);
const fijosActuales = (fijos) => fijos.map((f) => ({ ...f, pago: conCategoriaActual(f.pago) }));
const barrasActuales = (barras) => (barras || []).map((b) => (b.fila && filasDeAntes[b.fila] ? { ...b, fila: filasDeAntes[b.fila], etiqueta: etiquetaFila(filasDeAntes[b.fila]) } : b));

// Se puede llamar otra vez con otros: siempre parte de los de siempre. No vale para un Excel adaptado.
function usarNombres(nombres) {
  for (const [lista, copia] of DE_SIEMPRE) lista.splice(0, lista.length, ...copia);
  BARRAS.splice(0, BARRAS.length, ...BARRAS_DE_SIEMPRE.map((b) => ({ ...b })));
  Object.assign(FILAS_RESUMEN, FILAS_DE_SIEMPRE);
  Object.assign(CATEGORIA_DE_FILA, CATEGORIAS_DE_SIEMPRE);
  hojaMov = "Movimientos";
  [nombrados, deAntes, escritas, equivale, filasDeAntes, botesDeAntes] = [nombres || {}, {}, {}, {}, {}, {}];
  if (!Object.keys(nombrados).length) return;
  for (const [campo, { categoria, rotulo, fila, barra }] of Object.entries(CAMPOS)) {
    const nombre = suNombre(campo);
    if (nombre) escritas[normalizarEtiqueta(rotuloDe(campo))] = campo === "viajes" ? `Futuro ${nombre}` : nombre;
    if (campo === "viajes" && nombre) escritas[normalizarEtiqueta(rotuloDe(campo, nombrados, true))] = nombre;
    if (fila) FILAS_RESUMEN[fila] = [...new Set([rotuloDe(campo), rotulo])];
    if (barra && nombre) BARRAS.find((b) => b.clave === barra).etiqueta = nombre;
    for (const n of [null, ...((nombrados[campo] || {}).antes || [])]) {
      const era = { [campo]: { nombre: n } };
      for (const gastado of campo === "viajes" ? [false, true] : [false]) filasDeAntes[normalizarEtiqueta(rotuloDe(campo, era, gastado))] = normalizarEtiqueta(rotuloDe(campo, nombrados, gastado));
      if (campo === "viajes" || campo === "movil") botesDeAntes[boteDe(campo, era)] = boteDe(campo);
    }
    if (!categoria) continue;
    const ahora = categoriaDe(campo);
    for (const c of comoSeLlamo(campo, nombrados)) if (c !== ahora) deAntes[c] = ahora;
    if (ahora === categoria) continue;
    const cambiar = (lista) => lista.forEach((c, i) => { if (c === categoria) lista[i] = ahora; });
    for (const lista of [CATEGORIAS_MENU, CATEGORIAS_CASA, CATEGORIAS_REPARTO, CATEGORIAS_APARTE]) cambiar(lista);
    for (const b of BARRAS) b.categorias = b.categorias.map((c) => (c === categoria ? ahora : c));
    if (CATEGORIA_DE_FILA[fila]) CATEGORIA_DE_FILA[fila] = ahora;
    PISTAS.forEach(([c, re], i) => { if (c === categoria) PISTAS[i] = [ahora, re]; });
  }
  equivale = { ...deAntes };
  // Si otro lleva ahora un nombre que fue de este, es el de ahora.
  for (const mapa of [filasDeAntes, botesDeAntes]) for (const ahora of Object.values(mapa)) delete mapa[ahora];
  // Las barras que suman dos cosas llevan los dos nombres, si se ha cambiado alguno.
  for (const [clave, suyos] of [["transporte", { gasolina: "Gasolina", transporte: "Transporte" }], ["cuidado", { cuidado: "Cuidado", peluqueria: "Peluquería" }]]) {
    const campos = Object.keys(suyos);
    if (campos.some((c) => suNombre(c))) BARRAS.find((b) => b.clave === clave).etiqueta = campos.map((c) => suNombre(c) || suyos[c]).join(" y ");
  }
}

function hojaMovimientos() {
  return hojaMov;
}

// Lo aprendido de ese comercio o, si no hay nada, lo que sugieren las palabras; null si no se sabe.
function categoriaHablada(reglas, comercio) {
  const pista = PISTAS.find(([, re]) => re.test(normalizarComercio(comercio)));
  const aprendida = buscarSugerencia(reglas, comercio);
  return (CATEGORIAS_MENU.includes(aprendida) && aprendida) || (pista ? pista[0] : null);
}

// ---- Copia semanal del Excel. estado: { hecha } y, mientras se intenta una, { desde, pasadas, carpeta, nombre, pedida,
// aceptada, seguimiento, fallo, avisado }.
const DIAS_ENTRE_COPIAS = 7;
const COPIAS_GUARDADAS = 8;

function copiaCaducada(estado, ahora) {
  return !estado.hecha || ahora - new Date(estado.hecha) >= DIAS_ENTRE_COPIAS * 86400000;
}

// Texto del aviso si lleva más de un día sin conseguirla, y otra vez cada semana mientras siga igual. Si no, null.
function avisoCopia(estado, ahora) {
  const dias = (iso) => (iso ? (ahora - new Date(iso)) / 86400000 : Infinity);
  // Con pocas pasadas no se sabe: puede que el iPhone haya estado apagado y la copia ya esté.
  if (!estado.desde || dias(estado.desde) < 1 || estado.pasadas < 3 || dias(estado.avisado) < DIAS_ENTRE_COPIAS) return null;
  return `Llevo ${dias(estado.desde) < 2 ? "un día" : `${Math.floor(dias(estado.desde))} días`} intentando guardar la copia semanal de tu Excel` +
    `${estado.fallo ? `. ${estado.fallo.texto.replace(/\.$/, "")}` : ""}. Toca para probar ahora.`;
}

function nombreCopia(libro, ahora) {
  return `${libro.replace(/\.xlsx$/i, "")} copia ${fechaLocalIso(ahora)} ${dos(ahora.getHours())}${dos(ahora.getMinutes())}.xlsx`;
}

function esCopia(nombre) {
  return / copia \d{4}-\d{2}-\d{2} \d{4}\.xlsx$/i.test(nombre);
}

// De los archivos de la carpeta, las copias de este libro que sobran: solo se guardan las últimas.
function copiasSobrantes(archivos, libro) {
  const base = `${libro.replace(/\.xlsx$/i, "")} copia `;
  return archivos.filter((x) => esCopia(x.name) && x.name.length === base.length + 20 && x.name.startsWith(base))
    .sort((a, b) => (a.name < b.name ? 1 : -1)).slice(COPIAS_GUARDADAS);
}

// [{ etiqueta, gastado, limite, diferencia, categorias }] a dibujar. limite null: sin barra, solo la cifra. En el mediano caben
// dos. categorias: las que suman en ella, para añadir un gasto al tocarla.
function barrasVisibles(eleccion, t, grande, personas = 1) {
  const elegidas = eleccion && eleccion.length ? barrasActuales(eleccion) : BARRAS;
  const lista = elegidas.map((e) => {
    if (e.clave) {
      const { categorias = [], etiqueta = e.etiqueta } = BARRAS.find((b) => b.clave === e.clave) || {};
      // Fijos con las filas que ha elegido él: se suman de las del mes, no de lo guardado.
      const suyas = e.clave === "fijos" && Array.isArray(e.puestas) && t.filas ? { gastado: e.puestas.filter((f) => f in t.filas).reduce((s, f) => s + t.filas[f], 0) } : {};
      return t[e.clave] && Object.assign({ etiqueta, categorias }, t[e.clave], suyas, { limite: t[e.clave].limite || null }, diferencia(t, categorias));
    }
    if (!(e.fila in t.filas)) return null; // esa pestaña no tiene la fila
    const clave = Object.keys(CATEGORIA_DE_FILA).find((k) => FILAS_RESUMEN[k].map(normalizarEtiqueta).includes(e.fila));
    const categorias = clave ? [CATEGORIA_DE_FILA[clave]] : [];
    return Object.assign({ etiqueta: e.etiqueta, categorias, gastado: t.filas[e.fila] + (t.porEnviar[categorias[0]] || 0), limite: e.limite ? e.limite * personas : null },
      diferencia(t, categorias));
  }).filter(Boolean);
  return lista.slice(0, grande ? MAXIMO_BARRAS : 2);
}

// Sin categoría en el iPhone y no arreglados ya a mano en el Excel, donde se pueden haber clasificado o borrado. enviados: los que había al leer la
// tabla. Con tabla null no se ha leído: de los borrados, los que ya se sabían (resumen.quitados).
function pendientesDeClasificar(pagos, tabla, enviados, resumen = null) {
  const enExcel = new Map((tabla || []).filter((f) => f.id).map((f) => [String(f.id), f]));
  const quitados = (resumen && resumen.quitados) || [];
  return fusionarPagos(pagos).filter((p) => {
    if (!p.provisional && p.categoria !== SIN_CATEGORIA) return false;
    const fila = enExcel.get(p.id);
    if (fila) return fila.categoria === SIN_CATEGORIA;
    return porEnviar(p, enviados) || !(tabla || quitados.includes(p.id));
  });
}

function fechaDeSerial(serial) {
  const d = new Date(Math.round((serial - 25569) * 86400) * 1000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

// Una fila de Movimientos como pago, para poder corregirla. Manda lo que dice el Excel, por si se cambió allí a mano;
// de «guardado» (el mismo pago en el iPhone, si aún está) sale lo que el Excel no tiene.
function pagoDesdeFila(f, guardado) {
  const numero = (v) => (typeof v === "number" ? v : null);
  const moneda = f.moneda || "EUR";
  const original = numero(f.importeOriginal);
  const enEuros = numero(f.importe);
  const cambio = moneda !== "EUR" && original && enEuros ? original / enEuros : null;
  const automaticas = [NOTA_PROVISIONAL, NOTA_DUPLICADO, NOTA_CAMBIO, NOTA_CAMBIO_MANUAL, NOTA_REVISAR_CAMBIO, NOTA_REVISAR_IMPORTE, NOTA_RECHAZADO];
  const notas = String(f.nota || "").split("; ").filter((n) => n && !automaticas.some((a) => n.startsWith(a)));
  const viaje = notas.length && PARTIDAS_VIAJE.some((p) => notas[0].endsWith(` · ${p}`)) ? notas.shift() : null;
  const fija = numero(f.fija);
  const pago = Object.assign({}, guardado || {}, {
    version: VERSION, id: String(f.id), fecha: fechaDeSerial(f.fecha).toISOString(), comercio: String(f.comercio), moneda,
    importe: moneda === "EUR" ? enEuros ?? original : original, categoria: f.categoria || SIN_CATEGORIA, reparto: f.reparto || "Todo mío",
    personas: numero(f.personas) || 1, otra_incluida: f.incluida === "Sí", mi_parte_fija: fija === null ? null : fija * (cambio || 1),
    origen: f.origen || "Manual", enExcel: true, // si la fila desaparece, es que se ha borrado (planificarEnvio)
  });
  for (const campo of ["provisional", "automatico", "correccion", "solo_reparto", "eliminado", "etiqueta_viaje", "cambio_fijo", "cambio_a_mano", "sin_cambio", "nota"]) delete pago[campo];
  if (viaje) pago.etiqueta_viaje = viaje;
  if (cambio) pago.cambio_fijo = cambio;
  if (cambio && String(f.nota || "").split("; ").includes(NOTA_CAMBIO_MANUAL)) pago.cambio_a_mano = true; // lo puso quien apuntó: no se vuelve a pedir al BCE
  if (moneda !== "EUR" && original && !enEuros) pago.sin_cambio = true; // el BCE no contestó: la fila se quedó sin euros
  if (notas.length) pago.nota = notas.join("; ");
  return pago;
}

// El cambio escrito a mano: cuántas unidades de la moneda son 1 €, como lo da el BCE («1,09» dólares por euro). Número positivo y de sentido común.
function leerCambio(texto) {
  let n = NaN;
  try { n = Math.abs(parseNumero(texto)); } catch (e) {} // sin número que se entienda: el mismo aviso
  if (!(n > 0) || !Number.isFinite(n) || n > 100000) throw new Error("El cambio tiene que ser un número mayor que cero: cuántas unidades de esa moneda son 1 €.");
  return n;
}

// Un cambio que solo toca la categoría y el reparto (solo_reparto: el botón del widget, que no mira el Excel): todo lo demás,
// como esté en su fila, que puede haberse cambiado allí a mano.
function repartoSobreFila(f, pago) {
  const { categoria, reparto, personas, otra_incluida, mi_parte_fija } = pago;
  return { ...pagoDesdeFila(f, pago), categoria, reparto, personas, otra_incluida, mi_parte_fija };
}

// «Revisar pagos»: { pendientes } sin categoría, de cualquier fecha, y { apuntados } de este mes y el pasado, del más
// reciente al más antiguo, y detrás los de meses que aún no han llegado. Salen del Excel, menos lo que el iPhone aún no ha
// enviado. tabla null: sin conexión.
function listaRevision(pagos, tabla, enviados, ahora, quien = "", principal = quien) {
  const enIphone = new Map(fusionarPagos(pagos).map((p) => [p.id, p]));
  const cambiado = (p) => !p.provisional && porEnviar(p, enviados);
  const lista = [];
  const enExcel = new Set();
  for (const f of tabla || []) {
    if (!f.id) continue;
    enExcel.add(String(f.id));
    if (typeof f.fecha !== "number") continue;
    const p = enIphone.get(String(f.id));
    const de = f.quien || principal;
    // De la otra persona, solo lo que se le apuntó desde este iPhone y sigue siendo todo suyo.
    const suyo = de !== quien && !!p && titular(p, quien) === de && f.reparto === "Todo mío";
    if (p && cambiado(p) && (de === quien || suyo)) lista.push(Object.assign({}, p, { enExcel: true }));
    else if (de === quien) lista.push(pagoDesdeFila(f, p));
    else if (suyo) lista.push(Object.assign(pagoDesdeFila(f, p), { reparto: p.reparto }));
  }
  for (const p of enIphone.values()) {
    if (enExcel.has(p.id)) continue;
    // Si ya se envió y no está en el Excel, es que se borró allí a propósito.
    if (!tabla || porEnviar(p, enviados)) lista.push(p);
  }
  const vivos = lista.filter((p) => !p.eliminado).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  const desde = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const hasta = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 1);
  const apuntados = vivos.filter((p) => !faltaCategoria(p) && !faltaCambio(p) && new Date(p.fecha) >= desde);
  const futuro = (p) => new Date(p.fecha) >= hasta; // las partes de un gasto repartido en meses
  return { pendientes: vivos.filter((p) => faltaCategoria(p) || faltaCambio(p)), apuntados: apuntados.filter((p) => !futuro(p)).concat(apuntados.filter(futuro).reverse()) };
}

function faltaCategoria(p) {
  return !!p.provisional || p.categoria === SIN_CATEGORIA;
}

// Un pago en otra moneda cuya fila se quedó sin euros porque el BCE no dio el cambio: hay que ponerlo a mano.
function faltaCambio(p) {
  return !!p.sin_cambio && !p.eliminado;
}

function etiquetaRevision(p, conCategoria = true) {
  const d = new Date(p.fecha);
  const categoria = p.provisional ? SIN_CATEGORIA : p.categoria;
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)} · ${p.comercio} · ${formatoImporte(p.importe, p.moneda)}` + (conCategoria ? ` · ${categoria}` : "");
}

function letraColumna(n) {
  let letras = "";
  for (let c = n; c > 0; c = Math.floor((c - 1) / 26)) letras = String.fromCharCode(65 + ((c - 1) % 26)) + letras;
  return letras;
}

// ---- Histórico: ingresos, gastos y dinero total de cada mes, de todas las pestañas de año (widgets de gráficas).

// Pestañas de cada año para un modo: { 2025: ["2025 A", "2025 E"], 2026: ["2026 I"] }. Antes de haber dos personas las
// pestañas se llamaban solo con el año (o con otra letra): son de la primera.
function hojasPorAnio(nombres, config, modo) {
  const anios = {};
  for (const n of nombres) {
    const m = n.match(/^(\d{4})(?: ([^+]+))?$/);
    if (m && !(m[1] in anios)) anios[m[1]] = [];
  }
  for (const a of Object.keys(anios)) {
    const propia = hojaDe(config, modo, a);
    if (nombres.includes(propia)) anios[a] = [propia];
    else if (modo === "persona1") {
      anios[a] = nombres.filter((n) => /^\d{4}( [^+]+)?$/.test(n) && n.startsWith(a) && n !== `${a} ${config.sufijo2}`);
    }
    if (!anios[a].length) delete anios[a];
  }
  return anios;
}

// { meses: [{ mes, ingresos, gastos, total, liquido, filas }], siguiente }: «total» es el dinero al empezar el mes, «liquido», la parte sin invertir, «filas», lo gastado en cada fila, y «siguiente», el del
// enero de después, que cada pestaña lleva en su última columna. El primer año puede no empezar en enero.
function serieDeHoja(valores, anio) {
  const filas = [["ingresos", "INGRESOS"], ["gastos", "TOTAL GASTO"], ["total", "TOTAL"]].map(([k, t]) => [k, buscarFila(valores, [t])]);
  filas.push(["liquido", valores.findIndex((f) => /^LIQUIDO/.test(normalizarEtiqueta(f[0])))]);
  const meses = [];
  let siguiente = null;
  let anterior = 0;
  for (let c = 1; c < valores[0].length; c++) {
    const n = MESES.indexOf(normalizarEtiqueta(valores[0][c])) + 1;
    if (!n) break;
    const dato = { mes: `${anio}-${dos(n)}` };
    for (const [k, f] of filas) dato[k] = f >= 0 && typeof valores[f][c] === "number" ? valores[f][c] : null;
    if (n <= anterior) {
      siguiente = dato.total;
      break;
    }
    anterior = n;
    if (dato.ingresos === null && dato.gastos === null && dato.total === null) continue;
    dato.filas = resumenDesdeValores(valores, dato.mes, {}, [], 0, "").filas;
    meses.push(dato);
  }
  return { meses, siguiente };
}

// Lo previsto hasta que acaba el año que viene, sin los de más allá.
const hastaElQueViene = (puntos, mesActual) => puntos.filter((p) => p.mes <= `${Number(mesActual.slice(0, 4)) + 2}-01`);

// Los años posteriores a «desde» pueden haberse leído antes que los demás: su dinero total se mueve lo mismo que haya cambiado el final del
// año anterior, que es de donde parten.
function enlazarLejanos(anios, hojas, desde) {
  const r = { ...hojas };
  const unica = (a) => ((anios[a] || []).length === 1 ? r[anios[a][0]] : null);
  for (const a of Object.keys(anios).sort().filter((x) => Number(x) > desde)) {
    const [antes, s] = [unica(Number(a) - 1), unica(a)];
    const primero = s && s.meses.find((m) => m.total !== null);
    const cambio = primero && antes && antes.siguiente !== null && primero.mes.endsWith("-01") ? antes.siguiente - primero.total : 0;
    if (Math.abs(cambio) < 0.005) continue;
    const mover = (n) => (n === null ? null : redondear(n + cambio));
    r[anios[a][0]] = { ...s, meses: s.meses.map((m) => ({ ...m, total: mover(m.total), liquido: mover(typeof m.liquido === "number" ? m.liquido : null) })), siguiente: mover(s.siguiente) };
  }
  return r;
}

// Une los años en una sola lista. Si un año tiene varias pestañas, vale la que enlaza con el dinero del año siguiente.
function unirHistorico(historico) {
  const anios = Object.keys((historico && historico.anios) || {}).sort();
  const puntos = [];
  let despues = null; // primer total del año siguiente
  for (const a of anios.slice().reverse()) {
    const series = historico.anios[a].map((h) => historico.hojas[h]).filter(Boolean);
    if (!series.length) continue;
    const lejos = (s) => (despues === null || s.siguiente === null ? Infinity : Math.abs(s.siguiente - despues));
    const s = series.reduce((x, y) => (lejos(y) <= lejos(x) ? y : x));
    if (!puntos.length && s.siguiente !== null) puntos.push({ mes: `${Number(a) + 1}-01`, ingresos: null, gastos: null, total: s.siguiente });
    puntos.unshift(...s.meses);
    const primero = s.meses.find((m) => m.total !== null);
    despues = primero ? primero.total : null;
  }
  return puntos;
}

// Los 12 meses de las columnas, y los totales de lo que ya ha pasado (el mes en curso incluido). Con anio, de enero a diciembre;
// sin él, el mes en curso y los 11 anteriores, y enero lleva el año («’27») para ver dónde cambia.
// objetivo: % de los ingresos a ahorrar. tope: lo que se podía gastar ese mes; meta: lo que había que ahorrar en esos meses.
function datosAnuales(puntos, anio, mesActual, objetivo = OBJETIVO_AHORRO) {
  const lista = MESES.map((_, i) => `${anio}-${dos(i + 1)}`);
  if (!anio) for (let i = 11, mes = mesActual; i >= 0; i--, mes = mesAnterior(mes)) lista[i] = mes;
  const meses = lista.map((mes) => {
    const p = puntos.find((x) => x.mes === mes) || {};
    const hay = typeof p.ingresos === "number" || typeof p.gastos === "number";
    const ingresos = p.ingresos || 0;
    const gastos = p.gastos || 0;
    return { mes, letra: !anio && mes.endsWith("-01") ? `’${mes.slice(2, 4)}` : nombreMes(mes)[0], hay, ingresos, gastos, ahorro: ingresos - gastos, tope: ingresos * (1 - objetivo / 100), previsto: mes > mesActual };
  });
  // De un año que aún no ha empezado solo hay previsión: se suma entera.
  const cuentan = anio && `${anio}` > mesActual.slice(0, 4) ? meses : meses.filter((m) => !m.previsto);
  const suma = (k) => cuentan.reduce((t, m) => t + m[k], 0);
  return { anio, meses, objetivo, meta: (suma("ingresos") * objetivo) / 100, ingresos: suma("ingresos"), gastos: suma("gastos"), ahorro: suma("ahorro"),
    maximo: Math.max(0, ...meses.map((m) => Math.max(m.ingresos, m.gastos))) };
}

// Dinero total mes a mes desde un mes («2026-05»): lo pasado hasta hoy y lo previsto por el propio Excel. Los meses de antes de empezar a usarlo
// están en blanco: solo arrastran el dinero de partida, y no salen.
function datosDinero(puntos, mesActual, desde) {
  const usado = puntos.find((p) => typeof p.ingresos === "number" || typeof p.gastos === "number");
  let lista = puntos.filter((p) => p.total !== null && (!desde || p.mes >= desde) && (!usado || p.mes >= usado.mes));
  const primero = lista.findIndex((p) => p.total !== 0);
  lista = primero > 0 ? lista.slice(primero) : lista;
  const hoy = lista.reduce((k, p, i) => (p.mes <= mesActual ? i : k), -1);
  return { puntos: lista.map(({ mes, total }) => ({ mes, total })), hoy };
}

// Marcas redondas para un eje: 3 o 4 líneas que cubren de min a max.
function marcasEje(min, max, lineas = 4) {
  if (!(max > min)) max = min + lineas; // todo igual, como en un Excel recién creado: el eje tiene que medir algo
  const bruto = (max - min) / lineas || 1;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * base).find((p) => p >= bruto);
  const marcas = [];
  for (let v = Math.floor(min / paso) * paso; v < max + paso; v += paso) marcas.push(Math.round(v * 100) / 100);
  return marcas;
}

// 842 → «842», 1421 → «1,4k», 30483 → «30k».
function formatoCorto(n) {
  const signo = Math.round(n) < 0 ? "−" : "";
  const a = Math.abs(n);
  const texto = a < 999.5 ? formatoNumero(a, 0) : `${formatoNumero(a / 1000, a < 9950 ? 1 : 0).replace(/,0$/, "")}k`;
  return signo + texto;
}

// Las cifras de un eje. Si en miles saldrían repetidas («9,8k» en todas), enteras: «9.820».
function etiquetasEje(marcas) {
  const cortas = marcas.map(formatoCorto);
  return new Set(cortas).size === cortas.length ? cortas : marcas.map((m) => formatoNumero(m, 0));
}

// En miles y con signo, sin unidad: 1421 → «+1,4», -350 → «−0,4».
function formatoMiles(n) {
  const a = Math.abs(n) / 1000;
  const texto = formatoNumero(a, a < 9.95 ? 1 : 0);
  return Number(texto.replace(",", ".")) === 0 ? "0" : (n < 0 ? "−" : "+") + texto;
}

function formatoSigno(n) {
  return `${Math.round(n) < 0 ? "−" : "+"}${formatoNumero(Math.abs(n), 0)} €`;
}

// «ene 2028»
function mesCorto(mes) {
  return `${MESES[Number(mes.slice(5)) - 1].slice(0, 3).toLowerCase()} ${mes.slice(0, 4)}`;
}

// Campo Parameter de las gráficas: un año, «juntos», un nombre o las dos cosas
// («juntos 2026»). Con mes delante («5/2026») es solo desde cuándo empezar.
function parametroGrafica(config, parametro) {
  const t = String(parametro === null || parametro === undefined ? "" : parametro);
  const m = t.match(/(?:\b(0?[1-9]|1[0-2])[/-])?\b(20\d\d)\b/);
  return { anio: m && !m[1] ? Number(m[2]) : null, desde: m ? `${m[2]}-${dos(Number(m[1] || 1))}` : null, modo: modoWidget(config, m ? t.replace(m[0], " ") : t) };
}

// Aquí y no en quien la usa: así vale para cualquier script que cargue esta biblioteca.
if (typeof Keychain !== "undefined" && Keychain.contains("gastos_config")) {
  const { ficha, nombres } = JSON.parse(Keychain.get("gastos_config"));
  if (ficha) usarFicha(ficha);
  else if (nombres) usarNombres(nombres);
}

module.exports = { FILAS_RESUMEN, CATEGORIA_DE_FILA,
  CAMPOS, CASILLA_NOMBRES, leerNombresPuestos, usarNombres, suNombre, enFila, rotuloDe, categoriaDe, categoriasDe, categoriaActual, conCategoriaActual, boteDe, boteActual, fijosActuales, barrasActuales, mismoTexto,
  usarFicha, hojaMovimientos, CONFIG_NUEVA, perfilDesde, hojaDe, modoWidget, configDesdeLibro, codificarEnlace, noEsTexto, textoCelda, conIdPropio, permiteReparto, nombreLimite, sitioDeNombre,
  VERSION, SIN_CATEGORIA, RECHAZADO, INGRESO_EXTRA, CATEGORIAS_CASA, CATEGORIAS_REPARTO, CATEGORIAS_MENU,
  redondear, parseNumero, parseImporte, normalizarComercio, claveRegla, buscarSugerencia, recordarCategoria,
  MONEDAS, titular, repartoVale, esCasa, eliminar, necesitaReparto, esTarjetaTransporte, categoriaAutomatica, faltaImporte, opcionesMenu, opcionesBarra, masUsadas, sitiosDeSiempre, repartoPorDefecto, repartoDesdeOpcion, calcularPartes, conImporte,
  generarId, mesDe, prefijoMes, construirPago, MAXIMO_MESES, sePuedeRepartir, repartirEnMeses, fusionarPagos, formatoNumero, formatoImporte,
  textoConfirmacion, nombreMes, horaDatos, motivoParada, avisoParada, filasQueFaltan, nivelBarra, colorBarra, sinLeer, totalesWidget,
  COLUMNAS, CALCULADAS, NOTA_PROVISIONAL, NOTA_DUPLICADO, NOTA_CAMBIO, NOTA_CAMBIO_MANUAL, NOTA_REVISAR_CAMBIO, NOTA_REVISAR_IMPORTE, NOTA_RECHAZADO, faltaCambio, leerCambio,
  serialExcel, mesDeSerial, fechaLocalIso, urlBce, parseCsvBce, filaTabla, esFinal, estadoEnviado, hayQueEnviar,
  planificarEnvio, filaVacia, idsPorArreglar, huellaDelAnio, normalizarEtiqueta, buscarFila, columnaMes, resumenDesdeValores,
  pendientesDeClasificar, listaRevision, porEnviar, pagoDesdeFila, repartoSobreFila, faltaCategoria, etiquetaRevision,
  letraColumna,
  enlacePanel, enlaceAviso, BARRAS, CATEGORIAS_APARTE, filasDeBarra, opcionesFijos, gastadoPorBarra, esFilaAparte, parteDe, compararMeses, ritmoMes, objetivoAhorro, mesesCerrados, proponerLimites, esCifraFija, vencimientos, pagoFijo, filaQueYaCuenta, leerEntrada, entradaVacia, gastoHablado,
  categoriaHablada, copiaCaducada, avisoCopia, copiasSobrantes, nombreCopia, esCopia, MAXIMO_BARRAS, filasDeGasto, etiquetaFila, opcionesBarras, barrasVisibles, PARTIDAS_VIAJE, viajeDeMoneda,
  repartoRecordado, recordarReparto, etiquetaReparto, avisoLimite, avisoCierre, ritmoDelMes, fraseRitmo, fijosParaRitmo, fraseAnioPasado, textoCierre, mesAnterior,
  filasSinFormulas, hojasPorAnio, serieDeHoja, hastaElQueViene, enlazarLejanos, unirHistorico, datosAnuales, datosDinero, marcasEje, etiquetasEje, formatoCorto, formatoMiles, formatoSigno, mesCorto, parametroGrafica,
};

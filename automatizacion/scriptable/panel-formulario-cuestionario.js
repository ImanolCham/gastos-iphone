// panel-formulario-cuestionario.js — el cuestionario para empezar de cero: las cuentas con lo que se va contestando y sus pantallas. losNombres(), sumas(),
// reparto() y cuestionario() viajan como texto dentro del HTML, junto a pagina(); las dos primeras las usa también gastos-cuestionario, que lo escribe en el Excel.
const { parseNumero, noEsTexto } = typeof importModule === "function" ? importModule("gastos-lib") : require("./gastos-lib.js"); // en la página están al lado

const ESTILO = `
.pregunta{font-size:26px;line-height:1.15;letter-spacing:-.01em;text-transform:none;margin:4px 4px 6px;text-wrap:balance}.pregunta+.q{margin:0 4px 16px;font-size:15px}.pregunta+.q:empty{display:none}.form input[aria-invalid]{color:var(--mal)}
.ajuste.cosa{padding-top:4px;padding-bottom:4px}.cosa input{width:4.5em!important}.ajuste .nombre,.titulo .nombre{flex:1;min-width:0;width:auto!important;text-align:left!important;font-size:16px!important;font-weight:400!important;text-overflow:ellipsis}.lapiz{flex:1;min-width:0;display:flex;align-items:center;gap:8px}.lapiz svg{flex:none;width:14px;height:14px;fill:none;stroke:var(--tenue);stroke-width:2;stroke-linejoin:round}.nombre::placeholder{color:inherit;opacity:1}.titulo{display:flex;margin:0 0 4px}.titulo .nombre{font-size:17px!important;font-weight:600!important;min-height:44px;padding:0;border:0;background:none;color:inherit}.cada{flex:none;min-width:60px;min-height:44px;padding:0 10px;border-radius:14px;background:var(--pista);font-size:14px;text-align:center}.opc small{color:inherit;opacity:.7}
.dejar{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;font-size:14px;color:var(--tenue)}
`;

// Los nombres que se han cambiado. nombre(campo): el que lleva ahora; puestos: { campo: el suyo }, solo los distintos; mal: { campo: por qué no vale }.
// Cada campo, con el que sale en la pregunta y los que lleva por dentro el Excel, que no puede usar otro. Quien los escribe en el Excel es gastos-cuestionario.
// Solo puede usar noEsTexto (gastos-lib).
function losNombres(r) {
  const CAMPOS = { alquiler: ["Alquiler o hipoteca", "Alquiler"], luz: ["Luz, agua y gas", "Elec y agua"], internet: ["Internet", "Wifi"], viajes: ["Viajes", "Futuro viaje"], movil: ["Cambiar de móvil", "Móvil"],
    comida: ["Comida", "Compra comida"], ocio: ["Ocio", "Ocio media"], gasolina: ["Gasolina"], transporte: ["Transporte", "Coche y transporte"], casa: ["Cosas de la casa", "Cosas del hogar"], ropa: ["Ropa"],
    cuidado: ["Cuidado personal"], peluqueria: ["Peluquería", "Peluquería/pelo"], extras: ["Extras", "Extra"] };
  const OTROS = ["LIMPIEZA", "INGRESO EXTRA", "INGRESOS", "SIN CATEGORIA", "RECHAZADO", "OTROS BOTES", "SPOTIFY", "NETFLIX", "ICLOUD", "GIMNASIO", "SEGUROS", "IA", "OTRO GASTO FIJO", "GASTO", "GASTOS", "VERDADERO", "FALSO", "TRUE", "FALSE"];
  const llano = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/^GASTOS? (?=.)/, "");
  // Fuera lo que en una fórmula de Excel significa otra cosa.
  const limpiar = (t) => t.normalize("NFC").replace(/[^\p{L}\p{N} .'()&/+-]+/gu, " ").replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s+/g, " ").slice(0, 30).trim();
  const escritos = r.nombres || {};
  const puestos = {};
  const mal = {};
  for (const c of Object.keys(CAMPOS)) {
    const escrito = String(escritos[c] || "").trim();
    const suyo = limpiar(escrito);
    if (escrito && !/\p{L}/u.test(suyo)) mal[c] = "Ponle un nombre con letras.";
    else if (suyo && suyo !== CAMPOS[c][0]) puestos[c] = suyo;
  }
  const nombre = (c) => puestos[c] || (CAMPOS[c] || [])[0];
  for (const [c, suyo] of Object.entries(puestos)) {
    const n = llano(suyo);
    if (OTROS.includes(n) || Object.keys(CAMPOS).some((o) => o !== c && [nombre(o), ...CAMPOS[o], ...(o === "viajes" ? [`Futuro ${nombre(o)}`] : [])].some((x) => llano(x) === n))) mal[c] = "Ese nombre ya lo usa otra cosa. Pon otro.";
    else if (noEsTexto(suyo)) mal[c] = "Excel lo tomaría por una fecha o una cifra. Pon otro.";
  }
  return { nombre, puestos, mal };
}

// Las cuentas con las respuestas tal como se han escrito. cuanto: cada cifra (lo anual, ya dividido); mal: { campo: por qué no vale }. En blanco es 0.
// Solo puede usar parseNumero (gastos-lib) y losNombres. Lo que se invierte cuenta como ahorro.
function sumas(r) {
  const cuanto = {};
  const mal = {};
  const escrito = (v) => String(v === undefined || v === null ? "" : v).trim();
  const redondo = (n) => Math.round(n * 100) / 100;
  const leer = (campo, texto) => {
    let n = 0;
    try { if (escrito(texto)) n = parseNumero(escrito(texto)); } catch (e) { n = -1; }
    if (n < 0) mal[campo] = "No entiendo esa cantidad.";
    return (cuanto[campo] = Math.max(0, n));
  };
  const total = (campos) => redondo(campos.reduce((n, c) => n + leer(c, r[c]), 0));
  for (const [campo, porque] of Object.entries(losNombres(r).mal)) mal[`n.${campo}`] = porque;
  if (!escrito(r.nombre)) mal.nombre = "Pon tu nombre.";
  if (!leer("ingresos", r.ingresos) && !mal.ingresos) mal.ingresos = "Pon cuánto te entra al mes.";
  const casa = total(["alquiler", "luz", "internet"]);
  let fijos = 0;
  for (const x of r.fijos || []) {
    const campo = `f.${x.id}`;
    if (!escrito(x.importe)) mal[campo] = "Falta cuánto pagas.";
    fijos += cuanto[campo] = leer(campo, x.importe) / (x.anual ? 12 : 1);
    if (/^otro:/.test(x.id) && !escrito(x.nombre)) mal[`n.${x.id}`] = "Ponle un nombre.";
  }
  fijos = redondo(fijos);
  const apartas = total(["viajes", "movil"]);
  const botes = total(["viajesHay", "movilHay"]);
  const dia = total(["comida", "ocio", "gasolina", "transporte", "casa", "ropa", "cuidado", "peluqueria", "extras"]);
  total(["invierte", "dinero"]);
  let objetivo = escrito(r.ahorro) ? leer("ahorro", r.ahorro) : 20;
  if (mal.ahorro || objetivo < 1 || objetivo > 99) { mal.ahorro = "Pon un número del 1 al 99."; objetivo = 20; }
  const { ingresos } = cuanto;
  const ahorras = redondo(ingresos - casa - fijos - apartas - dia);
  return { mal, cuanto, casa, fijos, apartas, botes, dia, objetivo, paraAhorrar: redondo((ingresos * objetivo) / 100), quedan: redondo((ingresos * (100 - objetivo)) / 100 - casa - fijos - apartas),
    ahorras, pct: ingresos ? Math.round((ahorras * 100) / ingresos) : 0 };
}

// «Repártelo tú»: a ojo, a múltiplos de 5 y sin pasarse. puesto: { campo: cuánto }, que se respeta; si ya está todo, se reparte otra vez entero.
// Null si no queda nada que repartir.
function reparto(quedan, puesto = {}) {
  const PARTES = { comida: 40, ocio: 20, gasolina: 10, transporte: 5, casa: 5, ropa: 5, cuidado: 3, peluqueria: 2, extras: 10 };
  const todos = Object.keys(PARTES);
  const faltan = todos.filter((k) => puesto[k] === undefined);
  const campos = faltan.length ? faltan : todos;
  const hay = faltan.length ? todos.reduce((n, k) => n - (puesto[k] || 0), quedan) : quedan;
  const partes = campos.reduce((n, k) => n + PARTES[k], 0);
  const r = {};
  for (const k of campos) r[k] = Math.max(0, Math.floor((hay * PARTES[k]) / (partes * 5)) * 5);
  return Object.values(r).some((n) => n) ? r : null;
}

// Se ejecuta dentro de la página: solo puede usar lo que recibe, parseNumero (gastos-lib), losNombres, sumas y reparto.
// hay(): lo de Ajustes, que dice si faltan las preguntas. de(mes): su nombre. alMes(): deja puesta la pestaña del mes. empezada(): ya hay inversiones.
function cuestionario({ h, justo, hay, pintar, cola, de, alMes, empezada }) {
  const CLAVE = "cuestionario"; // en la cola, uno solo: guardar otra vez cambia el que hubiera
  const REPASO = 9; // va detrás de las nueve preguntas
  const COSAS = [["spotify", "Spotify"], ["netflix", "Netflix"], ["icloud", "iCloud"], ["gimnasio", "Gimnasio"], ["seguros", "Seguros"], ["ia", "IA"]];
  const CASA = ["alquiler", "luz", "internet"];
  const BOTES = ["viajes", "movil"];
  const DIA = ["comida", "ocio", "gasolina", "transporte", "casa", "ropa", "cuidado", "peluqueria", "extras"];
  // Lo que se está contestando: { ensayo, repite, clave, espera, error, fallida, paso, vuelve (al repaso), r: lo escrito, cuando: el momento del dinero de
  // hoy, otra: un ahorro que no es de los cuatro, final: lo que escribiría el ensayo }
  let f = null;
  let arriba = 0;
  let numero = 0;
  const orden = (x) => `gastos-panel://ajuste/${encodeURIComponent(JSON.stringify(x))}`;
  const ahora = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); };
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`;
  const lo = (c) => String(f.r[c] === undefined || f.r[c] === null ? "" : f.r[c]);
  const puesto = (c) => !!lo(c).trim();
  const cosa = (id) => f.r.fijos.find((x) => x.id === id);
  const deSiempre = (x) => (COSAS.find(([id]) => id === x.id) || [])[1];
  const nombreDe = (x) => String(x.nombre || "").trim() || deSiempre(x) || "";
  // El nombre de un campo, para decirlo. Undefined si no tiene: «ingresos», «dinero»…
  const llamado = (c) => { const { nombre } = losNombres(f.r); const b = c.replace(/Hay$/, ""); return BOTES.includes(b) ? `${nombre(b)}, ${b === c ? "al mes" : "lo que ya tienes"}` : nombre(c); };
  const inviertes = () => (f.r.inviertes === undefined && puesto("invierte") ? true : f.r.inviertes);
  const elMes = () => de(ahora().slice(0, 7)).split(" ")[0];
  const alMes12 = (x) => { try { return x.anual && String(x.importe).trim() ? `${justo(Math.round((parseNumero(String(x.importe)) / 12) * 100) / 100)} al mes` : ""; } catch (e) { return ""; } };

  // ---- Por dónde va
  const campos = (paso) => [["nombre"], ["ingresos"], CASA.flatMap((c) => [`n.${c}`, c]), f.r.fijos.flatMap((x) => [`n.${x.id}`, `f.${x.id}`]), ["n.viajes", "viajes", "viajesHay", "n.movil", "movil", "movilHay"], ["invierte"], ["ahorro"], DIA.flatMap((c) => [`n.${c}`, c]), ["dinero"]][paso];
  const enBlanco = (paso) => (paso === 3 ? !f.r.fijos.length : paso === 5 ? inviertes() === undefined : !campos(paso).some(puesto));
  // Qué hay que arreglar en esa pregunta, o null.
  function queFalla(s, paso) {
    const c = campos(paso).find((x) => s.mal[x]);
    if (!c) return paso === 8 && f.repite && !puesto("dinero") ? "Pon lo que tienes hoy: lo de la otra vez ya no vale." : null;
    const id = c.replace(/^[fn]\./, "");
    const nombre = id === c ? llamado(c) : cosa(id) ? nombreDe(cosa(id)) : f.r.nombres[id].trim();
    return nombre ? `${nombre}: ${s.mal[c].charAt(0).toLowerCase()}${s.mal[c].slice(1)}` : s.mal[c];
  }
  function subir() {
    pintar();
    window.scrollTo(0, 0);
    const campo = document.getElementById("c-primero");
    if (campo && !campo.value && !(f && f.error)) campo.focus();
  }
  const ir = (paso, vuelve = false) => { Object.assign(f, { paso, vuelve, error: null }); subir(); };
  const falta = (texto, mas = {}) => { Object.assign(f, { error: texto }, mas); subir(); return null; };
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }
  // Lo de hoy, otro día ya no vale: se pregunta otra vez. Lo que se tocó de ya cobrado o pagado, tampoco, aunque no se pusiera el dinero.
  function caduca() {
    const dias = [f.cuando, f.r.hecho.length ? f.r.hechoEl : null].filter(Boolean).map((x) => x.slice(0, 10));
    if (dias.every((x) => x === ahora().slice(0, 10))) return false;
    Object.assign(f.r, { dinero: "", hecho: [] });
    f.cuando = null;
    return true;
  }
  function empezar({ paso = 0, respuestas, cuando = null }, mas = {}) {
    Object.assign(f, { espera: null, r: Object.assign({ ahorro: "20", fijos: [], hecho: [], nombres: {} }, respuestas), cuando, paso: paso || 0, vuelve: false }, mas);
    if (caduca() && f.paso > 8) Object.assign(f, { paso: 8, vuelve: true, error: "Ya es otro día: pon lo que tienes hoy." });
  }
  // La pide el enlace que se toca; al abrir el panel desde el alta, el script (clave «inicio»).
  function abrir(ensayo, clave) {
    if (!f) arriba = window.scrollY;
    f = { ensayo, clave: clave || `c${Date.now()}-${++numero}`, espera: "Un momento…", error: null, r: null };
    return orden({ que: "cuestionario", ensayo, clave: f.clave });
  }

  // ---- Las preguntas: [título, explicación, lo que se rellena]
  const rojo = (s, c) => (f.error && s.mal[c] ? h` aria-invalid="true"` : "");
  const deCifra = (s, c, nombre) => h`data-campo="c.${c}" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${nombre}" value="${/^f\./.test(c) ? cosa(c.slice(2)).importe : lo(c)}"${rojo(s, c)}`;
  const EURO = h`<span style="flex:none">€</span>`;
  const cifra = (s, c, texto) => h`<label class="ajuste"><span>${texto}</span><input ${deCifra(s, c, llamado(c) || texto)}>${EURO}</label>`;
  // Un nombre que se cambia tocándolo. En blanco, el de siempre.
  const deNombre = (s, id, suyo, siempre) => h`<label class="lapiz"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/></svg><input class="nombre" data-campo="c.n.${id}" autocomplete="off" maxlength="30" placeholder="${siempre || "Qué es"}" aria-label="${siempre ? `Nombre de «${siempre}»` : "Qué es"}" value="${suyo || ""}"${rojo(s, `n.${id}`)}></label>`;
  const elNombre = (s, c) => { const siempre = losNombres({}).nombre(c); return deNombre(s, c, f.r.nombres[c] === undefined ? siempre : f.r.nombres[c], siempre); };
  const conNombre = (s, c) => h`<div class="ajuste cosa">${elNombre(s, c)}<input ${deCifra(s, c, llamado(c))}>${EURO}</div>`;
  const CAMBIA = "Toca un nombre para cambiarlo.";
  const grande = (s, c, nombre, id = "", que = "€") => h`<label class="cuanto"><input id="${id || `c-${c}`}" style="width:${ancho(lo(c))}" ${deCifra(s, c, nombre)}><span>${que}</span></label>`;
  const boton = (que, texto, si) => h`<button data-ir="c.${que}" class="${si ? "si" : ""}" ${si === null ? "" : h`aria-pressed="${String(!!si)}"`}>${texto}</button>`;
  const nota = (texto, id = "") => h`<p class="q" id="${id || "c-nota"}" style="margin:0 14px 12px">${texto}</p>`;

  function laCosa(s, x) {
    const cuanto = h`<input ${deCifra(s, `f.${x.id}`, `Cuánto pagas de ${nombreDe(x) || "eso"}`)}>${EURO}<button class="cada" data-ir="c.anual:${x.id}" aria-label="${x.anual ? "Lo pagas por años" : "Lo pagas por meses"}: cambiar">${x.anual ? "al año" : "al mes"}</button>`;
    const cada = h`<small id="c-cada-${x.id}">${alMes12(x)}</small>`;
    return h`<div class="ajuste cosa">${deNombre(s, x.id, x.nombre === undefined ? deSiempre(x) : x.nombre, deSiempre(x))}<button class="cada" data-ir="c.quitar:${x.id}">Quitar</button></div><div class="ajuste cosa" style="border:0"><span>Cuánto${cada}</span>${cuanto}</div>`;
  }
  const lleva = (s) => (!s.dia ? "" : s.quedan > 0 && s.dia > s.quedan + 0.004 ? `Repartido: ${justo(s.dia)} de ${justo(s.quedan)}. Ahorrarías ${justo(s.ahorras)}.` : `Repartido: ${justo(s.dia)}${s.quedan > 0 ? ` de ${justo(s.quedan)}` : ""}`);
  const elObjetivo = (s) => `Son ${justo(s.paraAhorrar)} al mes. Lo que inviertes cuenta como ahorro.`;
  const yaPuede = (s) => [["ingresos", "Cobrar"], ...[["alquiler", "Alquiler"], ["luz", "Luz y agua"], ["internet", "Internet"]].map(([c, t]) => [c, losNombres(f.r).puestos[c] || t]), ...f.r.fijos.map((x) => [x.id, nombreDe(x) || "Lo otro"]), ["invierte", "Invertir"]]
    .filter(([id]) => (cosa(id) ? s.cuanto[`f.${id}`] : s.cuanto[id]) > 0);
  const PREGUNTAS = [
    (s) => ["¿Cómo te llamas?", "Sale en cada gasto que apuntes.", h`<section class="hoja"><input id="c-primero" class="que" style="border:0;margin:0;text-align:left" data-campo="c.nombre" autocomplete="off" autocapitalize="words" maxlength="30" placeholder="Tu nombre" aria-label="Tu nombre" value="${lo("nombre")}"${rojo(s, "nombre")}></section>`],
    (s) => ["¿Cuánto te entra al mes?", "En un mes normal. Las pagas extra se apuntan cuando lleguen.", h`<section class="hoja">${grande(s, "ingresos", "Cuánto te entra al mes", "c-primero")}</section>`],
    (s) => ["Tu casa", `Lo de un mes. Si la compartes, solo tu parte. ${CAMBIA}`, h`<section class="hoja">${CASA.map((c) => conNombre(s, c))}</section>`],
    (s) => ["Lo que pagas todos los meses", "Toca lo que tengas y pon cuánto pagas. Si es por años, toca «al mes».", h`<section class="hoja"><div class="opc">${COSAS.map(([id, t]) => boton(`cosa:${id}`, cosa(id) ? nombreDe(cosa(id)) : t, cosa(id)))}${boton("otra:", "Añadir otra cosa", null)}</div></section>
      ${f.r.fijos.length ? h`<section class="hoja">${f.r.fijos.map((x) => laCosa(s, x))}</section>${nota(CAMBIA)}` : ""}`],
    (s) => ["Lo que apartas", `Para ir juntando poco a poco. Si no apartas nada, sigue. ${CAMBIA}`, h`${BOTES.map((c) => h`<section class="hoja"><div class="titulo">${elNombre(s, c)}</div>${[[c, "Al mes"], [`${c}Hay`, "Lo que ya tienes"]].map(([k, u]) => cifra(s, k, u))}</section>`)}${nota(`«Lo que ya tienes», sin contar lo de este mes.`)}`],
    (s) => ["¿Inviertes?", "En fondos, acciones o lo que sea.", h`<section class="hoja"><div class="opc">${boton("inviertes:si", "Sí", inviertes() === true)}${boton("inviertes:no", "No", inviertes() === false)}</div></section>
      ${inviertes() ? h`<section class="hoja">${cifra(s, "invierte", "Cuánto al mes")}</section>${nota("Si no es siempre lo mismo, déjalo en blanco. Al terminar podrás dar de alta lo que ya tienes.")}` : ""}`],
    (s) => { const lista = ["10", "20", "30", "40"]; const otra = f.otra || !lista.includes(lo("ahorro").trim()); return ["¿Cuánto quieres ahorrar?", `De los ${justo(s.cuanto.ingresos)} que te entran al mes.`, h`<section class="hoja"><div class="opc">${lista.map((n) => boton(`ahorro:${n}`, h`${n}\u00a0%<br><small>${justo((s.cuanto.ingresos * n) / 100)}</small>`, !otra && lo("ahorro").trim() === n))}${boton("ahorro:", "Otra cifra", otra)}</div></section>
      ${otra ? h`<section class="hoja">${grande(s, "ahorro", "Qué parte quieres ahorrar", "", "%")}</section>` : ""}${nota(elObjetivo(s), "c-objetivo")}`]; },
    (s) => ["El día a día", s.quedan > 0 ? `Para ahorrar ${justo(s.paraAhorrar)} te quedan ${justo(s.quedan)} al mes.` : `Con lo que has puesto, para ahorrar ${justo(s.paraAhorrar)} no te queda nada.`, h`<p class="q" style="margin:-10px 4px 16px;font-size:15px">${CAMBIA}</p><section class="hoja">${DIA.map((c) => conNombre(s, c))}</section>
      <p class="lectura" id="c-lleva" style="margin:0 14px 10px">${lleva(s)}</p>${s.quedan > 0 ? h`<button class="elige suave" style="width:100%;margin-bottom:12px" data-ir="c.reparte:">Repártelo tú</button>` : ""}${nota(`Serán también tus límites: el widget te enseña cuánto llevas de cada uno.`)}`],
    (s) => { const ya = yaPuede(s); return ["Tu dinero de hoy", "Suma tus cuentas, también lo de los botes. Las inversiones no.", h`<section class="hoja">${grande(s, "dinero", "Tu dinero de hoy")}</section>
      <section class="hoja"><h2>¿Qué ha pasado ya en ${elMes()}?</h2><p class="q" style="margin:-4px 0 10px">Toca lo que ya has cobrado o pagado este mes. Si no, el dinero no saldría bien.</p><div class="opc">${ya.map(([id, t]) => { const si = f.r.hecho.includes(id); return boton(`hecho:${id}`, `${si ? "✓ " : ""}${t}`, si); })}</div></section>`]; },
  ];

  // ---- El repaso
  function repaso(s) {
    const linea = (paso, texto, valor, detalle = null) => h`<button class="mov" data-ir="c.ir:${paso}"><span>${texto}${detalle ? h`<small>${detalle}</small>` : ""}</span>${queFalla(s, paso) ? h`<b class="mal">Falta</b>` : enBlanco(paso) ? h`<span class="q">sin poner</span>` : h`<b>${valor}</b>`}<span class="ir">›</span></button>`;
    const avisos = [s.ahorras < 0 && `Te faltan ${justo(-s.ahorras)} al mes: pagas más de lo que te entra.`,
      s.ahorras >= 0 && s.cuanto.invierte > s.ahorras && `Inviertes más de lo que ahorras: tu dinero bajará ${justo(s.cuanto.invierte - s.ahorras)} al mes.`,
      enBlanco(7) && "Sin el día a día, parecerá que ahorras más de lo que ahorras.", enBlanco(8) && !f.repite && "Sin tu dinero de hoy, el dinero total empezará en 0 €."].filter(Boolean);
    return h`<h2 class="pregunta">Repaso</h2><p class="q">Toca una línea para corregirla.</p>
      <section class="hoja">${linea(0, "Te llamas", lo("nombre"))}${linea(1, "Te entran", justo(s.cuanto.ingresos))}${linea(2, "Casa", justo(s.casa))}${linea(3, "Cada mes", justo(s.fijos), f.r.fijos.map(nombreDe).join(", "))}${linea(4, "Apartas", justo(s.apartas))}
        ${linea(5, "Inviertes", inviertes() ? (s.cuanto.invierte ? justo(s.cuanto.invierte) : "Sí") : "No")}${linea(7, "Día a día", justo(s.dia))}</section>
      <section class="hoja"><div class="mov"><span>Ahorras</span><b class="${s.ahorras < s.paraAhorrar ? "mal" : "bien"}">${justo(s.ahorras)} · ${s.pct < 0 ? "−" : ""}${Math.abs(s.pct)}\u00a0%</b></div>${linea(6, "Querías", `${justo(s.paraAhorrar)} · ${String(s.objetivo).replace(".", ",")}\u00a0%`)}</section>
      <section class="hoja">${linea(8, "Tienes hoy", justo(s.cuanto.dinero), s.botes ? `${justo(s.botes)} son de tus botes` : null)}</section>${avisos.map((t) => h`<div class="aviso">${t}</div>`)}`;
  }
  const elFinal = () => h`<h2 class="pregunta">Ensayo acabado</h2><p class="q">Esto es lo que escribiría en un Excel vacío. El tuyo no lo he tocado.</p>
      ${f.final.map(([titulo, filas]) => h`<section class="hoja"><h2>${titulo}</h2>${filas.map(([texto, valor]) => h`<div class="mov"><span style="white-space:normal">${texto}</span>${valor === undefined ? "" : h`<b>${typeof valor === "number" ? justo(valor) : valor}</b>`}</div>`)}</section>`)}`;

  const seguir = () => (f.paso > 1 && enBlanco(f.paso) && !f.vuelve ? "Luego" : f.vuelve ? "Listo" : "Siguiente");
  function ver() {
    const marco = (izquierda, titulo, derecha, cuerpo, pie = "") => h`<div class="form"><header><span style="min-width:92px;display:flex">${izquierda}</span><h1>${f.ensayo ? "Ensayo" : ""}${f.ensayo && titulo ? " · " : ""}${titulo}</h1><span style="min-width:92px;display:flex;justify-content:flex-end">${derecha}</span></header>
      <main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}${cuerpo}</main>${pie}</div>`;
    const alPie = (que, texto) => h`<div class="pie"><a href="#" data-pide="c.${que}">${texto}</a></div>`;
    if (f.espera || !f.r) return marco(h`<button data-ir="c.cerrar:">Cerrar</button>`, "", "", f.espera ? h`<div class="vacio" role="status"><svg class="gira" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/></svg>${f.espera}</div>` : "");
    if (f.final) return marco(h`<button data-ir="c.atras:">Atrás</button>`, "", h`<button class="guardar" data-ir="c.cerrar:">Cerrar</button>`, elFinal());
    const s = sumas(f.r);
    const dejar = f.fallida ? h`<a class="quitar" href="#" data-pide="c.descartar" style="background:none;color:var(--mal)">Descartarlo</a>` : h`<a class="dejar" href="#" data-pide="c.dejar">Seguir en otro momento</a>`;
    const atras = f.paso || f.vuelve ? h`<button data-ir="c.atras:">Atrás</button>` : h`<a href="#" data-pide="c.dejar">Cerrar</a>`;
    if (f.paso === REPASO) return marco(f.fallida || f.repite ? h`<button data-ir="c.cerrar:">Cerrar</button>` : atras, "", "", h`${repaso(s)}${f.repite && !f.fallida ? "" : dejar}`, alPie("guardar", f.ensayo ? "Ver lo que escribiría" : "Guardar en mi Excel"));
    const [titulo, explica, cuerpo] = PREGUNTAS[f.paso](s);
    return marco(atras, `${f.paso + 1} de ${REPASO}`, h`<a class="guardar" id="c-seguir" href="#" data-pide="c.siguiente">${seguir()}</a>`, h`<h2 class="pregunta">${titulo}</h2><p class="q">${explica}</p>${cuerpo}${f.vuelve ? "" : dejar}`, alPie("siguiente", f.vuelve ? "Listo" : "Siguiente"));
  }

  // ---- Lo que sale en el mes: que faltan, o lo que queda por hacer al acabar
  function enElMes() {
    const c = (hay() || {}).cuestionario || {};
    if (cola().some((x) => x.clave === CLAVE)) return "";
    if (c.falta) return h`<a class="aviso" href="#" data-pide="c.abrir">Te faltan tus cifras<small>${!c.paso ? "Son nueve preguntas y tu Excel se rellena solo. Empezar" : c.paso === REPASO ? "Solo queda repasarlas. Seguir" : `Ibas por la ${c.paso + 1} de ${REPASO}. Seguir`} ›</small></a>`;
    if (!c.atajo) return "";
    return h`<section class="hoja"><h2>Ya está tu Excel</h2><p style="margin:0 0 12px">Falta el atajo, que es lo que apunta tus pagos: añádelo. ${c.atajo.texto}</p>
      <a class="elige" href="${c.atajo.url}">Añadir el atajo de los pagos</a>${c.invierte && !empezada() ? h`<a class="elige suave" style="margin-top:10px" href="#" data-pide="a.abrir:empezar">Dar de alta mis inversiones</a>` : ""}
      <p class="q" style="margin:12px 0 0">Este mes saldrá con menos gasto del real: lo de antes de hoy no está apuntado.</p><a class="dejar" href="#" data-pide="c.visto">Ya lo tengo, quitar esto</a></section>`;
  }

  // ---- Tocar, escribir y pedir
  const TOCAR = {
    cerrar, ir: (paso) => ir(Number(paso), true),
    atras: () => { if (f.final) { f.final = null; subir(); } else ir(f.vuelve ? REPASO : f.paso - 1); },
    cosa: (id) => { if (cosa(id)) return TOCAR.quitar(id); f.r.fijos.push({ id, importe: "" }); pintar(); },
    otra: () => { f.r.fijos.push({ id: `otro:${1 + Math.max(0, ...f.r.fijos.map((x) => Number(x.id.split(":")[1]) || 0))}`, nombre: "", importe: "" }); pintar(); },
    quitar: (id) => { f.r.fijos = f.r.fijos.filter((x) => x.id !== id); f.r.hecho = f.r.hecho.filter((x) => x !== id); pintar(); },
    anual: (id) => { cosa(id).anual = !cosa(id).anual; pintar(); },
    inviertes: (v) => { f.r.inviertes = v === "si"; if (v !== "si") f.r.invierte = ""; pintar(); },
    ahorro: (v) => { f.otra = !v; f.r.ahorro = v; f.error = null; pintar(); },
    hecho: (id) => { f.r.hecho = f.r.hecho.includes(id) ? f.r.hecho.filter((x) => x !== id) : f.r.hecho.concat(id); f.r.hechoEl = ahora().slice(0, 10); pintar(); },
    reparte: () => {
      const s = sumas(f.r);
      const suyo = reparto(s.quedan, Object.fromEntries(DIA.filter(puesto).map((c) => [c, s.cuanto[c]])));
      if (!suyo) return falta("No queda nada por repartir: ya está todo puesto.");
      for (const [c, n] of Object.entries(suyo)) f.r[c] = String(n);
      f.error = null;
      pintar();
    },
    // Lo que no se pudo guardar: vuelve al repaso con lo contestado y el motivo.
    cola: (clave) => { const x = cola().find((o) => o.clave === clave); if (!x) return; arriba = window.scrollY; f = { clave, error: x.fallo }; empezar({ paso: REPASO, ...x.pedido }, { fallida: true, repite: !!x.pedido.repite || (!!((hay() || {}).cuestionario || {}).hasta && !!String(x.pedido.respuestas.dinero || "").trim()) }); subir(); },
  };

  function escribir(campo, v) {
    if (!f || !f.r) return;
    const [, que, id] = campo.match(/^([fn])\.(.*)$/) || [];
    if (que) { if (cosa(id)) cosa(id)[que === "f" ? "importe" : "nombre"] = v; else if (que === "n") f.r.nombres[id] = v; } else {
      if (campo === "dinero" && v !== lo("dinero")) f.cuando = v.trim() ? ahora() : null;
      f.r[campo] = v;
    }
    const s = sumas(f.r);
    const decir = (cual, texto) => { const n = document.getElementById(cual); if (n) n.textContent = texto; };
    const caja = ["ingresos", "ahorro", "dinero"].includes(campo) && document.querySelector(`[data-campo="c.${campo}"]`);
    if (caja) caja.style.width = ancho(v);
    decir("c-seguir", seguir());
    decir("c-lleva", lleva(s));
    decir("c-objetivo", elObjetivo(s));
    if (que === "f" && cosa(id)) decir(`c-cada-${id}`, alMes12(cosa(id)));
  }

  // Devuelve la dirección que le llega al script, o null si no hay nada que pedirle. Nunca se repinta durante el toque: el enlace tiene que seguir ahí.
  const luego = (hacer) => { setTimeout(hacer, 0); };
  function pedir(que) {
    if (que === "abrir" || que === "ensayo") { const url = abrir(que === "ensayo"); luego(subir); return url; }
    if (que === "visto") { (hay().cuestionario || {}).atajo = null; luego(pintar); return orden({ que: "atajoVisto" }); }
    if (!f || f.espera || !f.r) return null;
    // Lo contestado se guarda en el iPhone a cada paso, para seguir otro día. Al repetirlo no: sale lo que hay en el Excel.
    const guardarPaso = (paso) => (f.repite || f.fallida ? null : orden({ que: "guardarPaso", ensayo: f.ensayo, paso, respuestas: f.r, cuando: f.cuando }));
    if (que === "dejar") {
      const url = guardarPaso(f.paso);
      if (!f.ensayo && !f.repite && hay().cuestionario) hay().cuestionario.paso = f.paso;
      luego(cerrar);
      return url;
    }
    if (que === "descartar") {
      luego(() => { cola(cola().filter((x) => x.clave !== CLAVE)); cerrar(); });
      return `gastos-panel://descartar/${encodeURIComponent(JSON.stringify({ clave: CLAVE }))}`;
    }
    const s = sumas(f.r);
    if (que === "siguiente") {
      const mal = queFalla(s, f.paso);
      if (mal) return falta(mal);
      const paso = f.vuelve ? REPASO : f.paso + 1;
      luego(() => ir(paso));
      return guardarPaso(paso);
    }
    if (caduca()) return falta("Ya es otro día: pon lo que tienes hoy.", { paso: 8, vuelve: true });
    for (let paso = 0; paso < REPASO; paso++) if (queFalla(s, paso)) return falta(queFalla(s, paso), { paso, vuelve: true });
    const [respuestas, cuando] = [f.r, f.cuando || ahora()];
    if (f.ensayo) {
      Object.assign(f, { clave: `c${Date.now()}-${++numero}`, espera: "Haciendo las cuentas…", error: null });
      luego(subir);
      return orden({ que: "ensayar", clave: f.clave, respuestas, cuando });
    }
    const pedido = { de: "cuestionario", clave: CLAVE, texto: "Tu presupuesto", respuestas, cuando, ...(f.repite ? { repite: true } : {}) };
    luego(() => { f = null; cola(cola().filter((x) => x.clave !== CLAVE).concat([{ clave: CLAVE, pedido, fallo: null, espera: null }])); alMes(); subir(); });
    return `gastos-panel://anotar/${encodeURIComponent(JSON.stringify(pedido))}`;
  }

  // Lo que contesta el script: { preguntas }, { ensayo } o { error }. Devuelve si era para esto.
  function contestado(x) {
    if (!f || f.clave !== x.clave) return false;
    f.espera = null;
    if (x.error) f.error = x.error;
    else if (x.ensayo) f.final = x.ensayo;
    else empezar(x.preguntas, x.preguntas.repite ? { repite: true, paso: REPASO } : {}); // al repetirlas ya está casi todo
    subir();
    return true;
  }

  return { abierto: () => !!f, escribiendo: () => !!f, ver, enElMes, tocar: (que, v) => { if (TOCAR[que] && (f || que === "cola")) TOCAR[que](v); }, escribir, pedir, contestado, abrir };
}

module.exports = { ESTILO, losNombres, sumas, reparto, cuestionario };

// panel-botes.js — los botes en el panel: los que crea el iPhone (gastos-botes.js) y los de la hoja BOTES (viajes y móvil), que son lo que hay aquí. En
// estos se aparta y se gasta tal como se hace a mano en el Excel: apartar suma en la casilla del
// mes de donde lo coge el bote (GASTO FUTURO VIAJE, GASTO MOVIL), y gastar resta en la casilla del bote de ese mes. Los viajes no: se apuntan
// como un gasto de «Viajes» y el bote ya los resta.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const P = importModule("panel-datos");
const mis = importModule("gastos-botes");
const perfilMod = importModule("gastos-perfil");

// Una columna por mes: en un Excel que empieza en 2025, CV es marzo de 2033 y GZ, de 2042. Todas las celdas de más tardan en llegar.
const rango = () => (new Date().getFullYear() < 2032 ? "A1:CV40" : "A1:GZ40");
const APUNTES = "botes-apuntes"; // lo hecho desde el iPhone, para poder borrarlo
const MAXIMO = 60;
const noVale = (mensaje) => Object.assign(new Error(mensaje), { noVale: true });
const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");
const laDeBotes = (hojas) => hojas.find((n) => /^botes$/i.test(n));
const buscarHoja = async () => laDeBotes(await graph.leerNombresHojas());
// Si no se pueden leer (solo están en iCloud), se espera: guardando encima se perderían.
const apuntes = async () => (((await io.leerResumen(APUNTES).catch((e) => { throw Object.assign(e, { codigo: "red" }); })) || {}).apuntes || []).map((x) => ({ ...x, bote: lib.boteActual(x.bote) }));

// De qué casillas del mes vive un bote: «=X3+'2026 I'!M19-'2026 I'!M18» → { aparta: { hoja, celda }, viajes: true }.
function partesDe(formula) {
  const refs = [...String(formula).matchAll(/([+=-])\s*(?:'((?:[^']|'')+)'|([\w.]+))!\$?([A-Z]{1,3})\$?(\d+)/g)]
    .map(([, signo, entre, suelta, columna, fila]) => ({ signo, hoja: entre ? entre.replace(/''/g, "'") : suelta, columna, celda: `${columna}${fila}` }));
  const suman = refs.filter((r) => r.signo !== "-");
  const mas = suman.find((r) => /^\d{4}/.test(r.hoja)) || suman[suman.length - 1]; // el primer mes de la plantilla suma antes lo que ya se tenía
  const gasta = mas && refs.find((r) => r.signo === "-" && r.hoja === mas.hoja && r.columna === mas.columna);
  return { aparta: mas ? { hoja: mas.hoja, celda: mas.celda } : null, viajes: !!gasta, ...(gasta ? { gasta: gasta.celda } : {}) };
}

// Pide ya lo que va a leer «leer», si la última vez había hoja de botes.
async function pedir(l) {
  const hojas = await l.hojasRecordadas();
  const hoja = laDeBotes(hojas);
  await Promise.all([hoja && l.formulas(hoja, rango()), ...QUIENES.map((q) => mis.de(q).estan(hojas) && losMios(l, q))]);
}
const QUIENES = ["persona1", "persona2"];
const losMios = (l, quien) => l.unaVez(`mis-botes-${quien}`, () => mis.de(quien).leer(async () => (await l.formulas(laDeBotes(await l.nombresHojas()) || "BOTES", rango())).valores));

// Todos los botes, y si se puede crear otro. crear: «si», «primera» (antes hay que preparar el Excel) o «no» (lo hace la otra persona).
// enlazada: lo que se aparta ya se suma en la hoja del año. filas: las que se pueden elegir para eso; nueva: si cabe una más. ninguna: se eligió que no contara.
// iguales: los de la hoja BOTES de la primera persona que la segunda aún no tiene.
// cuenta: false si hay botes y no se está contando. pendiente: falta escribir lo de este mes.
const leer = async (ahora, l, modo = "persona1") => (modo === "juntos" ? losDeLosDos(await Promise.all(QUIENES.map((q) => leerDe(ahora, l, q, true)))) : leerDe(ahora, l, modo));
// soloVer: sin mirar la hoja del año, que solo dice si lo que se aparta cuenta.
async function leerDe(ahora, l, modo, soloVer = false) {
  const suyos = mis.de(modo);
  const mes = lib.mesDe(ahora);
  const hojas = await l.nombresHojas();
  const hay = suyos.estan(hojas);
  const [{ botes: viejos, iguales }, estado, valores, g] = await Promise.all([deLaHoja(mes, l, modo), hay ? losMios(l, modo).catch((e) => { if (e.codigo !== "sinTabla") throw e; return null; }) : null,
    soloVer ? [] : l.hoja(lib.hojaDe(perfilMod.config(), modo, ahora.getFullYear())).catch((e) => { if (e.codigo !== "pestana") throw e; return []; }), suyos.guardado()]);
  const segunda = perfilMod.config().soy === 2;
  const enlazada = suyos.enlazada(valores) || !!g.aMedias;
  const este = ahora.getFullYear();
  // Con este año hecho y sin constar el que viene, falta algo: la prueba 27 lo daba por acabado con solo una hoja.
  const sinEnlazar = !!estado && !segunda && (!!g.aMedias || (!!g.fila && !enlazada) || (enlazada && Math.max(g.hasta || 0, g.van || 0) <= este));
  const falta = !sinEnlazar ? (estado && !segunda && g.saltada ? { fallo: g.saltada.porque } : null) : g.fallo === mes ? { fallo: g.porque || "" } : { anio: Math.max(este, (g.van || 0) + 1) };
  // Los que ya están juntos salen una vez, con lo que se apuntó en ellos cuando solo estaban en BOTES.
  const mios = (estado ? suyos.paraPanel(estado, mes) : []).map((b) => (b.hoja ? conLoDeAntes(b, (viejos.find((v) => v.nombre === b.hoja) || { apuntes: [] }).apuntes) : b));
  const sueltos = viejos.filter((v) => !mios.some((b) => b.hoja === v.nombre));
  const juntables = segunda || (!enlazada && !suyos.cabe(valores)) ? [] : sueltos.filter((b) => b.aparta).map((b) => b.nombre);
  return { botes: mios.concat(sueltos), juntables, iguales: segunda ? [] : iguales, crear: estado ? "si" : segunda ? "no" : "primera", enlazada, filas: enlazada || segunda ? [] : suyos.libres(valores), nueva: !enlazada && !segunda && suyos.cabe(valores), ninguna: !!g.ninguna, puedeElegir: !segunda,
    cuenta: !estado || !estado.botes.length || enlazada, pendiente: !!estado && !segunda && estado.botes.some((b) => suyos.pendientes(b, mes).length > 0), hayMal: !!estado && !segunda && suyos.hayMal(estado, mes), sinEnlazar, falta };
}

const conLoDeAntes = (b, apuntes) => ({ ...b, apuntes: b.apuntes.concat(apuntes.map((x) => ({ ...x, deHoja: true }))).sort((a, c) => (a.dia < c.dia ? 1 : a.dia > c.dia ? -1 : 0)) });

// Los de cada uno, solo para verlos: el nombre dice de quién son.
function losDeLosDos(leidos) {
  const config = perfilMod.config();
  return { soloVer: true, crear: "no", cuenta: true, botes: leidos.flatMap(({ botes }, i) => { const suyo = config[QUIENES[i]]; return botes.map((b) => ({ ...b, suNombre: b.nombre, nombre: b.nombre.endsWith(` ${suyo}`) ? b.nombre : `${b.nombre} · ${suyo}` })); }) };
}

// De quién es un bote de la hoja BOTES: de quien tenga la hoja del año de la que vive.
function duenioDe(fila) {
  const config = perfilMod.config();
  const ultima = fila.slice(1).reverse().map((x) => partesDe(x).aparta).find((a) => a && /^\d{4}/.test(a.hoja));
  return config.persona2 && ultima && lib.hojaDe(config, "persona2", Number(ultima.hoja.slice(0, 4))) === ultima.hoja ? "persona2" : "persona1";
}
const paraLaOtra = (nombre) => `${nombre} ${perfilMod.config().persona2}`;
// Los de la primera persona que la segunda no tiene, si se sabe de dónde salen.
function queFaltan(formulas, valores, mes) {
  const todos = P.leerBotes(valores, mes).map(({ nombre }) => ({ nombre, casilla: P.casillaBote(valores, nombre, mes) }));
  return todos.filter(({ nombre, casilla }) => casilla && partesDe(formulas[casilla.fila][casilla.columna]).aparta && duenioDe(formulas[casilla.fila]) === "persona1" && !todos.some((o) => o.nombre === paraLaOtra(nombre)));
}

// Los de la hoja BOTES, con lo que se puede hacer en cada uno este mes y lo apuntado desde el iPhone.
async function deLaHoja(mes, l, modo) {
  const hoja = laDeBotes(await l.nombresHojas());
  if (!hoja) return { botes: [], iguales: [] };
  const [{ formulas, valores }, suyos] = await Promise.all([l.formulas(hoja, rango()), apuntes().catch(() => [])]);
  const suyo = (b) => duenioDe(formulas[valores.findIndex((f) => String(f[0]).trim() === b.nombre)]) === modo;
  const iguales = modo === "persona2" ? queFaltan(formulas, valores, mes).map((b) => b.nombre) : [];
  return { iguales, botes: P.leerBotes(valores, mes).filter(suyo).map((b) => {
    const c = P.casillaBote(valores, b.nombre, mes);
    const { aparta, viajes } = c ? partesDe(formulas[c.fila][c.columna]) : {};
    return { ...b, aparta: !!aparta, viajes: !!viajes, abierto: !!c, apuntes: suyos.filter((x) => x.bote === b.nombre).map(({ clave, que, importe, concepto, dia }) => ({ clave, que, importe, concepto, dia })) };
  }) };
}

// Cuántas veces está ese trozo en la fórmula: «+50» no está en «+500» ni en «+50.5».
const buscarTrozo = (trozo) => new RegExp(`${trozo.replace(/[+.]/g, "\\$&")}(?![\\d.])`, "g");
const veces = (formula, trozo) => (String(formula).match(buscarTrozo(trozo)) || []).length;
function anadirTrozo(formula, trozo) {
  const f = String(formula).trim();
  return `${f.startsWith("=") ? f : `=${f || 0}`}${trozo}`;
}
function quitarTrozo(formula, trozo) {
  const f = String(formula);
  const ultimo = [...f.matchAll(buscarTrozo(trozo))].pop();
  return f.slice(0, ultimo.index) + f.slice(ultimo.index + trozo.length);
}

function leerImporte(texto) {
  let n;
  try {
    n = lib.redondear(Math.abs(lib.parseNumero(String(texto || ""))));
  } catch (e) {
    throw noVale("Pon cuánto.");
  }
  if (!n) throw noVale("Pon cuánto.");
  return n;
}

// Qué casilla cambia y con qué trozo de fórmula.
async function preparar(pedido) {
  const p = { ...pedido, bote: lib.boteActual(pedido.bote) }; // se ha podido pedir antes de cambiarle el nombre
  if (p.que === "quitar") {
    const x = (await apuntes()).find((a) => a.clave === p.apunte);
    if (!x) throw noVale("Eso ya no está apuntado.");
    return { hoja: x.hoja, celda: x.celda, trozo: x.trozo, suma: -1, apunte: x, texto: `Borrado · ${x.bote}: ${euros(Math.abs(x.importe))}` };
  }
  const ajustar = p.que === "ajustar";
  const total = ajustar ? mis.leerTotal(p.importe) : null;
  const importe = ajustar ? 0 : leerImporte(p.importe);
  const hoja = await buscarHoja();
  if (!hoja) throw noVale("Tu Excel no tiene la hoja de los botes.");
  const { formulas, valores } = await graph.leerFormulas(hoja, rango());
  const c = P.casillaBote(valores, p.bote, p.dia.slice(0, 7));
  if (!c) throw noVale(`No encuentro «${p.bote}» de ese mes en tu Excel.`);
  // El total: la diferencia con lo que dice el Excel, en la casilla del bote. La hoja del año no se toca, así que no cuenta como gasto.
  if (ajustar) {
    const hay = valores[c.fila][c.columna];
    if (typeof hay !== "number") throw noVale(`En tu Excel, «${p.bote}» no tiene una cifra este mes (hoja «${hoja}», casilla ${c.celda}).`);
    const cambio = lib.redondear(total - hay);
    if (!cambio) throw noVale(`En «${p.bote}» ya hay ${euros(total)}.`);
    const trozo = `${cambio > 0 ? "+" : ""}${cambio}`;
    return { hoja, celda: c.celda, trozo, suma: 1, total, texto: `${p.bote}: ahora hay ${euros(total)}`, apunte: { clave: p.clave, bote: p.bote, que: p.que, importe: cambio, concepto: "", dia: p.dia, hoja, celda: c.celda, trozo } };
  }
  const { aparta, viajes } = partesDe(formulas[c.fila][c.columna]);
  const apartar = p.que === "apartar";
  if (apartar && !aparta) throw noVale(`En tu Excel, «${p.bote}» no dice de qué casilla sale lo que aportas.`);
  if (!apartar && viajes) throw noVale(`Lo que se gasta de este bote se apunta como un gasto de «${lib.categoriaDe("viajes")}».`);
  const donde = apartar ? aparta : { hoja, celda: c.celda };
  const trozo = `${apartar ? "+" : "-"}${importe}`;
  const concepto = String(p.concepto || "").trim();
  return { ...donde, trozo, suma: 1, texto: `${p.bote}: ${apartar ? "aportas" : "gastas"} ${euros(importe)}${concepto ? ` · ${concepto}` : ""}`,
    apunte: { clave: p.clave, bote: p.bote, que: p.que, importe, concepto, dia: p.dia, ...donde, trozo } };
}

// Lo que falte por escribir de los botes propios: lo de este mes y la fila de la hoja del año.
// prisa(): si mientras tanto se ha pedido algo; va primero, y las hojas siguen después.
async function alDia({ pendiente, hayMal, sinEnlazar }, ahora, prisa, modo) {
  if (hayMal) await mis.de(modo).arreglarHay();
  if (pendiente) await mis.de(modo).apuntarMesConCalma(ahora);
  if (sinEnlazar) await mis.de(modo).repasarEnlace(ahora, false, prisa);
}

const hacer = (x, anotarPlan, decir) => (x.pedido.que === "juntar" ? mis.de(x.pedido.duenio).juntar(x, (desde) => paraJuntar(desde, x.pedido.duenio || "persona1"), anotarPlan, decir) : x.pedido.que === "iguales" ? graph.conPlazo(120, () => losIguales(x)) : x.pedido.propio ? losPropios(x, anotarPlan, decir) : enLaHoja(x, anotarPlan));

// Los de la hoja BOTES de una persona, con la casilla de donde sale lo que apartan ese mes.
async function paraJuntar(desde, quien) {
  const hoja = await buscarHoja();
  if (!hoja) return [];
  const { formulas, valores } = await graph.leerFormulas(hoja, "A1:GZ40");
  const fechas = valores.findIndex((f) => f === P.filaDeMeses(valores)) + 1;
  return valores.map((f, i) => ({ nombre: String(f[0]).trim(), i })).filter(({ nombre }) => /^BOTE/.test(lib.normalizarEtiqueta(nombre))).map(({ nombre, i }) => {
    const c = P.casillaBote(valores, nombre, desde);
    const { aparta, viajes } = c ? partesDe(formulas[i][c.columna]) : {};
    return aparta && duenioDe(formulas[i]) === quien ? { nombre, viajes, enHoja: { fechas, fila: i + 1 }, ...aparta } : null;
  }).filter(Boolean);
}

// Los botes de la hoja BOTES, también para la segunda persona: una fila por cada uno, desde este mes, con lo que aparta y gasta su hoja del año.
// Solo se escribe en filas en blanco, y antes se guarda una copia.
async function losIguales({ pedido, descartado }) {
  const config = perfilMod.config();
  if (config.soy === 2) throw noVale(`Esto tiene que hacerlo ${config.persona1} desde su iPhone.`);
  const mes = (pedido.hoy || lib.fechaLocalIso(new Date())).slice(0, 7);
  const hoja = await buscarHoja();
  if (!hoja) throw noVale("Tu Excel no tiene la hoja de los botes.");
  const { formulas, valores } = await graph.leerFormulas(hoja, "A1:GZ40");
  const faltan = queFaltan(formulas, valores, mes);
  const dicho = `Los botes de ${config.persona2} ya están en tu Excel`;
  if (descartado) return faltan.length ? null : dicho;
  if (!faltan.length) return dicho;
  const { columna: desde } = faltan[0].casilla;
  const meses = P.mesesDe(valores).slice(desde).filter((x) => x.mes); // [{ mes, columna }], por orden
  const hojas = (await graph.leerNombresHojas()).concat(graph.hojasOcultas());
  const laSuya = (m) => lib.hojaDe(config, "persona2", Number(m.slice(0, 4)));
  const rotulos = async (h) => (await graph.leerHoja(h, "A1:A60")).map((f) => lib.normalizarEtiqueta(f[0]));
  const nombres = {};
  await Promise.all([...new Set(meses.map((x) => laSuya(x.mes)).filter((h) => hojas.includes(h)))].map(async (h) => { nombres[h] = await rotulos(h); }));
  const hasta = meses.findIndex((x) => !nombres[laSuya(x.mes)]);
  const cuales = hasta < 0 ? meses : meses.slice(0, hasta);
  if (!cuales.length) throw noVale(`No encuentro la hoja «${laSuya(mes)}» en tu Excel.`);
  // Dónde: debajo del último, con la misma separación.
  const usadas = formulas.map((f, i) => (f.some((x) => x !== "") ? i : -1)).filter((i) => i >= 0);
  const salto = faltan.length > 1 ? Math.max(1, faltan[1].casilla.fila - faltan[0].casilla.fila) : 1;
  const primera = Math.max(...usadas) + salto;
  if (primera + salto * (faltan.length - 1) >= formulas.length) throw noVale(`En la hoja «${hoja}» no queda sitio debajo de los botes.`);
  const matriz = Array.from({ length: salto * (faltan.length - 1) + 1 }, () => Array(cuales[cuales.length - 1].columna + 1).fill(null));
  for (const [i, { nombre, casilla }] of faltan.entries()) {
    const { aparta, viajes, gasta } = partesDe(formulas[casilla.fila][casilla.columna]);
    const suyos = await rotulos(aparta.hoja);
    const habia = String((pedido.habia || {})[nombre] || "").trim() ? mis.leerTotal(pedido.habia[nombre]) : 0;
    const fila = primera + salto * i;
    matriz[salto * i][0] = paraLaOtra(nombre);
    for (const [k, { mes: m, columna }] of cuales.entries()) {
      const h = laSuya(m);
      const casillaDe = (celda) => {
        const rotulo = suyos[Number(celda.match(/\d+$/)[0]) - 1];
        const n = nombres[h].indexOf(rotulo) + 1;
        if (!rotulo || !n) throw noVale(`En «${h}» no encuentro la fila «${rotulo || nombre}». No he cambiado nada.`);
        return `'${h.replace(/'/g, "''")}'!${lib.letraColumna(Number(m.slice(5)) + 1)}${n}`;
      };
      matriz[salto * i][columna] = `=${k ? `${lib.letraColumna(columna)}${fila + 1}` : habia}+${casillaDe(aparta.celda)}${viajes ? `-${casillaDe(gasta)}` : ""}`;
    }
  }
  await mis.copiar();
  const rango = `A${primera + 1}:${lib.letraColumna(matriz[0].length)}${primera + matriz.length}`;
  await graph.escribirRango(hoja, rango, { formulas: matriz });
  // Excel puede contestar antes de acabar de recalcular: si alguna no es una cifra, se vuelve a mirar un poco después.
  const queNoSale = async () => {
    const escrito = await graph.leerHoja(hoja, rango);
    for (const [i] of faltan.entries()) for (const { columna } of cuales) {
      const v = escrito[salto * i][columna];
      if (typeof v !== "number") return `${lib.letraColumna(columna + 1)}${primera + salto * i + 1}: ${v === "" ? "en blanco" : v}`;
    }
    return null;
  };
  let mal = await queNoSale();
  for (let i = 0; i < 18 && mal; i++) {
    await new Promise((seguir) => Timer.schedule(5000, false, seguir));
    mal = await queNoSale();
  }
  if (mal) {
    await graph.vaciarRango(hoja, rango);
    throw noVale(`Las cifras no salían bien (hoja «${hoja}», ${mal}). Lo he quitado: tu Excel está como antes.`);
  }
  return `${config.persona2} ya tiene ${faltan.map((b) => `«${b.nombre}»`).join(" y ")}`;
}

// Lo escrito se ve ya en lo guardado del panel, sin esperar a leer el Excel otra vez: eso va después, por detrás.
async function losPropios(x, anotarPlan, decir) {
  const quien = x.pedido.duenio || "persona1";
  const suyos = mis.de(quien);
  const texto = await suyos.hacer(x, anotarPlan, decir);
  const estado = suyos.comoQuedan();
  const g = estado && (await io.leerResumen(`panel-${quien}`).catch(() => null));
  if (g && g.botes && Array.isArray(g.botes.botes)) {
    const deAntes = (id) => ((g.botes.botes.find((o) => o.id === id) || {}).apuntes || []).filter((a) => a.deHoja);
    const botes = suyos.paraPanel(estado, lib.mesDe(new Date())).map((b) => (b.hoja ? conLoDeAntes(b, deAntes(b.id)) : b)).concat(g.botes.botes.filter((b) => !b.propio));
    io.guardarResumen({ ...g, botes: { ...g.botes, crear: "si", botes } }, `panel-${quien}`);
  }
  return texto;
}

async function enLaHoja({ pedido, plan, distinto, descartado }, anotarPlan) {
  const antes = await apuntes();
  const casilla = async (x) => (await graph.leerFormulas(x.hoja, x.celda)).formulas[0][0];
  // Se cortó a medias: si el trozo ya está (o ya no está, al borrar), solo falta recordarlo.
  // Otros apuntes iguales en la misma casilla, hechos después, no son este.
  const iguales = (x) => antes.filter((a) => a.hoja === x.hoja && a.celda === x.celda && a.trozo === x.trozo && a.clave !== x.apunte.clave).length;
  const yaEsta = plan && (veces(await casilla(plan), plan.trozo) - veces(plan.antes, plan.trozo) - iguales(plan) + (plan.iguales || 0)) * plan.suma > 0;
  if (descartado && !yaEsta) return null;
  let x = plan;
  if (!yaEsta) {
    x = await preparar(pedido);
    x.antes = await casilla(x);
    x.iguales = iguales(x);
    if (x.suma < 0 && !veces(x.antes, x.trozo)) throw noVale(`Ya no está tal cual en tu Excel. Cámbialo ahí: pestaña «${x.hoja}», casilla ${x.celda}.`);
    // Sumarle algo a un texto («pendiente») daría un error que se llevaría por delante el total del mes.
    if (!/^=/.test(String(x.antes).trim()) && !Number.isFinite(Number(x.antes))) throw noVale(`En tu Excel hay un texto donde va la cifra de este mes: pestaña «${x.hoja}», casilla ${x.celda}. Pon ahí un número y vuelve a probar.`);
    await anotarPlan(x);
    await graph.escribirFormulas(x.hoja, x.celda, [[x.suma > 0 ? anadirTrozo(x.antes, x.trozo) : quitarTrozo(x.antes, x.trozo)]]);
  }
  const otros = antes.filter((a) => a.clave !== x.apunte.clave);
  io.guardarResumen({ version: 1, apuntes: x.suma > 0 ? [x.apunte, ...otros].slice(0, MAXIMO) : otros }, APUNTES);
  // Si al leerlo aún no había recalculado lo de antes, la diferencia salió mal: se mira cómo queda.
  if (!yaEsta && x.total !== undefined) {
    let queda;
    for (let i = 0; i < 9; i++) {
      if (i) await new Promise((seguir) => Timer.schedule(5000, false, seguir));
      queda = await graph.leerHoja(x.hoja, x.celda).then((v) => v[0][0]).catch(() => undefined); // ya está escrito: no poder mirarlo no es un fallo
      if (queda === undefined || Math.abs(queda - x.total) < 0.01) return x.texto;
    }
    return `Corregido ${x.apunte.bote}, pero tu Excel dice ${typeof queda === "number" ? euros(queda) : queda || "que está en blanco"} y no ${euros(x.total)}. Míralo dentro de un rato y, si sigue así, vuelve a corregirlo`;
  }
  // Se corrigió o se descartó cuando el Excel ya lo tenía: no se deshace solo, se dice.
  return yaEsta && distinto ? `Esto ya había llegado a tu Excel: ${x.texto}.${x.suma > 0 ? " Si no es lo que querías, bórralo tocándolo en Botes" : ""}` : x.texto;
}

module.exports = { pedir, leer, hacer, alDia, partesDe, anadirTrozo, quitarTrozo, veces };

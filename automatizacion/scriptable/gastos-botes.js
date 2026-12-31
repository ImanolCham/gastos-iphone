// gastos-botes.js — los botes que se crean desde el iPhone. Dos pestañas: «Mis botes», uno por fila, y «Apuntes de botes», una línea por cada cosa que
// se aparta o se gasta. Lo apartado cuenta como gasto del mes: la fila «GASTO OTROS BOTES» de las hojas del año lo suma de ahí.
// Cada persona tiene los suyos, en sus propias pestañas y en su hoja del año: así las fórmulas de una no cuentan lo de la otra. crear(quien) hace lo
// de una; lo que se exporta suelto es de la primera, y de(quien), de quien se diga.
// Los de la hoja BOTES (viajes y móvil) son otra cosa: panel-botes.js. Se pueden juntar con estos (juntar): lo que aparta cada mes pasa a «Mis botes» y
// su fila de BOTES se queda como estaba, con lo que ya había menos lo que se gasta en viajes. El bote es la suma de las dos cosas.
const lib = importModule("gastos-lib");
const inv = importModule("gastos-fondos");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const cartera = importModule("gastos-cartera");
const perfilMod = importModule("gastos-perfil");
const P = importModule("panel-datos");

function crear(quien) {
  const cual = quien === "persona2" ? "2" : "";
  const LISTA = `Mis botes${cual && ` ${cual}`}`;
  const APUNTES = `Apuntes de botes${cual && ` ${cual}`}`;
  const T = { lista: `tblListaBotes${cual}`, apuntes: `tblBotes${cual}` };
  const CABECERA = 4; // en qué fila van los rótulos de las dos
  const INICIAL = "Ya lo tenía"; // no cuenta como gasto
  const CORRECCION = "Total corregido"; // al poner a mano lo que hay
  const APARTAR = "Apartar"; // en pantalla, «Aportar»; aquí no se cambia: lo buscan las fórmulas ya puestas en los Excel. Es lo único que cuenta como gasto del mes; en negativo, dinero que vuelve
  const GASTAR = "Gastar";
  const PASAR = "Pasar"; // de un bote a otro: dos líneas
  const CADA_MES = "Cada mes";
  const FECHA = "dd/mm/yyyy";
  const MES = "mm/yyyy;;"; // sin mes, en blanco
  const EUROS_O_NADA = '#,##0.00 "€";-#,##0.00 "€";';
  const COLUMNAS = {
    [LISTA]: [["Bote", 170, "@"], ["Hay ahora", 95, cartera.EUROS], ["Cada mes", 90, EUROS_O_NADA], ["Meta", 95, EUROS_O_NADA], ["Para cuándo", 90, MES], ["Apuntado hasta", 90, MES], ["ID", 150, "@"]],
    [APUNTES]: [["Fecha", 80, FECHA], ["Bote", 170, "@"], ["Qué", 85], ["Importe", 95, cartera.SIGNO], ["Concepto", 220, "@"], ["ID", 170, "@"]],
  };
  const NOTAS = { [LISTA]: `Los botes ${cual ? "de la segunda persona" : "que creas en el iPhone"}. «Hay ahora» suma sus líneas de «${APUNTES}».`,
    [APUNTES]: "Una línea por cada cosa. Lo que apartas cuenta como gasto de ese mes; gastar del bote, no." };

  const noVale = (mensaje) => Object.assign(new Error(mensaje), { noVale: true });
  const euros = (n) => lib.formatoImporte(lib.redondear(n), "EUR");
  const mesDeDia = (dia) => dia.slice(0, 7);
  const serialMes = (mes) => (mes ? inv.serial(`${mes}-01`) : 0);
  const sumarMeses = (mes, n) => { const [a, m] = mes.split("-").map(Number); return lib.mesDe(new Date(a, m - 1 + n, 1)); };
  const mesesEntre = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5));
  const suma = (lineas) => lib.redondear(lineas.reduce((n, x) => n + x.importe, 0));

  // ---- Leer
  const numero = (v) => (typeof v === "number" ? v : 0);
  const mesDeCasilla = (v) => (numero(v) > 0 ? mesDeDia(inv.diaDeSerial(v)) : null);

  // Uno que viene de la hoja BOTES lo dice en su ID, que no cambia aunque cambie de nombre: «viajes:Bote Viajes» u «hoja:Bote Móvil».
  const idDeHoja = (nombre, viajes) => `${viajes ? "viajes" : "hoja"}:${nombre}`;
  const deLaHoja = (id) => { const m = id.match(/^(viajes|hoja):(.+)$/); return m ? { hoja: m[2], viajes: m[1] === "viajes", base: [] } : {}; };
  // Lo que dice su fila de BOTES en un mes; si la hoja no llega, lo último.
  const baseEn = (b, mes) => (b.base || []).reduce((n, x) => (x.mes <= mes ? x.total : n), 0);

  // lista y apuntes: lo de graph.leerCuerpo. libre: una tabla recién creada tiene una fila en blanco, y la primera va ahí.
  function leerEstado(lista, apuntes) {
    const suyos = lista.valores.map((v, i) => ({ fila: lista.primera + i, nombre: String(v[0]).trim(), hay: v[1], cadaMes: numero(v[2]), meta: numero(v[3]), para: mesDeCasilla(v[4]), hasta: mesDeCasilla(v[5]), id: String(v[6]), ...deLaHoja(String(v[6])) })).filter((b) => b.nombre);
    // Los escritos a mano, o copiados de otro, con un ID suyo. El de los de la hoja BOTES no se toca: dice de cuál es.
    const conId = lib.conIdPropio(suyos.filter((b) => !b.hoja), (b) => b.nombre.toLowerCase());
    const botes = suyos.map((b) => (b.hoja ? b : conId.shift()));
    const lineas = lib.conIdPropio(apuntes.valores.map((v, i) => ({ fila: apuntes.primera + i, dia: inv.diaDeSerial(v[0]), bote: String(v[1]).trim(), que: String(v[2]), importe: numero(v[3]), concepto: String(v[4]), id: String(v[5]) })).filter((x) => x.bote && x.dia), (x) => [x.dia, x.bote.toLowerCase(), x.que, x.importe, x.concepto]);
    return { botes, lineas, libre: { [LISTA]: !botes.length && lista.primera, [APUNTES]: !lineas.length && apuntes.primera } };
  }

  // hojaBotes: cómo leer los valores de la hoja BOTES, por si ya se han pedido.
  async function leer(hojaBotes = () => graph.leerHoja("BOTES", "A1:GZ40")) {
    const [lista, apuntes] = await Promise.all([graph.leerCuerpo(T.lista), graph.leerCuerpo(T.apuntes)]);
    const estado = leerEstado(lista, apuntes);
    if (!estado.botes.some((b) => b.hoja)) return estado;
    const valores = await hojaBotes();
    const meses = P.mesesDe(valores).filter((x) => x.mes);
    estado.fechas = valores.indexOf(P.filaDeMeses(valores)) + 1;
    for (const b of estado.botes.filter((x) => x.hoja)) {
      const fila = valores.find((f) => String(f[0]).trim() === b.hoja);
      if (!fila) throw noVale(`En la hoja BOTES no encuentro «${b.hoja}». Si le has cambiado el nombre, vuelve a ponérselo.`);
      b.base = meses.filter((x) => typeof fila[x.columna] === "number").map((x) => ({ mes: x.mes, total: fila[x.columna] }));
    }
    return estado;
  }
  const estan = (hojas) => hojas.includes(LISTA) && hojas.includes(APUNTES);
  const lineasDe = (estado, nombre) => estado.lineas.filter((x) => inv.mismoNombre(x.bote, nombre));

  // Lo de cada mes que aún no tiene su línea. Hasta entonces las hojas del año lo cuentan igual, así que da lo mismo cuándo se escriba.
  function pendientes(b, mes) {
    const lineas = [];
    if (b.cadaMes > 0 && b.hasta) for (let m = sumarMeses(b.hasta, 1); m <= mes; m = sumarMeses(m, 1)) lineas.push({ id: `${b.id}-${m}`, dia: `${m}-01`, bote: b.nombre, que: APARTAR, importe: b.cadaMes, concepto: CADA_MES });
    return lineas;
  }

  // Los que de verdad faltan: si se cortó al escribirlos, alguno puede estar ya.
  const faltan = (estado, b, mes) => pendientes(b, mes).filter((x) => !estado.lineas.some((o) => o.id === x.id));

  // Cómo se ven en el panel: mes a mes hasta el final del año que viene (o hasta la fecha de la meta), con lo de cada mes ya previsto.
  const MAXIMO_MESES = 72;
  const MAXIMO_APUNTES = 60;
  function paraPanel(estado, mes) {
    return estado.botes.map((b) => {
      const lineas = lineasDe(estado, b.nombre).concat(faltan(estado, b, mes));
      const primero = lineas.map((x) => mesDeDia(x.dia)).concat(mes, (b.base || []).slice(0, 1).map((x) => x.mes)).sort()[0];
      const fin = [`${Number(mes.slice(0, 4)) + 1}-12`, b.para || ""].sort()[1];
      const puntos = [];
      let total = 0;
      for (let m = mesesEntre(primero, mes) > MAXIMO_MESES ? sumarMeses(mes, -MAXIMO_MESES) : primero; m <= fin && mesesEntre(mes, m) <= MAXIMO_MESES; m = sumarMeses(m, 1)) {
        total = m > mes ? lib.redondear(total + b.cadaMes) : suma(lineas.filter((x) => mesDeDia(x.dia) <= m));
        puntos.push({ mes: m, total: b.hoja ? lib.redondear(total + baseEn(b, m)) : total });
      }
      return { nombre: b.nombre, id: b.id, propio: true, cadaMes: b.cadaMes, meta: b.meta, para: b.para, puntos, hoy: puntos.findIndex((p) => p.mes === mes), aparta: true, viajes: !!b.viajes, abierto: true, ...(b.hoja ? { hoja: b.hoja } : {}),
        cuantos: lineas.length, apartado: suma(lineas.filter((x) => x.que === APARTAR)), // de todos, aunque solo se manden los últimos
        apuntes: lineas.map((x, i) => [x, i]).sort(([a, i], [c, j]) => (a.dia === c.dia ? j - i : a.dia < c.dia ? 1 : -1)).slice(0, MAXIMO_APUNTES)
          .map(([x]) => ({ clave: x.id, que: x.que, importe: x.importe, concepto: x.concepto, dia: x.dia })) };
    });
  }

  // ---- La fila de las hojas del año
  const FILA = "GASTO OTROS BOTES";
  const NUEVA = "nueva"; // elegido así: una fila nueva, justo encima de «TOTAL GASTO»
  const NINGUNA = "ninguna"; // elegido así: lo que se aparta no cuenta como gasto
  const RANGO = "A1:X60";
  const etiquetas = (matriz) => matriz.map((f) => lib.normalizarEtiqueta(f[0]));
  const vacia = (v) => v === "" || v === null || v === undefined || v === 0;
  const conUso = () => [...Object.values(lib.FILAS_RESUMEN).flat(), "GASTOS VIAJES", "GASTO FUTURO VIAJE", lib.rotuloDe("viajes"), lib.rotuloDe("viajes", undefined, true)].map(lib.normalizarEtiqueta); // las que leen o llenan los scripts
  const sinNombre = (nombres, i) => /^GASTOS?$/.test(nombres[i]) || nombres.indexOf(nombres[i]) < i; // «GASTO» a secas, o repetido de otra de más arriba

  // Las filas que se pueden usar para sumar lo apartado: entre los ingresos y el total, a cero todos los meses y sin otro uso. { n: su número, rotulo }.
  function libres(valores) {
    if (cual) return []; // la de los dos ya suma esas filas de cada uno: para la segunda, siempre una nueva
    const nombres = etiquetas(valores);
    const usadas = conUso();
    const [desde, total] = [nombres.indexOf("INGRESOS"), nombres.indexOf("TOTAL GASTO")];
    if (desde < 0 || total < 0) return [];
    return nombres.map((rotulo, i) => ({ n: i + 1, rotulo })).filter(({ rotulo }, i) => i > desde && i < total && rotulo && rotulo !== FILA &&
      !(usadas.includes(rotulo) && nombres.indexOf(rotulo) === i) && valores[i].slice(1, 14).every(vacia));
  }
  const enlazada = (valores) => { const nombres = etiquetas(valores); const i = nombres.indexOf(FILA); return i > 0 && i < nombres.indexOf("TOTAL GASTO"); };

  const cabe = (valores) => { const nombres = etiquetas(valores); const i = nombres.indexOf("INGRESOS"); return i >= 0 && nombres.indexOf("TOTAL GASTO") > i; };

  // Para una fila nueva: { insertar: en qué número }, o la que ya está en blanco encima del total (se cortó antes de rellenarla, o ya la había).
  function filaNueva(formulas, nombres) {
    const total = nombres.indexOf("TOTAL GASTO");
    if (total < 2) return { mal: "no encuentro «TOTAL GASTO»" };
    if (!String(formulas[total][12]).startsWith("=")) return { mal: "el total de gastos no es una suma" };
    const encima = formulas[total - 1];
    const nuestra = encima.slice(1, 14).some((x) => String(x).includes(T.apuntes)) || (encima.slice(1, 14).some((x) => x !== "") && encima.slice(1, 14).every((x) => x === "" || /^='[^!]+'![A-Z]\d+$/.test(x)));
    return !nombres[total - 1] && (nuestra || encima.every((x) => x === "")) ? { fila: total - 1, rotulo: "", nueva: true } : { insertar: total + 1 };
  }

  // La fila de una hoja donde sumar lo apartado: { fila (desde 0), rotulo } o { mal: por qué no }. La que ya se usa o, si no, la elegida, que tiene que
  // estar en el mismo sitio en todas: enero mira a la misma fila del año anterior. formulas: para reconocer una que se quedó a medias.
  function filaPara(valores, formulas, elegida) {
    const nombres = etiquetas(valores);
    if (enlazada(valores)) return { fila: nombres.indexOf(FILA), rotulo: FILA };
    if (!elegida) return { mal: "no se ha elegido ninguna fila" };
    if (elegida === NUEVA) return filaNueva(formulas, nombres);
    const i = elegida.n - 1;
    const aMedias = (formulas[i] || []).some((x) => String(x).includes(T.apuntes));
    if (elegida.rotulo && nombres[i] !== elegida.rotulo && !(nombres[i] && sinNombre(nombres, i))) return { mal: `la fila ${elegida.n} es otra, «${nombres[i] || "sin nombre"}»` };
    if (!aMedias && !libres(valores).some((x) => x.n === elegida.n)) return { mal: `la fila ${elegida.n} no está a cero todos los meses` };
    return { fila: i, rotulo: nombres[i] };
  }

  // Si una fórmula usa esa fila de una columna (la de diciembre, si no se dice), suelta o dentro de un rango.
  const usa = (formula, n, L = "M") => [...String(formula).matchAll(new RegExp(`\\$?\\b${L}\\$?(\\d+)(?::\\$?${L}\\$?(\\d+))?`, "g"))].some(([, a, b = a]) => Number(a) <= n && n <= Number(b));
  const DE_LOS_DOS = /^='[^!]+'!\$?[A-Z]+\$?\d+\+'[^!]+'!\$?[A-Z]+\$?\d+$/;
  // Si una fórmula de la hoja de los dos suma esa casilla de diciembre de la de uno.
  const usaDe = (formula, hoja, n) => [...String(formula).matchAll(/'((?:[^']|'')+)'!\$?M\$?(\d+)(?!\d)/g)].some(([, h, f]) => h.replace(/''/g, "'") === hoja && Number(f) === n);
  // El total, sumando también la fila n, que está justo encima de él.
  function conLaNueva(formula, L, n) {
    if (!String(formula).startsWith("=") || usa(formula, n, L)) return null;
    const rango = new RegExp(`(\\$?\\b${L}\\$?\\d+:\\$?${L}\\$?)${n - 1}(?!\\d)`);
    return rango.test(formula) ? formula.replace(rango, `$1${n}`) : `${formula}+${L}${n}`;
  }

  // Lo apartado en un mes y, si aún no está apuntado, lo previsto. La fecha va con DATE para que ampliar/alargar.py la pase de año.
  const loApartado = (anio, mes) => `SUMIFS(${T.apuntes}[Importe],${T.apuntes}[Qué],"${APARTAR}",${T.apuntes}[Fecha],">="&DATE(${anio},${mes},1),${T.apuntes}[Fecha],"<"&DATE(${anio},${mes + 1},1))` +
    `+SUMIFS(${T.lista}[Cada mes],${T.lista}[Apuntado hasta],"<"&DATE(${anio},${mes},1))`;

  // Qué cambia en una hoja del año: [{ rango, antes, despues }], con null en lo que no se toca; [] si ya está. { mal } si no se puede.
  // { insertar } si antes hay que meter la fila. de: { hoja, n }, la fila de la hoja de uno que suma la de los dos.
  // desde: el primer mes que puede estar en blanco y hay que rellenar (los de antes de empezar a usar el Excel se quedan en blanco).
  // sinAnterior: la hoja del año anterior no cuenta lo apartado, y enero, que la mira, tiene que contarlo aquí.
  function planHoja({ formulas, valores }, { anio, desde, juntos, elegida, de, sinAnterior }) {
    const sitio = filaPara(valores, formulas, elegida);
    if (sitio.mal || sitio.insertar) return sitio;
    const { fila } = sitio;
    const n = fila + 1;
    const nombres = etiquetas(valores);
    const movil = nombres.findIndex((t) => /^GASTO MOVIL( REV)?$/.test(t) || t === lib.normalizarEtiqueta(lib.rotuloDe("movil"))) + 1;
    if (sitio.rotulo !== FILA && !sitio.nueva) {
      if (!usa(formulas[nombres.indexOf("TOTAL GASTO")][12], n)) return { mal: `el total de gastos no suma la fila ${n}` };
      if (juntos && !usa(formulas[fila][12], n)) return { mal: `la fila ${n} no suma la de cada uno` };
    }
    const cambios = [];
    const poner = (f, c0, c1, nuevas) => {
      if (nuevas.every((x) => x === null)) return;
      cambios.push({ rango: `${lib.letraColumna(c0 + 1)}${f + 1}:${lib.letraColumna(c1 + 1)}${f + 1}`, antes: [nuevas.map((x, i) => (x === null ? null : formulas[f][c0 + i]))], despues: [nuevas] });
    };
    if (sitio.nueva) {
      const total = formulas[n];
      // Solo en los meses que tienen total: los de antes de empezar a usar el Excel están en blanco. A la derecha, las cuentas de la fila de encima.
      if (formulas[fila].every((x) => x === "")) {
        poner(fila, 1, 23, formulas[fila].slice(1, 24).map((x, i) => {
          const L = lib.letraColumna(i + 2);
          if (i < 13) return total[i + 1] === "" ? null : juntos ? `='${de.hoja.replace(/'/g, "''")}'!${L}${de.n}` : `=${loApartado(anio, i + 1)}`;
          const encima = String(formulas[fila - 1][i + 1]);
          const suya = new RegExp(`([A-Z]\\$?)${n - 1}(?!\\d)`, "g");
          return encima.startsWith("=") && suya.test(encima) ? encima.replace(suya, `$1${n}`) : null;
        }));
      }
      poner(n, 1, 13, total.slice(1, 14).map((x, i) => conLaNueva(x, lib.letraColumna(i + 2), n)));
    } else if (!juntos && !formulas[fila].some((x) => String(x).includes(T.apuntes))) {
      poner(fila, 1, 13, formulas[fila].slice(1, 14).map((x, i) => {
        const mes = i + 1;
        if (/^=\+?'?\d{4}[^!]*!/.test(String(x)) && !(sinAnterior && mes === 1)) return null; // enero, que mira al último mes de la hoja del año anterior
        if (x === "" && mes < desde && formulas[nombres.indexOf("TOTAL GASTO")][mes] === "") return null;
        const antes = String(x).startsWith("=") && !/^=\s*0?\s*$/.test(x) ? `${x}+` : typeof x === "number" && x ? `=${x}+` : "=";
        return antes + loApartado(anio, mes);
      }));
    }
    // En la de los dos puede estar ya la fila, con lo de la otra persona: se le suma lo de esta, si no lo cuenta ya ninguna.
    if (juntos && sitio.rotulo === FILA) {
      const ref = (L) => `'${de.hoja.replace(/'/g, "''")}'!${L}${de.n}`;
      const yaSuma = formulas.slice(0, nombres.indexOf("TOTAL GASTO")).some((f) => usaDe(f[12], de.hoja, de.n));
      if (!yaSuma) poner(fila, 1, 13, formulas[fila].slice(1, 14).map((x, i) => (/^='[^!]+'!\$?[A-Z]+\$?\d+$/.test(x) || DE_LOS_DOS.test(x) ? `${x}+${ref(lib.letraColumna(i + 2))}` : null)));
    }
    // Lo que ya aparta los viajes y el móvil («GASTO REAL %» y los resúmenes de la derecha) aparta también esta fila.
    if (movil) {
      const suma1 = new RegExp(`([=+(]\\$?)([A-Z]{1,2})(\\$?)${movil}(?=$|[-+)])`);
      formulas.forEach((f, i) => {
        const nuevas = f.map((x, c) => {
          const m = c && i !== movil - 1 && i !== fila && nombres[i] !== "TOTAL GASTO" && typeof x === "string" && x.startsWith("=") && x.match(suma1);
          return !m || new RegExp(`[A-Z]\\$?${n}(?!\\d)`).test(x) ? null : x.replace(suma1, (t, a, L, d) => `${t}+${a.endsWith("$") ? "$" : ""}${L}${d}${n}`);
        });
        const [c0, c1] = [nuevas.findIndex((x) => x !== null), nuevas.length - 1 - nuevas.slice().reverse().findIndex((x) => x !== null)];
        // En las plantillas hasta la versión 14, «GASTO REAL %» no aparta la fila del móvil: esta sí.
        if (c0 < 0 && nombres[i] === "GASTO REAL %") {
          poner(i, 1, 13, f.slice(1, 14).map((x) => { const m = String(x).match(/\(([A-Z])\d+\+\1\d+\)(?=\*100)/); return m ? String(x).replace(m[0], `${m[0].slice(0, -1)}+${m[1]}${n})`) : null; }));
        } else if (c0 >= 0) poner(i, c0, c1, nuevas.slice(c0, c1 + 1));
      });
    }
    // El rótulo, lo último: con él se sabe que la hoja está entera.
    if (sitio.rotulo !== FILA) cambios.push({ rango: `A${n}`, antes: [[formulas[fila][0]]], despues: [[FILA]] });
    return cambios.map((c) => ({ ...c, fila, enBlanco: !!sitio.nueva }));
  }

  async function escribir(hoja, cambios, cual) {
    for (const c of cambios) {
      if (cual === "antes" && c.antes[0].every((x) => x === "" || x === null) && c.antes[0].length > 1 && c.enBlanco) { await graph.vaciarRango(hoja, c.rango); continue; }
      await graph.escribirRango(hoja, c.rango, { formulas: c[cual].map((f) => f.map((x) => (x === "" ? null : x))) });
      if (cual === "antes" && c.antes[0].includes("")) { // Graph no vacía con «»
        const [, col, f] = c.rango.match(/^([A-Z]+)(\d+)/);
        const primera = [...col].reduce((k, l) => k * 26 + l.charCodeAt(0) - 64, 0);
        for (const [i, x] of c.antes[0].entries()) if (x === "") await graph.vaciarRango(hoja, `${lib.letraColumna(primera + i)}${f}`);
      }
    }
  }

  // Todo lo de una hoja en una sola petición: cada una hace que Excel recalcule el libro entero, y en uno con muchos años es casi un minuto.
  // null es «no tocar». Si Excel no la quiere así, de una en una.
  async function escribirJunto(hoja, cambios) {
    const casillas = cambios.flatMap(({ rango, despues }) => {
      const [, col, f] = rango.match(/^([A-Z]+)(\d+)/);
      const c0 = [...col].reduce((k, l) => k * 26 + l.charCodeAt(0) - 64, 0);
      return despues[0].map((x, i) => [Number(f), c0 + i, x]).filter(([, , x]) => x !== null);
    });
    const [filas, cols] = [casillas.map((x) => x[0]), casillas.map((x) => x[1])];
    const [f0, f1, c0, c1] = [Math.min(...filas), Math.max(...filas), Math.min(...cols), Math.max(...cols)];
    const matriz = Array.from({ length: f1 - f0 + 1 }, () => Array(c1 - c0 + 1).fill(null));
    for (const [f, c, x] of casillas) matriz[f - f0][c - c0] = x;
    await graph.escribirRango(hoja, `${lib.letraColumna(c0)}${f0}:${lib.letraColumna(c1)}${f1}`, { formulas: matriz })
      .catch((e) => { if (e.estado !== 400) throw e; return escribir(hoja, cambios, "despues"); });
  }
  const COPIA = `copia-botes${cual}`; // cómo estaban las fórmulas, por si hay que volver atrás a mano
  const ENLACE = `botes-enlace${cual}`;
  const PEDIDA = "botes-copia"; // cuándo se pidió la copia de antes de preparar

  // Lo que se sabe de este Excel: { fila: la elegida, ninguna, hasta: hasta qué año está hecho, aMedias, fallo: el mes en que no salió }.
  const guardado = async () => { const x = await io.leerResumen(ENLACE).catch(() => null); return x && x.libro === graph.baseLibro() ? x : {}; };
  const guardar = (x) => io.guardarResumen({ version: 1, libro: graph.baseLibro(), ...x }, ENLACE);

  // Qué hay que cambiar en las hojas de este año y los siguientes, también las que aún esperan ocultas: [{ hoja, cambios }], sin tocar nada.
  // Si en este año no hay dónde, null. todas: si falla en alguna, un error que dice en cuál (al elegir la fila); si no, esa se deja.
  async function planearHojas(ahora, elegida, { hojas, todas = false, desde = ahora.getMonth() + 1, de: primero = ahora.getFullYear(), a: ultimo = Infinity } = {}) {
    const config = perfilMod.config();
    const este = ahora.getFullYear();
    hojas = hojas || (await todasLasHojas());
    const suyas = [];
    for (let anio = primero; anio <= ultimo && hojas.includes(lib.hojaDe(config, quien, anio)); anio++) {
      for (const modo of [quien, ...(config.persona2 ? ["juntos"] : [])]) {
        const hoja = lib.hojaDe(config, modo, anio);
        if (hojas.includes(hoja)) suyas.push({ hoja, anio, juntos: modo === "juntos" });
      }
    }
    const leidas = [];
    for (let i = 0; i < suyas.length; i += A_LA_VEZ) leidas.push(...await Promise.all(suyas.slice(i, i + A_LA_VEZ).map((x) => leerPestana(x.hoja))));
    // Los botes que empiezan este año: si la hoja del pasado no lo cuenta, enero no lo recibe de ella.
    const anterior = lib.hojaDe(config, quien, este - 1);
    const sinAnterior = primero === este && elegida !== NUEVA && hojas.includes(anterior) && !enlazada((await leerPestana(anterior)).valores);
    let de = null;
    const planes = suyas.map(({ hoja, anio, juntos }, i) => {
      const sitio = filaPara(leidas[i].valores, leidas[i].formulas, elegida);
      if (!juntos) de = { hoja, n: sitio.insertar || sitio.fila + 1 };
      const como = { anio, desde: anio === este ? desde : 1, juntos, elegida, de, sinAnterior: sinAnterior && anio === este };
      return { hoja, anio, como, leida: leidas[i], cambios: planHoja(leidas[i], como) };
    });
    const malo = planes.find((p) => p.cambios.mal);
    saltada = malo ? { anio: malo.anio, porque: `En «${malo.hoja}», ${malo.cambios.mal}` } : null;
    if (malo && todas) throw noVale(`Elige otra fila: en la hoja «${malo.hoja}», ${malo.cambios.mal}. No he cambiado nada.`);
    porQue = !planes.length ? "no encuentro la hoja de este año" : planes[0].cambios.mal ? `En «${planes[0].hoja}», ${planes[0].cambios.mal}` : "";
    return !planes.length || planes[0].cambios.mal ? null : planes.filter((p) => !p.cambios.mal);
  }
  const A_LA_VEZ = 5;
  let saltada = null; // la primera hoja que se ha dejado sin preparar: { anio, porque }
  let porQue = ""; // por qué no se ha podido planear en este año
  const todasLasHojas = async () => (await graph.leerNombresHojas()).concat(graph.hojasOcultas());

  // Qué casilla no sale igual tras meter la fila n: «J11: 20 → 0». Null si todo sigue igual.
  function queCambia(antes, ahora, n) {
    if (!enBlanco(ahora, n)) return "la fila no se ve";
    const igual = (a, b) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 0.005);
    for (const [i, f] of ahora.valores.filter((_, k) => k !== n - 1).entries()) {
      const c = f.findIndex((v, j) => !igual(v, antes.valores[i][j]));
      if (c >= 0) return `${lib.letraColumna(c + 1)}${i + 1}: ${antes.valores[i][c]} → ${f[c]}`;
    }
    return null;
  }
  const enBlanco = ({ formulas, valores }, n) => formulas[n - 1].every((x) => x === "") && etiquetas(valores)[n] === "TOTAL GASTO";
  // Quita la fila que se había metido, solo si es esa: en blanco y con el total justo debajo. Devuelve si la ha quitado.
  async function quitarNueva(hoja, n) {
    if (!enBlanco(await leerPestana(hoja), n)) return false;
    await graph.borrarFilas(hoja, `${n}:${n}`);
    return true;
  }

  // Mete la fila en una hoja, si no está ya, y comprueba que todo lo demás sigue dando lo mismo; si no, la quita. Se lee cada vez, porque
  // al meterla en una hoja cambian las fórmulas de las que la miran. leida: la primera, que está recién leída.
  async function conFilaNueva(hoja, como, anotar, leida) {
    let antes = leida || (await leerPestana(hoja));
    // Si se pidió hace poco y no hubo respuesta, puede estar llegando: se le da un rato antes de meter otra.
    const { insertando } = await guardado();
    for (let i = 0; i < 4 && insertando && insertando.hoja === hoja && Date.now() - insertando.cuando < 3 * 60000 && planHoja(antes, como).insertar; i++) {
      await new Promise((seguir) => Timer.schedule(8000, false, seguir));
      antes = await leerPestana(hoja);
    }
    const n = planHoja(antes, como).insertar;
    if (n) {
      const { rara } = await guardado();
      anotar({ insertando: { hoja, cuando: Date.now() }, ...(rara ? { rara } : {}) });
      await graph.insertarFila(hoja, n).catch((e) => { throw e.estado === 400 ? noVale(`Excel no ha dejado añadir la fila en «${hoja}» (${e.message}). Elige otra opción.`) : e; });
      // Excel puede contestar antes de acabar de recalcular: si algo no cuadra, se vuelve a mirar un poco después.
      let ahora = await leerPestana(hoja);
      for (let i = 0; i < 8 && queCambia(antes, ahora, n); i++) {
        await new Promise((seguir) => Timer.schedule(5000, false, seguir));
        ahora = await leerPestana(hoja);
      }
      const mal = queCambia(antes, ahora, n);
      if (mal) {
        if (!(await quitarNueva(hoja, n))) throw Object.assign(new Error(`la fila aún no se ve en «${hoja}»`), { codigo: "tiempo" });
        // Puede ser un gasto que ha llegado mientras tanto: la primera vez se deja para después. Si se repite, no lo es.
        if ((await guardado()).rara !== hoja) {
          anotar({ rara: hoja });
          throw Object.assign(new Error(`ha cambiado una cifra de «${hoja}» mientras tanto: ${mal}`), { codigo: "tiempo" });
        }
        throw noVale(`No he podido añadir la fila en «${hoja}»: cambiaba una cifra (${mal}). La he quitado.`);
      }
      antes = ahora;
    }
    return { cambios: planHoja(antes, como), previas: antes.formulas, insertada: n };
  }

  async function escribirPlanes(planes, elegida, van) {
    const copia = (await io.leerResumen(COPIA).catch(() => null)) || { version: 1, hojas: {} };
    const { saltada: deAntes } = await guardado();
    const fila = { ...(elegida ? { fila: elegida } : {}), ...(van ? { van } : {}), ...(deAntes ? { saltada: deAntes } : {}) };
    let tocada = false;
    for (const [i, { hoja, como, leida, cambios: previstos }] of planes.entries()) {
      if (!previstos.insertar && !previstos.length) continue;
      if (hayPrisa()) throw Object.assign(new Error("primero, lo que se ha pedido"), { codigo: "tiempo" });
      paso = `hoja «${hoja}», ${i + 1} de ${planes.length}`;
      await avisar(`Preparando tu Excel: hoja ${i + 1} de ${planes.length}. Puede tardar un minuto cada una; deja esto abierto.`);
      const anotar = (x) => guardar({ ...fila, aMedias: true, ...x });
      if (elegida !== NUEVA) anotar({});
      const { cambios, previas, insertada } = elegida === NUEVA ? await conFilaNueva(hoja, como, anotar, tocada ? null : leida).catch((e) => { if (e.noVale) guardar({}); throw e; }) : { cambios: previstos, previas: leida.formulas };
      tocada = true;
      copia.hojas[hoja] = copia.hojas[hoja] || cambios.map(({ rango, antes }) => ({ rango, antes }));
      io.guardarResumen(copia, COPIA);
      await cambiarHoja(hoja, cambios, previas).catch(async (e) => {
        if (e.noVale) {
          if (insertada) await quitarNueva(hoja, insertada);
          guardar({});
        }
        throw e;
      });
    }
  }

  // Prepara las hojas para que lo apartado cuente como gasto del mes, en la fila elegida o en la que ya se usa. Se puede repetir: lo hecho no se toca.
  // Primero, este año y el que viene, que es lo que hace falta para empezar; los demás, de uno en uno las siguientes veces que se abre el panel.
  // Devuelve si cuenta. deNuevo: aunque ya conste como hecho. van: el último año hecho, si faltan más.
  async function enlazar(ahora, { elegida = null, deNuevo = false, insistir = false } = {}) {
    const g = await guardado();
    const este = ahora.getFullYear();
    if (!deNuevo && Math.max(g.hasta || 0, g.van || 0) >= este) return true;
    if (elegida === NINGUNA) guardar({ ninguna: true });
    if (elegida === NINGUNA || (!elegida && g.ninguna)) return false;
    // Lo que ya se haya apartado este año también cuenta, cada cosa en su mes.
    const deEste = deNuevo ? (await leer()).lineas.filter((x) => x.que === APARTAR && x.dia.startsWith(String(ahora.getFullYear()))).map((x) => Number(x.dia.slice(5, 7))) : [];
    const fila = elegida || g.fila || (await laQueYaUsa(ahora));
    // Al volver a probar, desde la que se dejó.
    const de = elegida ? este : insistir && g.saltada ? Math.max(este, g.saltada.anio) : Math.max(este, (g.van || 0) + 1);
    const a = Math.max(este + 1, de);
    const hojas = await todasLasHojas();
    const planes = await planearHojas(ahora, fila, { hojas, todas: !!elegida, desde: Math.min(ahora.getMonth() + 1, ...deEste), de, a });
    if (planes) await escribirPlanes(planes, fila, elegida ? null : g.van);
    else if (de === este && deNuevo) throw noVale(porQue || "en la hoja de este año no se puede");
    else if (de === este) return false; // uno de los siguientes que no se puede no para a los demás
    const queda = saltada || (insistir || elegida ? null : g.saltada);
    const hecho = elegida ? a : Math.max(a, g.van || 0, g.hasta || 0);
    await vaciarAntiguas();
    const faltanMas = hojas.includes(lib.hojaDe(perfilMod.config(), quien, hecho + 1));
    guardar({ ...(fila ? { fila } : {}), ...(queda ? { saltada: queda } : {}), ...(faltanMas ? { aMedias: true, van: hecho } : { hasta: hecho }) });
    return true;
  }

  // ---- Juntar los de la hoja BOTES con estos. Sus filas de la hoja del año («GASTO FUTURO VIAJE», «GASTO MOVIL») se quedan a cero desde un mes, y lo que
  // apartaban sale en la de los botes. Lo de antes no se toca.
  // { desde: el mes, rotulos: los de sus filas, antes: [{ hoja, celda, formula }], cómo estaba lo que se ha cambiado }
  const JUNTOS = `botes-juntos${cual}`;
  const juntados = async (libro = graph.baseLibro()) => { const x = await io.leerResumen(JUNTOS).catch((e) => { throw Object.assign(e, { codigo: "red" }); }); return x && x.libro === libro ? x : null; };
  const REFERENCIA = /^=\+?(?:'((?:[^']|'')+)'|([\w.]+))!\$?([A-Z]{1,3})\$?(\d+)$/;
  const aDonde = (formula) => { const m = String(formula).match(REFERENCIA); return m && { hoja: m[1] ? m[1].replace(/''/g, "'") : m[2], celda: `${m[3]}${m[4]}` }; };
  const clave = (x) => `${x.hoja}!${x.celda}`;
  const filaDe = (hoja, rotulo) => etiquetas(hoja.valores).indexOf(rotulo);
  // De un año, sus casillas desde ese mes: enero del siguiente es la última columna.
  const columnasDesde = (anio, desde) => [...Array(13).keys()].map((i) => i + 1).filter((c) => sumarMeses(`${anio}-01`, c - 1) >= desde);

  async function escribirCasillas(casillas) { // [{ hoja, celda, formula }]
    for (const hoja of new Set(casillas.map((x) => x.hoja))) {
      const suyas = casillas.filter((x) => x.hoja === hoja);
      // En enero está el mes en una punta y el resto en la otra: por columnas seguidas, para no mandar de más.
      await escribirJunto(hoja, suyas.map(({ celda, formula }) => ({ rango: celda, antes: [[null]], despues: [[formula]] })));
    }
  }
  // Apunta cómo estaba cada casilla y después las cambia.
  async function cambiarCasillas(k, casillas) {
    if (!casillas.length) return;
    k.antes = k.antes.concat(casillas.filter((x) => !k.antes.some((o) => clave(o) === clave(x))).map(({ hoja, celda, antes }) => ({ hoja, celda, formula: antes })));
    io.guardarResumen(k, JUNTOS);
    await escribirCasillas(casillas);
  }

  // Al cambiar a otro Excel con los mismos botes: lo juntado también vale en él. Devuelve cómo apuntarlo, para cuando ya se haya cambiado; null si no hay nada.
  async function llevarJuntos(libro) {
    const k = await juntados(libro);
    return k && (() => io.guardarResumen({ ...k, libro: graph.baseLibro() }, JUNTOS));
  }
  // Si en el Excel ya hay alguno de la hoja BOTES junto con los demás.
  const hayJuntos = () => graph.leerCuerpo(T.lista).then(({ valores }) => valores.some((v) => !!deLaHoja(String(v[6])).hoja), (e) => { if (e.codigo !== "sinTabla") throw e; return false; });

  // Pone a cero esas filas en los años que ya suman los botes, todos seguidos. Cada presupuesto copia el del año anterior: en el primero que aún no los
  // suma se deja escrito lo que tenía, y se quita cuando le toque. Lo hecho no se toca.
  async function vaciarAntiguas() {
    const k = await juntados();
    if (!k) return;
    const config = perfilMod.config();
    const hojas = await todasLasHojas();
    const primero = Number(k.desde.slice(0, 4));
    const deAnio = (a) => lib.hojaDe(config, quien, a);
    const anios = [];
    let siguiente = null;
    for (let a = primero; hojas.includes(deAnio(a)); a++) {
      const x = { anio: a, hoja: deAnio(a), ...(await leerPestana(deAnio(a))) };
      if (!enlazada(x.valores)) { siguiente = x; break; }
      anios.push(x);
    }
    const leidas = Object.fromEntries(anios.concat(siguiente || []).map((x) => [x.hoja, x])); // cada pestaña, una vez
    const casilla = async ({ hoja, celda }) => {
      const x = (leidas[hoja] = leidas[hoja] || (await leerPestana(hoja)));
      const [, col, f] = celda.match(/^([A-Z]+)(\d+)$/);
      const c = [...col].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
      if (!x.formulas[f - 1] || x.formulas[f - 1][c] === undefined) throw noVale(`No encuentro la casilla ${celda} de «${hoja}».`);
      return { formula: x.formulas[f - 1][c], valor: x.valores[f - 1][c] };
    };
    // De dónde sale cada casilla de esas filas: la que nombra, o ella misma.
    const fuentes = async (x, columnas) => {
      const suyas = new Map();
      for (const rotulo of k.rotulos) {
        const f = filaDe(x, rotulo);
        if (f < 0) throw noVale(`En «${x.hoja}» no encuentro la fila «${rotulo}».`);
        for (const c of columnas) {
          const aqui = { hoja: x.hoja, celda: `${lib.letraColumna(c + 1)}${f + 1}` };
          const otra = k.desde > `${x.anio}-01` ? null : aDonde(x.formulas[f][c]); // un año a medias: su presupuesto vale también para los meses de antes
          suyas.set(clave(otra || aqui), otra ? { ...otra, ...(await casilla(otra)) } : { ...aqui, formula: x.formulas[f][c], valor: x.valores[f][c] });
        }
      }
      return [...suyas.values()];
    };
    const [aCero, cero] = [[], new Set()];
    for (const x of anios) {
      for (const f of await fuentes(x, columnasDesde(x.anio, k.desde))) {
        const otra = aDonde(f.formula);
        if (f.valor !== 0 && !cero.has(clave(f)) && !(otra && cero.has(clave(otra)))) aCero.push({ hoja: f.hoja, celda: f.celda, antes: f.formula, formula: 0 });
        cero.add(clave(f));
      }
    }
    if (!aCero.length) return;
    const quedan = siguiente ? (await fuentes(siguiente, columnasDesde(siguiente.anio, k.desde).slice(1))).filter((f) => aDonde(f.formula) && f.valor !== 0) : [];
    await cambiarCasillas(k, quedan.map((f) => ({ hoja: f.hoja, celda: f.celda, antes: f.formula, formula: f.valor })));
    await cambiarCasillas(k, aCero);
  }

  // Las casillas de la hoja de este año que miran cuánto hay hoy en su fila de BOTES: pasan a mirar el bote entero.
  async function quienLosMira(k, botes, ahora) {
    const hoja = lib.hojaDe(perfilMod.config(), quien, ahora.getFullYear());
    const { formulas } = await graph.leerFormulas(hoja, "A1:X100");
    await cambiarCasillas(k, formulas.flatMap((f, i) => f.map((x, c) => {
      const b = /TODAY\(\)/.test(x) && botes.find((o) => new RegExp(`BOTES!\\$?[A-Z]+\\$?${o.enHoja.fila}:`).test(x));
      return b && { hoja, celda: `${lib.letraColumna(c + 1)}${i + 1}`, antes: x, formula: `=INDEX(${T.lista}[Hay ahora],MATCH("${b.id}",${T.lista}[ID],0))` };
    })).filter(Boolean));
  }

  // viejos(desde): los que hay en BOTES, [{ nombre, viajes, enHoja: { fechas, fila }, hoja y celda: de dónde sale lo que apartan ese mes }].
  const juntar = (x, viejos, anotarPlan, decir) => conCalma(() => juntarlos(x, viejos, anotarPlan), decir);
  async function juntarlos({ pedido, plan, descartado }, viejos, anotarPlan) {
    const ahora = new Date();
    const config = perfilMod.config();
    if (config.soy === 2) throw noVale(`Esto tiene que hacerlo ${config.persona1} desde su iPhone.`);
    if (descartado && !plan) return null;
    const totales = async (anio) => {
      const { valores } = await leerPestana(lib.hojaDe(config, quien, anio));
      return valores[etiquetas(valores).indexOf("TOTAL GASTO")].slice(1, 14);
    };
    if (!plan) {
      const desde = sumarMeses((pedido.hoy || lib.fechaLocalIso(ahora)).slice(0, 7), 1);
      const anio = Number(desde.slice(0, 4));
      const sinContar = !!(await guardado()).ninguna; // prepararlo mete filas: la copia, antes
      if (sinContar) { paso = "al guardar la copia"; await copiar(); }
      const habia = await preparar(ahora, NUEVA);
      paso = "al leer los botes";
      const estado = habia || (await leer());
      const suyos = (await viejos(desde)).filter((v) => !estado.botes.some((b) => b.hoja === v.nombre));
      if (!suyos.length) return "Tus botes ya estaban juntos";
      for (const v of suyos) nombreLibre(estado, v.nombre);
      // Lo de cada mes es una sola cantidad: tiene que ser la misma en todos los que vienen.
      const hojas = await todasLasHojas();
      const primera = await leerPestana(suyos[0].hoja);
      const rotulos = suyos.map((v) => etiquetas(primera.valores)[Number(v.celda.match(/\d+$/)[0]) - 1]);
      const cada = suyos.map((v, i) => primera.valores[filaDe(primera, rotulos[i])][Number(desde.slice(5))]);
      for (let a = anio; hojas.includes(lib.hojaDe(config, quien, a)); a++) {
        const h = { hoja: lib.hojaDe(config, quien, a), ...(await leerPestana(lib.hojaDe(config, quien, a))) };
        if (a === anio && !enlazada(h.valores)) throw noVale(`La hoja «${h.hoja}» aún no suma los botes. Deja que acabe de prepararse y vuelve a probar.`);
        for (const [i, rotulo] of rotulos.entries()) {
          const f = filaDe(h, rotulo);
          if (f < 0) throw noVale(`En «${h.hoja}» no encuentro la fila «${rotulo}». No he juntado nada.`);
          const c = columnasDesde(a, desde).find((k) => typeof cada[i] !== "number" || Math.abs(h.valores[f][k] - cada[i]) > 0.004);
          if (c) throw noVale(`«${rotulo}» no aparta lo mismo todos los meses: en «${h.hoja}», casilla ${lib.letraColumna(c + 1)}${f + 1}, hay ${h.valores[f][c]} y no ${cada[i]}. No he juntado nada.`);
        }
      }
      if (habia && !sinContar) { paso = "al guardar la copia"; await copiar(); }
      plan = { desde, rotulos, totales: await totales(anio), texto: `${suyos.map((v) => v.nombre).join(" y ")}: juntos con los demás botes`,
        botes: suyos.map((v, i) => ({ id: idDeHoja(v.nombre, v.viajes), nombre: v.nombre, cadaMes: cada[i], meta: 0, para: null, hasta: sumarMeses(desde, -1), enHoja: v.enHoja })) };
      await anotarPlan(plan);
    }
    let estado = await leer();
    if (descartado && !plan.botes.some((b) => estado.botes.some((o) => o.id === b.id))) return null; // no había llegado nada
    paso = "al juntarlos";
    await avisar("Juntando los botes. Puede tardar unos minutos; deja esto abierto.");
    const nuevos = plan.botes.filter((b) => !estado.botes.some((o) => o.id === b.id));
    if (nuevos.length) await cartera.anadir(estado, LISTA, T.lista, nuevos.map((b) => filaBote(b, b.enHoja.fechas)));
    const antes = await juntados();
    // Si ya se habían juntado otros, se añaden estos y lo de aquellos se guarda aparte: al deshacer, vuelve tal cual.
    if (!antes || plan.rotulos.some((r) => !antes.rotulos.includes(r))) {
      const { anterior, ...deAntes } = antes || {};
      io.guardarResumen({ version: 1, libro: graph.baseLibro(), desde: plan.desde, rotulos: [...new Set([...(antes ? antes.rotulos : []), ...plan.rotulos])], antes: [], ...(antes ? { anterior: deAntes } : {}) }, JUNTOS);
    }
    await vaciarAntiguas();
    await quienLosMira(await juntados(), plan.botes, ahora);
    // El gasto de cada mes tiene que ser el mismo, desde el primero que cambia. Los de antes no se tocan, y ahí puede entrar un pago mientras tanto;
    // también en el mes en que se esté, si se acaba más tarde. Excel puede tardar en recalcular.
    const primero = mesesEntre(`${plan.desde.slice(0, 4)}-01`, [plan.desde, sumarMeses(lib.mesDe(ahora), 1)].sort()[1]);
    const queNoSale = async () => {
      const son = await totales(Number(plan.desde.slice(0, 4)));
      const c = son.findIndex((v, i) => i >= primero && (typeof v !== typeof plan.totales[i] || (typeof v === "number" && Math.abs(v - plan.totales[i]) > 0.005)));
      return c < 0 ? null : `${lib.letraColumna(c + 2)}: ${plan.totales[c]} → ${son[c]}`;
    };
    let mal = await queNoSale();
    for (let i = 0; i < 18 && mal; i++) {
      await new Promise((seguir) => Timer.schedule(5000, false, seguir));
      mal = await queNoSale();
    }
    if (mal) {
      const deEsta = await juntados();
      await escribirCasillas(deEsta.antes);
      for (const b of plan.botes) {
        estado = await leer();
        const suyo = estado.botes.find((o) => o.id === b.id);
        if (suyo) await cartera.quitarFila(LISTA, "G", estado.botes, suyo.fila);
      }
      io.guardarResumen(deEsta.anterior ? { ...deEsta.anterior, libro: graph.baseLibro() } : { version: 1 }, JUNTOS); // se puede haber cambiado de Excel a medias
      throw noVale(`Al juntarlos cambiaba el gasto de algún mes de ${plan.desde.slice(0, 4)} (columna ${mal}). Lo he dejado como estaba.`);
    }
    return plan.texto;
  }

  // Si no consta cuál se eligió pero la hoja de este año ya la tiene (falló en otra, o es una copia del Excel), en las demás va igual.
  async function laQueYaUsa(ahora) {
    const { valores } = await leerPestana(lib.hojaDe(perfilMod.config(), quien, ahora.getFullYear())).catch((e) => { if (e.codigo === "pestana") return { valores: [] }; throw e; });
    const nombres = etiquetas(valores);
    const i = nombres.indexOf(FILA);
    return i < 0 ? null : nombres[i + 1] === "TOTAL GASTO" ? NUEVA : { n: i + 1 }; // cómo se llamaba antes no se sabe
  }
  async function leerPestana(hoja) {
    const { formulas, valores } = await graph.leerFormulas(hoja, RANGO);
    return { formulas, valores };
  }

  // Cambia una hoja y comprueba que sus cifras siguen siendo cifras; si no, la deja como estaba.
  async function cambiarHoja(hoja, cambios, previas) {
    if (!cambios.length) return;
    const tocadas = new Set(cambios.flatMap(({ rango, despues }) => { const [, col, f] = rango.match(/^([A-Z]+)(\d+)/); const c0 = [...col].reduce((k, l) => k * 26 + l.charCodeAt(0) - 64, 0) - 1; return despues[0].map((x, i) => (x === null ? "" : `${f - 1}.${c0 + i}`)); }));
    try {
      await escribirJunto(hoja, cambios);
      const { valores, formulas } = await leerPestana(hoja);
      // Lo que no se tocaba tiene que seguir ahí.
      const perdidas = previas.map((f, i) => f.map((x, c) => (x !== "" && !tocadas.has(`${i}.${c}`) && (formulas[i] || [])[c] === "" ? x : null)));
      if (perdidas.some((f) => f.some((x) => x !== null))) {
        await graph.escribirRango(hoja, RANGO, { formulas: perdidas });
        throw noVale("se borraba algo que no tocaba");
      }
      const total = etiquetas(valores).indexOf("TOTAL GASTO");
      const mal = [cambios[0].fila, total].some((f) => valores[f].slice(1, 14).some((v) => typeof v !== "number" && v !== ""));
      if (mal) throw noVale("las cifras no salían bien");
    } catch (e) {
      // Sin respuesta no se deshace: puede haber llegado, y lo que falte se termina la próxima vez. Deshacer sería no avanzar nunca.
      if (["red", "tiempo"].includes(e.codigo) || e.estado >= 500) throw e;
      await escribir(hoja, cambios, "antes").catch((otro) => { throw Object.assign(new Error(`No he podido acabar de preparar «${hoja}» (${otro.message}).`), { estado: e.estado, codigo: e.codigo }); });
      if (!e.noVale) throw e; // la conexión: se repite entera
      throw noVale(`No he podido preparar «${hoja}»: ${e.message}. Está como antes.`);
    }
  }

  // ---- Las pestañas. Si se cortó al crearlas, se rehacen: sin su tabla no puede haber nada dentro.
  // cuales: [nombre, tabla, nota, columnas] de cada una. También la usa gastos-patrimonio.
  const LAS_MIAS = [[APUNTES, T.apuntes], [LISTA, T.lista]].map(([n, t]) => [n, t, NOTAS[n], COLUMNAS[n]]); // «Mis botes», la última: su fórmula nombra la otra tabla
  async function crearPestanas(hojas, cuales = LAS_MIAS) {
    const faltan = [];
    for (const [nombre, tabla, nota, columnas] of cuales) {
      const suya = hojas.find((h) => h.toLowerCase() === nombre.toLowerCase());
      if (suya) {
        const tiene = await graph.leerCuerpo(tabla).then(() => true, (e) => { if (e.codigo !== "sinTabla") throw e; return false; });
        if (tiene) continue;
        const dentro = (await graph.leerHoja(suya, "A1:H12")).flat().filter((x) => x !== "").map(String);
        if (dentro.some((x) => ![nombre.toUpperCase(), nota, ...columnas.map((c) => c[0])].includes(x))) throw noVale(`Tu Excel ya tiene una pestaña «${suya}» que no es de estos scripts. Cámbiale el nombre y vuelve a probar.`);
      }
      faltan.push([nombre, tabla, suya, nota, columnas]);
    }
    for (const [nombre, tabla, suya, nota, columnas] of faltan) {
      if (suya) await graph.borrarHoja(suya);
      await graph.crearHoja(nombre);
      await cartera.montarTabla(nombre, nota, tabla, CABECERA, columnas);
    }
  }

  async function copiar() {
    const usada = () => io.guardarResumen({ version: 1 }, PEDIDA); // la del próximo cambio tiene que ser otra
    try {
      // Si la que se pidió al intentarlo antes ha acabado después, vale: pidiendo otra cada vez, con un Excel grande no se acabaría nunca.
      const { pedida, libro } = (await io.leerResumen(PEDIDA).catch(() => null)) || {};
      if (pedida && libro === graph.baseLibro() && Date.now() - new Date(pedida) < 24 * 3600000) {
        const { hecha } = await envio.copiaSemanal(new Date());
        if (hecha && hecha >= pedida) return usada();
      }
      io.guardarResumen({ version: 1, libro: graph.baseLibro(), pedida: new Date().toISOString() }, PEDIDA);
      if (!(await envio.copiaAhora())) throw new Error("OneDrive aún la está haciendo. Prueba otra vez en un minuto.");
      usada();
    } catch (e) {
      if (e.codigo || e.estado) throw e;
      throw noVale(`Antes de preparar tu Excel hay que guardar una copia, y no ha salido: ${e.message}`);
    }
  }

  // Por dónde va, para que el aviso lo diga si se corta: preparar un Excel con muchos años son muchas peticiones, y alguna puede tardar.
  let paso = "";
  let avisar = async () => {};
  let hayPrisa = () => false; // preparando por detrás: si se ha pedido algo, se deja para después
  async function conCalma(hacerlo, decir = async () => {}) {
    paso = "";
    avisar = decir;
    try {
      return await graph.conPlazo(120, hacerlo);
    } catch (e) {
      if (paso && !e.noVale) e.paso = paso;
      throw e;
    }
  }

  // La primera vez mira que la fila elegida sirva en todas las hojas, guarda una copia del Excel, le añade las dos pestañas y prepara las del año.
  // Devuelve los botes que hay, si los ha tenido que leer.
  async function preparar(ahora, elegida) {
    paso = "al leer las hojas";
    const segunda = perfilMod.config().soy === 2;
    const siHay = () => leer().catch((e) => { if (e.codigo !== "sinTabla") throw e; return null; });
    const g = await guardado();
    const hecho = Math.max(g.hasta || 0, g.van || 0) >= ahora.getFullYear() || (g.ninguna && (!elegida || elegida === NINGUNA));
    let estado = hecho ? await siHay() : null;
    if (estado) return estado; // ya hubo otro: no hay nada que preparar
    const hojas = await graph.leerNombresHojas();
    estado = estan(hojas) ? await siHay() : null;
    if (!estado) {
      if (segunda) throw noVale(`El primer bote tiene que crearlo ${perfilMod.config().persona1} desde su iPhone.`);
      if (elegida !== NINGUNA && !(await planearHojas(ahora, elegida, { todas: !!elegida }))) throw noVale("Elige en qué fila de tu Excel se cuenta lo que aportes.");
      const copia = await io.leerResumen(COPIA).catch(() => null);
      if (!copia || copia.libro !== graph.baseLibro()) {
        paso = "al guardar la copia";
        await copiar();
        io.guardarResumen({ version: 1, libro: graph.baseLibro(), hojas: {} }, COPIA);
      }
      paso = "al añadir las pestañas de los botes";
      await crearPestanas(hojas);
    }
    paso = "al leer las hojas del año";
    if (!segunda) await enlazar(ahora, { elegida });
    return estado;
  }

  // Elegir la fila más tarde, cuando ya hay botes.
  async function elegirFila(ahora, elegida) {
    if (perfilMod.config().soy === 2) throw noVale(`Esto tiene que hacerlo ${perfilMod.config().persona1} desde su iPhone.`);
    if (!elegida) throw noVale("Elige una fila.");
    if (elegida !== NINGUNA && !(await guardado()).aMedias) {
      await planearHojas(ahora, elegida, { todas: true });
      await copiar();
    }
    await enlazar(ahora, { elegida, deNuevo: true });
    return elegida === NINGUNA ? "Lo que aportas no cuenta como gasto" : "Lo que aportas ya cuenta como gasto del mes";
  }

  // ---- Escribir. Un plan dice cómo tiene que quedar, y cada cosa se reconoce por su ID: si se corta, se repite entero sin hacer nada dos veces.
  // { lineas: las que se añaden, editar: [{ id, dia, importe, concepto }], quitar: [ids], bote: uno nuevo, cambiar: { id, antes, ...cómo queda }, cerrar: id }
  const filaLinea = (x) => [inv.serial(x.dia), x.bote, x.que, x.importe, x.concepto || "", x.id];
  // «Hay ahora» es la misma fórmula en todas las filas: al añadir una, Excel copia la suya a toda la columna. Por eso cada una busca su fila de BOTES por el ID.
  // fechas: la fila de BOTES con los meses, si hay alguno que venga de ahí.
  const ESTE_ID = `${T.lista}[[#This Row],[ID]]`;
  const formulaHay = (fechas) => `=SUMIFS(${T.apuntes}[Importe],${T.apuntes}[Bote],${T.lista}[[#This Row],[Bote]])${fechas ? `+IF(OR(LEFT(${ESTE_ID},7)="viajes:",LEFT(${ESTE_ID},5)="hoja:"),INDEX(BOTES!$B$1:$GZ$40,MATCH(MID(${ESTE_ID},FIND(":",${ESTE_ID})+1,200),BOTES!$A$1:$A$40,0),MATCH(TODAY(),BOTES!$B$${fechas}:$GZ$${fechas})),0)` : ""}`;
  const filaBote = (b, fechas) => [b.nombre, formulaHay(fechas), b.cadaMes, b.meta, serialMes(b.para), serialMes(b.hasta), b.id];
  // Si la casilla no dice lo que hay: la prueba 42 ponía en cada fila la suya, y la última se quedaba en todas.
  const hayMal = (estado, mes) => !!estado.fechas && estado.botes.some((b) => Math.abs(numero(b.hay) - suma(lineasDe(estado, b.nombre)) - baseEn(b, mes)) > 0.005);
  async function arreglarHay() {
    const { botes, fechas } = await leer();
    if (!fechas || !botes.length) return false;
    const rango = `B${botes[0].fila}:B${botes[botes.length - 1].fila}`;
    const formula = formulaHay(fechas);
    const { formulas } = await graph.leerFormulas(LISTA, rango);
    // Excel puede devolverla con «@» en vez de «#This Row»: se mira solo lo que la distingue de la de antes.
    const buena = `BOTES!$B$${fechas}:$GZ$${fechas})),0)`;
    if (formulas.every(([x]) => String(x).replace(/\s/g, "").endsWith(buena))) return false; // solo falta que Excel calcule
    await graph.escribirRango(LISTA, rango, { formulas: formulas.map(() => [formula]) });
    return true;
  }

  // estado: lo que se acaba de leer, para no leerlo otra vez.
  async function ejecutar(plan, estado) {
    const hay = (id) => estado.lineas.some((x) => x.id === id);
    const elBote = (id) => estado.botes.find((b) => b.id === id);
    if (plan.bote && !elBote(plan.bote.id)) await cartera.anadir(estado, LISTA, T.lista, [filaBote(plan.bote, estado.fechas)]);
    const nuevas = (plan.lineas || []).filter((x) => !hay(x.id));
    if (nuevas.length) await cartera.anadir(estado, APUNTES, T.apuntes, nuevas.map(filaLinea));
    for (const c of plan.editar || []) {
      const x = estado.lineas.find((o) => o.id === c.id);
      if (!x) continue;
      if (!c.concepto && x.concepto) await graph.vaciarRango(APUNTES, `E${x.fila}`); // escribir «» no vacía la casilla
      await graph.escribirRango(APUNTES, `A${x.fila}:E${x.fila}`, { values: [[inv.serial(c.dia), null, null, c.importe, c.concepto || null]] });
    }
    if (plan.cambiar) {
      const c = plan.cambiar;
      if (nuevas.length) estado = await leer();
      if (c.nombre !== c.antes) await cartera.escribirSeguidas(APUNTES, "B", "B", estado.lineas.filter((x) => inv.mismoNombre(x.bote, c.antes)).map((x) => ({ fila: x.fila, valores: [c.nombre] })));
      const b = elBote(c.id);
      if (b) await graph.escribirRango(LISTA, `A${b.fila}:G${b.fila}`, { formulas: [[c.nombre, null, c.cadaMes, c.meta, serialMes(c.para), serialMes(c.hasta), null]] });
    }
    if ((plan.quitar || []).length) {
      let quedan = estado.lineas.length;
      const tramos = []; // las seguidas, de una vez: cada petición puede tardar
      for (const { fila } of estado.lineas.filter((o) => plan.quitar.includes(o.id)).sort((a, b) => b.fila - a.fila)) {
        const t = tramos[tramos.length - 1];
        if (t && t.de === fila + 1) t.de = fila;
        else tramos.push({ de: fila, a: fila });
      }
      // De abajo arriba: al borrar, suben las de debajo. La última que queda en la tabla no se borra: se vacía.
      for (const { de, a } of tramos) {
        const todas = a - de + 1 === quedan;
        if (!todas || a > de) await graph.borrarFilas(APUNTES, `A${de + (todas ? 1 : 0)}:F${a}`);
        if (todas) await graph.vaciarRango(APUNTES, `A${de}:F${de}`);
        quedan -= a - de + 1;
      }
    }
    if (plan.cerrar && elBote(plan.cerrar)) await cartera.quitarFila(LISTA, "G", estado.botes, elBote(plan.cerrar).fila);
  }

  // ¿El Excel ya tiene algo de este plan? Entonces no se descarta: se termina.
  function haLlegado(plan, estado) {
    const linea = (id) => estado.lineas.find((x) => x.id === id);
    if (plan.bote) return estado.botes.some((b) => b.id === plan.bote.id);
    if (plan.cerrar) return !estado.botes.some((b) => b.id === plan.cerrar) || (plan.lineas || []).some((x) => x.concepto !== CADA_MES && linea(x.id)) || (plan.quitar || []).some((id) => !linea(id));
    if (plan.cambiar) {
      const b = estado.botes.find((x) => x.id === plan.cambiar.id);
      return !!b && (["nombre", "cadaMes", "meta", "para"].every((k) => (b[k] || null) === (plan.cambiar[k] || null)) || (plan.cambiar.nombre !== plan.cambiar.antes && estado.lineas.some((x) => x.bote === plan.cambiar.nombre)));
    }
    if (plan.editar) return plan.editar.some((c) => { const x = linea(c.id); return x && x.dia === c.dia && x.importe === c.importe && x.concepto === c.concepto; });
    if (plan.quitar) return plan.quitar.some((id) => !linea(id));
    return (plan.lineas || []).some((x) => linea(x.id));
  }

  // ---- Cada cosa que se puede pedir → un plan con su texto, sin escribir nada
  function leerImporte(texto, { vacio = false } = {}) {
    const t = String(texto === null || texto === undefined ? "" : texto).trim();
    if (!t && vacio) return 0;
    let n;
    try {
      n = lib.redondear(lib.parseNumero(t));
    } catch (e) {
      throw noVale(vacio ? `«${t}» no es una cantidad.` : "Pon cuánto.");
    }
    if (n < 0) throw noVale("Tiene que ser más de 0.");
    if (!n && !vacio) throw noVale("Pon cuánto.");
    return n;
  }
  // El total de un bote: puede ser cero, pero hay que escribirlo.
  function leerTotal(texto) {
    if (!String(texto === null || texto === undefined ? "" : texto).trim()) throw noVale("Pon cuánto hay.");
    return leerImporte(texto, { vacio: true });
  }
  const limpiarConcepto = (t) => String(t || "").replace(/\s+/g, " ").trim().replace(/^[=+@'-]+/, "").trim().slice(0, 80);

  function elDe(estado, id) {
    const b = estado.botes.find((x) => x.id === id);
    if (!b) throw noVale("Ese bote ya no está en tu Excel.");
    return b;
  }
  function laLinea(estado, id) {
    const x = estado.lineas.find((o) => o.id === id);
    if (!x) throw noVale("Eso ya no está apuntado en tu Excel.");
    return x;
  }
  // Las hojas de antes de tener el primer bote no cuentan lo apartado.
  function comprobarDia(estado, dia, hoy) {
    if (!/^\d{4}-\d\d-\d\d$/.test(dia || "") || dia > hoy) throw noVale("Pon el día. No puede ser futuro.");
    const primero = estado.lineas.map((x) => x.dia.slice(0, 4)).concat(hoy.slice(0, 4)).sort()[0];
    if (dia < `${primero}-01-01`) throw noVale(`El día no puede ser de antes de ${primero}.`);
  }
  // otros: los de la hoja BOTES, que también se ven.
  function nombreLibre(estado, escrito, otros = [], suyo = null) {
    const nombre = inv.limpiarNombre(String(escrito || "").replace(/\|/g, " ")).slice(0, 30).trim();
    if (!nombre) throw noVale("Ponle un nombre.");
    if (!/^\p{L}/u.test(nombre)) throw noVale("El nombre tiene que empezar por una letra.");
    if (estado.botes.some((b) => b.nombre !== suyo && inv.mismoNombre(b.nombre, nombre)) || otros.some((n) => inv.mismoNombre(n, nombre))) throw noVale(`Ya tienes un bote «${nombre}».`);
    // Sus líneas se le sumarían: van unidas por el nombre.
    if (!estado.botes.some((b) => b.nombre === suyo && inv.mismoNombre(suyo, nombre)) && lineasDe(estado, nombre).length) throw noVale(`Ya tuviste un bote «${nombre}» y sus apuntes siguen en tu Excel. Ponle otro nombre.`);
    return nombre;
  }
  function leerMeta(p, mes) {
    const meta = leerImporte(p.meta, { vacio: true });
    const para = meta && /^\d{4}-\d\d$/.test(p.para || "") ? p.para : null;
    if (para && para <= mes) throw noVale("La fecha de la meta tiene que ser de un mes que no haya llegado.");
    return { meta, para };
  }

  // De lo que hay en un bote, lo que nunca contó como gasto: lo que ya se tenía. Es lo primero que se gasta o se pasa, y al pasarlo sigue sin contar.
  function sinContarDe(estado, nombre) {
    const [quedan, pasado] = [{}, {}];
    for (const x of estado.lineas) {
      const b = x.bote.trim().toLowerCase();
      const hay = quedan[b] || 0;
      const par = x.id.slice(0, -2);
      if (x.que === INICIAL) quedan[b] = hay + x.importe;
      else if (x.que === GASTAR) quedan[b] = Math.max(0, hay + x.importe);
      else if (x.que === PASAR && x.importe < 0) {
        pasado[par] = Math.min(Math.max(0, hay), -x.importe);
        quedan[b] = hay - pasado[par];
      } else if (x.que === PASAR) quedan[b] = hay + (par in pasado ? pasado[par] : x.importe); // el otro se borró, y lo que apartó dejó de contar
    }
    return quedan[nombre.trim().toLowerCase()] || 0;
  }

  function planear(estado, p, id, hoy) {
    const mes = mesDeDia(hoy);
    if (p.que === "nuevo") {
      const nombre = nombreLibre(estado, p.nombre, p.otros);
      const habia = leerImporte(p.importe, { vacio: true });
      const cadaMes = leerImporte(p.cadaMes, { vacio: true });
      return { bote: { id: `b${id}`, nombre, cadaMes, ...leerMeta(p, mes), hasta: mes }, lineas: habia ? [{ id, dia: hoy, bote: nombre, que: INICIAL, importe: habia, concepto: "" }] : [],
        texto: `Bote nuevo · ${nombre}${habia ? `: ${euros(habia)}` : ""}` };
    }
    if (p.que === "editar" || p.que === "quitar") {
      const x = laLinea(estado, p.apunte);
      // Cerrado mientras tanto desde otro iPhone: todo lo que tenía ya volvió, y cambiar una de sus líneas descuadraría lo gastado.
      if (!estado.botes.some((b) => inv.mismoNombre(b.nombre, x.bote))) throw noVale("Ese bote ya no está en tu Excel.");
      if (p.que === "quitar") {
        const par = x.que === PASAR ? estado.lineas.filter((o) => o.que === PASAR && o.id.slice(0, -2) === x.id.slice(0, -2)) : [];
        if (x.que === PASAR && (par.length < 2 || !par.every((o) => estado.botes.some((b) => inv.mismoNombre(b.nombre, o.bote))))) throw noVale("El otro bote ya no está: si se borra, ese dinero no tendría adónde volver.");
        const ids = x.que === PASAR ? estado.lineas.filter((o) => o.que === PASAR && o.id.slice(0, -2) === x.id.slice(0, -2)).map((o) => o.id) : [x.id];
        return { quitar: ids, texto: `Borrado · ${x.bote}: ${euros(Math.abs(x.importe))}` };
      }
      if (x.que === PASAR) throw noVale("Lo que se pasa de un bote a otro no se corrige: bórralo y hazlo otra vez.");
      // «Ya lo tenía» puede quedar en 0 (el bote empieza sin nada); lo demás, no: un apunte de 0 € no es nada.
      const importe = x.que === INICIAL ? leerTotal(p.importe) : leerImporte(p.importe);
      comprobarDia(estado, p.dia, hoy);
      return { editar: [{ id: x.id, dia: p.dia, importe: x.importe < 0 ? -importe : importe, concepto: limpiarConcepto(p.concepto) }], texto: `Cambiado · ${x.bote}: ${euros(importe)}` };
    }
    const b = elDe(estado, p.id);
    const suyas = faltan(estado, b, mes);
    if (p.que === "apartar" || p.que === "gastar") {
      const importe = leerImporte(p.importe);
      comprobarDia(estado, p.dia, hoy);
      const concepto = limpiarConcepto(p.concepto);
      const apartar = p.que === "apartar";
      return { lineas: [{ id, dia: p.dia, bote: b.nombre, que: apartar ? APARTAR : GASTAR, importe: apartar ? importe : -importe, concepto }], texto: `${b.nombre}: ${apartar ? "aportas" : "gastas"} ${euros(importe)}${concepto ? ` · ${concepto}` : ""}` };
    }
    const saldo = lib.redondear(suma(lineasDe(estado, b.nombre).concat(suyas)) + baseEn(b, mes));
    if (b.hoja && ["borrar", "cerrar"].includes(p.que)) throw noVale(`«${b.nombre}» viene de la hoja BOTES: no se puede cerrar ni borrar desde aquí.`);
    // Lo que hay de verdad: la diferencia va como lo que ya se tenía, que no cuenta como gasto.
    if (p.que === "ajustar") {
      const total = leerTotal(p.importe);
      // Si se pidió sin conexión y llega otro mes, lo de después (lo de cada mes, sobre todo) va aparte: no estaba en lo que se veía al corregir.
      const despues = suma(lineasDe(estado, b.nombre).filter((x) => mesDeDia(x.dia) > mes));
      const importe = lib.redondear(total - saldo + despues);
      if (!importe) throw noVale(`En «${b.nombre}» ya hay ${euros(total)}.`);
      return { lineas: [{ id, dia: hoy, bote: b.nombre, que: INICIAL, importe, concepto: CORRECCION }], texto: `${b.nombre}: ahora hay ${euros(total)}` };
    }
    // De b a otro: dos líneas con el mismo principio en el ID.
    const mover = (otro, importe) => [{ id: `${id}-1`, dia: hoy, bote: b.nombre, que: PASAR, importe: -importe, concepto: `A ${otro.nombre}` }, { id: `${id}-2`, dia: hoy, bote: otro.nombre, que: PASAR, importe, concepto: `De ${b.nombre}` }];
    if (p.que === "pasar") {
      const otro = elDe(estado, p.a);
      const importe = leerImporte(p.importe);
      if (otro.id === b.id) throw noVale("Elige otro bote.");
      if (importe > saldo) throw noVale(`En «${b.nombre}» solo hay ${euros(saldo)}.`);
      return { lineas: mover(otro, importe), texto: `Pasas ${euros(importe)} de ${b.nombre} a ${otro.nombre}` };
    }
    if (p.que === "cambiar") {
      const nombre = nombreLibre(estado, p.nombre, p.otros, b.nombre);
      // Lo que faltaba por apuntar va con lo de antes; lo nuevo empieza el mes que viene.
      return { lineas: suyas, cambiar: { id: b.id, antes: b.nombre, nombre, cadaMes: leerImporte(p.cadaMes, { vacio: true }), ...leerMeta(p, p.para === b.para ? "" : mes), hasta: [b.hasta || mes, mes].sort()[1] },
        texto: nombre === b.nombre ? `Cambiado · ${nombre}` : `${b.nombre} ahora se llama ${nombre}` };
    }
    // Como si no hubiera existido: lo que apartó deja de contar en su mes. Lo pasado entre este y otro se queda como está en el otro.
    if (p.que === "borrar" || p.como === "error") return { quitar: lineasDe(estado, b.nombre).map((x) => x.id), cerrar: b.id, texto: `Borrado · ${b.nombre}, con sus apuntes` };
    if (p.que === "cerrar") {
      if (!saldo) return { lineas: suyas, cerrar: b.id, texto: `Cerrado · ${b.nombre}` };
      if (p.como === "cerrar") throw noVale(`En «${b.nombre}» hay ${euros(saldo)}. Elige qué hago con eso.`); // se pidió viéndolo a cero
      if (p.como === "pasar") {
        const otro = elDe(estado, p.a);
        if (otro.id === b.id) throw noVale("Elige otro bote.");
        return { lineas: suyas.concat(mover(otro, saldo)), cerrar: b.id, texto: `Cerrado · ${b.nombre}. ${euros(saldo)} pasan a ${otro.nombre}` };
      }
      // Lo que se apartó vuelve como menos gasto de este mes; lo que ya se tenía al crearlo no se contó, así que tampoco ahora.
      const sinContar = lib.redondear(Math.max(0, Math.min(saldo, sinContarDe(estado, b.nombre))));
      const contado = lib.redondear(saldo - sinContar);
      return { lineas: suyas.concat([[INICIAL, sinContar], [APARTAR, contado]].filter(([, n]) => n).map(([que, n], i) => ({ id: `${id}-${i + 1}`, dia: hoy, bote: b.nombre, que, importe: -n, concepto: "Al cerrar el bote" }))), cerrar: b.id,
        texto: `Cerrado · ${b.nombre}${contado ? `. ${euros(Math.abs(contado))} ${contado > 0 ? "menos" : "más"} de gasto este mes` : ""}` };
    }
    throw noVale("No sé qué hay que hacer.");
  }

  // Cómo quedan los botes con un plan ya escrito, para enseñarlos sin esperar a leerlos.
  function aplicar({ botes, lineas }, plan) {
    const nuevas = (plan.lineas || []).filter((x) => !lineas.some((o) => o.id === x.id));
    const cambio = (id) => (plan.editar || []).find((c) => c.id === id);
    let suyos = botes.concat(plan.bote || []);
    let suyas = lineas.concat(nuevas).filter((x) => !(plan.quitar || []).includes(x.id)).map((x) => ({ ...x, ...cambio(x.id) }));
    if (plan.cambiar) {
      const { id, antes, ...como } = plan.cambiar;
      suyos = suyos.map((b) => (b.id === id ? { ...b, ...como } : b));
      suyas = suyas.map((x) => (inv.mismoNombre(x.bote, antes) ? { ...x, bote: como.nombre } : x));
    }
    return { botes: suyos.filter((b) => b.id !== plan.cerrar), lineas: suyas };
  }
  let quedan = null; // tras el último pedido; null si no se sabe
  const comoQuedan = () => quedan;

  // Un pedido de la cola (panel-cola): lo escribe y devuelve cómo se cuenta. Si el plan ya había llegado al Excel, se termina; y si después se cambió o
  // se descartó, se dice, para corregirlo como cualquier otro.
  const hacer = (x, anotarPlan, decir) => conCalma(() => hacerlo(x, anotarPlan), decir);
  async function hacerlo({ id, pedido, plan, distinto, descartado }, anotarPlan) {
    const ahora = new Date();
    quedan = null;
    if (pedido.que === "repasar") return descartado ? null : (await repasarEnlace(ahora, true), "Tu Excel ya está preparado");
    if (pedido.que === "fila") return descartado ? null : elegirFila(ahora, pedido.fila);
    let estado = null;
    if (pedido.que === "nuevo" && !descartado) {
      estado = await preparar(ahora, pedido.fila);
      paso = "";
    }
    if (!estado) estado = await leer().catch((e) => { throw e.codigo === "sinTabla" ? noVale("Tu Excel ya no tiene las pestañas de los botes.") : e; });
    if (plan && haLlegado(plan, estado)) {
      await ejecutar(plan, estado);
      return distinto ? `Esto ya había llegado a tu Excel: ${plan.texto}. Si no es lo que querías, cámbialo en Botes` : plan.texto;
    }
    if (descartado) return null;
    // Lo de este mes, si aún no estaba: puede ser justo lo que se corrige o se borra.
    const sinEscribir = pedido.apunte && !estado.lineas.some((x) => x.id === pedido.apunte) && estado.botes.find((b) => pendientes(b, lib.mesDe(ahora)).some((x) => x.id === pedido.apunte));
    if (pedido.apunte && (await apuntarMes(ahora, estado, sinEscribir ? sinEscribir.id : null))) estado = await leer();
    const nuevo = planear(estado, pedido, id, pedido.hoy || lib.fechaLocalIso(ahora).slice(0, 10)); // el día en que se pidió
    await cartera.ponerIds(APUNTES, "F", estado.lineas);
    await cartera.ponerIds(LISTA, "G", estado.botes);
    await anotarPlan(nuevo);
    await ejecutar(nuevo, estado);
    quedan = aplicar(estado, nuevo);
    return nuevo.texto;
  }

  // Si se cortó al preparar las hojas, o ha llegado un año cuya hoja aún no suma lo apartado, se prepara. Si no sale, no se insiste hasta el mes que viene.
  async function repasarEnlace(ahora, insistir = false, prisa = () => false) {
    const mes = lib.mesDe(ahora);
    const g = await guardado();
    if (g.fallo === mes && !insistir) return false;
    hayPrisa = prisa;
    try {
      return await (insistir ? enlazar(ahora, { deNuevo: true, insistir }) : conCalma(() => enlazar(ahora, { deNuevo: true })));
    } catch (e) {
      const definitivo = e.noVale || (!e.codigo && e.estado >= 400 && e.estado < 500 && ![401, 403, 408, 409, 423, 429].includes(e.estado));
      if (definitivo) guardar({ ...(g.fila ? { fila: g.fila } : {}), fallo: mes, porque: e.message });
      throw e;
    } finally {
      hayPrisa = () => false;
    }
  }

  // Escribe la línea de este mes (y las que falten) de los que apartan solos. Solo desde el iPhone de la primera persona, para que no salga dos veces.
  // deBote: solo los de ese, sea quien sea: va a corregir o a borrar una línea que ve pero que aún no está escrita.
  async function apuntarMes(ahora, leido = null, deBote = null) {
    if (perfilMod.config().soy === 2 && !deBote) return false;
    const mes = lib.mesDe(ahora);
    const estado = leido || (await leer());
    const tocan = estado.botes.filter((b) => pendientes(b, mes).length && (!deBote || b.id === deBote));
    if (!tocan.length) return false;
    await ejecutar({ lineas: tocan.flatMap((b) => pendientes(b, mes)) }, estado);
    // Después: si se corta antes, la próxima vez se ve que la línea ya está.
    await cartera.escribirSeguidas(LISTA, "F", "F", tocan.map((b) => ({ fila: b.fila, valores: [serialMes(mes)] })));
    return true;
  }

  const apuntarMesConCalma = (ahora) => conCalma(() => apuntarMes(ahora)); // cada escritura puede tardar un minuto

  return { hayMal, arreglarHay: () => conCalma(arreglarHay), apuntarMesConCalma, copiar, crearPestanas, LISTA, APUNTES, T, FILA, estan, leer, leerEstado, pendientes, paraPanel, libres, cabe, enlazada, planHoja, planear, leerTotal, preparar, hacer, apuntarMes, repasarEnlace, guardado, aplicar, comoQuedan, juntar, llevarJuntos, hayJuntos };
}

const [suyos, losDeLaOtra] = [crear("persona1"), crear("persona2")];
module.exports = { ...suyos, de: (quien) => (quien === "persona2" ? losDeLaOtra : suyos) };

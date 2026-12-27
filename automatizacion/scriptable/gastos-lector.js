// gastos-lector.js — lee del Excel pidiendo cada cosa una sola vez. Un lector dura una pasada: quien vuelve a pedir una hoja, la tabla, las pestañas
// o una casilla con nombre recibe lo mismo. Después de escribir hay que crear otro.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const perfilMod = importModule("gastos-perfil");

const FILAS_MES = 150;
const MAXIMO_CASILLAS = 3000; // más allá, las casillas con nombre están muy separadas: se leen una a una
const RECUERDO = "libro"; // las pestañas y dónde está cada nombre, de la última vez

// Una fila sin fórmulas no suma en ninguna pestaña. Pasa al aprovechar filas en blanco a las que Excel no se las puso.
// Devuelve si ha arreglado alguna.
async function repararFormulas(tabla) {
  const { origen, rotas } = lib.filasSinFormulas(tabla);
  if (origen === null || !rotas.length) return false;
  try {
    await graph.copiarFormulas(origen, rotas);
    return true;
  } catch (e) {
    return false; // se reintenta en la próxima actualización
  }
}

const nombreObjetivo = (modo) => `Objetivo${modo === "persona2" ? perfilMod.config().prefijoLimite2 : ""}Ahorro`;

// Los límites y objetivos que puede tener el Excel, los de las dos personas.
function nombresAjustes() {
  const { persona2, prefijoLimite2 } = perfilMod.config();
  return ["persona1", ...(persona2 ? ["persona2"] : [])]
    .flatMap((modo) => [...lib.BARRAS.map((b) => lib.nombreLimite(b.clave, modo === "persona2" ? prefijoLimite2 : "")), nombreObjetivo(modo)]);
}

const columna = (letras) => [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const partir = (celda) => { const [, l, f] = celda.match(/^([A-Z]+)(\d+)$/); return [columna(l), Number(f)]; };

// El trozo de cada hoja donde están esas casillas: [{ hoja, rango, casillas: { nombre: [fila, columna] } }], o null si ocupa demasiado.
function trozos(sitios) {
  const hojas = {};
  for (const [nombre, s] of Object.entries(sitios)) if (s) (hojas[s.hoja] = hojas[s.hoja] || []).push([nombre, ...partir(s.celda)]);
  const lista = Object.entries(hojas).map(([hoja, xs]) => {
    const [cs, fs] = [xs.map((x) => x[1]), xs.map((x) => x[2])];
    const [c0, c1, f0, f1] = [Math.min(...cs), Math.max(...cs), Math.min(...fs), Math.max(...fs)];
    return { hoja, rango: `${lib.letraColumna(c0)}${f0}:${lib.letraColumna(c1)}${f1}`, cuantas: (c1 - c0 + 1) * (f1 - f0 + 1), casillas: Object.fromEntries(xs.map(([n, c, f]) => [n, [f - f0, c - c0]])) };
  });
  return lista.some((t) => t.cuantas > MAXIMO_CASILLAS) ? null : lista;
}

// Lo que apuntar un gasto no cambia: las pestañas, los límites y los objetivos.
const DURA = /^(recuerdo$|hojas$|ajustes$|trozo:|nombre:)/;
const MS_DURA = 10 * 60000; // después puede haberse cambiado a mano
const losViajes = (filas) => JSON.stringify(filas.filter((f) => f.categoria === lib.categoriaDe("viajes")));

// anterior: { pedidas, buenas, desde, botes } del lector que se continúa.
function crear(anterior = null) {
  const sigue = (k) => anterior.buenas.has(k) && DURA.test(k) && (k !== "hojas" || anterior.botes); // al crear el primer bote hay pestañas nuevas
  const pedidas = new Map(anterior ? [...anterior.pedidas].filter(([k]) => sigue(k)) : []);
  const buenas = new Set(pedidas.keys());
  const desde = anterior ? anterior.desde : Date.now();
  // Lo que falla, falla para todos en esta pasada.
  function unaVez(clave, f) {
    if (!pedidas.has(clave)) {
      const p = Promise.resolve().then(f);
      p.then((v) => { if (v !== null) buenas.add(clave); }, () => {}); // puede haberse pedido antes de que nadie lo espere
      pedidas.set(clave, p);
    }
    return pedidas.get(clave);
  }

  // Lo recordado solo vale para pedir antes: siempre se comprueba a la vez.
  const recuerdo = () => unaVez("recuerdo", async () => {
    const direccion = graph.baseLibro();
    const r = await io.leerResumen(RECUERDO).catch(() => null);
    return r && r.direccion === direccion ? r : { version: 1, direccion };
  });
  async function recordar(que, valor) {
    const r = await recuerdo();
    if (JSON.stringify(r[que]) === JSON.stringify(valor)) return;
    r[que] = valor;
    io.guardarResumen(r, RECUERDO);
  }

  const nombresHojas = () => unaVez("hojas", async () => {
    const hojas = await graph.leerNombresHojas();
    await recordar("hojas", hojas);
    return hojas;
  });
  // Los nombres que cada uno pone en las preguntas del principio: si se cambian desde otro iPhone, este los toma de aquí. Solo en el Excel que se
  // da para empezar, y a la vez que lo demás. Si no se pueden leer, siguen los que había.
  const nombres = () => unaVez("nombres", async () => {
    const hojas = (await recuerdo()).hojas || [];
    if (!["Empezar", "Presupuesto"].every((h) => hojas.includes(h)) || !perfilMod.configurado() || perfilMod.config().ficha) return;
    const suyos = lib.leerNombresPuestos((await graph.leerHoja(lib.hojaMovimientos(), lib.CASILLA_NOMBRES))[0][0]);
    const config = perfilMod.config();
    if (Object.keys(suyos).length && JSON.stringify(suyos) !== JSON.stringify(config.nombres)) perfilMod.guardarConfig({ ...config, nombres: suyos });
  }).catch(() => {});
  const hojasRecordadas = async () => (await recuerdo().catch(() => ({}))).hojas || [];

  // Lo que este iPhone tenía enviado al pedir la tabla: lo que se envíe después puede no estar en lo que se lee.
  const ahoraEnviados = () => io.leerEnviados().catch(() => ({}));
  const enviados = () => unaVez("enviados", ahoraEnviados);
  const seHaEnviado = async () => JSON.stringify(await enviados()) !== JSON.stringify(await ahoraEnviados());

  // Movimientos, con las fórmulas repuestas donde faltaban. Al reponerlas cambian los totales: las hojas ya pedidas no valen.
  let repuestas = false;
  const tabla = () => unaVez("tabla", async () => {
    await enviados();
    const [leidas] = await Promise.all([graph.leerTabla(), nombres()]);
    const filas = leidas.map(lib.conCategoriaActual);
    repuestas = await repararFormulas(filas);
    if (repuestas) for (const k of [...pedidas.keys()]) if (k.startsWith("hoja:")) pedidas.delete(k);
    return filas;
  });
  async function hoja(nombre, filas = FILAS_MES) {
    const pedir = () => unaVez(`hoja:${nombre}:${filas}`, () => graph.leerHoja(nombre, `A1:N${filas}`));
    const [valores] = await Promise.all([pedir(), nombres()]);
    if (!pedidas.has("tabla")) return valores;
    await tabla().catch(() => {});
    return repuestas ? pedir() : valores;
  }
  // Solo las usan los botes, y de apuntar gastos solo les afectan los de «Viajes».
  const formulas = (nombre, rango) => {
    const clave = `formulas:${nombre}:${rango}`;
    return unaVez(clave, async () => {
      if (anterior && anterior.botes && anterior.buenas.has(clave) && anterior.buenas.has("tabla")) {
        const [antes, ahora] = await Promise.all([anterior.pedidas.get("tabla"), tabla()]);
        if (losViajes(antes) === losViajes(ahora)) return anterior.pedidas.get(clave);
      }
      return graph.leerFormulas(nombre, rango);
    });
  };

  async function leerTrozos(sitios) {
    const lista = trozos(sitios);
    if (!lista) return null;
    const leidos = await Promise.all(lista.map((t) => unaVez(`trozo:${t.hoja}:${t.rango}`, () => graph.leerHoja(t.hoja, t.rango))));
    return Object.fromEntries(lista.flatMap((t, i) => Object.entries(t.casillas).map(([n, [f, c]]) => [n, leidos[i][f][c]])));
  }
  // { sitios, valores } de los límites y objetivos; null si hay que leerlos uno a uno.
  const ajustes = () => unaVez("ajustes", async () => {
    const antes = (await recuerdo()).sitios;
    const previstos = antes ? leerTrozos(antes).catch(() => null) : null;
    let sitios;
    try {
      const todos = await graph.leerSitios();
      const suyos = new Map(Object.entries(todos).map(([n, s]) => [n.toUpperCase(), s]));
      sitios = Object.fromEntries(nombresAjustes().filter((n) => suyos.has(n.toUpperCase())).map((n) => [n, suyos.get(n.toUpperCase())]));
    } catch (e) {
      const valores = await previstos;
      return valores && { sitios: antes, valores };
    }
    await recordar("sitios", sitios);
    const valores = await leerTrozos(sitios).catch(() => null);
    return valores && { sitios, valores };
  });
  // El valor de una casilla con nombre; undefined si el Excel no la tiene o no se ha podido leer.
  async function valor(nombre) {
    const a = await ajustes().catch(() => null);
    if (a && nombre in a.valores) return a.valores[nombre];
    if (a && !(nombre in a.sitios) && nombresAjustes().includes(nombre)) return undefined;
    return unaVez(`nombre:${nombre}`, () => graph.leerNombre(nombre)).catch(() => undefined);
  }

  // Otro lector, para después de apuntar: vuelve a pedir la tabla y las hojas, y aprovecha lo demás. botes: también han cambiado.
  const siguiente = ({ botes = false } = {}) => (Date.now() - desde < MS_DURA ? crear({ pedidas, buenas, desde, botes: !botes }) : crear());

  return { siguiente, unaVez, nombresHojas, hojasRecordadas, enviados, seHaEnviado, tabla, hoja, formulas, valor };
}

module.exports = { crear: () => crear(), repararFormulas, nombreObjetivo };

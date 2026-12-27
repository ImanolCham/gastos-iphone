// gastos-arreglos.js — corrige en el Excel de cada uno un fallo de la plantilla vacía de antes de la versión 15: «GASTO REAL %» descontaba la
// luz en vez del móvil. Una vez por Excel, desde el iPhone de su dueño y con una copia antes. La plantilla nueva ya sale bien (plantilla/arreglar.py).
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const graph = importModule("gastos-graph");
const envio = importModule("gastos-envio");
const perfilMod = importModule("gastos-perfil");

const APUNTE = "arreglo-real"; // { libro, pedida: cuándo se pidió la copia, hecho, antes: fórmulas que había }
const ENTRE_INTENTOS = 24 * 3600 * 1000;
const FILAS = [34, 35]; // la de «GASTO REAL %»; una más abajo si ya se ha añadido la fila de los botes
const ROTULOS = { 17: "luz", 19: "viajes", 20: "movil" };

// La fila corregida, o null si esa hoja no es de la plantilla o ya está bien. Lo que cada uno haya cambiado a mano se queda como está.
function planReal(formulas) {
  const n = FILAS.find((f) => lib.normalizarEtiqueta((formulas[f - 1] || [])[0]) === "GASTO REAL %");
  if (!n || Object.entries(ROTULOS).some(([f, r]) => ![lib.CAMPOS[r].rotulo, lib.rotuloDe(r)].some((x) => lib.normalizarEtiqueta((formulas[f - 1] || [])[0]) === lib.normalizarEtiqueta(x)))) return null;
  const antes = formulas[n - 1].slice(1, 14);
  const despues = antes.map((x, i) => {
    const L = lib.letraColumna(i + 2);
    // «+L13»: la fila de los botes, si ya se han creado.
    const m = String(x).match(new RegExp(`^=IFERROR\\(${L}${n - 7}-\\(${L}17\\+${L}19(\\+${L}\\d+)?\\)\\*100/${L}2,0\\)$`));
    return m ? `=IFERROR(${L}${n - 7}-(${L}19+${L}20${m[1] || ""})*100/${L}2,0)` : null;
  });
  return despues.some((x) => x !== null) ? { rango: `B${n}:N${n}`, antes: antes.map((x, i) => (despues[i] === null ? null : x)), despues } : null;
}

async function cambiar(hoja, plan) {
  await graph.escribirRango(hoja, plan.rango, { formulas: [plan.despues] });
  const { valores } = await graph.leerFormulas(hoja, plan.rango);
  if (plan.despues.every((x, i) => x === null || typeof valores[0][i] === "number")) return true;
  await graph.escribirRango(hoja, plan.rango, { formulas: [plan.antes] });
  return false;
}

// Devuelve las hojas corregidas. Si no se puede, da un error y se intenta otra vez al día siguiente.
async function alDia(ahora) {
  const config = perfilMod.config();
  if (config.soy === 2 || graph.pausa()) return [];
  const libro = graph.baseLibro();
  let apunte = (await io.leerResumen(APUNTE).catch(() => null)) || {};
  if (apunte.libro !== libro) apunte = { version: 1, libro };
  if (apunte.hecho || (apunte.intento && ahora - new Date(apunte.intento) < ENTRE_INTENTOS)) return [];
  const guardar = (x) => io.guardarResumen(Object.assign(apunte, x), APUNTE);
  const suyas = (await graph.leerNombresHojas()).concat(graph.hojasOcultas())
    .filter((n) => { const a = n.match(/\b20\d\d\b/); return a && lib.hojaDe(config, "persona1", a[0]) === n; });
  const planes = [];
  const mirar = async (hoja) => {
    const plan = planReal((await graph.leerFormulas(hoja, `A1:N${FILAS[1]}`)).formulas);
    if (plan) planes.push([hoja, plan]);
  };
  // La de este año dice si es la plantilla con el fallo: en los demás Excel no se lee nada más.
  const esta = lib.hojaDe(config, "persona1", ahora.getFullYear());
  if (!suyas.includes(esta)) return [];
  await mirar(esta);
  if (planes.length || apunte.antes) for (const hoja of suyas) if (hoja !== esta) await mirar(hoja);
  if (planes.length) {
    guardar({ intento: ahora.toISOString() });
    // Si la que se pidió el otro día acabó más tarde, vale.
    const copia = apunte.pedida ? await envio.copiaSemanal(ahora) : {};
    if (!(copia.hecha && copia.hecha >= apunte.pedida)) {
      guardar({ pedida: new Date().toISOString() });
      if (!(await envio.copiaAhora())) throw new Error("OneDrive aún está haciendo la copia.");
    }
    guardar({ antes: Object.assign(apunte.antes || {}, Object.fromEntries(planes.map(([hoja, plan]) => [hoja, plan.antes]))) });
  }
  const hechas = [];
  for (const [hoja, plan] of planes) if (await cambiar(hoja, plan)) hechas.push(hoja);
  guardar({ hecho: ahora.toISOString() });
  return hechas;
}

module.exports = { planReal, alDia };

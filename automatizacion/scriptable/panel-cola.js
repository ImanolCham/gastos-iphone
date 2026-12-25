// panel-cola.js — lo que se pide desde el panel y hay que escribir en el Excel (inversiones, botes y ajustes). Se anota antes en el iPhone: si se
// corta a medias o no hay conexión, se termina la próxima vez sin hacerlo dos veces.
const lib = importModule("gastos-lib");
const io = importModule("gastos-io");
const invertir = importModule("panel-invertir");
const botes = importModule("panel-botes");

// Quién hace cada cosa: pedido.de. hacer(x, anotarPlan) devuelve cómo se cuenta; un error con noVale es algo que hay que arreglar.
const QUIEN = { bote: botes, inversion: invertir };

// [{ clave, id, pedido, plan, fallo, espera }], por orden.
// plan: lo último que se decidió escribir. distinto: el pedido ha cambiado después. descartado: ya no se quiere, pero puede que haya llegado al
// Excel: queda mirarlo y decirlo.
// fallo: por qué no vale, hasta que se corrija o se descarte. espera: por qué no se ha podido enviar todavía.
const COLA = "panel-cola";
const cola = async () => ((await io.leerResumen(COLA)) || {}).cola || [];
const guardar = (lista) => io.guardarResumen({ version: 1, cola: lista }, COLA);
const cambiar = async (clave, cambios) => guardar((await cola()).map((x) => (x.clave === clave ? Object.assign(x, cambios) : x)));
const quitar = async (clave) => guardar((await cola()).filter((x) => x.clave !== clave));
async function descartar(clave) {
  const x = (await cola()).find((o) => o.clave === clave);
  return x && x.plan ? cambiar(clave, { descartado: true, distinto: true, fallo: null, espera: null }) : quitar(clave);
}

const SIN_MIRAR = ["texto", "sinTocar"]; // no son lo que se pide
const igual = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => SIN_MIRAR.includes(k) || JSON.stringify(a[k]) === JSON.stringify(b[k]));

// El id del apunte se decide aquí: así se reconoce si el Excel ya lo tiene. Al corregir uno que no valía, es el mismo.
async function encolar(pedido) {
  const lista = await cola();
  const antes = lista.find((x) => x.clave === pedido.clave);
  const nuevo = { clave: pedido.clave, id: antes ? antes.id : lib.generarId(new Date(), Math.random()), pedido, plan: antes ? antes.plan : null, distinto: !!antes && !!antes.plan && (!!antes.distinto || !igual(antes.pedido, pedido)), fallo: null, espera: null };
  guardar(antes ? lista.map((x) => (x === antes ? nuevo : x)) : lista.concat([nuevo]));
}

// Lo que se arregla solo o conectando otra vez, no cambiando lo escrito.
const esPasajero = (e) => (!!e.codigo && e.codigo !== "sinTabla") || (!!e.estado && e.estado !== 400);

// Hace lo que haya. Devuelve lo hecho, contado (con duda si algo no se ha podido comprobar). Sin conexión se queda para la próxima.
async function procesar() {
  const hechos = [];
  for (const x of await cola()) {
    if (x.fallo) continue;
    try {
      const texto = await QUIEN[x.pedido.de || "inversion"].hacer(x, (plan, distinto = false) => cambiar(x.clave, { plan, distinto }));
      await quitar(x.clave);
      if (texto) hechos.push(texto);
    } catch (e) {
      if (!e.noVale && esPasajero(e)) {
        await cambiar(x.clave, { espera: lib.motivoParada(e).texto });
        if (x.descartado) continue; // no se ve: que no deje a los demás esperando
        break;
      }
      if (x.descartado) {
        await quitar(x.clave);
        hechos.duda = true;
        hechos.push(`No he podido comprobar si esto llegó a tu Excel: ${x.pedido.texto}`);
      } else await cambiar(x.clave, { fallo: e.message });
    }
  }
  return hechos;
}

module.exports = { cola, encolar, descartar, procesar };

// gastos-indexa-api.js — la clave de Indexa, guardada solo en este iPhone, y lo que se le pregunta a su API. Solo lee: no hay nada que escriba.
const K_CLAVE = "gastos_indexa_clave";
const API = "https://api.indexacapital.com";

const hayClave = () => Keychain.contains(K_CLAVE);

function guardarClave(texto) {
  const t = String(texto === null || texto === undefined ? "" : texto).trim();
  if (!/^[\w.-]{20,}$/.test(t)) throw new Error("Eso no parece una clave de Indexa. Cópiala entera, sin espacios.");
  Keychain.set(K_CLAVE, t);
}

function quitarClave() {
  if (hayClave()) Keychain.remove(K_CLAVE);
}

// codigo: "clave" (Indexa no la acepta), "red" (sin conexión) o "indexa" (otra cosa).
const fallo = (mensaje, codigo, estado) => Object.assign(new Error(mensaje), { codigo, estado });

async function leer(ruta) {
  if (!hayClave()) throw fallo("Aún no has puesto la clave de Indexa.", "clave");
  const r = new Request(`${API}${ruta}`);
  r.method = "GET";
  r.timeoutInterval = 20;
  r.headers = { "X-AUTH-TOKEN": Keychain.get(K_CLAVE), Accept: "application/json" };
  let texto;
  try {
    texto = (await r.load()).toRawString();
  } catch (e) {
    throw fallo("No hay conexión con Indexa. Comprueba internet y vuelve a probar.", "red");
  }
  const estado = r.response ? r.response.statusCode : 0;
  if (estado === 401 || estado === 403) throw fallo("Indexa no acepta la clave. Puede estar mal copiada o haber caducado.", "clave", estado);
  if (estado >= 400 || !estado) throw fallo(`Indexa ha contestado con un error (${estado || "sin respuesta"}).`, "indexa", estado);
  try {
    return JSON.parse(texto);
  } catch (e) {
    throw fallo("Indexa ha contestado algo que no entiendo.", "indexa", estado);
  }
}

// Cómo es una respuesta, sin lo que dice: los nombres de los campos y de qué tipo son. Para poder mirar qué da Indexa sin enseñar cifras,
// nombres ni cuentas.
function forma(valor, hondo = 0) {
  if (valor === null || valor === undefined) return "nada";
  if (Array.isArray(valor)) return valor.length ? [forma(valor[0], hondo + 1), `(${valor.length} en total)`] : [];
  if (typeof valor === "object") return hondo > 6 ? "…" : Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, forma(v, hondo + 1)]));
  return { number: "número", boolean: "sí/no", string: "texto" }[typeof valor] || "otro";
}

// Lo mínimo para ver que la clave vale: las cuentas del usuario.
async function comprobar() {
  const yo = await leer("/users/me");
  if (!yo || typeof yo !== "object" || Array.isArray(yo)) throw fallo("Indexa ha contestado algo que no entiendo.", "indexa");
  return { yo, cuentas: Array.isArray(yo.accounts) ? yo.accounts : [] };
}

// Lo que da Indexa, sin cifras, para pegárselo a quien lo mira: tu usuario y, de la primera cuenta, su cartera y su rentabilidad.
async function retrato() {
  const { yo, cuentas } = await comprobar();
  const numero = (cuentas[0] || {}).account_number;
  const hoja = { "/users/me": forma(yo) };
  if (numero) {
    for (const ruta of ["portfolio", "performance"]) {
      try {
        hoja[`/accounts/{cuenta}/${ruta}`] = forma(await leer(`/accounts/${encodeURIComponent(numero)}/${ruta}`));
      } catch (e) {
        hoja[`/accounts/{cuenta}/${ruta}`] = `no se ha podido leer: ${e.message}`;
      }
    }
  }
  return JSON.stringify(hoja, null, 1);
}

module.exports = { hayClave, guardarClave, quitarClave, leer, comprobar, retrato, forma };

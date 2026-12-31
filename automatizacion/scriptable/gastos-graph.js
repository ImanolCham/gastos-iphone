// gastos-graph.js — sesión con Microsoft (device code) y llamadas a Microsoft Graph sobre el Excel de OneDrive.
// El refresh token solo se guarda en el Keychain de Scriptable.
const { categoriaActual } = importModule("gastos-lib");
const CLIENT_ID = "fa3fcea5-7eb7-45f4-9ef5-cc710aad0ac3";
const AUTH = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
const GRAPH = "https://graph.microsoft.com/v1.0";
// Con el Excel propio basta el permiso sobre tus archivos; «.All» solo hace falta para uno que te han compartido.
const ALCANCE = { propio: "Files.ReadWrite offline_access User.Read", compartido: "Files.ReadWrite.All offline_access User.Read" };
const K_REFRESH = "gastos_refresh";
const K_ACCESO = "gastos_acceso";
const K_LIBRO = "gastos_libro_base";
const K_ALCANCE = "gastos_alcance";
const K_CERROJO = "gastos_renovando"; // hora en que un script empezó a renovar la sesión; los demás esperan
const K_FALLO = "gastos_sesion_fallo"; // por qué se perdió la última vez (ultimoFallo)
const K_PAUSA = "gastos_pausa"; // desde cuándo no se toca el Excel (Gastos-Pausa)

// codigo: por qué se ha parado, para el aviso del widget (lib.motivoParada).
class SinSesion extends Error {
  constructor(mensaje, codigo = "sesion") {
    super(mensaje);
    this.codigo = codigo;
  }
}

// Respuesta en texto; UTF-8 explícito, porque loadString decodifica mal.
async function cargar(r) {
  try {
    return (await r.load()).toRawString();
  } catch (e) {
    const err = new Error(e.message);
    err.codigo = "red";
    throw err;
  }
}

function formulario(datos) {
  return Object.entries(datos).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
}

async function postForm(url, datos) {
  const r = new Request(url);
  r.method = "POST";
  r.timeoutInterval = 20;
  r.headers = { "Content-Type": "application/x-www-form-urlencoded" };
  r.body = formulario(datos);
  const texto = await cargar(r);
  try {
    return JSON.parse(texto);
  } catch (e) {
    return { error: "respuesta_no_json", error_description: texto.slice(0, 200) };
  }
}

function guardarTokens(t) {
  if (t.refresh_token) Keychain.set(K_REFRESH, t.refresh_token);
  Keychain.set(K_ACCESO, JSON.stringify({ token: t.access_token, caduca: Date.now() + (t.expires_in - 120) * 1000 }));
}

function haySesion() {
  return Keychain.contains(K_REFRESH);
}

// Todo lo que va al Excel pide antes la sesión, así que basta con pararlo ahí (tokenAcceso).
let saltandoPausa = false;

function pausa() {
  return Keychain.contains(K_PAUSA) ? new Date(Keychain.get(K_PAUSA)) : null;
}

function ponerPausa(desde) {
  if (desde) Keychain.set(K_PAUSA, desde.toISOString());
  else if (Keychain.contains(K_PAUSA)) Keychain.remove(K_PAUSA);
}

// Solo para este script, mientras compara los dos Excel.
function saltarPausa(si) {
  saltandoPausa = si;
}

let libroDePaso = null; // otro Excel que se está mirando, sin cambiar el elegido

function mirarLibro(direccion) {
  libroDePaso = direccion;
}

function baseLibro() {
  if (libroDePaso) return libroDePaso;
  if (Keychain.contains(K_LIBRO)) return Keychain.get(K_LIBRO);
  // El móvil que ya funcionaba antes de que el alta guardara la dirección va por la ruta del archivo.
  const perfilMod = importModule("gastos-perfil");
  const original = perfilMod.esAntiguo() && perfilMod.original();
  if (original) return `${GRAPH}/me/drive/root:/${original.libro.split("/").map(encodeURIComponent).join("/")}:/workbook`;
  throw new SinSesion("Falta elegir el Excel: ejecuta Gastos-Alta", "libro");
}

function alcance() {
  return ALCANCE[Keychain.contains(K_ALCANCE) ? Keychain.get(K_ALCANCE) : "compartido"];
}

// Pide la sesión unas pocas veces, con la pausa que exige Microsoft: puede tardar unos segundos en dar el código por hecho.
async function canjearCodigo(dc, intentos = 3) {
  let t = null;
  for (let n = 0; n < intentos; n++) {
    if (n) await new Promise((resolve) => Timer.schedule((dc.interval || 5) * 1000, false, resolve));
    try {
      t = await postForm(`${AUTH}/token`, {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code", client_id: CLIENT_ID, device_code: dc.device_code,
      });
    } catch (e) {
      if (e.codigo !== "red") throw e;
      t = { error: "red" };
    }
    if (!["red", "authorization_pending", "slow_down"].includes(t.error)) break;
  }
  return t;
}

// tipo: "propio" o "compartido"; sin él se repite el permiso de la última vez.
async function iniciarSesion(tipo) {
  const permiso = tipo ? ALCANCE[tipo] : alcance();
  const dc = await postForm(`${AUTH}/devicecode`, { client_id: CLIENT_ID, scope: permiso });
  if (!dc.user_code) throw new Error(`No se pudo pedir el código: ${dc.error_description || dc.error}`);
  Pasteboard.copy(dc.user_code);
  const a = new Alert();
  a.title = "Conectar con tu Excel";
  a.message = `Código: ${dc.user_code} (ya está copiado). Pulsa «Abrir», pégalo, entra con tu cuenta de Microsoft ` +
    "y acepta hasta que diga que ya puedes cerrar la página. Después vuelve a Scriptable.";
  a.addAction("Abrir");
  a.addCancelAction("Cancelar");
  if ((await a.presentAlert()) === -1) throw new SinSesion("Cancelado");
  Safari.open(dc.verification_uri);
  const fin = Date.now() + dc.expires_in * 1000;
  let falta = "";
  while (Date.now() < fin) {
    const hecho = new Alert();
    hecho.title = falta ? "Aún no está conectado" : "¿Has terminado de iniciar sesión?";
    hecho.message = falta;
    hecho.addAction(falta ? "Comprobar otra vez" : "Sí, ya está");
    hecho.addAction("Abrir la página otra vez");
    hecho.addCancelAction("Cancelar");
    const i = await hecho.presentAlert();
    if (i === -1) throw new SinSesion("Cancelado");
    if (i === 1) {
      Pasteboard.copy(dc.user_code);
      Safari.open(dc.verification_uri);
      continue;
    }
    const t = await canjearCodigo(dc);
    if (t.access_token) {
      guardarTokens(t);
      if (tipo) Keychain.set(K_ALCANCE, tipo);
      return true;
    }
    if (t.error === "red") {
      falta = "No hay conexión a internet. Compruébala y vuelve a intentarlo.";
    } else if (t.error === "authorization_pending" || t.error === "slow_down") {
      falta = `Microsoft dice que el código ${dc.user_code} está sin terminar. Entrar en tu cuenta no basta: hay que ` +
        "escribir ese código en la página y aceptar. Si usaste uno anterior, ya no vale.";
    } else {
      throw new Error(`Inicio de sesión fallido: ${t.error_description || t.error}`);
    }
  }
  throw new SinSesion("El código ha caducado");
}

async function tokenAcceso() {
  if (pausa() && !saltandoPausa) throw new SinSesion("El Excel está en pausa. Para reanudarlo, ejecuta Gastos-Pausa.", "pausa");
  if (Keychain.contains(K_ACCESO)) {
    try {
      const a = JSON.parse(Keychain.get(K_ACCESO));
      if (a.caduca > Date.now()) return a.token;
    } catch (e) {
      // se renueva abajo
    }
  }
  if (!haySesion()) throw new SinSesion("Sin sesión");
  renovando = renovando || renovarSolo().finally(() => { renovando = null; });
  return renovando;
}

// Una sola renovación aunque la pidan varias lecturas a la vez: cada una gasta el permiso de la anterior.
let renovando = null;

const esperar = (ms) => new Promise((resolve) => Timer.schedule(ms, false, resolve));

function accesoValido() {
  try {
    const a = Keychain.contains(K_ACCESO) && JSON.parse(Keychain.get(K_ACCESO));
    return a && a.caduca > Date.now() ? a.token : null;
  } catch (e) {
    return null;
  }
}

// El widget, el atajo y el panel son scripts distintos y pueden renovar a la vez. Si otro ya lo está haciendo (el cerrojo es
// reciente), se espera a que acabe y se usa lo que haya dejado; el cerrojo caduca a los 30 s por si se quedó a medias.
async function renovarSolo() {
  for (let n = 0; n < 15; n++) {
    const desde = Keychain.contains(K_CERROJO) ? Number(Keychain.get(K_CERROJO)) : 0;
    if (!(Date.now() - desde < 30000)) break;
    await esperar(1000);
    const token = accesoValido();
    if (token) return token;
    if (!haySesion()) throw new SinSesion("La sesión ha caducado");
  }
  Keychain.set(K_CERROJO, String(Date.now()));
  try {
    return await renovar();
  } finally {
    if (Keychain.contains(K_CERROJO)) Keychain.remove(K_CERROJO);
  }
}

function anotarFallo(t) {
  Keychain.set(K_FALLO, JSON.stringify({ cuando: new Date().toISOString(), error: t.error || "", detalle: String(t.error_description || "").slice(0, 120) }));
}

// Lo último que dijo Microsoft al perder la sesión, para saber qué pasó si vuelve a pedirla: «invalid_grant · 28/12 09:12», o null.
function ultimoFallo() {
  try {
    const f = Keychain.contains(K_FALLO) && JSON.parse(Keychain.get(K_FALLO));
    if (!f) return null;
    const d = new Date(f.cuando);
    return `${f.error} · ${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch (e) {
    return null;
  }
}

async function renovar(reintento = false) {
  const usado = Keychain.get(K_REFRESH);
  const t = await postForm(`${AUTH}/token`, {
    grant_type: "refresh_token", client_id: CLIENT_ID, scope: alcance(), refresh_token: usado,
  });
  if (!t.access_token) {
    if (t.error === "invalid_grant") {
      // Si mientras tanto otro script ha guardado un pase nuevo, ese es el bueno: no se borra, se usa.
      const ahora = Keychain.contains(K_REFRESH) ? Keychain.get(K_REFRESH) : null;
      if (ahora && ahora !== usado) {
        const token = accesoValido();
        if (token) return token;
        if (!reintento) return renovar(true);
      }
      anotarFallo(t);
      Keychain.remove(K_REFRESH);
      throw new SinSesion("La sesión ha caducado");
    }
    const err = new Error(t.error_description || t.error || "Error al renovar la sesión");
    err.codigo = "acceso";
    throw err;
  }
  guardarTokens(t);
  return t.access_token;
}

async function llamar(...peticion) {
  return (await pedir(...peticion)).json;
}

// Momento a partir del cual no se escribe nada más en el Excel. Lo pone gastos-envio en cada envío.
let limite = Infinity;

function escribirHasta(momento) {
  limite = momento;
}

// Segundos que se espera cada respuesta. Cambiar la forma de una hoja puede tardar bastante más que leerla.
let plazo = 25;
async function conPlazo(segundos, hacer) {
  const antes = plazo;
  plazo = segundos;
  try {
    return await hacer();
  } finally {
    plazo = antes;
  }
}

// Si Microsoft dice que no puede leer el pase guardado (401), ese pase está estropeado: se tira y se pide uno nuevo, una vez. Un 401 no
// ha tocado nada en el Excel, así que repetir también es seguro al escribir.
function pase401(estado, mensaje, reintento) {
  if (estado !== 401 || reintento) return false;
  anotarFallo({ error: "pase_rechazado", error_description: mensaje });
  if (Keychain.contains(K_ACCESO)) Keychain.remove(K_ACCESO);
  return true;
}

async function pedir(metodo, ruta, cuerpo, base = baseLibro(), reintento = false) {
  const r = new Request(base + ruta);
  r.method = metodo;
  // Con un envío de gastos en marcha, nada puede acabar después de que otro script tome su cerrojo: 25 s desde el límite, como mucho.
  r.timeoutInterval = metodo === "GET" ? plazo : Math.max(1, Math.min(plazo, Math.ceil((limite - Date.now()) / 1000) + 25));
  r.headers = { Authorization: `Bearer ${await tokenAcceso()}`, "Content-Type": "application/json" };
  if (cuerpo !== undefined) r.body = JSON.stringify(cuerpo);
  if (metodo !== "GET" && Date.now() > limite) throw Object.assign(new Error("El envío se ha quedado a medias"), { codigo: "tiempo" });
  const texto = await cargar(r);
  const estado = r.response ? r.response.statusCode : 0;
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch (e) {
    json = null;
  }
  if (estado >= 400) {
    const mensaje = (json && json.error && json.error.message) || String(texto).slice(0, 200);
    if (pase401(estado, mensaje, reintento)) return pedir(metodo, ruta, cuerpo, base, true);
    const err = new Error(`Excel (${estado}): ${mensaje}`);
    err.estado = estado;
    throw err;
  }
  return { json, cabeceras: (r.response && r.response.headers) || {} };
}

async function pedirGraph(ruta, cabeceras = {}, mas = {}, reintento = false) {
  const r = new Request(`${GRAPH}${ruta}`);
  r.timeoutInterval = 25;
  Object.assign(r, mas);
  r.headers = Object.assign({ Authorization: `Bearer ${await tokenAcceso()}` }, cabeceras);
  const texto = await cargar(r);
  const estado = r.response ? r.response.statusCode : 0;
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch (e) {
    json = null;
  }
  if (estado >= 400 || !json) {
    const detalle = (json && json.error && json.error.message) || String(texto).slice(0, 200);
    if (pase401(estado, detalle, reintento)) return pedirGraph(ruta, cabeceras, mas, true);
    throw Object.assign(new Error(`OneDrive (${estado}): ${detalle}`), { estado });
  }
  return json;
}

function direccionLibro(item) {
  const driveId = item.parentReference && item.parentReference.driveId;
  if (!item.id || !driveId) throw new Error("OneDrive no ha devuelto la dirección del Excel");
  return `${GRAPH}/drives/${driveId}/items/${item.id}/workbook`;
}

// ---- Un Excel nuevo en la carpeta principal del OneDrive, para quien empieza de cero.
const enRaiz = (nombre) => `/me/drive/root:/${encodeURIComponent(nombre)}:`;
// Su dirección si ya hay uno con ese nombre; si no, null.
async function hayLibro(nombre) {
  try {
    return direccionLibro(await pedirGraph(`${enRaiz(nombre)}?$select=id,name,parentReference`));
  } catch (e) {
    if (e.estado === 404) return null;
    throw e;
  }
}
// datos: el archivo entero (Data). Si ya hay uno con ese nombre falla con estado 409: sin decirlo, OneDrive lo sustituiría. Devuelve su dirección.
async function crearLibro(nombre, datos) {
  return direccionLibro(await pedirGraph(`${enRaiz(nombre)}/content?@microsoft.graph.conflictBehavior=fail`,
    { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }, { method: "PUT", body: datos, timeoutInterval: 90 }));
}
// Recién subido, Excel puede tardar un poco en abrirlo.
async function esperarLibro() {
  for (let i = 0; ; i++) {
    try {
      return await leerNombresHojas();
    } catch (e) {
      if (i >= 11 || e.codigo === "sesion") throw new Error("Tu Excel ya está en tu OneDrive, pero Excel aún no lo abre. Espera un minuto, repite Gastos-Alta y elige «En mi OneDrive».");
      await new Promise((seguir) => Timer.schedule(5000, false, seguir));
    }
  }
}

// Libro de otra persona, por su enlace de compartir. «redeemSharingLink» deja el acceso para siempre, como al abrir el
// enlace en el navegador; sin él solo valdría a través del enlace.
async function libroDeEnlace(enlace) {
  const lib = importModule("gastos-lib");
  return direccionLibro(await pedirGraph(`/shares/${lib.codificarEnlace(enlace)}/driveItem?$select=id,name,parentReference`,
    { Prefer: "redeemSharingLink" }));
}

// Enlace para que otra persona edite este Excel. En un OneDrive personal no se puede limitar a una cuenta: vale para
// cualquiera que lo tenga. Si ya había uno, OneDrive devuelve el mismo.
async function crearEnlace() {
  const r = await llamar("POST", "/createLink", { type: "edit", scope: "anonymous" }, baseLibro().replace(/\/workbook$/, ""));
  if (!r || !r.link || !r.link.webUrl) throw new Error("OneDrive no ha devuelto el enlace.");
  return r.link.webUrl;
}

const CAMPOS_ARCHIVO = "$select=id,name,folder,parentReference,lastModifiedDateTime";
const MAX_CARPETAS = 40;

// Archivos de la raíz del OneDrive y de sus carpetas (un nivel).
async function archivosCercanos() {
  const raiz = (await pedirGraph(`/me/drive/root/children?${CAMPOS_ARCHIVO}&$top=200`)).value || [];
  const dentro = await Promise.all(raiz.filter((x) => x.folder).slice(0, MAX_CARPETAS).map(async (c) => {
    try {
      return (await pedirGraph(`/me/drive/items/${c.id}/children?${CAMPOS_ARCHIVO}&$top=200`)).value || [];
    } catch (e) {
      return []; // una carpeta que falla no impide ver las demás
    }
  }));
  return raiz.concat(...dentro);
}

// Libros de Excel del OneDrive propio cuyo nombre contiene el texto (vacío: todos los cercanos): [{ nombre, carpeta, direccion, modificado }].
// El buscador de OneDrive llega a más carpetas pero se deja archivos, así que se mira también a mano.
async function buscarLibros(nombre) {
  const q = encodeURIComponent(String(nombre).replace(/'/g, "''"));
  const buscador = !nombre ? [] : pedirGraph(`/me/drive/root/search(q='${q}')?${CAMPOS_ARCHIVO}&$top=50`).then((r) => r.value || []);
  const partes = await Promise.allSettled([archivosCercanos(), buscador]);
  if (partes.every((p) => p.status === "rejected")) throw partes[0].reason;
  const vistos = new Map();
  const texto = String(nombre).toLowerCase();
  partes[0].value = (partes[0].value || []).filter((x) => x.name.toLowerCase().includes(texto));
  for (const x of partes.flatMap((p) => p.value || [])) {
    if (/\.xlsx$/i.test(x.name) && !importModule("gastos-lib").esCopia(x.name) && x.parentReference && x.parentReference.driveId && !vistos.has(x.id)) vistos.set(x.id, x);
  }
  return [...vistos.values()].map((x) => ({ nombre: x.name, direccion: direccionLibro(x), modificado: x.lastModifiedDateTime || "",
    carpeta: decodeURIComponent(String(x.parentReference.path || "").split("root:")[1] || "") }));
}

// Cuándo se cambió por última vez el Excel elegido, o null si no se sabe. OneDrive puede tardar un poco en enterarse.
async function modificado() {
  const { lastModifiedDateTime } = await llamar("GET", "?$select=lastModifiedDateTime", undefined, baseLibro().replace(/:?\/workbook$/, ""));
  return lastModifiedDateTime ? new Date(lastModifiedDateTime) : null;
}

// Correo de la cuenta con la que se ha entrado, para enseñarlo cuando no aparece el Excel; null si no se sabe.
async function cuenta() {
  try {
    const u = await pedirGraph("/me?$select=mail,userPrincipalName");
    return u.mail || u.userPrincipalName || null;
  } catch (e) {
    return null;
  }
}

// OneDrive no siempre escribe igual la dirección de un archivo: según por dónde se pida, cambian las mayúsculas.
const esElMismo = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

// Si es el que ya estaba, se queda como estaba escrito: lo que guarda el iPhone de cada Excel se busca por su dirección.
function fijarLibro(direccion) {
  if (!Keychain.contains(K_LIBRO) || !esElMismo(Keychain.get(K_LIBRO), direccion)) Keychain.set(K_LIBRO, direccion);
}

// Sesión, permiso y libro de ahora, para volver a ellos si el alta no se termina.
function copiarConexion() {
  return [K_REFRESH, K_ACCESO, K_ALCANCE, K_LIBRO].map((k) => [k, Keychain.contains(k) ? Keychain.get(k) : null]);
}

function restaurarConexion(copia) {
  for (const [k, v] of copia) {
    if (v !== null) Keychain.set(k, v);
    else if (Keychain.contains(k)) Keychain.remove(k);
  }
}

// Las celdas con nombre que dicen de quién es el libro; las que falten no salen.
async function leerPersonas() {
  const nombres = {};
  for (const n of ["Persona1", "Persona2", "SufijoPersona1", "SufijoPersona2", "FichaGastos"]) {
    try {
      nombres[n] = await leerNombre(n);
    } catch (e) {
      if (e.estado !== 404) throw e; // un fallo de red no es un libro sin nombres
    }
  }
  return nombres;
}

// Los años ya hechos que esperan ocultos en el Excel (automatizacion/ampliar/alargar.py) no cuentan hasta que se enseñan (mostrarAnios, en
// gastos-envio). Las demás pestañas ocultas, sí: las ha escondido una persona.
// Los que se han escondido solos llevan el nombre AniosOcultos. Los de más allá de los que se enseñan no hace falta mirarlo.
const ANIOS_A_LA_VISTA = 3;
const NOMBRE_ANIOS = "AniosOcultos";
const conNombre = {}; // de cada Excel, si lo lleva
async function sonNuestras() {
  const libro = baseLibro();
  if (conNombre[libro] === undefined) conNombre[libro] = await hayNombre(NOMBRE_ANIOS);
  return conNombre[libro];
}
let ocultas = [];
async function leerNombresHojas() {
  const r = await llamar("GET", "/worksheets?$select=name,visibility");
  const este = new Date().getFullYear();
  const anioDe = (h) => Number((h.name.match(/\b20\d\d\b/) || [])[0]);
  const oculta = (h) => /hidden/i.test(h.visibility || "") && anioDe(h) > este;
  const suyas = (r.value || []).some((h) => oculta(h) && anioDe(h) <= este + ANIOS_A_LA_VISTA) && !(await sonNuestras().catch(() => true)); // las ha escondido una persona
  const espera = (h) => oculta(h) && !suyas;
  ocultas = (r.value || []).filter(espera).map((h) => h.name);
  return (r.value || []).filter((h) => !espera(h)).map((h) => h.name);
}
// Las que ha dejado fuera la última lectura.
const hojasOcultas = () => ocultas.slice();
const ensenarHoja = (nombre) => llamar("PATCH", rutaHoja(nombre), { visibility: "Visible" });

// Si el Excel tiene ese nombre, sea o no una casilla.
async function hayNombre(nombre) {
  try {
    await llamar("GET", `/names('${encodeURIComponent(nombre)}')?$select=name`);
    return true;
  } catch (e) {
    if (e.estado === 404) return false;
    throw e;
  }
}

const CALCULADAS = [9, 10, 11, 16]; // columnas con fórmula (J:L y Q)
const COLUMNA_MES = 16;

const filaDeCeldas = (f) => ({ id: f[0], fecha: f[1], comercio: f[2], categoria: categoriaActual(f[3]), importe: f[4],
  reparto: f[5], personas: f[6], incluida: f[7], fija: f[8], miParte: f[9], parteOtra: f[10], moneda: f[12], importeOriginal: f[13], origen: f[14], nota: f[15], mes: f[16],
  quien: f[17] });

async function leerTabla() {
  let r;
  try {
    r = await llamar("GET", "/tables/tblMov/dataBodyRange?$select=values");
  } catch (e) {
    if (e.estado === 404) return [];
    throw e;
  }
  return (r.values || []).map(filaDeCeldas);
}

// Una fila tal como está ahora mismo: como las de leerTabla y, además, lo que hay escrito en cada celda (celdas), su número en
// la hoja y si tiene las fórmulas.
async function leerFila(indice) {
  const r = await llamar("GET", `/tables/tblMov/rows/itemAt(index=${indice})/range?$select=values,formulas,address`);
  const celdas = r.formulas[0];
  return Object.assign(filaDeCeldas(r.values[0]), { celdas, numero: r.address.split("!").pop().match(/\d+/)[0],
    conFormulas: CALCULADAS.every((c) => String(celdas[c]).startsWith("=")) });
}

// La columna ID entera: { ids, rango }.
async function leerIds() {
  const r = await llamar("GET", "/tables/tblMov/columns('ID')/dataBodyRange?$select=values,address");
  return { ids: r.values.map((f) => String(f[0] || "")), rango: r.address.split("!").pop() };
}

// ids: uno por fila; los null no se tocan.
async function escribirIds(rango, ids) {
  return llamar("PATCH", rutaRango(importModule("gastos-lib").hojaMovimientos(), rango), { values: ids.map((x) => [x]) });
}

const vaciar = (rango) => llamar("POST", `${rutaRango(importModule("gastos-lib").hojaMovimientos(), rango)}/clear`, { applyTo: "Contents" });

// Deja en blanco la fila con ese número en la hoja, menos sus fórmulas; la aprovecha el siguiente pago.
async function vaciarFila(n) {
  for (const rango of [`A${n}:I${n}`, `M${n}:P${n}`, `R${n}:R${n}`]) await vaciar(rango);
}

// antes: la fila de leerFila. Graph no vacía una celda al recibir "", así que las que tienen que quedarse en blanco (p. ej. la nota
// «Provisional») se vacían aparte. En una fila libre, antes: si se corta a mitad, sigue libre. En la de un pago nunca se quita su ID,
// ni un momento, porque una fila que desaparece se toma por borrada a mano (planificarEnvio): primero se escribe y luego se vacía.
async function rellenarFila(indice, fila, antes) {
  const sobran = fila.flatMap((v, c) => (v === "" && antes.celdas[c] !== "" ? [c] : []));
  const escribir = () => llamar("PATCH", `/tables/tblMov/rows/itemAt(index=${indice})/range`, { values: [fila] });
  if (!antes.id) {
    if (sobran.length) await vaciarFila(antes.numero);
    return escribir();
  }
  await escribir();
  for (const c of sobran) await vaciar(`${String.fromCharCode(65 + c)}${antes.numero}:${String.fromCharCode(65 + c)}${antes.numero}`);
}

// Copia las fórmulas de las columnas calculadas (J:L y Q) de una fila buena a las que no las tienen.
async function copiarFormulas(origen, destinos) {
  const r = await llamar("GET", `/tables/tblMov/rows/itemAt(index=${origen})/range?$select=formulas`);
  const formulas = [r.formulas[0].map((f, c) => (CALCULADAS.includes(c) ? f : null))]; // null: no se toca
  for (const i of destinos) await llamar("PATCH", `/tables/tblMov/rows/itemAt(index=${i})/range`, { formulas });
}

// Devuelve si se ve en la respuesta que Excel les ha puesto las fórmulas; si no se ve, hay que mirarlo.
async function anadirFilas(filas) {
  const { values = [] } = (await llamar("POST", "/tables/tblMov/rows/add", { values: filas })) || {};
  return values.length === filas.length && values.every((f) => typeof f[COLUMNA_MES] === "number");
}

async function leerRango(hoja, rango, campos) {
  try {
    return await llamar("GET", `${rutaRango(hoja, rango)}?$select=${campos}`);
  } catch (e) {
    // Un 404 puede ser del libro o de la pestaña: si el libro se abre, falta la pestaña.
    if (e.estado === 404 && !(await leerNombresHojas().catch(() => [hoja])).includes(hoja)) {
      e.codigo = "pestana";
      e.pestana = hoja;
    }
    throw e;
  }
}

const leerHoja = async (hoja, rango) => (await leerRango(hoja, rango, "values")).values;

async function leerFormulas(hoja, rango) {
  const r = await leerRango(hoja, rango, "formulas,values");
  return { formulas: r.formulas, valores: r.values };
}

async function escribirFormulas(hoja, rango, formulas) {
  return llamar("PATCH", rutaRango(hoja, rango), { formulas });
}

async function leerNombre(nombre) {
  const r = await llamar("GET", `/names('${encodeURIComponent(nombre)}')/range?$select=values`);
  return r.values[0][0];
}

// Dónde está cada nombre del Excel: { LimiteOcio: { hoja, celda } }, o null si no es una casilla suelta. Los que no están no salen.
async function leerSitios() {
  const r = await llamar("GET", "/names?$select=name,value");
  if (!Array.isArray(r.value) || r["@odata.nextLink"]) throw new Error("La lista de nombres ha llegado incompleta");
  return Object.fromEntries(r.value.map((n) => [n.name, importModule("gastos-lib").sitioDeNombre(n.value)]));
}

// El límite tal como está escrito en su celda: un número o una fórmula.
async function leerFormulaNombre(nombre) {
  return (await llamar("GET", `/names('${encodeURIComponent(nombre)}')/range?$select=formulas`)).formulas[0][0];
}

async function escribirNombre(nombre, valor) {
  return llamar("PATCH", `/names('${encodeURIComponent(nombre)}')/range`, { values: [[valor]] });
}

// ---- Copias del Excel, en una carpeta junto a él.
const CARPETA_COPIAS = "Copias de Gastos";

async function carpetaCopias() {
  const libro = await llamar("GET", "?$select=id,name,parentReference", undefined, baseLibro().replace(/:?\/workbook$/, ""));
  const unidad = `${GRAPH}/drives/${libro.parentReference.driveId}/items`;
  const padre = `${unidad}/${libro.parentReference.id}`;
  let carpeta;
  try {
    carpeta = await llamar("GET", `:/${encodeURIComponent(CARPETA_COPIAS)}?$select=id`, undefined, padre);
  } catch (e) {
    if (e.estado !== 404) throw e;
    carpeta = await llamar("POST", "/children", { name: CARPETA_COPIAS, folder: {} }, padre);
  }
  return { libro, unidad, id: carpeta.id };
}

async function leerCopias({ unidad, id }) {
  return (await llamar("GET", "/children?$select=id,name,size&$top=200", undefined, `${unidad}/${id}`)).value || [];
}

// OneDrive la hace por su cuenta: que acepte el encargo no asegura que acabe, así que luego hay que mirar si está.
// Devuelve la dirección donde dice cómo va.
async function pedirCopia({ libro, unidad, id }, nombre) {
  try {
    const destino = { driveId: libro.parentReference.driveId, id };
    const { cabeceras } = await pedir("POST", "/copy", { name: nombre, parentReference: destino }, `${unidad}/${libro.id}`);
    const clave = Object.keys(cabeceras).find((k) => k.toLowerCase() === "location");
    return clave ? cabeceras[clave] : null;
  } catch (e) {
    if (e.estado === 409) return null; // ya hay una con ese nombre: la acaba de pedir otro widget
    throw e;
  }
}

// Por qué ha fallado el encargo, o null si sigue en marcha o no se sabe.
async function falloCopia(seguimiento) {
  if (!/^https:/.test(seguimiento || "")) return null;
  try {
    const r = new Request(seguimiento); // sin la sesión: la dirección ya vale por sí sola
    r.timeoutInterval = 10;
    const { status, error } = JSON.parse(await cargar(r));
    return status === "failed" ? (error && (error.message || error.code)) || "no dice por qué" : null;
  } catch (e) {
    return null;
  }
}

async function borrarCopia({ unidad }, copia) { // va a la papelera de OneDrive
  await llamar("DELETE", "", undefined, `${unidad}/${copia.id}`);
}

// ---- Otras tablas y pestañas (inversiones)
const rutaHoja = (hoja) => `/worksheets('${encodeURIComponent(hoja.replace(/'/g, "''"))}')`;
const rutaRango = (hoja, rango) => `${rutaHoja(hoja)}/range(address='${rango}')`;

// { valores, primera }: las filas de una tabla y el número de la primera en su hoja. codigo «sinTabla» si el libro no la tiene.
async function leerCuerpo(tabla) {
  try {
    const r = await llamar("GET", `/tables/${tabla}/dataBodyRange?$select=values,address`);
    return { valores: r.values, primera: Number(r.address.split("!").pop().match(/\d+/)[0]) };
  } catch (e) {
    if (e.estado === 404 && (await leerNombresHojas().catch(() => [])).length) e.codigo = "sinTabla"; // el libro sí se abre
    throw e;
  }
}

async function crearHoja(nombre) {
  return llamar("POST", "/worksheets/add", { name: nombre });
}

async function borrarHoja(nombre) {
  return llamar("DELETE", rutaHoja(nombre));
}

// cuerpo: { values }, { formulas } o { numberFormat }. Una casilla con null no se toca.
async function escribirRango(hoja, rango, cuerpo) {
  return llamar("PATCH", rutaRango(hoja, rango), cuerpo);
}

async function vaciarRango(hoja, rango) {
  return llamar("POST", `${rutaRango(hoja, rango)}/clear`, { applyTo: "Contents" });
}

// Una fila entera en blanco, que empuja hacia abajo desde esa. Excel ajusta las fórmulas de todas las hojas. No se puede repetir sin mirar antes si ya está.
async function insertarFila(hoja, n) {
  return llamar("POST", `${rutaRango(hoja, `${n}:${n}`)}/insert`, { shift: "Down" });
}

async function borrarFilas(hoja, rango) {
  return llamar("POST", `${rutaRango(hoja, rango)}/delete`, { shift: "Up" });
}

// parte: "" (ancho y alineación), "/font" o "/fill".
async function darFormato(hoja, rango, parte, formato) {
  return llamar("PATCH", `${rutaRango(hoja, rango)}/format${parte}`, formato);
}

async function crearTabla(hoja, rango, nombre, estilo) {
  const t = await llamar("POST", `${rutaHoja(hoja)}/tables/add`, { address: rango, hasHeaders: true });
  return llamar("PATCH", `/tables/${encodeURIComponent(t.id)}`, { name: nombre, style: estilo });
}

async function anadirATabla(tabla, filas) {
  return llamar("POST", `/tables/${tabla}/rows/add`, { values: filas });
}

async function crearGrafico(hoja, datos, titulo, sitio) {
  const g = await llamar("POST", `${rutaHoja(hoja)}/charts/add`, { type: "Line", sourceData: datos, seriesBy: "Columns" });
  await llamar("PATCH", `${rutaHoja(hoja)}/charts/${encodeURIComponent(g.id)}`, sitio);
  await llamar("PATCH", `${rutaHoja(hoja)}/charts/${encodeURIComponent(g.id)}/title`, { text: titulo });
}

async function ajustarGrafico(hoja, datos) {
  const { value } = await llamar("GET", `${rutaHoja(hoja)}/charts?$select=id`);
  if (value.length === 1) await llamar("POST", `${rutaHoja(hoja)}/charts/${encodeURIComponent(value[0].id)}/setData`, { sourceData: datos, seriesBy: "Columns" });
}

module.exports = { hayLibro, crearLibro, esperarLibro, leerCuerpo, crearHoja, borrarHoja, escribirRango, vaciarRango, insertarFila, borrarFilas, darFormato, crearTabla, anadirATabla, crearGrafico, ajustarGrafico,
  leerFormulaNombre, escribirNombre, carpetaCopias, leerCopias, pedirCopia, falloCopia, borrarCopia, CARPETA_COPIAS,
  SinSesion, haySesion, ultimoFallo, iniciarSesion, libroDeEnlace, crearEnlace, buscarLibros, cuenta, esElMismo, fijarLibro, copiarConexion, restaurarConexion,
  leerPersonas, leerNombresHojas, hojasOcultas, ensenarHoja, hayNombre, leerTabla, leerFila, leerIds, escribirIds, vaciarFila, rellenarFila, copiarFormulas, anadirFilas, leerHoja,
  leerNombre, leerSitios, leerFormulas, escribirFormulas, escribirHasta, conPlazo,
  ANIOS_A_LA_VISTA, NOMBRE_ANIOS, pausa, ponerPausa, saltarPausa, mirarLibro, baseLibro, modificado };

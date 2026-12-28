// panel-formulario-inv.js — las pantallas del panel para apuntar y corregir inversiones. inversiones() viaja como texto dentro del HTML, junto a pagina().
const ESTILO = `
.form .ajuste .largo{width:62%;font-weight:500}.form .ajuste input:is([type=date],[type=month]){width:auto;-webkit-appearance:none;appearance:none;padding:0 12px;border-radius:calc(var(--radio2) - 2px);background:var(--pista);font-weight:500;text-align:center}.form .isin{text-transform:uppercase;letter-spacing:.04em}
.elige{display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:var(--radio2);background:var(--accion);color:var(--sobre);font-weight:600}
`;

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
// deQuien(modo): lo último que se sabe de esa persona. Cada una tiene las suyas; en las de los dos juntos solo se mira.
function inversiones({ h, justo, datos, deQuien, pintar, dia, cola }) {
  let ficha = null; // la inversión que se está mirando
  let f = null; // lo escrito
  let numero = 0;
  let arriba = 0; // por dónde iba la página al abrirlo
  const gente = () => datos().otros.filter((o) => o.modo !== "juntos");
  const hay = () => (f && f.quien ? deQuien(f.quien) : datos()).inversiones || { inversiones: [] };
  const una = (nombre) => hay().inversiones.find((x) => x.nombre === nombre);
  const conSaldo = () => hay().inversiones.filter((x) => x.valor > 0.005);
  const apuntes = (nombre) => (hay().movimientos || []).filter((m) => m.nombre.toLowerCase() === nombre.toLowerCase());
  const apunte = (id) => (hay().movimientos || []).find((m) => m.id === id);
  const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
  const partes = (n) => formatoNumero(n, 6).replace(/,?0+$/, "");
  const enTexto = (n) => String(n).replace(".", ",");
  const centimos = (n) => Math.round(n * 100) / 100;
  const leer = (texto) => { try { return texto.trim() ? Math.abs(parseNumero(texto)) : null; } catch (e) { return null; } };
  const leerPartes = (texto) => leer(/^\d+[.,]\d+$/.test(texto.trim()) ? `${texto.trim().replace(",", ".")}0000`.replace(".", ",") : texto); // «1,234» no son mil
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`;
  const lleva = () => (f.que === "nueva" ? !!f.isin : !!(una(f.nombre) || {}).isin); // se compra por participaciones

  const nuevo = (que, mas) => Object.assign({ clave: `${Date.now()}-${++numero}`, ...(gente().length ? { quien: datos().modo } : {}), que, nombre: null, movimiento: null, euros: "", unidades: "", puesto: "", dia: hoy(), nuevoNombre: "", donde: "", tenia: null,
    texto: "", escribeIsin: "", isin: "", simbolo: "", fondo: "", precio: null, diaPrecio: null, sinIsin: false, lista: null }, mas);
  function poner(lo) {
    if (!f && !ficha) arriba = window.scrollY;
    f = lo;
    f.antes = [f.euros, f.unidades].join("|");
    pintar();
    window.scrollTo(0, 0);
    const campo = document.getElementById("i-primero");
    if (campo && !campo.value) campo.focus();
  }

  function abrirNuevo() {
    if (datos().modo === "juntos") return;
    const [sola, otra] = conSaldo();
    poner(nuevo(hay().inversiones.length ? "aportar" : "nueva", { nombre: ficha || (sola && !otra ? sola.nombre : null) }));
  }
  function abrirFicha(nombre) {
    arriba = window.scrollY;
    ficha = nombre;
    pintar();
    window.scrollTo(0, 0);
  }
  const estimadas = (m) => m.exacto.startsWith("≈ participaciones");
  function abrirApunte(id) {
    const m = apunte(id);
    const x = m && una(ficha);
    if (!x) return;
    // Lo que se calculó con el precio va en blanco: si no se toca, se queda igual.
    const vale = centimos(x.isin ? m.unidades * x.precio : x.valor);
    const escrito = m.que === "Corrección" ? {} : m.que === "Inicial" ? { euros: enTexto(vale), unidades: x.isin && !estimadas(m) ? enTexto(m.unidades) : "", puesto: estimadas(m) && Math.abs(m.euros - vale) < 0.01 ? "" : enTexto(m.euros) }
      : { euros: m.exacto.startsWith("≈ euros") ? "" : enTexto(Math.abs(m.euros)), unidades: x.isin && !estimadas(m) ? enTexto(Math.abs(m.unidades)) : "" };
    poner(nuevo("editar", { nombre: x.nombre, movimiento: id, dia: m.dia, ...escrito }));
  }
  function cerrar() {
    if (f) f = null;
    else ficha = null;
    pintar();
    window.scrollTo(0, ficha ? 0 : arriba);
  }

  // Lo que va a salir, con lo que se va escribiendo. El precio de otro día no se sabe aquí.
  function calculo() {
    const x = f.que === "nueva" ? f : una(f.nombre);
    if (!x || !lleva() || !x.precio || !["aportar", "vender", "nueva", "editar"].includes(f.que)) return "";
    const [e, u] = [leer(f.euros), leerPartes(f.unidades)];
    if ((e === null) === (u === null)) return "";
    if (f.dia < hoy() && !f.tenia && !esInicial()) return "Lo que falta lo calculo con el precio de ese día.";
    return `≈ ${u === null ? `${partes(Math.round((e / x.precio) * 1e4) / 1e4)} participaciones` : justo(u * x.precio)}, a ${formatoNumero(x.precio, 2)}\u00a0€`;
  }
  const esInicial = () => f.que === "editar" && (apunte(f.movimiento) || {}).que === "Inicial";

  const numeroEn = (campo, texto) => h`<label class="ajuste"><span>${texto}</span><input data-campo="i.${campo}" inputmode="decimal" autocomplete="off" placeholder="0" value="${f[campo]}"></label>`;
  const textoEn = (campo, texto, guia) => h`<label class="ajuste"><span>${texto}</span><input class="largo" data-campo="i.${campo}" autocomplete="off" placeholder="${guia}" value="${f[campo]}"></label>`;
  const diaEn = () => h`<label class="ajuste"><span>Día</span><input type="date" data-campo="i.dia" max="${hoy()}" value="${f.dia}"></label>`;
  const grande = (campo, guia) => h`<label class="cuanto"><input id="i-primero" data-campo="i.${campo}" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${guia}" style="width:${ancho(f[campo])}" value="${f[campo]}"><span>€</span></label>`;
  const nota = (texto) => h`<small style="text-align:center;margin-bottom:6px">${texto}</small>`;
  const casillas = (que, pares, elegida) => h`<div class="opc">${pares.map(([v, t]) => h`<button data-ir="i.${que}:${v}" class="${v === elegida ? "si" : ""}" aria-pressed="${String(v === elegida)}">${t}</button>`)}</div>`;
  const cantidades = (guia, conDia) => h`<section class="hoja">${nota(guia)}${grande("euros", guia)}
      <div style="height:8px"></div>${lleva() ? numeroEn("unidades", f.que === "nueva" ? "Participaciones o acciones" : "Participaciones") : ""}${conDia ? diaEn() : numeroEn("puesto", "Has puesto en total (€)")}<p class="partido" id="i-calculo">${calculo()}</p>
      ${lleva() ? h`<p class="q" style="margin:8px 0 0">Con una de las dos cantidades basta. Si pones las dos, mejor.</p>` : ""}${conDia ? "" : h`<p class="q" style="margin:8px 0 0">Si no sabes cuánto has puesto, déjalo en blanco.</p>`}</section>`;

  function alta() {
    if (!f.isin && !f.sinIsin) {
      return h`<section class="hoja"><h2>¿Cuál es?</h2><label class="ajuste"><span>ISIN o nombre</span><input class="largo" id="i-primero" data-campo="i.escribeIsin" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="60" placeholder="IE00… o Apple" value="${f.escribeIsin}"></label>
        <p class="q">El ISIN (12 letras y números) sale en la ficha del fondo, del ETF o de la acción. Si no lo tienes, escribe su nombre, en inglés.</p><a class="elige" id="i-buscar" href="#" data-pide="i.buscar">${f.buscando ? "Buscando…" : "Buscar"}</a>
        <button class="quitar" style="color:var(--azul)" data-ir="i.sinIsin:">No tiene ISIN</button></section>
      ${f.lista ? h`<section class="hoja">${f.lista.map((r, i) => h`<a class="mov" href="#" data-pide="i.elegir:${i}"><span>${r.nombre}<small>${[r.simbolo, r.clase, r.bolsa].filter(Boolean).join(" · ")}</small></span><span class="ir">›</span></a>`)}</section>` : ""}`;
    }
    return h`<section class="hoja">${f.isin ? h`<div class="mov"><span>${f.fondo}<small>${f.isin}</small></span><span style="text-align:right"><b>${justo(f.precio)}</b><small>${dia(f.diaPrecio)}</small></span></div>` : h`<p class="q" style="margin:0 0 8px">Sin ISIN: lo que vale lo pones tú a mano.</p>`}
        ${textoEn("nuevoNombre", "Nombre", "Cómo la llamas")}${textoEn("donde", "Dónde", "Opcional")}<button class="boton" data-ir="i.otra:">${f.isin ? "No es esta ›" : "Sí tiene ISIN ›"}</button></section>
      <section class="hoja"><h2>¿Ya la tenías?</h2>${casillas("tenia", [["si", "Ya la tenía"], ["no", "La acabo de comprar"]], f.tenia === null ? null : f.tenia ? "si" : "no")}</section>
      ${f.tenia === null ? "" : f.tenia ? cantidades("Vale hoy", false) : cantidades("Has comprado", true)}`;
  }

  function cuerpo() {
    const x = una(f.nombre);
    if (f.que === "nueva") return alta();
    if (["corregir", "renombrar"].includes(f.que) && !x) return h`<section class="hoja"><h2>¿En cuál?</h2>${casillas("cual", hay().inversiones.map((i) => [i.nombre, i.nombre]), null)}</section>`;
    if (f.que === "corregir") return h`<section class="hoja"><p class="q" style="margin:0 0 8px">${x.isin ? "Pon las participaciones que ves en tu plataforma y lo que has puesto en total." : "Pon lo que vale hoy y lo que has puesto en total."}</p>${x.isin ? numeroEn("unidades", "Participaciones") : numeroEn("euros", "Vale hoy (€)")}${numeroEn("puesto", "Has puesto en total (€)")}</section>`;
    if (f.que === "renombrar") return h`<section class="hoja">${textoEn("nuevoNombre", "Nombre", "Cómo la llamas")}${textoEn("donde", "Dónde", "Opcional")}</section>`;
    if (f.que === "editar") {
      const m = apunte(f.movimiento);
      const quitar = f.borrar ? h`<section class="hoja"><p style="margin:0 0 12px">¿Borrar este apunte? Tu Excel se recalcula como si no lo hubieras puesto.</p><a class="quitar" href="#" data-pide="i.eliminar">Borrar</a><button class="quitar" style="color:inherit" data-ir="i.borrar:">No, dejarlo</button></section>` : h`<button class="quitar" data-ir="i.borrar:">Borrar apunte</button>`;
      if (!m) return h`<p class="vacio">Ese apunte ya no está.</p>`;
      if (m.que === "Corrección") return h`<section class="hoja"><h2>Corrección del ${dia(m.dia)}</h2><p class="q">Es la diferencia con lo que había: no se edita. Puedes borrarla o corregir otra vez.</p></section>${quitar}`;
      return h`${cantidades(m.que === "Inicial" ? "Lo que ya tenías vale hoy" : m.que === "Venta" ? "Vendiste" : "Aportaste", m.que !== "Inicial")}${quitar}`;
    }
    const lista = f.que === "vender" ? conSaldo() : hay().inversiones;
    return h`<section class="hoja"><h2>¿En cuál?</h2>${casillas("cual", lista.slice().sort((a, b) => b.valor - a.valor).map((i) => [i.nombre, i.nombre]), f.nombre)}</section>${x ? cantidades(f.que === "vender" ? "Has vendido" : "Has aportado", true) : ""}`;
  }

  const TITULO = { aportar: "Inversiones", vender: "Inversiones", nueva: "Inversiones", corregir: "Lo que tienes", renombrar: "Nombre y sitio", editar: "Corregir apunte" };
  function verFicha(aviso) {
    const x = una(ficha);
    const suyos = apuntes(ficha).slice().reverse().sort((a, b) => (a.dia === b.dia ? 0 : a.dia < b.dia ? 1 : -1)); // en el mismo día, el último apuntado delante
    const color = (n) => (Math.round(n) === 0 ? "" : n < 0 ? "mal" : "bien");
    const signo = (n) => `${n > 0.004 ? "+" : ""}${justo(n)}`;
    return h`<div class="form"><header><button data-ir="i.cerrar:">Cerrar</button><h1>${x.nombre}</h1><span style="width:64px"></span></header><main>${aviso}
      <section class="hoja"><div class="gr">${justo(x.valor)}</div><div class="fila" style="margin-top:6px"><span class="q">Has puesto</span><b>${justo(x.puesto === undefined ? x.valor - x.ganado : x.puesto)}</b></div><div class="fila"><span class="q">Has ganado</span><b class="${color(x.ganado)}">${signo(x.ganado)}</b></div>
        ${x.isin && x.precio ? h`<div class="fila"><span class="q">${partes(x.unidades)} participaciones</span><span>a ${justo(x.precio)}</span></div>` : ""}${x.donde ? h`<div class="fila"><span class="q">Dónde</span><span>${x.donde}</span></div>` : ""}</section>
      <div class="opc" style="margin-bottom:12px">${[["aportar", "Aportar"], ["vender", "Vender"], ["corregir", "No cuadra"], ["renombrar", "Nombre y sitio"]].map(([v, t]) => h`<button data-ir="i.abrir:${v}" style="background:var(--hoja)">${t}</button>`)}</div>
      <section class="hoja"><h2>Apuntes</h2>${!hay().movimientos ? h`<p class="q">Se están leyendo de tu Excel…</p>` : suyos.length ? suyos.map((m) => h`<button class="mov" data-ir="i.apunte:${m.id}"><span>${m.que === "Inicial" ? "Lo que ya tenías" : m.que}<small>${dia(m.dia)} ${m.dia.slice(0, 4)}${m.unidades ? ` · ${partes(Math.abs(m.unidades))} participaciones` : ""}</small></span><b>${justo(m.euros)}</b><span class="ir">›</span></button>`) : h`<p class="q">No hay ninguno.</p>`}</section></main></div>`;
  }

  function ver(aviso) {
    if (!f) return verFicha(aviso);
    const aplica = f.que !== "nueva" || ((f.isin || f.sinIsin) && f.tenia !== null);
    const soloBorrar = f.que === "editar" && !["Aportación", "Venta", "Inicial"].includes((apunte(f.movimiento) || {}).que);
    const listo = f.guardando ? "Guardando…" : ["aportar", "vender", "nueva"].includes(f.que) ? "Apuntar" : "Guardar";
    const suelto = ["aportar", "vender", "nueva"].includes(f.que);
    return h`<div class="form"><header><button data-ir="i.cerrar:">Cancelar</button><h1>${TITULO[f.que]}</h1>${aplica && !soloBorrar ? h`<a class="guardar" id="i-guardar" href="#" data-pide="i.guardar">${listo}</a>` : h`<span style="width:74px"></span>`}</header>
      <main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}
      ${suelto ? h`<div class="partes">${[["aportar", "Aportar"], ["vender", "Vender"], ["nueva", "Nueva"]].map(([v, t]) => h`<a data-ir="i.que:${v}" role="button" class="${v === f.que ? "si" : ""}">${t}</a>`)}</div>` : f.que === "corregir" || f.que === "editar" ? h`<p class="q" style="margin:0 14px 10px">${f.nombre}</p>` : ""}
      ${deQuienSon()}${cuerpo()}${f.fallida ? h`<a class="quitar" href="#" data-pide="i.descartar" style="background:none;color:var(--quitar)">No apuntarlo</a>` : ""}</main>
      ${aplica && !soloBorrar ? h`<div class="pie"><a id="i-guardar2" href="#" data-pide="i.guardar">${listo}</a></div>` : ""}</div>`;
  }

  const suNombre = () => (gente().find((o) => o.modo === f.quien) || {}).nombre;
  // De quién son, si hay dos personas; y qué va a pasar con la primera.
  const deQuienSon = () => (!f.quien ? "" : h`${hay().empezar ? h`<div class="aviso">La primera vez, tu Excel cambia un poco.<small>Se le añaden tres pestañas para las de ${suNombre()} y, si puede, las enlaza con sus hojas del año. Tarda un poco.</small></div>` : ""}<p class="q" style="margin:0 14px 10px">De ${suNombre()}</p>`);

  const falta = (texto) => { f.error = texto; f.guardando = false; f.buscando = false; pintar(); window.scrollTo(0, 0); return null; };
  const conNombre = () => { const x = una(ficha); return { nombre: x.nombre, nuevoNombre: x.nombre, donde: x.donde || "" }; };
  const TOCAR = {
    nuevo: abrirNuevo, ficha: abrirFicha, apunte: abrirApunte, cerrar,
    abrir: (que) => { const x = una(ficha); poner(nuevo(que, { ...conNombre(), ...(que === "corregir" ? { [x.isin ? "unidades" : "euros"]: enTexto(x.isin ? x.unidades : centimos(x.valor)), puesto: enTexto(centimos(x.puesto === undefined ? x.valor - x.ganado : x.puesto)) } : {}) })); },
    // Uno que no se pudo apuntar: vuelve con lo que se escribió y el motivo.
    cola: (clave) => { const x = cola().find((o) => o.clave === clave); if (!x) return; const p = x.pedido;
      // Si ya no se llama así, la de su apunte; si no se sabe cuál es, se elige.
      const nombre = p.que === "nueva" || una(p.nombre) ? p.nombre : (apunte(p.movimiento) || {}).nombre || null;
      poner({ ...p, nombre, que: p.que === "borrar" ? "editar" : p.que, error: x.fallo, fallida: true, guardando: false });
      if (p.sinTocar === false) f.antes = null; }, // lo escrito aún no está en el Excel: guardarlo igual sigue siendo un cambio
  };
  const SIN_FONDO = { sinIsin: false, isin: "", simbolo: "", fondo: "", precio: null, diaPrecio: null };
  const CAMBIAR = {
    que: (v) => { f.que = v; if (v === "nueva") Object.assign(f, { nuevoNombre: "", donde: "" }, SIN_FONDO); if (v === "vender" && !conSaldo().some((x) => x.nombre === f.nombre)) f.nombre = null; }, cual: (v) => { f.nombre = v; }, tenia: (v) => { f.tenia = v === "si"; if (f.tenia) f.dia = hoy(); },
    sinIsin: () => { f.sinIsin = true; }, otra: () => { Object.assign(f, SIN_FONDO, { lista: null }); }, borrar: () => { f.borrar = !f.borrar; },
  };
  function tocar(que, v) {
    if (TOCAR[que]) return TOCAR[que](v);
    if (!f || f.guardando) return null;
    f.error = null;
    CAMBIAR[que](v);
    return pintar();
  }

  function escribir(campo, v) {
    if (!f) return;
    f[campo] = v;
    const primero = campo === "euros" && document.getElementById("i-primero");
    if (primero) primero.style.width = ancho(v);
    const donde = document.getElementById("i-calculo");
    if (donde) donde.textContent = calculo();
  }

  // Lo que se cuenta mientras se envía.
  function contar() {
    const cuanto = leer(f.euros) !== null ? justo(leer(f.euros)) : leerPartes(f.unidades) !== null ? `${partes(leerPartes(f.unidades))} participaciones` : "";
    const texto = { aportar: `Aportación · ${f.nombre}: ${cuanto}`, vender: `Venta · ${f.nombre}: ${cuanto}`, nueva: `Nueva inversión · ${f.nuevoNombre}`, corregir: `Corregir ${f.nombre}`, renombrar: `Cambiar el nombre de ${f.nombre}`, editar: `Cambiar un apunte de ${f.nombre}`, borrar: `Borrar un apunte de ${f.nombre}` }[f.que];
    return f.quien && f.quien !== gente()[0].modo ? `${texto} (${suNombre()})` : texto; // la primera de la lista es quien lleva este iPhone
  }

  function motivo() {
    const [e, u, p] = [leer(f.euros), leerPartes(f.unidades), leer(f.puesto)];
    const x = una(f.nombre);
    if (["corregir", "renombrar"].includes(f.que) && !x) return "Elige una inversión.";
    if (f.que === "renombrar") return f.nuevoNombre.trim() ? null : "Ponle un nombre.";
    if (f.que === "corregir") return (x.isin ? u : e) === null || p === null ? "No dejes ninguno en blanco." : null;
    if (["aportar", "vender"].includes(f.que) && !x) return "Elige una inversión.";
    if (f.que === "nueva" && !f.nuevoNombre.trim()) return "Ponle un nombre.";
    if (!e && !(lleva() && u)) return lleva() ? "Pon los euros o las participaciones." : "Pon los euros.";
    if (!f.dia || f.dia > hoy()) return "Pon el día. No puede ser futuro.";
    if (f.que === "vender" && (x.isin ? u !== null && u > x.unidades + 0.001 : e > x.valor + 0.004)) return `Tienes ${x.isin ? `${partes(x.unidades)} participaciones` : justo(x.valor)}. Si no es así, corrígelo antes con «No cuadra».`;
    return null;
  }

  // Lo que se pide al script, o null. Con lo guardado en marcha se cierra: sigue en la página, arriba, hasta que esté en el Excel.
  function pedir(que) {
    if (!f || f.guardando) return null;
    const enlace = (orden, x) => `gastos-panel://${orden}/${encodeURIComponent(JSON.stringify(x))}`;
    const luego = (hacer) => setTimeout(() => { hacer(); pintar(); window.scrollTo(0, 0); }, 0); // nunca durante el toque: el enlace tiene que seguir ahí
    if (que === "buscar" || que.startsWith("elegir:")) {
      if (f.buscando) return null;
      const r = que === "buscar" ? null : (f.lista || [])[que.split(":")[1]];
      if (que !== "buscar" && !r) return null;
      if (!f.escribeIsin.trim()) return falta("Escribe el ISIN o el nombre.");
      f.buscando = true;
      f.error = null;
      if (!r) f.lista = null; // una búsqueda nueva empieza sin lo de la anterior
      const boton = document.getElementById("i-buscar");
      if (boton) boton.textContent = "Buscando…";
      return enlace("buscar", { clave: f.clave, isin: f.escribeIsin, ...(r ? { simbolo: r.simbolo, nombre: r.nombre } : {}), ...(f.quien ? { quien: f.quien } : {}) });
    }
    const { clave } = f;
    f.guardando = true;
    if (que === "descartar") {
      luego(() => { f = null; ficha = null; cola(cola().filter((x) => x.clave !== clave)); });
      return enlace("descartar", { clave });
    }
    if (que === "eliminar") f.que = "borrar";
    else {
      f.guardando = false;
      const mal = motivo();
      if (mal) return falta(mal);
      f.guardando = true;
    }
    const { error, guardando, buscando, lista, borrar, fallida, antes, ...pedido } = f;
    Object.assign(pedido, { sinTocar: antes === [f.euros, f.unidades].join("|"), texto: contar() });
    if (pedido.que === "nueva") pedido.nombre = pedido.nuevoNombre;
    luego(() => { f = null; ficha = null; cola(cola().filter((x) => x.clave !== clave).concat([{ clave, pedido, fallo: null, espera: null }])); });
    return enlace("anotar", pedido);
  }

  // Lo que ha contestado la búsqueda de un ISIN.
  function encontrado(r) {
    if (!f || f.clave !== r.clave || !f.buscando) return;
    if (r.error) return falta(r.error); // la lista se queda: si falla una, se puede elegir otra
    if (r.lista) { Object.assign(f, { buscando: false, error: null, lista: r.lista }); return pintar(); }
    Object.assign(f, { buscando: false, error: null, lista: null, isin: r.isin, simbolo: r.simbolo, fondo: r.fondo, precio: r.precio, diaPrecio: r.dia, nuevoNombre: r.corto });
    pintar();
    window.scrollTo(0, 0);
  }

  return { abierto: () => !!f || (!!ficha && !!una(ficha)), escribiendo: () => !!f, ver, tocar, escribir, pedir, encontrado };
}
module.exports = { ESTILO, inversiones };

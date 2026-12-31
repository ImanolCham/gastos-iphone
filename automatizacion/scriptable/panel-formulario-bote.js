// panel-formulario-bote.js — las pantallas de los botes en el panel: gastar, apartar, pasar de uno a otro, crear, cambiar y cerrar. botes() viaja como
// texto dentro del HTML, junto a pagina(). Un bote «propio» es de los que crea el iPhone (gastos-botes.js); los demás, de la hoja BOTES.

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
function botes({ h, justo, enLista, datos, deQuien, pintar, dia, de, cola, viaje }) {
  const VISTOS = 6; // apuntes de cada bote sin tocar «Ver todos»
  let f = null; // lo escrito
  let numero = 0;
  let arriba = 0;
  const enteros = {}; // los botes con todos sus apuntes a la vista
  const abiertos = {}; // los botes con los botones de «⋯» a la vista
  // Con el formulario abierto, los de quien se eligió: uno que falló puede ser de otra persona.
  const todo = () => (f ? deQuien(f.duenio) : datos()).botes || { botes: [] };
  const nombreDe = (modo) => (datos().otros.find((o) => o.modo === modo) || {}).nombre;
  const hay = () => todo().botes;
  const uno = (nombre) => hay().find((b) => b.nombre === nombre);
  // Por su id, que no cambia: puede cambiar de nombre con el formulario abierto.
  const elegido = () => (f.id && hay().find((b) => b.id === f.id)) || uno(f.bote);
  const elegir = (nombre) => { const b = uno(nombre); Object.assign(f, { bote: nombre, id: b && b.propio ? b.id : null, propio: !!(b && b.propio) }); };
  const propios = () => hay().filter((b) => b.propio);
  const usables = () => (todo().soloVer ? [] : hay()).filter((b) => b.abierto && (b.aparta || !b.viajes));
  const puedeCrear = () => ["si", "primera"].includes(todo().crear);
  const leer = (texto) => { try { return String(texto).trim() ? Math.abs(parseNumero(String(texto))) : null; } catch (e) { return null; } };
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`;
  const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
  const mesMas = (mes, n) => { const [a, m] = mes.split("-").map(Number); const t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
  const mesesEntre = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5));
  const saldo = (b) => b.puntos[Math.max(0, b.hoy)].total;
  const deViajes = (b) => b.viajes && (({ categorias, deViajes = "Viajes" }) => categorias.includes(deViajes))(datos().apuntar || { categorias: [] });
  const otros = (b) => propios().filter((x) => x !== b);
  const apunteDe = () => { const b = elegido(); return b && b.apuntes.find((a) => a.clave === f.apunte); };
  const cifra = (n) => (n ? formatoNumero(n, n % 1 ? 2 : 0).replace(/\./g, "") : "");

  function poner(lo) {
    if (!f) arriba = window.scrollY;
    f = Object.assign({ clave: `b${Date.now()}-${++numero}`, que: "gastar", duenio: datos().modo === "persona2" ? "persona2" : "persona1", habia: {}, bote: null, importe: "", concepto: "", dia: hoy(), nombre: "", cadaMes: "", meta: "", para: "", a: null, como: null, fila: null }, lo);
    if (f.bote && !f.id) elegir(f.bote);
    pintar();
    window.scrollTo(0, 0);
    enfocar();
  }
  function enfocar() {
    const campo = document.getElementById("b-primero");
    if (campo && !campo.value) campo.focus();
  }
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }
  // Gastar del de los viajes es apuntar un gasto de «Viajes»: con su reparto, y el bote ya lo resta.
  const deOtro = () => { const { otro } = datos().apuntar || {}; return otro && nombreDe(f ? f.duenio : datos().modo) === otro ? { deOtro: true } : {}; };
  function abrir(que, nombre) {
    const b = uno(nombre);
    if (que === "gastar" && b && deViajes(b)) return viaje(deOtro());
    return poner({ que, bote: nombre || null });
  }

  const casillas = (que, pares, elegida, columnas = "1fr 1fr") => h`<div class="opc" style="grid-template-columns:${columnas}">${pares.map(([v, t]) => h`<button data-ir="b.${que}:${v}" class="${v === elegida ? "si" : ""}" aria-pressed="${String(v === elegida)}">${t}</button>`)}</div>`;
  const grande = (guia, abajo) => h`<label class="cuanto"><input id="b-primero" data-campo="b.importe" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${guia}" style="width:${ancho(f.importe)}" value="${f.importe}"><span>€</span></label>${abajo}`;
  const numeroEn = (campo, texto) => h`<label class="ajuste"><span>${texto}</span><input data-campo="b.${campo}" inputmode="decimal" autocomplete="off" placeholder="0" value="${f[campo]}"></label>`;
  const diaEn = () => h`<label class="ajuste"><span>Día</span><input type="date" data-campo="b.dia" max="${hoy()}" value="${f.dia}"></label>`;
  const conceptoEn = () => h`<input class="que" data-campo="b.concepto" autocomplete="off" placeholder="Qué es (opcional)" aria-label="Qué es" value="${f.concepto}">`;
  const calculo = () => h`<p class="partido" id="b-queda" style="text-align:center">${queda()}</p>`;
  const nota = (texto) => h`<p class="q" style="margin:0 14px 12px">${texto}</p>`;

  function queda() {
    if (f.que === "cambiar" && !elegido()) return "";
    if (["nuevo", "cambiar"].includes(f.que)) return laMeta(f.que === "nuevo" ? leer(f.importe) || 0 : saldo(elegido()), leer(f.cadaMes) || 0, leer(f.meta) || 0, f.para);
    const b = elegido();
    const n = leer(f.importe);
    if (!b) return "";
    if (f.que === "ajustar") {
      const cambio = n === null ? 0 : n - saldo(b);
      return `Ahora hay ${justo(saldo(b))}${Math.abs(cambio) < 0.005 ? "" : `. Se ${cambio > 0 ? "suman" : "quitan"} ${justo(Math.abs(cambio))}`}`;
    }
    if (f.que === "editar") { const x = apunteDe(); return x && n !== null && (n || x.que === "Ya lo tenía") ? `Quedarán ${justo(saldo(b) - x.importe + (x.importe < 0 ? -n : n))}` : ""; }
    return n ? `Quedarán ${justo(saldo(b) + (f.que === "apartar" ? n : -n))}` : `Ahora hay ${justo(saldo(b))}`;
  }

  // Cuánto falta y cuándo se llega: «Faltan 2.670 €: unos 223 € al mes hasta diciembre de 2027».
  function laMeta(tiene, cadaMes, meta, para, cifra = justo) {
    if (!meta) return "";
    const falta = meta - tiene;
    if (falta < 0.005) return "Meta conseguida";
    const mes = hoy().slice(0, 7);
    const quedan = para ? mesesEntre(mes, para) : 0;
    const tarda = cadaMes > 0 ? Math.ceil(falta / cadaMes - 1e-9) : 0;
    const llega = tarda > 0 && tarda <= 1200 ? mesMas(mes, tarda) : null; // más de cien años no es una fecha
    const enMes = (m) => de(m).replace(" ", " de ");
    if (llega && (!para || llega <= para)) return `Faltan ${cifra(falta)}. A este paso llegas en ${enMes(llega)}`;
    if (quedan > 0) return `Faltan ${cifra(falta)}: unos ${cifra(Math.ceil(falta / quedan))} al mes hasta ${enMes(para)}`;
    return `Faltan ${cifra(falta)}${llega ? `. A este paso llegas en ${enMes(llega)}` : ""}`;
  }

  const fichaBote = () => h`<section class="hoja"><h2>Si quieres</h2>${numeroEn("cadaMes", "Aportar cada mes (€)")}${numeroEn("meta", "Meta (€)")}
      <label class="ajuste"><span>Para cuándo</span><input type="month" data-campo="b.para" min="${mesMas(hoy().slice(0, 7), 1)}" value="${f.para}"></label>
      ${calculo()}<p class="q" style="margin:8px 0 0">Lo de cada mes se aporta automáticamente el día 1, desde el mes que viene.</p></section>`;
  const deMes = (m) => de(m).replace(" ", " de ");
  const nombreEn = () => h`<label class="ajuste"><span>Nombre</span><input class="largo" ${f.que === "nuevo" ? h`id="b-primero"` : ""} data-campo="b.nombre" autocomplete="off" maxlength="30" placeholder="Coche" value="${f.nombre}"></label>`;

  const primeraVez = () => h`<div class="aviso" style="font-weight:400"><b>La primera vez, tu Excel cambia un poco.</b> Se guarda antes una copia y se le añaden dos pestañas: «Mis botes${f.duenio === "persona2" ? " 2" : ""}» y «Apuntes de botes${f.duenio === "persona2" ? " 2" : ""}». Tarda un poco.</div>`;

  // En qué fila de la hoja del año se cuenta lo que se aparta: se elige una vez, y ninguna viene marcada.
  const filas = () => todo().filas || [];
  const eligeFila = () => !todo().enlazada && (f.que === "fila" || todo().crear === "primera");
  const cuentan = () => !!todo().enlazada || (eligeFila() && f.fila !== "ninguna"); // si lo que se aparta en los propios cuenta como gasto
  const masTarde = () => (f.que === "fila" ? " Lo que ya has aportado este año contará en su mes." : "");
  const cualFila = () => h`<section class="hoja"><h2>¿Dónde cuento lo que aportes?</h2>
      <p class="q" style="margin:0 0 10px">${[todo().nueva ? "Puede ser en una fila nueva de la hoja del año" : "", filas().length ? "una de las que tienes a cero todos los meses" : ""].filter(Boolean).join(" o en ").replace(/^una/, "Puede ser en una") || "En la hoja del año no hay ninguna fila libre: tendría que estar a cero todos los meses"}.</p>
      ${casillas("fila", [...(todo().nueva ? [["nueva", "En una fila nueva"]] : []), ...filas().map((x) => [String(x.n), `${x.rotulo} · fila ${x.n}`]), ["ninguna", "En ninguna"]], f.fila, "1fr")}
      ${!f.fila ? "" : h`<p class="q" style="margin:10px 0 0">${f.fila === "ninguna" ? "Lo que aportes no saldrá como gasto. Cuando gastes de un bote, apunta también el gasto en su categoría, o no contará. Podrás elegir una fila más adelante."
        : f.fila === "nueva" ? `Se añade justo encima de «TOTAL GASTO» y el total la suma: ahora en este año y el que viene, y en los demás poco a poco, al abrir el panel. Se llama «GASTO OTROS BOTES» y junta lo que aportes en todos los botes nuevos.${masTarde()} Las filas de debajo bajan una y tus fórmulas se ajustan solas. Puede tardar unos minutos: deja el panel abierto. Si sales, sigue al volver.`
        : `Esa fila pasará a llamarse «GASTO OTROS BOTES», de este año en adelante, y sumará lo que aportes en todos los botes nuevos.${masTarde()} Cada bote conserva su nombre.`}</p>`}</section>`;

  function cuerpo() {
    const b = elegido();
    const x = f.apunte ? apunteDe() : null;
    if (f.que === "quitar" || f.que === "editar") {
      if (!x) return h`<p class="vacio">Eso ya no está apuntado.</p>`;
      const seBorra = h`<section class="hoja"><p style="margin:0 0 12px">${x.que === "Pasar" ? "¿Borrarlo? El dinero vuelve al bote de donde salió." : b.propio ? "¿Borrarlo? El bote queda como si no lo hubieras apuntado." : "¿Borrarlo? Tu Excel vuelve a quedar como antes de apuntarlo."}</p><a class="quitar" href="#" data-pide="b.quitar">Borrar</a><button class="quitar" style="color:inherit" data-ir="b.cerrar:">No, dejarlo</button></section>`;
      if (f.que === "quitar") return h`<section class="hoja"><div class="gr">${justo(Math.abs(x.importe))}</div><small>${como(x)} el ${dia(x.dia)}${x.concepto ? ` · ${x.concepto}` : ""}</small></section>${seBorra}`;
      return h`<section class="hoja"><small style="text-align:center;margin-bottom:6px">${como(x)}</small>${grande("Importe", h`${conceptoEn()}${diaEn()}${calculo()}`)}</section><button class="quitar" data-ir="b.que:quitar">Borrar apunte</button>`;
    }
    if (f.que === "nuevo") return h`${todo().crear === "primera" ? primeraVez() : ""}<section class="hoja">${nombreEn()}${numeroEn("importe", "Ya tengo guardado (€)")}</section>${eligeFila() ? cualFila() : ""}${fichaBote()}${cuentan() ? nota("Lo que ya tienes no cuenta como gasto. Lo que aportes desde ahora, sí.") : ""}`;
    if (f.que === "iguales") return h`<section class="hoja"><h2>¿Cuánto hay ya guardado?</h2>${losIguales().map((n, i) => h`<label class="ajuste"><span>${n} (€)</span><input data-campo="b.habia.${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${f.habia[n] || ""}"></label>`)}
      <p class="q" style="margin:10px 0 0">Sin contar lo de este mes, que se suma solo. Si no hay nada, déjalo en blanco.</p></section>${nota(`Se guarda antes una copia de tu Excel y se añaden debajo de los tuyos, en la hoja BOTES. Suben con lo que ${nombreDe(f.duenio)} ya aparta cada mes en sus hojas, así que sus gastos no cambian.`)}`;
    if (f.que === "juntar") return h`<section class="hoja"><p style="margin:0 0 10px"><b>${juntables().join(" y ")}</b> ${juntables().length > 1 ? "pasan" : "pasa"} a funcionar como los botes que creas aquí: con su cantidad de cada mes, una meta si quieres, y pasando dinero de uno a otro.</p>
      <p style="margin:0">Desde <b>${deMes(mesMas(hoy().slice(0, 7), 1))}</b>, lo que apartas sale en una sola fila de la hoja del año, «GASTO OTROS BOTES». Las de antes se quedan a cero, y los meses anteriores no cambian.</p></section>${todo().ninguna ? h`<div class="aviso">Ahora lo que aportas en los botes nuevos no cuenta como gasto. Al juntarlos pasará a contar, también lo que ya has aportado este año.</div>` : ""}
      ${nota(`${todo().ninguna ? "Con eso contado, el" : "El"} gasto de cada mes sigue siendo el mismo, y se comprueba al acabar: si no, se deja como estaba. Se guarda antes una copia de tu Excel. Puede tardar varios minutos: deja el panel abierto.`)}`;
    if (f.que === "repasar") return h`<section class="hoja"><p style="margin:0">Se añade en las hojas que faltan la fila que cuenta lo que aportas. Puede tardar unos minutos: deja el panel abierto.</p></section>`;
    if (f.que === "fila") return h`${cualFila()}${nota("Se guarda antes una copia de tu Excel. Tarda un poco.")}`;
    if (!b && ["cambiar", "cerrar", "borrar", "ajustar"].includes(f.que)) return h`<p class="vacio">Ese bote ya no está.</p>`;
    if (f.que === "cambiar") return h`<section class="hoja">${nombreEn()}</section>${fichaBote()}${b.hoja ? nota("Viene de la hoja BOTES de tu Excel: no se puede cerrar ni borrar desde aquí.") : h`<button class="quitar" style="color:inherit" data-ir="b.que:cerrar">Cerrarlo y guardar sus apuntes</button><button class="quitar" data-ir="b.que:borrar">Borrar bote</button>`}`;
    if (f.que === "ajustar") return h`<section class="hoja"><h2>¿Cuánto hay de verdad en ${b.nombre}?</h2>${grande("Total del bote", calculo())}</section>${nota("Cambia lo que hay en el bote, de este mes en adelante. No cuenta como gasto ni como ingreso, y se puede borrar.")}`;
    if (f.que === "borrar") return borrado(b);
    if (f.que === "cerrar") return cierre(b);
    if (f.que === "pasar") return h`<section class="hoja"><h2>De ${b ? b.nombre : "…"} a</h2>${casillas("a", otros(b).map((o) => [o.id, o.nombre]), f.a)}</section><section class="hoja">${grande("Importe", calculo())}</section>${nota(cuentan() ? "No cuenta como gasto: ya lo contaste al aportarlo." : "No cuenta como gasto.")}`;
    return h`<section class="hoja"><h2>¿De qué bote?</h2>${casillas("cual", hay().filter((o) => o.abierto && (f.que === "gastar" || o.aparta)).map((o) => [o.nombre, o.nombre]), f.bote)}</section>
      <section class="hoja">${grande("Importe", h`${conceptoEn()}${b && b.propio ? diaEn() : ""}${calculo()}`)}</section>
      ${nota(b && b.propio && !cuentan() ? (f.que === "apartar" ? "Sube el bote. No cuenta como gasto." : "Baja el bote. No cuenta como gasto: apúntalo también en su categoría.") : f.que === "apartar" ? "Sube el bote y cuenta como gasto de ese mes." : "Baja el bote. No cuenta en el gasto del mes: ya lo contaste al aportarlo.")}`;
  }

  function borrado(b) {
    const { cuantos: n, apartado } = b;
    return h`<section class="hoja"><div class="gr">${justo(saldo(b))}</div><small>${b.nombre} · ${n === 1 ? "1 apunte" : `${n} apuntes`}</small></section>
      <section class="hoja"><p style="margin:0 0 12px">¿Borrar «${b.nombre}» y todos sus apuntes? Queda como si no hubiera existido, y no se puede deshacer.${cuentan() && Math.abs(apartado) > 0.004 ? ` Los ${justo(apartado)} que aportaste dejan de contar como gasto, cada uno en su mes.` : ""}${(b.apuntes || []).some((x) => x.que === "Pasar") ? " Lo que pasaste entre este y otros botes se queda como está en los otros." : ""}</p>
      <a class="quitar" href="#" data-pide="b.guardar">Borrar bote</a><button class="quitar" style="color:inherit" data-ir="b.cerrar:">No, dejarlo</button></section>`;
  }

  // Qué hacer con lo que queda al cerrar un bote.
  const salidas = (b) => {
    const n = saldo(b);
    return Math.abs(n) > 0.004 ? [...(n > 0 && otros(b).length ? [["pasar", "Pasarlo a otro bote"]] : []), ["volver", n > 0 ? "Que vuelva a mi dinero" : "Darlo por gastado"]] : [["cerrar", "Cerrarlo"]];
  };
  function cierre(b) {
    const n = saldo(b);
    const pares = salidas(b);
    if (!pares.some(([v]) => v === f.como)) f.como = null; // lo que se eligió con otra cantidad ya no vale
    const dice = { volver: !cuentan() ? "No cambia el gasto de ningún mes. Sus apuntes se quedan en tu Excel." : n > 0 ? "Lo que aportaste se descuenta del gasto de este mes. Sus apuntes se quedan en tu Excel." : "Lo que falta se suma al gasto de este mes. Sus apuntes se quedan en tu Excel.",
      pasar: "No cambia el gasto de ningún mes. Sus apuntes se quedan en tu Excel.", cerrar: "Deja de salir aquí. Sus apuntes se quedan en tu Excel." }[f.como];
    return h`<section class="hoja"><div class="gr">${justo(n)}</div><small>${n < -0.004 ? "Falta en el bote" : "Queda en el bote"}</small></section><section class="hoja"><h2>¿Qué hago?</h2>${casillas("como", pares, f.como)}${dice ? h`<p class="q" style="margin:10px 0 0">${dice}</p>` : ""}</section>
      ${f.como === "pasar" ? h`<section class="hoja"><h2>¿A cuál?</h2>${casillas("a", otros(b).map((o) => [o.id, o.nombre]), f.a)}</section>` : ""}`;
  }

  const TITULOS = { juntar: "Juntar botes", ajustar: "Corregir total", quitar: "Borrar", editar: "Corregir", cambiar: "Cambiar", borrar: "Borrar bote", repasar: "Botes", iguales: "Botes", cerrar: "Cerrar bote", pasar: "Pasar", fila: "Botes" };
  function ver() {
    const pestanas = [["gastar", "Gastar"], ["apartar", "Aportar"], ...(puedeCrear() ? [["nuevo", "Nuevo"]] : [])].filter(([v]) => v === "nuevo" || usables().length);
    const deTres = ["gastar", "apartar", "nuevo"].includes(f.que);
    const boton = { nuevo: "Crear", juntar: "Juntar", editar: "Guardar", ajustar: "Guardar", cambiar: "Guardar", cerrar: "Cerrar bote", pasar: "Pasar", fila: "Guardar", repasar: "Probar", iguales: "Añadir" }[f.que] || "Apuntar";
    const guarda = !["quitar", "borrar"].includes(f.que);
    return h`<div class="form"><header><button data-ir="b.cerrar:">Cancelar</button><h1>${deTres ? "Botes" : TITULOS[f.que]}</h1>${guarda ? h`<a class="guardar" href="#" data-pide="b.guardar">${boton.split(" ")[0]}</a>` : h`<span style="width:76px"></span>`}</header>
      <main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}
      ${deTres && pestanas.length > 1 ? h`<div class="partes">${pestanas.map(([v, t]) => h`<a data-ir="b.que:${v}" role="button" class="${v === f.que ? "si" : ""}">${t}</a>`)}</div>` : ""}${cuerpo()}
      ${f.fallida ? h`<a class="quitar" href="#" data-pide="b.descartar" style="background:none;color:var(--quitar)">${guarda && f.que !== "editar" ? "No hacerlo" : "Quitar este aviso"}</a>` : ""}</main>${guarda ? h`<div class="pie"><a href="#" data-pide="b.guardar">${boton}</a></div>` : ""}</div>`;
  }

  // Cómo se dice cada apunte, y cuánto sube o baja el bote. Los de la hoja BOTES van siempre en positivo.
  const como = (x) => (x.concepto === "Total corregido" ? "Corregido" : { ajustar: "Total corregido", apartar: "Aportado", gastar: "Gastado", Apartar: x.importe < 0 ? "Devuelto" : "Aportado", Gastar: "Gastado", Pasar: x.importe < 0 ? "Pasado" : "Recibido" }[x.que] || (x.importe < 0 ? "Devuelto" : "Ya lo tenía"));
  const sube = (x) => (x.que === "apartar" ? x.importe : x.que === "gastar" ? -x.importe : x.importe);

  // En la pestaña: la meta, los botones de cada bote y lo apuntado desde el iPhone.
  function acciones(b) {
    if (!b.abierto || (todo().soloVer && !b.meta)) return "";
    const pares = [["gastar", "Gastar"], ...(b.aparta ? [["apartar", "Aportar"]] : []), ...(b.propio && otros(b).length && saldo(b) > 0 ? [["pasar", "Pasar a otro"]] : []), ["ajustar", "Corregir total"], ...(b.propio ? [["cambiar", b.hoja ? "Cambiar" : "Cambiar o borrar"]] : [])];
    const suyos = (b.apuntes || []).slice(0, enteros[b.nombre] ? undefined : VISTOS);
    const lleva = b.meta > 0 ? Math.max(0, Math.min(1, saldo(b) / b.meta)) : null;
    return h`${lleva === null ? "" : h`<div style="margin-top:12px"><div class="fila"><span>Meta: <b>${enLista(b.meta)}</b></span><span class="pct">${Math.floor(lleva * 100)} %</span></div><div class="pista"><i style="width:${(lleva * 100).toFixed(1)}%;background:var(--${lleva < 1 ? "tope" : "verde"})"></i></div><small style="margin-top:6px">${laMeta(saldo(b), b.cadaMes, b.meta, b.para, enLista)}</small></div>`}
      ${todo().soloVer ? "" : botones(b, pares, suyos)}`;
  }
  const DELANTE = ["gastar", "apartar"]; // a la vista en cada bote; lo demás, tras «⋯»
  const boton = (b, [v, t]) => h`<button data-ir="b.${v}:${b.nombre}">${t}</button>`;
  const botones = (b, pares, suyos) => h`${b.propio && b.cadaMes > 0 ? h`<small style="margin-top:8px">${enLista(b.cadaMes)} cada mes, automáticamente</small>` : ""}<div class="opc delante">${pares.filter(([v]) => DELANTE.includes(v)).map((par) => boton(b, par))}<button class="puntos" data-ir="b.mas:${b.nombre}" aria-label="Más opciones de ${b.nombre}" aria-expanded="${String(!!abiertos[b.nombre])}">⋯</button></div>
      ${abiertos[b.nombre] ? h`<div class="opc" style="margin-top:8px">${pares.filter(([v]) => !DELANTE.includes(v)).map((par) => boton(b, par))}</div>` : ""}
      ${suyos.length ? h`<div style="margin-top:8px">${suyos.map((x) => h`<button class="mov" data-ir="b.apunte:${b.nombre}|${x.clave}"><span>${x.concepto || como(x)}<small>${dia(x.dia)}${x.concepto ? ` · ${como(x).toLowerCase()}` : ""}</small></span><b class="${sube(x) > 0 ? "bien" : ""}">${sube(x) > 0 ? "+" : "−"}${enLista(Math.abs(x.importe))}</b><span class="ir">›</span></button>`)}</div>` : ""}
      ${suyos.length < (b.apuntes || []).length ? h`<button class="boton" data-ir="b.todos:${b.nombre}">Ver los ${b.apuntes.length} apuntes ›</button>` : ""}`;
  // Lo que se dice debajo de todos.
  const loQueFalta = () => { const x = todo().falta; return !x ? "" : x.anio ? h`<p class="q" style="margin:0 14px 12px">Preparando ${x.anio} en tu Excel para contar los botes. Puedes seguir usando el panel; si sales, continúa la próxima vez.</p>`
    : h`<div class="aviso">Falta preparar alguna hoja de tu Excel para contar los botes.${x.fallo ? h`<small>${x.fallo}</small>` : ""}<button class="boton" style="display:block" data-ir="b.repasar:">Volver a probar ›</button></div>`; };
  const losIguales = () => todo().iguales || [];
  const juntables = () => todo().juntables || [];
  const primero = () => nombreDe("persona1"); // quien lleva el Excel, que no siempre es quien mira
  const pie = () => h`${loQueFalta()}${todo().cuenta === false ? h`<div class="${todo().ninguna ? "q" : "aviso"}" style="${todo().ninguna ? "margin:0 14px 12px" : ""}">Lo que aportas en ${propios().length === 1 ? `«${propios()[0].nombre}»` : "los botes nuevos"} no cuenta como gasto del mes.${todo().crear === "si" && todo().puedeElegir ? h`<button class="boton" style="display:block" data-ir="b.fila:">Elegir dónde cuenta ›</button>` : ""}</div>` : ""}
    ${hay().length ? "" : h`<section class="hoja"><p class="vacio" style="padding:14px 6px">${todo().soloVer ? "Aún no tenéis botes." : datos().modo === "persona2" ? `${nombreDe("persona2")} aún no tiene botes.` : "Aún no tienes botes."} Sirven para ir guardando para algo: un viaje, el coche, los regalos.</p></section>`}
    ${todo().crear !== "no" ? "" : h`<p class="q" style="margin:0 14px 12px">${todo().soloVer ? "Para aportar o gastar, elige arriba de quién es." : `El primer bote nuevo lo tiene que crear ${primero()} desde su iPhone.`}</p>`}
    ${losIguales().length ? h`<button class="elige" style="width:100%;margin-bottom:12px" data-ir="b.iguales:">Añadir los mismos que ${primero()}</button>` : ""}
    ${juntables().length ? h`<button class="elige" style="width:100%;margin-bottom:12px" data-ir="b.juntar:">Juntar ${juntables().length > 1 ? "estos botes" : "este bote"} con los nuevos</button>` : ""}
    ${puedeCrear() ? h`<button class="elige" style="width:100%;margin-bottom:12px" data-ir="b.crear:">Crear un bote</button>` : ""}`;

  const TOCAR = {
    cerrar, gastar: (n) => abrir("gastar", n), apartar: (n) => abrir("apartar", n), pasar: (n) => { const o = otros(uno(n)); poner({ que: "pasar", bote: n, a: o.length === 1 ? o[0].id : null }); }, ajustar: (n) => poner({ que: "ajustar", bote: n }), crear: () => poner({ que: "nuevo" }), repasar: () => poner({ que: "repasar" }), juntar: () => poner({ que: "juntar" }), iguales: () => poner({ que: "iguales" }), fila: (v) => { if (!v) return poner({ que: "fila" }); f.fila = v; f.error = null; return pintar(); },
    nuevo: () => { const u = usables(); if (!u.length) return poner({ que: "nuevo" }); return abrir("gastar", u.length === 1 && !deViajes(u[0]) ? u[0].nombre : null); },
    cambiar: (n) => { const b = uno(n); poner({ que: "cambiar", bote: n, nombre: n, cadaMes: cifra(b.cadaMes), meta: cifra(b.meta), para: b.para || "" }); },
    todos: (n) => { enteros[n] = true; pintar(); },
    mas: (n) => { abiertos[n] = !abiertos[n]; pintar(); },
    apunte: (v) => {
      const corte = v.lastIndexOf("|"); // el nombre de uno de la hoja BOTES puede llevar otra
      const [bote, clave] = [v.slice(0, corte), v.slice(corte + 1)];
      const b = uno(bote);
      const x = b && b.apuntes.find((a) => a.clave === clave);
      const seCorrige = x && b.propio && !x.deHoja && x.que !== "Pasar";
      poner({ que: seCorrige ? "editar" : "quitar", bote, apunte: clave, deHoja: !!(x && x.deHoja), ...(seCorrige ? { importe: cifra(Math.abs(x.importe)), concepto: x.concepto, dia: x.dia } : {}) });
    },
    // Uno que no se pudo apuntar: vuelve con lo que se escribió y el motivo.
    cola: (clave) => { const x = cola().find((o) => o.clave === clave); if (x) poner({ ...x.pedido, duenio: x.pedido.duenio || "persona1", fila: x.pedido.fila ? String(x.pedido.fila.n || x.pedido.fila) : null, error: x.fallo, fallida: true }); },
    que: (v) => { f.que = v; f.error = null; f.como = null; if (v === "apartar" && f.bote && !elegido().aparta) Object.assign(f, { bote: null, id: null, propio: false }); pintar(); enfocar(); },
    cual: (v) => { const b = uno(v); if (f.que === "gastar" && deViajes(b)) { const mas = { importe: f.importe, comercio: f.concepto, ...deOtro() }; f = null; return viaje(mas); } elegir(v); f.error = null; return pintar(); },
    a: (v) => { f.a = v; f.error = null; pintar(); }, como: (v) => { f.como = v; f.error = null; pintar(); },
  };
  const EN_FORMULARIO = ["que", "cual", "a", "como"];

  function escribir(campo, v) {
    if (!f) return;
    if (campo.startsWith("habia.")) f.habia[losIguales()[campo.slice(6)]] = v;
    else f[campo] = v;
    const importe = campo === "importe" && f.que !== "nuevo" && document.getElementById("b-primero");
    if (importe) importe.style.width = ancho(v);
    const donde = document.getElementById("b-queda");
    if (donde) donde.textContent = queda();
  }

  // Lo que se manda en cada caso: { mal } si falta algo, o { campos, texto }.
  function loPedido(que) {
    const b = elegido();
    const n = leer(f.importe);
    const x = f.apunte ? apunteDe() : null;
    const malo = (campo) => String(f[campo]).trim() && leer(f[campo]) === null;
    const { bote, importe, concepto, nombre, cadaMes, meta, para, a, apunte } = f;
    if (que === "quitar") return { campos: { bote, apunte }, texto: `Borrar de ${bote}: ${x ? justo(Math.abs(x.importe)) : ""}` };
    const elegida = ["nueva", "ninguna"].includes(f.fila) ? f.fila : filas().find((o) => String(o.n) === f.fila);
    if (que === "iguales") {
      const mal = losIguales().find((n) => String(f.habia[n] || "").trim() && leer(f.habia[n]) === null);
      return mal ? { mal: `No entiendo la cantidad de «${mal}».` } : { campos: { habia: f.habia }, texto: `Botes de ${nombreDe(f.duenio)}` };
    }
    if (que === "juntar") return { campos: {}, texto: `Juntar ${juntables().join(" y ")}` };
    if (que === "repasar") return { campos: {}, texto: "Preparar tu Excel para los botes" };
    if (que === "fila") return elegida ? { campos: { fila: elegida }, texto: "Dónde cuenta lo que aportas" } : { mal: "Elige una fila." };
    if (["nuevo", "cambiar"].includes(que)) {
      if (!nombre.trim()) return { mal: "Ponle un nombre." };
      const mal = [["importe", "lo que ya tienes"], ["cadaMes", "lo de cada mes"], ["meta", "la meta"]].find(([c]) => malo(c));
      if (mal) return { mal: `No entiendo la cantidad de ${mal[1]}.` };
      if (para && !leer(meta)) return { mal: "Has puesto para cuándo, pero no la meta." };
      if (que === "nuevo" && eligeFila() && !elegida) return { mal: "Elige dónde cuento lo que aportes." };
      return { campos: { ...(que === "nuevo" ? { importe, ...(eligeFila() ? { fila: elegida } : {}) } : { bote }), nombre: nombre.trim(), cadaMes, meta, para, otros: hay().filter((o) => !o.propio).map((o) => o.nombre) }, texto: que === "nuevo" ? `Bote nuevo · ${nombre.trim()}` : `Cambiar ${bote}` };
    }
    if (!b) return { mal: "Elige un bote." };
    if (que === "borrar") return { campos: { bote }, texto: `Borrar ${bote}` };
    if (que === "cerrar") return !f.como ? { mal: "Elige qué hacer." } : f.como === "pasar" && !a ? { mal: "Elige a qué bote va." } : { campos: { bote, como: f.como, ...(f.como === "pasar" ? { a } : {}) }, texto: `Cerrar ${bote}` };
    if (que === "pasar" && !a) return { mal: "Elige a qué bote va." };
    if (que === "ajustar") return n === null ? { mal: "Pon cuánto hay." } : Math.abs(n - saldo(b)) < 0.005 ? { mal: `En «${bote}» ya hay ${justo(n)}.` } : { campos: { bote, importe, dia: hoy() }, texto: `${bote}: corregir a ${justo(n)}` };
    const inicial = que === "editar" && x && x.que === "Ya lo tenía"; // ese puede quedar en 0
    if (!n && !(inicial && n === 0)) return { mal: "Pon cuánto." };
    if (que === "pasar") return n > saldo(b) + 0.004 ? { mal: `En «${bote}» solo hay ${justo(saldo(b))}.` } : { campos: { bote, importe, a }, texto: `Pasar ${justo(n)} de ${bote}` };
    if (!f.dia || f.dia > hoy()) return { mal: "Pon el día. No puede ser futuro." };
    if (que === "editar") return { campos: { bote, apunte, importe, concepto, dia: f.dia }, texto: `Corregir de ${bote}: ${justo(n)}` };
    return { campos: { bote, importe, concepto, dia: b.propio ? f.dia : f.fallida ? f.dia : hoy() }, texto: `${bote}: ${que === "apartar" ? "aportas" : "gastas"} ${justo(n)}` };
  }

  function pedir(boton) {
    if (!f || f.guardando) return null;
    const { clave } = f;
    const seQuita = boton === "descartar";
    let pedido = null;
    if (!seQuita) {
      const que = boton === "quitar" ? "quitar" : f.que;
      const { mal, campos, texto } = loPedido(que);
      if (mal) { f.error = mal; pintar(); window.scrollTo(0, 0); return null; }
      const b = elegido();
      // El id se guarda al abrir: si falla y mientras tanto se cierra o cambia de nombre, sigue siendo el mismo.
      const suelto = ["nuevo", "fila", "repasar", "juntar"].includes(que);
      const propio = suelto || (!f.deHoja && (f.propio || !!(b && b.propio))); // lo que se apuntó en la hoja BOTES se borra de allí
      pedido = { de: "bote", clave, que, ...(f.duenio === "persona2" ? { duenio: "persona2" } : {}), ...(propio ? { propio: true } : {}), ...(propio && !suelto ? { id: f.id || b.id } : {}), ...campos, texto, ...(propio || que === "iguales" ? { hoy: hoy() } : {}) };
    }
    f.guardando = true;
    // Nunca durante el toque: el enlace tiene que seguir ahí.
    setTimeout(() => { f = null; cola(cola().filter((o) => o.clave !== clave).concat(seQuita ? [] : [{ clave, pedido, fallo: null, espera: null }])); pintar(); window.scrollTo(0, 0); }, 0);
    return `gastos-panel://${seQuita ? "descartar" : "anotar"}/${encodeURIComponent(JSON.stringify(seQuita ? { clave } : pedido))}`;
  }

  return { abierto: () => !!f, escribiendo: () => !!f, ver, acciones, pie, hay: () => usables().length > 0 || puedeCrear(), tocar: (que, v) => { if (TOCAR[que] && (f || !EN_FORMULARIO.includes(que))) TOCAR[que](v); }, escribir, pedir };
}
const ESTILO = `.opc.delante{display:flex;gap:8px;margin-top:12px}.opc.delante button{flex:1}.opc.delante .puntos{flex:0 0 52px;font-size:22px;line-height:1}
`;
module.exports = { botes, ESTILO };

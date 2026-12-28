// panel-formulario.js — la pantalla del panel para apuntar, corregir y clasificar. formulario() viaja como texto dentro del HTML, junto a pagina().
const ESTILO = `
.form header{gap:8px;padding-left:8px}.form header h1{text-align:center;font-size:17px}.form header button,.form header a{padding:0 10px;font-size:16px;color:var(--azul)}.form header .guardar{font-weight:700}
.form main{padding-bottom:calc(env(safe-area-inset-bottom) + 96px)}.cuanto{display:flex;align-items:baseline;justify-content:center;gap:6px;font-size:40px;font-weight:700}.cuanto input{max-width:75%;text-align:right;font-size:40px;font-weight:700}
.form input,.form select{font-family:inherit;color:inherit;background:none;border:0;border-radius:0;outline:0;padding:0;margin:0;min-width:0}.form .que{display:block;width:100%;min-height:44px;font-size:17px;text-align:center;border-top:1px solid var(--linea);margin-top:8px;padding-top:4px}.form ::placeholder{color:var(--tenue);opacity:.7}
.opc{display:grid;grid-template-columns:1fr 1fr;gap:8px}.opc button{min-width:0;min-height:46px;padding:4px 6px;border-radius:var(--radio2);background:var(--pista);font-size:15px;line-height:1.2;text-align:center}.opc:not(.cat) button:last-child:nth-child(odd){grid-column:1/-1}
.cat{grid-template-columns:repeat(3,minmax(0,1fr))}.cat button{min-height:68px;font-size:13px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px}.cat svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cat .emoji{display:flex;align-items:center;height:24px;font-size:22px;line-height:1}
.pie{position:fixed;left:0;right:0;bottom:0;z-index:2;padding:14px 12px calc(env(safe-area-inset-bottom) + 10px);background:linear-gradient(transparent,var(--fondo) 14px)}.form .pie a{display:flex;align-items:center;justify-content:center;max-width:536px;min-height:52px;margin:auto;border-radius:calc(var(--radio2) + 2px);background:var(--accion);color:var(--sobre);font-size:17px;font-weight:700}
.sitios{display:flex;gap:8px;overflow-x:auto;margin:0 -12px 12px;padding:0 12px;scrollbar-width:none}.sitios button{flex:none;min-height:44px;max-width:60vw;padding:0 14px;border-radius:22px;background:var(--hoja);font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sitios .si{background:var(--tinta);color:var(--hoja);font-weight:600}
.opc .si{background:var(--tinta);color:var(--hoja);font-weight:600}
.ajuste{display:flex;align-items:center;gap:10px;min-height:48px;font-size:15px;width:100%;border-top:1px solid var(--linea)}.ajuste:first-of-type{border:0}.ajuste>:first-child{flex:1}.ajuste input,.ajuste select{font-size:17px;font-weight:600;text-align:right;min-height:44px}.ajuste input{width:6em}.ajuste .paso{margin:6px 0;min-width:44px;min-height:44px;border-radius:calc(var(--radio2) - 2px);background:var(--pista);text-align:center;font-size:20px}.ajuste .paso+b{min-width:24px;text-align:center}
.tic{width:50px;height:30px;border-radius:15px;padding:2px;background:var(--apagado)}.tic::before{content:"";display:block;width:26px;height:26px;border-radius:13px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3)}.tic.si{background:var(--verde)}.tic.si::before{margin-left:20px}.partido:empty,#a-nota:empty{display:none}.partido{margin:10px 0 0;font-size:15px;font-weight:600;min-height:21px;font-variant-numeric:tabular-nums}
.fallo{background:var(--peligro);color:#fff}.quitar{display:block;width:100%;min-height:48px;text-align:center;color:var(--quitar);font-weight:600}a.quitar{display:flex;align-items:center;justify-content:center;border-radius:var(--radio2);background:var(--peligro);color:#fff}
`;

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
function formulario({ h, justo, datos, pintar, linea, icono, est }) {
  let f = null; // lo escrito
  let marcas = null; // en la lista, los que se van a eliminar juntos
  let borrando = 0;
  let malLista = null;
  let lista = false; // la de los que no tienen categoría
  let listaMes = null; // la de un mes entero, para eliminar varios de él: «2026-11»
  let numero = 0;
  let arriba = 0; // por dónde iba la página al abrirlo
  const hay = () => datos().apuntar;
  const sinCategoria = () => Object.entries(datos().formas).filter(([, p]) => !p.categoria || p.sinCambio); // los que hay que revisar: sin categoría, o sin el cambio a euros
  const esCasa = () => !!hay().otro && hay().casa.includes(f.categoria);
  const esIngreso = () => f.categoria === hay().ingreso;
  const viaje = () => (f.categoria === (hay().deViajes || "Viajes") && hay().viajes[f.moneda]) || null;
  const opcion = () => (esCasa() ? "casa" : esIngreso() && f.opcion !== "suyo" ? "todo" : f.opcion);
  const valor = (texto) => { try { return Math.abs(parseNumero(texto)); } catch (e) { return null; } };
  const cifra = (n) => (f.moneda === "EUR" ? justo(n) : `${formatoNumero(n, Math.abs(n % 1) < 0.005 ? 0 : 2)}\u00a0${f.moneda}`);
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`; // el del texto, para que quede centrado con su €
  const deTexto = (n) => (n ? formatoNumero(Math.abs(n), Math.abs(n % 1) < 0.005 ? 0 : 2) : "");

  function lo() {
    const o = opcion();
    return { importe: f.importe, devolucion: f.devolucion, comercio: f.comercio, moneda: f.moneda, ...(f.moneda !== "EUR" ? { cambio: f.cambio } : {}), categoria: f.categoria,
      reparto: Object.assign({ opcion: o }, o === "varios" ? { personas: f.personas, conOtro: !!hay().otro && f.conOtro } : o === "fija" ? { miParte: f.miParte } : {}), partida: viaje() ? f.partida : null, meses: f.meses };
  }

  const ponerReparto = (r) => { f.opcion = r.opcion === "casa" ? "todo" : r.opcion; if (r.opcion === "varios") Object.assign(f, { personas: r.personas, conOtro: r.conOtro }); if (r.opcion === "fija") f.miParte = deTexto(r.miParte); };
  function ponerCategoria(c) {
    f.categoria = c;
    if (!f.tocado) ponerReparto(hay().habitual[c] || { opcion: "todo" });
  }

  function abrir(id, puesto) {
    if (!f && !lista) arriba = window.scrollY;
    const p = id ? datos().formas[id] : { comercio: "", importe: null, moneda: "EUR", categoria: null, sugerida: null, reparto: null, partida: null, enMeses: true };
    if (!p) return;
    f = { n: ++numero, id: id || null, pendiente: !!id && !p.categoria, sinCambio: !!p.sinCambio, cambio: p.cambio ? deTexto(p.cambio) : "", fecha: p.fecha, importe: deTexto(p.importe), devolucion: p.importe < 0, comercio: p.comercio, moneda: p.moneda, categoria: p.categoria, opcion: "todo", personas: 3, conOtro: true, miParte: "", partida: p.partida,
      meses: 1, enMeses: p.enMeses, tocado: false, mas: p.importe < 0, borrar: false, guardando: false, error: null };
    if (p.reparto && p.categoria) ponerReparto(p.reparto);
    f.tocado = !!p.categoria && f.opcion !== "todo";
    f.antes = Object.assign(lo(), p.categoria ? {} : { categoria: null, reparto: null });
    if (!p.categoria && p.sugerida) {
      ponerCategoria(p.sugerida);
      if (p.reparto) ponerReparto(p.reparto);
    }
    if (puesto) { // lo que ya se sabe de uno nuevo
      if (puesto.categoria) ponerCategoria(puesto.categoria);
      if (puesto.deOtro && hay().otro) Object.assign(f, { opcion: "suyo", tocado: true });
      Object.assign(f, { primeras: puesto.primeras, importe: puesto.importe || "", comercio: puesto.comercio || "" });
    }
    pintar();
    window.scrollTo(0, 0);
    const campo = !f.importe && document.getElementById("f-importe");
    if (campo) campo.focus();
  }

  // Apuntar sin abrir el formulario (los botones de Inicio): el mismo pedido que daría al abrirlo y guardar, con el reparto de siempre.
  // null si le falta algo que hay que elegir, como la partida de un viaje.
  function directo({ categoria, comercio, importe }) {
    if (f) return null;
    const n = ++numero;
    f = { n, id: null, importe: deTexto(importe), devolucion: false, comercio, moneda: "EUR", categoria: null, opcion: "todo", personas: 3, conOtro: true, miParte: "", partida: null, meses: 1, tocado: false };
    ponerCategoria(categoria);
    const falta = !valor(f.importe) || (viaje() && !f.partida) || (opcion() === "fija" && valor(f.miParte) === null);
    const pedido = Object.assign({ n }, lo());
    f = null;
    return falta ? null : { n, url: `gastos-panel://guardar/${encodeURIComponent(JSON.stringify(pedido))}` };
  }

  // Uno que se apunta solo cada mes. x: el que se cambia, o null si es nuevo.
  function abrirFijo(x) {
    abrir(null, x ? { categoria: x.categoria, importe: deTexto(x.importe), comercio: x.comercio } : null);
    if (x) {
      ponerReparto(x.forma);
      Object.assign(f, { moneda: x.moneda, tocado: true });
    }
    f.fijo = { id: x ? x.id : null, dia: String(x ? x.dia : new Date().getDate()), este: false, igualmente: false };
    pintar();
  }

  function cerrar() {
    f = null;
    lista = false;
    listaMes = null;
    marcas = null;
    pintar();
    window.scrollTo(0, arriba);
  }

  function revisar() {
    const pendientes = sinCategoria();
    if (pendientes.length === 1) return abrir(pendientes[0][0]);
    arriba = window.scrollY;
    lista = true;
    pintar();
    window.scrollTo(0, 0);
  }

  // Lo que toca a cada uno, con lo que se va escribiendo.
  function partes() {
    const total = valor(f.importe);
    if (!total || esIngreso()) return "";
    const s = f.devolucion ? -1 : 1;
    const { otro } = hay();
    const o = opcion();
    if (o === "casa") return `De la casa, mitad cada uno: ${cifra((s * total) / 2)}`;
    if (o === "suyo") return `${otro} ${cifra(s * total)}`;
    if (o === "todo") return "";
    const mia = o === "medias" ? total / 2 : o === "varios" ? total / f.personas : valor(f.miParte);
    if (mia === null) return "";
    return `Tú ${cifra(s * mia)}${otro && (o === "medias" || (o === "varios" && f.conOtro)) ? ` · ${otro} ${cifra(s * mia)}` : ""}`;
  }

  const opciones = (que, pares, elegida) => h`<div class="opc">${pares.map(([v, t]) => h`<button data-ir="f.${que}:${v}" class="${v === elegida ? "si" : ""}" aria-pressed="${String(v === elegida)}">${t}</button>`)}</div>`;
  // primeras: las de la barra del widget que se ha tocado.
  const casillas = (todas) => h`<div class="opc cat">${todas.map((c) => h`<button data-ir="f.categoria:${c}" class="${c === f.categoria ? "si" : ""}" aria-pressed="${String(c === f.categoria)}">${icono(c)}<span>${c}</span></button>`)}</div>`;
  const tic = (que, texto, puesto) => h`<button class="ajuste" data-ir="f.${que}:" role="checkbox" aria-checked="${String(puesto)}"><span>${texto}</span><span class="tic ${puesto ? "si" : ""}"></span></button>`;

  // Los sitios de siempre: ponen de un toque qué es, la categoría y el reparto. Solo en uno nuevo.
  function losSitios() {
    if (f.id || f.fijo) return "";
    const suyos = (hay().sitios || []).map((s, i) => [s, i]).filter(([s]) => !(f.primeras || []).length || f.primeras.includes(s.categoria));
    return suyos.length ? h`<div class="sitios">${suyos.map(([s, i]) => h`<button data-ir="f.sitio:${i}" class="${s.comercio === f.comercio ? "si" : ""}">${s.comercio}</button>`)}</div>` : "";
  }
  function ponerSitio(i) {
    const s = hay().sitios[i];
    f.comercio = s.comercio;
    f.categoria = s.categoria;
    ponerReparto(s.forma);
    f.tocado = true;
    if (!f.importe || f.importe === f.delSitio) f.importe = f.delSitio = deTexto(s.importe); // el escrito no se toca
  }

  // «≈ 41 €»: lo que son en euros, con el cambio escrito o, si no, el último del BCE que se supo.
  function aEuros() {
    if (!f || f.moneda === "EUR") return "";
    const total = valor(f.importe);
    if (!total) return "";
    const suyo = valor(f.cambio);
    const sabido = (hay().cambios || {})[f.moneda];
    const c = suyo || (sabido && sabido.cambio);
    if (!c) return "Se pasará a euros con el cambio del BCE al guardar";
    return `≈ ${justo(((f.devolucion ? -1 : 1) * Math.round((total / c) * 100)) / 100)}${suyo ? "" : " con el cambio del BCE"}`;
  }

  // Los que no tienen categoría. Con marcas, para eliminar varios a la vez.
  function verLista(aviso) {
    const suyos = sinCategoria();
    if (marcas) marcas = marcas.filter((id) => suyos.some(([suyo]) => suyo === id));
    const filas = suyos.map(([id, p]) => (marcas ? h`<button class="mov" data-ir="f.marca:${id}" role="checkbox" aria-checked="${String(marcas.includes(id))}"><span>${p.comercio}</span><b>${p.importe === null ? "¿importe?" : p.moneda === "EUR" ? justo(p.importe) : `${formatoNumero(p.importe, 2)} ${p.moneda}`}</b><span class="tic ${marcas.includes(id) ? "si" : ""}"></span></button>` : linea(id, p)));
    return h`<div class="form"><header><button data-ir="f.${marcas ? "marcar" : "cerrar"}:">${marcas ? "Cancelar" : "Cerrar"}</button><h1>${marcas ? "Eliminar varios" : suyos.every(([, p]) => p.categoria) ? "Sin cambio" : suyos.some(([, p]) => p.categoria) ? "Por revisar" : "Sin categoría"}</h1><span style="width:64px"></span></header><main>${malLista ? h`<div class="aviso fallo" role="alert">${malLista}</div>` : ""}${aviso}
      <section class="hoja">${suyos.length ? filas : h`<p class="q">${datos().leyendo ? "Leyendo tu Excel…" : "No queda ninguno."}</p>`}</section>
      ${suyos.length > 1 && !marcas ? h`<button class="quitar" data-ir="f.marcar:">Eliminar varios</button>` : ""}
      ${marcas && marcas.length ? h`<p class="q" style="margin:0 14px 10px">Se borrarán de tu Excel y dejarán de contar.</p><a class="quitar" href="#" data-pide="varios">Eliminar ${marcas.length}</a>` : ""}</main></div>`;
  }

  // Los de un mes que se pueden tocar (los de este mes y el pasado), para marcar los que se van a eliminar juntos.
  const delMes = () => ((datos().mes.meses.find((m) => m.mes === listaMes) || {}).movimientos || []).filter((x) => x.editable);
  function verListaMes(aviso) {
    const suyos = delMes();
    marcas = (marcas || []).filter((id) => suyos.some((x) => x.id === id));
    const fila = (x) => h`<button class="mov" data-ir="f.marca:${x.id}" role="checkbox" aria-checked="${String(marcas.includes(x.id))}"><span>${x.dia} · ${x.comercio}</span><b>${x.moneda === "EUR" ? justo(x.total) : `${formatoNumero(x.total, 2)} ${x.moneda}`}</b><span class="tic ${marcas.includes(x.id) ? "si" : ""}"></span></button>`;
    return h`<div class="form"><header><button data-ir="f.cerrar:">Cancelar</button><h1>Eliminar varios</h1><span style="width:64px"></span></header><main>${malLista ? h`<div class="aviso fallo" role="alert">${malLista}</div>` : ""}${aviso}
      <section class="hoja">${suyos.length ? suyos.map(fila) : h`<p class="q">${datos().leyendo ? "Leyendo tu Excel…" : "No hay ninguno que se pueda eliminar."}</p>`}</section>
      ${marcas.length ? h`<p class="q" style="margin:0 14px 10px">Se borrarán de tu Excel y dejarán de contar.</p><a class="quitar" href="#" data-pide="varios">Eliminar ${marcas.length}</a>` : h`<p class="q" style="margin:0 14px">Toca los que quieras eliminar.</p>`}</main></div>`;
  }

  function revisarMes(mes) {
    arriba = window.scrollY;
    listaMes = mes;
    marcas = [];
    pintar();
    window.scrollTo(0, 0);
  }

  function ver(aviso) {
    if (listaMes && !f) return verListaMes(aviso);
    if (lista && !f) return verLista(aviso);
    const { otro, categorias, ingreso, partidas, monedas, maximoMeses } = hay();
    // Delante, las del widget que se ha tocado; después, las que la persona quiere primero (estilo.primero, con los nombres de siempre).
    const mias = est().primero.map((p) => categorias.find((c) => c === p || (hay().eran || {})[c] === p)).filter(Boolean);
    const suyas = [...new Set((f.primeras || []).concat(mias))];
    const todas = suyas.concat(categorias.filter((c) => !suyas.includes(c)), (!f.id && !f.fijo) || f.categoria === ingreso ? [ingreso] : []);
    const o = opcion();
    const repartos = esIngreso() ? (otro ? [["todo", "Mío"], ["suyo", `De ${otro}`]] : [])
      : [["todo", "Todo mío"], ...(otro ? [["medias", `A medias con ${otro}`], ["suyo", `Todo de ${otro}`]] : []), ["varios", "Entre varios"], ["fija", "Pongo mi parte"]];
    return h`<div class="form"><header><button data-ir="f.cerrar:">Cancelar</button><h1>${f.fijo ? "Gasto fijo" : !f.id ? "Nuevo gasto" : f.pendiente ? "¿Qué es?" : f.sinCambio ? "Poner el cambio" : "Corregir gasto"}</h1><a class="guardar" id="f-guardar" href="#" data-pide="guardar">${f.guardando ? "Guardando…" : f.id || f.fijo ? "Guardar" : "Apuntar"}</a></header>
      <main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}
      <section class="hoja"><label class="cuanto"><input id="f-importe" data-campo="importe" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Importe" style="width:${ancho(f.importe)}" value="${f.importe}"><span>${f.moneda === "EUR" ? "€" : f.moneda}</span></label>
        <input class="que" data-campo="comercio" autocomplete="off" placeholder="Qué es (opcional)" aria-label="Qué es" value="${f.comercio}">${f.devolucion ? h`<small style="text-align:center">Devolución: se resta</small>` : ""}</section>${losSitios()}
      <section class="hoja"><h2>Categoría</h2>${casillas(todas)}
        ${viaje() ? h`<h2 style="margin-top:16px">${viaje()}: ¿qué partida?</h2>${opciones("partida", partidas.map((c) => [c, c]), f.partida)}` : ""}</section>
      ${f.categoria && (o === "casa" || repartos.length) ? h`<section class="hoja"><h2>${esIngreso() ? "De quién es" : "Cómo se reparte"}</h2>${o === "casa" ? "" : opciones("opcion", repartos, o)}
        ${o === "varios" ? h`<div style="height:8px"></div><div class="ajuste"><span>Cuántos sois contigo</span><button class="paso" data-ir="f.personas:-1" aria-label="Uno menos">−</button><b>${f.personas}</b><button class="paso" data-ir="f.personas:1" aria-label="Uno más">+</button></div>${otro ? tic("conOtro", `${otro} está entre ellos`, f.conOtro) : ""}` : ""}
        ${o === "fija" ? h`<div style="height:8px"></div><label class="ajuste"><span>Tu parte</span><input data-campo="miParte" inputmode="decimal" autocomplete="off" placeholder="0" value="${f.miParte}"></label>` : ""}
        <p class="partido" id="f-partes" style="${o === "casa" ? "margin:0" : ""}">${partes() || (o === "casa" ? "De la casa, mitad cada uno" : "")}</p></section>` : ""}
      ${f.moneda !== "EUR" && !f.fijo ? h`<section class="hoja">${f.sinCambio ? h`<p class="q" style="margin:0 0 8px">No he podido pedirle el cambio al BCE. Ponlo tú: cuántos ${f.moneda} son 1 €.</p>` : ""}<label class="ajuste"><span>Cambio (${f.moneda} por 1 €)</span><input id="f-cambio" data-campo="cambio" inputmode="decimal" autocomplete="off" placeholder="${(hay().cambios || {})[f.moneda] ? `${formatoNumero(hay().cambios[f.moneda].cambio, 4).replace(/,?0+$/, "")} (BCE)` : "el del BCE"}" value="${f.cambio}"></label><p class="partido" id="f-euros" style="margin:8px 0 0">${aEuros()}</p></section>` : ""}
      ${f.fijo ? h`<section class="hoja"><label class="ajuste"><span>Qué día del mes</span><input data-campo="dia" inputmode="numeric" autocomplete="off" maxlength="2" value="${f.fijo.dia}"></label>${f.fijo.id ? "" : tic("este", "Si ese día ya ha pasado, apuntar también el de este mes", f.fijo.este)}
        <p class="q" style="margin:4px 0 0">${f.fijo.id ? "Los cambios valen para los próximos meses. " : ""}Con 31, en los meses cortos será el último día.</p></section>` : f.mas ? h`<section class="hoja">${tic("devolucion", "Es una devolución", f.devolucion)}
        ${f.id ? "" : h`<label class="ajuste"><span>Moneda</span><select data-campo="moneda">${monedas.map((m) => h`<option ${m === f.moneda ? "selected" : ""}>${m}</option>`)}</select></label>`}
        ${f.enMeses && f.moneda === "EUR" ? h`<label class="ajuste"><span>Repartir en varios meses</span><select data-campo="meses">${Array.from({ length: maximoMeses }, (_, i) => h`<option value="${i + 1}" ${f.meses === i + 1 ? "selected" : ""}>${i ? `${i + 1} meses` : "No"}</option>`)}</select></label>` : ""}</section>`
        : h`<button class="boton" data-ir="f.mas:" style="padding:0 6px">Devolución${f.id ? "" : ", otra moneda"}${f.enMeses && f.moneda === "EUR" ? ", varios meses" : ""} ›</button>`}
      ${f.fijo && f.fijo.id ? h`<a class="quitar" href="#" data-pide="quitarFijo" style="background:none;color:var(--quitar)">Quitar este gasto fijo</a>` : !f.id ? "" : f.borrar ? h`<section class="hoja"><p style="margin:0 0 12px">¿Eliminar este gasto? Se borrará de tu Excel y dejará de contar.</p><a class="quitar" href="#" data-pide="eliminar">Eliminar</a><button class="quitar" style="color:inherit" data-ir="f.borrar:">No, dejarlo</button></section>` : h`<button class="quitar" data-ir="f.borrar:">Eliminar gasto</button>`}</main><div class="pie"><a id="f-guardar2" href="#" data-pide="guardar">${f.guardando ? "Guardando…" : f.id || f.fijo ? "Guardar" : "Apuntar"}</a></div></div>`;
  }

  const TOCAR = {
    cerrar, marcar: () => { marcas = marcas ? null : []; }, marca: (id) => { marcas = marcas.includes(id) ? marcas.filter((x) => x !== id) : marcas.concat([id]); }, mas: () => { f.mas = true; }, borrar: () => { f.borrar = !f.borrar; }, devolucion: () => { f.devolucion = !f.devolucion; }, conOtro: () => { f.conOtro = !f.conOtro; }, este: () => { f.fijo.este = !f.fijo.este; },
    categoria: ponerCategoria, sitio: ponerSitio, partida: (v) => { f.partida = v; }, opcion: (v) => { f.opcion = v; f.tocado = true; }, personas: (v) => { f.personas = Math.max(2, Math.min(30, f.personas + Number(v))); f.tocado = true; },
  };
  function tocar(que, v) {
    if (que === "cerrar") return cerrar();
    if (f) f.error = null;
    malLista = null;
    TOCAR[que](v);
    pintar();
    const campo = que === "sitio" && !f.importe && document.getElementById("f-importe"); // solo falta eso
    if (campo) campo.focus();
  }

  function escribir(campo, v) {
    if (!f) return;
    if (campo === "dia") { f.fijo.dia = v; return; }
    f[campo] = campo === "meses" ? Number(v) : v;
    if (campo === "moneda") {
      if (hay().viajes[v] && !f.categoria && hay().categorias.includes(hay().deViajes || "Viajes")) ponerCategoria(hay().deViajes || "Viajes");
      if (v !== "EUR") f.meses = 1;
      pintar();
    }
    const importe = campo === "importe" && document.getElementById("f-importe");
    if (importe) importe.style.width = ancho(v);
    const donde = document.getElementById("f-partes");
    if (donde) donde.textContent = partes();
    const euros = document.getElementById("f-euros");
    if (euros) euros.textContent = aEuros();
  }

  const falta = (texto) => { f.error = texto; f.guardando = false; pintar(); window.scrollTo(0, 0); };

  // Lo que se pide al script, o null si no se puede o no hace falta. Al corregir solo va lo que se ha cambiado.
  function pedir(que) {
    if (que === "varios") {
      if (borrando) return null;
      borrando = ++numero;
      return `gastos-panel://guardar/${encodeURIComponent(JSON.stringify({ n: borrando, varios: marcas }))}`;
    }
    if (!f || f.guardando) return null;
    let pedido = { n: f.n };
    if (que === "quitarFijo") {
      const { id } = f.fijo;
      setTimeout(cerrar, 0);
      return `gastos-panel://ajuste/${encodeURIComponent(JSON.stringify({ que: "quitarFijo", id, clave: "fijo" }))}`;
    }
    if (que === "guardar") {
      const todo = lo();
      if (!valor(f.importe)) return falta("Falta el importe."), null;
      if (!f.categoria) return falta("Elige una categoría."), null;
      if (viaje() && !f.partida) return falta("Elige la partida del viaje."), null;
      if (opcion() === "fija" && valor(f.miParte) === null) return falta("Falta tu parte."), null;
      if (f.fijo) {
        const dia = Number(f.fijo.dia);
        if (!(Number.isInteger(dia) && dia >= 1 && dia <= 31)) return falta("El día tiene que ser del 1 al 31."), null;
        Object.assign(pedido, todo, { fijo: Object.assign({}, f.fijo) });
      } else if (f.id) {
        const cambia = Object.keys(todo).filter((k) => JSON.stringify(todo[k]) !== JSON.stringify(f.antes[k]));
        if (!cambia.length) return cerrar(), null;
        if (cambia.includes("importe") || cambia.includes("devolucion")) cambia.push("importe", "devolucion"); // van juntos: el signo es del importe
        pedido = Object.assign(pedido, { id: f.id }, Object.fromEntries(Object.keys(todo).filter((k) => cambia.includes(k)).map((k) => [k, todo[k]])));
      } else Object.assign(pedido, todo);
    } else pedido.id = f.id;
    f.guardando = true;
    for (const id of ["f-guardar", "f-guardar2"]) { // sin repintar: el enlace que se está pulsando tiene que seguir ahí
      const boton = document.getElementById(id);
      if (boton) boton.textContent = "Guardando…";
    }
    return `gastos-panel://${que}/${encodeURIComponent(JSON.stringify(pedido))}`;
  }

  // Ya está guardado: se cierra. Si venía de la lista y quedan más, se vuelve a ella.
  function guardado(n) {
    if (borrando && borrando === n) {
      borrando = 0;
      marcas = null;
      listaMes = null;
      lista = lista && sinCategoria().length > 0;
      return true;
    }
    if (!f || f.n !== n) return false;
    f = null;
    lista = lista && sinCategoria().length > 0;
    return true;
  }

  return { directo, numero: () => ++numero, abierto: () => !!f || lista || !!listaMes, escribiendo: () => !!f, ver, abrir, abrirFijo, revisar, revisarMes, subir: () => window.scrollTo(0, lista || listaMes ? 0 : arriba), tocar, escribir, pedir, guardado, fallo: (texto, yaCuenta) => { if (borrando) { borrando = 0; malLista = texto; pintar(); return; } if (f && f.fijo && yaCuenta) f.fijo.igualmente = true; if (f) falta(texto); } };
}
module.exports = { ESTILO, formulario };

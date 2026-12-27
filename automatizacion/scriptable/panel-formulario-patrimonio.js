// panel-formulario-patrimonio.js — la pestaña del patrimonio y sus pantallas: añadir algo, cambiar cuánto vale, borrarlo. patrimonio() viaja como texto
// dentro del HTML, junto a pagina(). Los datos, de gastos-patrimonio.js.

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
function patrimonio({ h, justo, euros, datos, personas, pintar, dia, de, cola, estado, lineas, est }) {
  const VISTOS = 6;
  let f = null; // lo escrito
  let numero = 0;
  let arriba = 0;
  let todos = false; // todos sus valores a la vista
  const todo = () => datos().patrimonio || { cosas: [], partes: [], puntos: [], total: 0 };
  const gente = () => datos().otros.filter((o) => o.modo !== "juntos");
  const quien = (modo) => (gente().find((o) => o.modo === modo) || {}).nombre;
  const nombre = (c) => (c.valores && datos().modo === "juntos" ? `${c.nombre} · ${quien(c.de)}` : c.nombre); // de los dos: se dice de quién es
  const una = (id) => todo().cosas.find((c) => c.id === id);
  const leer = (texto) => { try { return String(texto).trim() ? Math.abs(parseNumero(String(texto))) : null; } catch (e) { return null; } };
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`;
  const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
  const cifra = (n) => formatoNumero(n, n % 1 ? 2 : 0).replace(/\./g, "");
  const conAnio = (d) => `${dia(d)} ${d.slice(0, 4)}`;

  function poner(lo) {
    if (!f) arriba = window.scrollY;
    f = Object.assign({ clave: `p${Date.now()}-${++numero}`, que: "nuevo", cosa: null, apunte: null, nombre: "", valor: "", debe: false, dia: hoy() }, lo);
    todos = false;
    pintar();
    window.scrollTo(0, 0);
    const campo = document.getElementById("p-primero");
    if (campo && !campo.value) campo.focus();
  }
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }

  // ---- La pestaña
  const DE_DONDE = { liquido: "al empezar este mes, según tu Excel", dinero: "al empezar este mes, según tu Excel", inversiones: "lo que valen ahora" };
  function dibujo(x) {
    const p = x.puntos;
    if (p.length < 2) return h`<p class="q" style="margin:0">La gráfica sale con dos días. Si sabes cuánto valía antes, toca su nombre y ponlo con ese día.</p>`;
    const cual = (i) => (x.porMeses ? de(p[i].dia.slice(0, 7)) : dia(p[i].dia));
    const lee = (i) => { const k = i === null ? p.length - 1 : i; return h`${cual(k)}: <b>${euros(p[k].total)}</b>`; };
    const anios = p.map((q, i) => [i, q.dia]).filter(([i, d]) => i > 1 && d.slice(5, 7) === "01" && i < p.length - 2).map(([i, d]) => [i, d.slice(0, 4)]);
    const extremos = [[0, cual(0)], [p.length - 1, cual(p.length - 1)]];
    return lineas("patrimonio", { series: [{ color: "azul", valores: p.map((q) => q.total) }], abajo: x.porMeses && anios.length ? anios.filter((_, k) => !(k % Math.ceil(anios.length / 6))) : extremos, lee });
  }
  const lista = () => h`${personas()}${lasCosas()}`;
  const todas = () => todo().partes.concat(todo().cosas);
  // Los recuadros de la pestaña: cuáles y en qué orden, lo elige quien mira (panel-estilo).
  const piezas = {
    total: () => {
      const v = todo();
      const cosas = todas();
      const elegida = cosas.length > 1 && cosas.find((c) => c.id === estado.cosa);
      const x = elegida || v;
      const debo = cosas.filter((c) => c.valor < 0).reduce((n, c) => n - c.valor, 0);
      return h`<section class="hoja">${cosas.length > 1 ? h`<div class="chips">${[["", "Todo"], ...cosas.map((c) => [c.id, nombre(c)])].map(([id, t]) => h`<button data-ir="p.ver:${id}" class="${id === (elegida ? elegida.id : "") ? "si" : ""}">${t}</button>`)}</div>` : ""}
        <div class="gr">${euros(elegida ? elegida.valor : v.total)}</div><small style="margin-bottom:10px">${elegida ? (elegida.valores ? `valor del ${conAnio(elegida.valores[0].dia)}` : DE_DONDE[elegida.id]) : debo ? `${euros(v.total + debo)} menos ${euros(debo)} de deudas` : datos().modo === "juntos" ? "todo lo que tenéis" : datos().otros.length && datos().modo !== datos().otros[0].modo ? `todo lo que tiene ${quien(datos().modo)}` : "todo lo que tienes"}</small>${dibujo(x)}</section>`;
    },
    lista: () => {
      const cosas = todas();
      const mayor = Math.max(...cosas.map((c) => Math.abs(c.valor)), 1);
      return h`<section class="hoja"><h2>Una a una</h2>${cosas.slice().sort((a, b) => b.valor - a.valor).map((c) => h`<button class="barra" data-ir="${c.valores ? `p.cambiar:${c.id}` : `pestana:${c.id === "inversiones" && datos().inversiones ? "inversiones" : "anio"}`}"><span class="fila"><span>${nombre(c)}${c.valor < 0 && c.valores ? h` <span class="q">lo debes</span>` : ""}</span><b class="${c.valor < 0 ? "mal" : ""}">${euros(c.valor)}</b></span><span class="pista" style="display:block"><i style="width:${((Math.abs(c.valor) / mayor) * 100).toFixed(1)}%;background:var(--${c.valor < 0 ? "rojo" : c.valores ? "tope" : "verde"})"></i></span></button>`)}</section>`;
    },
  };
  function lasCosas() {
    const v = todo();
    const invita = v.cosas.length ? "" : h`<section class="hoja vacio">Añade lo demás que tienes, con el nombre y el valor que quieras: un piso, un coche…${v.crear ? h`<button class="elige" style="width:100%;margin-top:16px" data-ir="p.nuevo:">Añadir lo primero</button>` : gente().length ? ` Lo primero lo tiene que añadir ${quien("persona1")} desde su iPhone.` : ""}</section>`;
    if (!todas().length) return invita;
    return h`${est().recuadros.patrimonio.map((r) => piezas[r]())}
      ${invita}<p class="q" style="margin:0 14px">${v.partes.length ? `En ${est().ingresos || est().pareja !== "rojo-verde" ? "el color de los ingresos" : "verde"}, lo que sale solo del Excel. ` : "Aún no cuento el dinero: no lo he leído en el Excel. "}${v.cosas.length ? "Lo que añades tú no cambia tu dinero total ni tus gastos: toca algo para cambiar cuánto vale." : ""}</p>`;
  }

  // ---- Las pantallas
  const valorEn = () => h`<label class="cuanto"><input id="${f.que === "nuevo" ? "p-valor" : "p-primero"}" data-campo="p.valor" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Valor" style="width:${ancho(f.valor)}" value="${f.valor}"><span>€</span></label>`;
  const deQuien = () => (f.que === "nuevo" && gente().length ? h`<section class="hoja"><h2>¿De quién es?</h2><div class="opc" style="grid-template-columns:1fr 1fr">${gente().map((o) => h`<button data-ir="p.duenio:${o.modo}" class="${o.modo === f.duenio ? "si" : ""}" aria-pressed="${String(o.modo === f.duenio)}">${o.nombre}</button>`)}</div></section>` : "");
  const datosDe = () => h`${deQuien()}<section class="hoja"><label class="ajuste"><span>Nombre</span><input ${f.que === "nuevo" ? h`id="p-primero"` : ""} data-campo="p.nombre" autocomplete="off" maxlength="40" placeholder="Piso" value="${f.nombre}"></label></section>
      <section class="hoja"><div class="opc" style="grid-template-columns:1fr 1fr">${[["", "Lo tengo"], ["si", "Lo debo"]].map(([v, t]) => h`<button data-ir="p.debe:${v}" class="${!!v === f.debe ? "si" : ""}" aria-pressed="${String(!!v === f.debe)}">${t}</button>`)}</div>${valorEn()}
        <label class="ajuste"><span>Día</span><input type="date" data-campo="p.dia" max="${hoy()}" value="${f.dia}"></label></section>`;
  const preguntar = (texto, boton) => h`<section class="hoja"><p style="margin:0 0 12px">${texto}</p><a class="quitar" href="#" data-pide="p.guardar">${boton}</a><button class="quitar" style="color:inherit" data-ir="p.cerrar:">No, dejarlo</button></section>`;

  function cuerpo() {
    if (f.que === "nuevo") return h`${todo().cosas.length ? "" : h`<div class="aviso">La primera vez, tu Excel cambia un poco.<small>Se guarda antes una copia y se le añade una pestaña, «Patrimonio». Tarda un poco.</small></div>`}${datosDe()}<p class="q" style="margin:0 14px 12px">No cambia tu dinero total ni tus gastos. Si ya lo tenías, pon desde qué día: así la gráfica no da un salto.</p>`;
    if (f.que === "borrar") return preguntar(`¿Borrar «${f.nombre}» con todos sus valores? Queda como si no hubiera existido, y no se puede deshacer. Si ${una(f.cosa) && una(f.cosa).valor < 0 ? "ya lo has pagado" : "lo has vendido"}, mejor pon 0: así se conserva en la gráfica.`, "Borrar");
    const c = una(f.cosa);
    if (f.que === "quitar") { const x = c && c.valores.find((o) => o.clave === f.apunte); return preguntar(x ? `¿Borrar que el ${conAnio(x.dia)} ${x.valor < 0 ? "debías" : "valía"} ${justo(Math.abs(x.valor))}?` : "Ese valor ya no está.", "Borrar ese valor"); }
    const valores = c ? c.valores : [];
    const vistos = valores.slice(0, todos ? undefined : VISTOS);
    return h`${datosDe()}<p class="q" style="margin:0 14px 12px">Lo de antes se queda en la gráfica. Si ${f.debe ? "ya lo has pagado" : "lo has vendido"}, pon 0.</p>
      ${valores.length > 1 ? h`<section class="hoja"><h2>Hasta ahora</h2>${vistos.map((x) => h`<button class="mov" data-ir="p.quitar:${x.clave}"><span>${conAnio(x.dia)}</span><b>${justo(x.valor)}</b><span class="ir">›</span></button>`)}${vistos.length < valores.length ? h`<button class="boton" data-ir="p.todos:">Ver los ${valores.length} ›</button>` : ""}</section>` : ""}
      ${c ? h`<button class="quitar" data-ir="p.borrar:">Borrar «${c.nombre}»</button>` : ""}`;
  }
  function ver() {
    const guarda = ["nuevo", "valor"].includes(f.que);
    const boton = f.que === "nuevo" ? "Añadir" : "Guardar";
    return h`<div class="form"><header><button data-ir="p.cerrar:">Cancelar</button><h1>${{ nuevo: "Patrimonio", valor: "Cambiar" }[f.que] || "Borrar"}</h1>${guarda ? h`<a class="guardar" href="#" data-pide="p.guardar">${boton}</a>` : h`<span style="width:76px"></span>`}</header>
      <main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}${cuerpo()}
      ${f.fallida ? h`<a class="quitar" href="#" data-pide="p.descartar" style="background:none;color:var(--quitar)">${f.que === "nuevo" ? "No añadirlo" : "Quitar este aviso"}</a>` : ""}</main>${guarda ? h`<div class="pie"><a href="#" data-pide="p.guardar">${boton}</a></div>` : ""}</div>`;
  }

  const TOCAR = {
    cerrar, nuevo: () => poner({ duenio: datos().modo === "persona2" ? "persona2" : datos().modo === "juntos" && gente().length ? null : "persona1" }),
    duenio: (v) => { f.duenio = v; f.error = null; pintar(); }, ver: (id) => { estado.cosa = id; pintar(); }, todos: () => { todos = true; pintar(); },
    cambiar: (id) => { const c = una(id); if (c) poner({ que: "valor", cosa: id, nombre: c.nombre, valor: cifra(Math.abs(c.valor)), debe: c.valor < 0 }); },
    debe: (v) => { f.debe = !!v; f.error = null; pintar(); },
    borrar: () => poner({ que: "borrar", cosa: f.cosa, nombre: una(f.cosa) ? una(f.cosa).nombre : f.nombre }),
    quitar: (clave) => poner({ que: "quitar", cosa: f.cosa, nombre: una(f.cosa) ? una(f.cosa).nombre : f.nombre, apunte: clave }),
    // Uno que no se pudo apuntar: vuelve con lo que se escribió y el motivo.
    cola: (clave) => { const x = cola().find((o) => o.clave === clave); if (x) poner({ ...x.pedido, error: x.fallo, fallida: true }); },
  };
  const EN_FORMULARIO = ["debe", "duenio", "borrar", "quitar", "todos"];

  function escribir(campo, v) {
    if (!f) return;
    f[campo] = v;
    const donde = campo === "valor" && document.querySelector("[data-campo='p.valor']");
    if (donde) donde.style.width = ancho(v);
  }

  // Lo que se manda: { mal } si falta algo, o { campos, texto }.
  function loPedido() {
    const { que, cosa, apunte, valor, debe } = f;
    const nombre = f.nombre.trim();
    if (que === "borrar") return { campos: { cosa, nombre }, texto: `Borrar ${nombre}` };
    if (que === "quitar") return { campos: { cosa, nombre, apunte }, texto: `Borrar un valor de ${nombre}` };
    if (que === "nuevo" && !f.duenio) return { mal: "Elige de quién es." };
    if (!nombre) return { mal: "Ponle un nombre." };
    const n = leer(valor);
    if (n === null) return { mal: String(valor).trim() ? "No entiendo la cantidad." : "Pon cuánto vale." };
    if (que === "nuevo" && !n) return { mal: "Pon cuánto vale." };
    if (!f.dia || f.dia > hoy()) return { mal: "Pon el día. No puede ser futuro." };
    return { campos: { ...(que === "nuevo" ? { duenio: f.duenio } : { cosa }), nombre, valor, debe, dia: f.dia }, texto: `${nombre}: ${debe && n ? `debes ${justo(n)}` : justo(n)}` };
  }
  function pedir(boton) {
    if (!f || f.guardando) return null;
    const { clave } = f;
    const seQuita = boton === "descartar";
    let pedido = null;
    if (!seQuita) {
      const { mal, campos, texto } = loPedido();
      if (mal) { f.error = mal; pintar(); window.scrollTo(0, 0); return null; }
      pedido = { de: "patrimonio", clave, que: f.que, ...campos, texto };
    }
    f.guardando = true;
    // Nunca durante el toque: el enlace tiene que seguir ahí.
    setTimeout(() => { f = null; cola(cola().filter((o) => o.clave !== clave).concat(seQuita ? [] : [{ clave, pedido, fallo: null, espera: null }])); pintar(); window.scrollTo(0, 0); }, 0);
    return `gastos-panel://${seQuita ? "descartar" : "anotar"}/${encodeURIComponent(JSON.stringify(seQuita ? { clave } : pedido))}`;
  }

  return { abierto: () => !!f, escribiendo: () => !!f, ver, lista, puede: () => !!todo().crear, tocar: (que, v) => { if (TOCAR[que] && (f || !EN_FORMULARIO.includes(que))) TOCAR[que](v); }, escribir, pedir };
}
module.exports = { patrimonio };

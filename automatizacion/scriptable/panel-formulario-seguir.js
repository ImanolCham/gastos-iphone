// panel-formulario-seguir.js — «Siguiendo», en Invertir: lo que se sigue sin tenerlo y las pruebas (gastos-seguir.js). seguimiento() viaja como
// texto dentro del HTML, junto a pagina().
const ESTILO = `
.cab{display:flex;align-items:center;justify-content:space-between;margin:-10px 0 0}.cab h2{margin:0}.cab button{display:flex;align-items:center;justify-content:flex-end;min-width:44px;min-height:44px;font-size:24px;color:var(--azul)}
.sigue>span:last-child{text-align:right}
`;

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
// inicial: lo último guardado, { lista, hora, fallo }. alAnadir: para dejar puesta la pestaña donde sale lo añadido.
function seguimiento({ h, justo, dia, pintar, lineas, inicial, alAnadir }) {
  let datos = Object.assign({ lista: [], hora: null, fallo: null }, inicial);
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`; // la cantidad crece según se escribe
  let f = null; // lo abierto: la búsqueda o la ficha de una
  let numero = 0;
  let arriba = 0;
  const TRAMOS = [["1 mes", 31], ["3 meses", 92], ["1 año", 366]];
  const iso = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const hoy = () => iso(new Date());
  const haceDias = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
  const hace10 = () => `${Number(hoy().slice(0, 4)) - 10}${hoy().slice(4)}`;
  const una = (simbolo) => datos.lista.find((x) => x.simbolo === simbolo);
  const sigla = (x) => (x.clase === "Cripto" ? x.simbolo.replace(/-[A-Z]{3}$/, "") : x.simbolo); // «BTC-USD» al lado de un precio en euros confunde
  const fecha = (d) => (d.slice(0, 4) === hoy().slice(0, 4) ? dia(d) : `${dia(d)} ${d.slice(0, 4)}`);
  // Un precio: sin decimales si es grande; si no llega a un euro, con cuatro cifras que digan algo.
  const cifra = (n) => {
    const d = n >= 1000 ? 0 : n >= 1 || !(n > 0) ? 2 : Math.min(10, 3 - Math.floor(Math.log10(n)));
    return `${formatoNumero(n, d)}\u00a0€`;
  };
  const signo = (n) => (n > 0 ? "+" : n < 0 ? "−" : "");
  const pct = (n) => `${signo(Math.round(n * 10))}${formatoNumero(Math.abs(n), 1)}\u00a0%`;
  const color = (n) => (Math.round(n * 10) === 0 ? "" : n < 0 ? "mal" : "bien");
  const orden = (que, mas) => `gastos-panel://seguir/${encodeURIComponent(JSON.stringify(Object.assign({ clave: f.clave, que }, mas)))}`;
  const luego = () => setTimeout(() => pintar(), 0); // nunca durante el toque: el enlace tiene que seguir ahí

  function poner(lo) {
    if (!f) arriba = window.scrollY;
    f = Object.assign({ clave: `s${Date.now()}-${++numero}`, error: null, espera: null }, lo);
    pintar();
    window.scrollTo(0, 0);
  }
  const ficha = (simbolo) => ({ que: "ficha", simbolo, euros: "", dia: hoy(), editando: false, dejar: false, tramo: "3 meses" });
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }

  // ---- En la pestaña
  const fila = (x) => h`<button class="mov sigue" data-ir="s.ver:${x.simbolo}"><span>${x.corto}${x.prueba ? h`<small>Prueba: ${justo(x.prueba.euros)} el ${fecha(x.prueba.dia)}${x.prueba.valor === null ? "" : ` → ${justo(x.prueba.valor)}`}</small>` : ""}</span><span>${x.precio === null ? h`<small>sin precio</small>` : h`<b>${cifra(x.precio)}</b>${x.mes === null ? "" : h`<small class="${color(x.mes)}">${pct(x.mes)} mes</small>`}`}</span></button>`;
  const seccion = () => h`<section class="hoja"><div class="cab"><h2>Siguiendo</h2><button data-ir="s.buscar:" aria-label="Seguir otra">＋</button></div>
    ${datos.fallo ? h`<p class="q" style="margin:4px 0">${datos.fallo}</p>` : ""}
    ${datos.lista.length ? h`${datos.lista.map(fila)}${datos.hora ? h`<small style="margin-top:8px">Actualizado: ${datos.hora}</small>` : ""}` : datos.fallo ? "" : h`<p class="q" style="margin:4px 0 0">Cualquier cripto, ETF, acción o fondo, sin tenerlo. Toca ＋.</p>`}</section>`;

  // ---- Buscar
  const resultado = (r, i) => {
    const texto = h`<span>${r.nombre}<small>${[sigla(r), r.clase, r.bolsa].filter(Boolean).join(" · ")}</small></span>`;
    return una(r.simbolo) ? h`<button class="mov" data-ir="s.ver:${r.simbolo}">${texto}<span class="ir">Ya la sigues ›</span></button>`
      : h`<a class="mov" href="#" data-pide="s.anadir:${i}">${texto}<span class="ir">${f.espera === `anadir:${i}` ? "…" : "＋"}</span></a>`;
  };
  const busqueda = () => h`<section class="hoja"><label class="ajuste"><span>Cuál</span><input class="largo" id="s-texto" data-campo="s.texto" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="60" placeholder="Bitcoin, Apple…" value="${f.texto}"></label>
      <p class="q">Su nombre, su símbolo o su ISIN. Los nombres, en inglés: para el oro, «physical gold».</p>${f.error ? h`<p class="q mal">${f.error}</p>` : ""}<a class="elige" href="#" data-pide="s.encontrar">${f.espera === "buscar" ? "Buscando…" : "Buscar"}</a></section>
    ${f.resultados ? h`<section class="hoja">${f.resultados.length ? f.resultados.map(resultado) : h`<p class="q" style="margin:0">No he encontrado nada con ese nombre.</p>`}</section>` : ""}`;

  // ---- La ficha
  function grafica(x) {
    const desde = haceDias(TRAMOS.find(([n]) => n === f.tramo)[1]);
    const e = x.puntos.filter((p) => p[0] >= desde);
    const chips = h`<div class="chips">${TRAMOS.map(([n]) => h`<button data-ir="s.tramo:${n}" class="${n === f.tramo ? "si" : ""}">${n}</button>`)}</div>`;
    if (e.length < 2) return h`<section class="hoja">${chips}<p class="q" style="margin:0">La gráfica sale con dos días de precios.</p></section>`;
    const valores = e.map((p) => p[1]);
    const lee = (i) => { const p = e[i === null ? e.length - 1 : i]; return h`${fecha(p[0])}: <b>${cifra(p[1])}</b>`; };
    return h`<section class="hoja">${chips}${lineas("seguido", { sinCifras: true, series: [{ color: "azul", valores }], tope: x.prueba && x.prueba.precio, abajo: [[0, fecha(e[0][0])], [e.length - 1, fecha(e[e.length - 1][0])]], lee })}
      <small style="margin-top:6px">Mínimo ${cifra(Math.min(...valores))} · máximo ${cifra(Math.max(...valores))}${x.prueba && x.prueba.precio ? " · la línea de puntos, a lo que habrías comprado" : ""}</small></section>`;
  }

  function probar(x) {
    const p = x.prueba;
    if (p && !f.editando) {
      return h`<section class="hoja"><h2>Tu prueba</h2>${p.valor === null ? h`<p class="q">${justo(p.euros)} el ${fecha(p.dia)}. Falta el precio para decir cuánto valdría.</p>`
        : h`<p class="q" style="margin:0 0 4px">Si hubieras metido ${justo(p.euros)} el ${fecha(p.dia)}, hoy tendrías</p><div class="gr">${justo(p.valor)}</div><p class="${color(p.pct)}" style="margin:4px 0 0"><b>${signo(p.ganado)}${justo(Math.abs(p.ganado))} (${pct(p.pct)})</b></p>`}
        <button class="quitar" style="color:var(--azul)" data-ir="s.cambiar:">Cambiar la prueba</button><a class="quitar" href="#" data-pide="s.sinPrueba" style="background:none;color:var(--quitar)">Quitar la prueba</a></section>`;
    }
    return h`<section class="hoja"><h2>Probar con una cantidad</h2><p class="q" style="margin:0 0 6px">¿Cuánto meterías, y qué día? Puede ser un día pasado.</p>
      <label class="cuanto"><input data-campo="s.euros" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Cantidad" style="width:${ancho(f.euros)}" value="${f.euros}"><span>€</span></label>
      <label class="ajuste"><span>Día</span><input type="date" data-campo="s.dia" min="${hace10()}" max="${hoy()}" value="${f.dia}"></label>
      ${f.error ? h`<p class="q mal">${f.error}</p>` : ""}<a class="elige" style="margin-top:8px" href="#" data-pide="s.probar">${f.espera === "probar" ? "Calculando…" : "Probar"}</a></section>`;
  }

  function verFicha(x) {
    return h`<section class="hoja"><p class="q" style="margin:0 0 6px">${x.nombre}<br>${[sigla(x), x.clase, x.bolsa].filter(Boolean).join(" · ")}</p><div class="gr">${x.precio === null ? "sin precio" : cifra(x.precio)}</div>
        ${x.mes === null ? "" : h`<div class="fila" style="margin-top:6px"><span class="q">Último mes</span><b class="${color(x.mes)}">${pct(x.mes)}</b></div>`}${x.dia ? h`<small style="margin-top:6px">Precio del ${fecha(x.dia)}</small>` : ""}</section>
      ${grafica(x)}${probar(x)}
      ${f.dejar ? h`<section class="hoja"><p style="margin:0 0 12px">¿Dejar de seguir ${x.corto}?</p><a class="quitar" href="#" data-pide="s.quitar">Dejar de seguir</a><button class="quitar" style="color:inherit" data-ir="s.dejar:no">No, seguir</button></section>`
        : h`<button class="quitar" data-ir="s.dejar:">Dejar de seguir</button>`}`;
  }

  const abierto = () => !!f && (f.que === "buscar" || !!una(f.simbolo));
  function ver(aviso) {
    const x = f.que === "ficha" && una(f.simbolo);
    return h`<div class="form"><header><button data-ir="s.cerrar:">${x ? "Cerrar" : "Cancelar"}</button><h1>${x ? x.corto : "Seguir"}</h1><span style="width:74px"></span></header><main>${aviso}${x ? verFicha(x) : busqueda()}</main></div>`;
  }

  // ---- Tocar, escribir y pedir
  const TOCAR = {
    buscar: () => {
      poner({ que: "buscar", texto: "", resultados: null });
      const c = document.getElementById("s-texto");
      if (c) c.focus({ preventScroll: true }); // sin esto, el iPhone se desplaza para enseñar la casilla y la pantalla sale ya bajada
      setTimeout(() => window.scrollTo(0, 0), 350); // cuando ya ha salido el teclado
    },
    ver: (v) => poner(ficha(v)),
    cerrar,
    tramo: (v) => { f.tramo = v; pintar(); },
    cambiar: () => { const p = una(f.simbolo).prueba; Object.assign(f, { editando: true, euros: String(p.euros).replace(".", ","), dia: p.dia, error: null }); pintar(); },
    dejar: (v) => { f.dejar = v !== "no"; pintar(); },
  };
  function tocar(que, v) { if (TOCAR[que] && (f || que === "buscar" || que === "ver")) TOCAR[que](v); }
  function escribir(campo, v) {
    if (!f) return;
    f[campo] = v;
    const cantidad = campo === "euros" && document.querySelector('[data-campo="s.euros"]');
    if (cantidad) cantidad.style.width = ancho(v);
  }

  // Lo que se pide al script, o null. Cada una devuelve su enlace o null; las demás (quitar, sinPrueba…) piden solo con el símbolo.
  const PEDIR = {
    encontrar: () => {
      const texto = f.texto.trim();
      return texto ? orden("buscar", { texto }) : falta("Escribe el nombre.");
    },
    anadir: (i) => {
      const r = (f.resultados || [])[i];
      return r ? orden("anadir", { simbolo: r.simbolo, nombre: r.nombre, clase: r.clase, bolsa: r.bolsa }) : null;
    },
    probar: () => {
      let n = NaN;
      try { if (f.euros.trim()) n = parseNumero(f.euros); } catch (e) { /* no es un número */ }
      return Number.isFinite(n) ? orden("probar", { simbolo: f.simbolo, euros: f.euros, dia: f.dia }) : falta("Pon una cantidad en euros."); // lo demás lo mira el script
    },
  };
  const falta = (error) => { f.error = error; luego(); return null; };
  function pedir(que) {
    if (!f || f.espera) return null;
    const [cual, i] = que.split(":");
    const url = PEDIR[cual] ? PEDIR[cual](i) : orden(cual, { simbolo: f.simbolo });
    if (!url) return null;
    f.espera = cual === "anadir" ? que : cual === "encontrar" ? "buscar" : cual;
    f.error = null;
    luego();
    return url;
  }

  // Lo que ha contestado el script, o los precios que ha puesto al día. Devuelve si ya ha repintado.
  function contestado(r) {
    const dice = r.lista || r.fallo !== undefined; // contestar a una búsqueda o a un error no quita el aviso de antes
    datos = { lista: r.lista || datos.lista, hora: r.lista ? r.hora : datos.hora, fallo: dice ? r.fallo || null : datos.fallo };
    if (!f || r.clave !== f.clave || !f.espera) return false;
    const pedido = f.espera.split(":")[0];
    f.espera = null;
    let arribaDelTodo = false;
    if (r.error) f.error = r.error;
    else if (pedido === "buscar") f.resultados = r.resultados || [];
    else if (pedido === "anadir") { if (alAnadir) alAnadir(); f = Object.assign({ clave: f.clave, error: null, espera: null }, ficha(r.simbolo)); arribaDelTodo = true; }
    else if (pedido === "quitar") { cerrar(); return true; }
    else Object.assign(f, { editando: false, euros: "", dia: hoy(), error: null }); // probar y sinPrueba
    pintar();
    if (arribaDelTodo) window.scrollTo(0, 0);
    return true;
  }

  // Con algo a medio escribir no se repinta con lo que llegue: se iría el teclado.
  const escribiendo = () => !!f && (f.que === "buscar" || f.editando || !!f.euros);
  return { hay: () => datos.lista.length > 0 || !!datos.fallo, seccion, abierto, escribiendo, ver, tocar, escribir, pedir, contestado };
}
module.exports = { ESTILO, seguimiento };

// panel-buscar.js — la pantalla del panel para buscar entre los gastos de los últimos 12 meses. buscador() viaja como texto dentro del HTML, junto a pagina().
const ESTILO = `
.conlupa{display:flex;gap:8px;align-items:center;margin:0 0 12px}.conlupa .partes{flex:1;min-width:0;margin:0}.lupa{flex:none;width:50px;height:50px;border-radius:calc(var(--radio2) - 1px);background:var(--pista);color:var(--tenue);display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px}.lupa.sola{flex:1}
.lupa svg,.busca svg{flex:none;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
.busca{display:flex;align-items:center;gap:8px;min-height:48px;margin:0 0 12px;padding:0 4px 0 14px;border-radius:var(--radio2);background:var(--hoja);color:var(--tenue)}.busca input,.entre input{flex:1;min-width:0;min-height:48px;padding:0;border:0;border-radius:0;outline:0;background:none;color:var(--tinta);font:17px var(--letra);-webkit-appearance:none}.busca button{width:44px;height:44px;text-align:center;font-size:20px}.busca button[hidden]{display:none}
.busca input::placeholder,.entre input::placeholder{color:var(--tenue);opacity:.8}
.escoge{display:flex;flex-wrap:wrap;gap:8px}.escoge button{min-height:44px;padding:0 14px;border-radius:22px;background:var(--pista);font-size:15px}.escoge .si{background:var(--tinta);color:var(--hoja);font-weight:600}
.entre{display:flex;align-items:center;gap:8px;margin-top:10px}.entre label{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:0 12px;border-radius:calc(var(--radio2) - 2px);background:var(--pista);font-size:14px;color:var(--tenue)}
.buscar h3.eldia:first-child{margin-top:0}.mas-filas{width:100%;justify-content:center}
`;

// Sin mayúsculas ni tildes, para comparar lo que se escribe. Lo usan también los recuadros propios de Inicio.
function llano(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Se ejecuta dentro de la página: solo puede usar lo que recibe, llano y parseNumero, formatoNumero (gastos-lib). Lo elegido va en estado.buscar.
function buscador({ h, justo, cubrir, datos, pintar, movimiento, de, estado }) {
  const DE_GOLPE = 60; // filas que se pintan sin pedir más
  const CUANDO = [["1", "Este mes"], ["3", "3 meses"], ["12", "12 meses"]];
  const IMPORTES = [["", "10", "Menos de 10 €"], ["10", "50", "De 10 a 50 €"], ["50", "", "Más de 50 €"], ["100", "", "Más de 100 €"]];
  const LUPA = h`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/></svg>`;
  const vacio = () => ({ texto: "", cuando: "12", cats: [], desde: "", hasta: "", quien: null, compartidos: false, sin: false, caros: false, panel: null, filas: DE_GOLPE });
  const b = () => estado.buscar;
  const numero = (t) => { try { return t.trim() ? Math.abs(parseNumero(t)) : null; } catch (e) { return null; } };
  // La cifra que se ve en su fila, o null si no está en euros o no se sabe.
  const cifra = (m) => (m.total === null || m.moneda !== "EUR" ? null : m.tipo === "sin" ? m.total : m.parte);
  const enPlazo = () => datos().mes.meses.slice(-Number(b().cuando)).reverse().flatMap((m) => m.movimientos);
  const masPuestos = () => [b().quien, b().compartidos, b().sin, b().caros].filter(Boolean).length;
  const importePuesto = () => numero(b().desde) !== null || numero(b().hasta) !== null;
  const hayFiltros = () => !!b().texto || b().cats.length > 0 || importePuesto() || masPuestos() > 0;

  function encontrados() {
    const { cats, quien, compartidos, sin, caros } = b();
    const palabras = llano(b().texto).split(/\s+/).filter(Boolean);
    const [desde, hasta] = [numero(b().desde), numero(b().hasta)];
    const lista = enPlazo().filter((m) => {
      const n = cifra(m);
      const donde = llano(`${m.comercio} ${m.categoria || ""}`);
      return palabras.every((p) => donde.includes(p)) && (!cats.length || (m.tipo !== "sin" && cats.includes(m.categoria))) && (desde === null || (n !== null && Math.abs(n) >= desde))
        && (hasta === null || (n !== null && Math.abs(n) <= hasta)) && (!quien || m.quien === quien) && (!compartidos || m.compartido) && (!sin || m.tipo === "sin");
    });
    return caros ? lista.sort((x, y) => Math.abs(cifra(y) || 0) - Math.abs(cifra(x) || 0)) : lista;
  }

  const suma = (xs) => xs.reduce((s, m) => s + cifra(m), 0);
  function hallados() {
    const lista = encontrados();
    if (!lista.length) return h`<div class="hoja vacio">${enPlazo().length ? "Ningún gasto así." : "Aún no hay gastos con día."}${b().cuando !== "12" ? h`<br><button class="boton" data-ir="q.cuando:12">Buscar en 12 meses</button>` : ""}</div>`;
    const enEuros = lista.filter((m) => cifra(m) !== null);
    const [gastos, ingresos] = [enEuros.filter((m) => m.tipo !== "ingreso"), enEuros.filter((m) => m.tipo === "ingreso")];
    const sinCifra = lista.length - enEuros.length;
    const visibles = lista.slice(0, b().filas);
    const meses = b().caros ? [null] : [...new Set(visibles.map((m) => m.mes))];
    const titulo = (mes) => { const t = de(mes); const g = gastos.filter((m) => m.mes === mes); return h`<h3 class="eldia">${t.charAt(0).toUpperCase()}${t.slice(1)}${g.length ? ` · ${justo(suma(g))}` : ""}</h3>`; };
    return h`<section class="hoja">${gastos.length ? h`<div class="cifras"><div><small>${gastos.length === 1 ? "Gasto" : "Gastos"}</small><b>${gastos.length}</b></div><div><small>Total</small><b>${justo(suma(gastos))}</b></div><div><small>Media</small><b>${justo(suma(gastos) / gastos.length)}</b></div></div>` : ""}
        ${ingresos.length ? h`<p class="q" style="margin:6px 0 0">${gastos.length ? "Y " : ""}${ingresos.length} ${ingresos.length === 1 ? "ingreso" : "ingresos"}: +${justo(suma(ingresos))}</p>` : ""}${sinCifra ? h`<p class="q" style="margin:6px 0 0">${sinCifra} sin sumar: aún no tiene${sinCifra === 1 ? "" : "n"} su importe en euros.</p>` : ""}</section>
      <section class="hoja">${meses.map((mes) => h`${mes ? titulo(mes) : ""}${visibles.filter((m) => !mes || m.mes === mes).map((m) => movimiento(m, `${m.dia} ${de(m.mes).slice(0, 3)}`, "del bote"))}`)}
        ${lista.length > visibles.length ? h`<button class="boton mas-filas" data-ir="q.filas:">Ver ${Math.min(DE_GOLPE, lista.length - visibles.length)} más</button>` : ""}</section>`;
  }

  const chip = (panel, texto, puesto) => h`<button data-ir="q.panel:${panel}" class="${puesto ? "si" : ""}" aria-expanded="${String(b().panel === panel)}">${texto} ${b().panel === panel ? "▴" : "▾"}</button>`;
  function filtros() {
    const { cats, desde, hasta } = b();
    const [d, a] = [numero(desde), numero(hasta)];
    const importe = d !== null && a !== null ? `${justo(d)} – ${justo(a)}` : d !== null ? `Desde ${justo(d)}` : a !== null ? `Hasta ${justo(a)}` : "Importe";
    return h`${chip("cats", cats.length ? `${cats[0]}${cats.length > 1 ? ` +${cats.length - 1}` : ""}` : "Categoría", cats.length)}${chip("importe", h`<span data-fijo>${importe}</span>`, d !== null || a !== null)}${chip("mas", masPuestos() ? `Más · ${masPuestos()}` : "Más", masPuestos())}
      ${hayFiltros() ? h`<button data-ir="q.limpiar:">Quitar todo</button>` : ""}`;
  }

  const boton = (ir, texto, si) => h`<button data-ir="q.${ir}" class="${si ? "si" : ""}" aria-pressed="${String(!!si)}">${texto}</button>`;
  function panel() {
    const todos = datos().mes.meses.flatMap((m) => m.movimientos);
    const { cats, desde, hasta, quien, compartidos, sin, caros } = b();
    if (b().panel === "cats") {
      const veces = {};
      for (const m of todos) if (m.tipo !== "sin") veces[m.categoria] = (veces[m.categoria] || 0) + 1;
      const lista = [...new Set(Object.keys(veces).sort((x, y) => veces[y] - veces[x]).concat(cats))];
      return h`<section class="hoja"><div class="escoge">${lista.length ? lista.map((c) => boton(`cat:${c}`, c, cats.includes(c))) : h`<span class="q">Aún no hay ninguna.</span>`}</div></section>`;
    }
    if (b().panel === "importe") {
      const campo = (cual, texto, valor) => h`<label>${texto}<input data-campo="q.${cual}" value="${valor}" inputmode="decimal" placeholder="0" autocomplete="off">€</label>`;
      return h`<section class="hoja"><div class="escoge">${IMPORTES.map(([d, a, t]) => boton(`importe:${d}-${a}`, h`<span data-fijo>${t}</span>`, desde === d && hasta === a))}</div><div class="entre">${campo("desde", "Desde", desde)}${campo("hasta", "Hasta", hasta)}</div></section>`;
    }
    if (b().panel !== "mas") return "";
    const quienes = [...new Set(todos.map((m) => m.quien).filter(Boolean))].sort();
    const hayCompartidos = compartidos || todos.some((m) => m.compartido);
    return h`<section class="hoja">${quienes.length > 1 || quien ? h`<h3>Quién pagó</h3><div class="escoge" style="margin:6px 0 14px">${quienes.map((q) => boton(`quien:${q}`, q, quien === q))}</div>` : ""}
      <h3>Solo</h3><div class="escoge" style="margin:6px 0 14px">${hayCompartidos ? boton("si:compartidos", "Compartidos", compartidos) : ""}${boton("si:sin", "Sin categoría", sin)}</div>
      <h3>Primero</h3><div class="escoge" style="margin-top:6px">${boton("orden:", "Los últimos", !caros)}${boton("orden:caros", "Los más caros", caros)}</div></section>`;
  }

  const ver = () => h`<div class="buscar"><div class="busca">${LUPA}<input data-campo="q.texto" value="${b().texto}" placeholder="Buscar un sitio…" aria-label="Buscar un sitio" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button id="q-borrar" data-ir="q.borrar:" aria-label="Borrar lo escrito" ${b().texto ? "" : h`hidden`}>×</button></div>
    <div class="chips">${CUANDO.map(([n, t]) => boton(`cuando:${n}`, t, b().cuando === n))}</div><div class="chips" id="q-filtros">${filtros()}</div>${panel()}<div id="q-hallados">${hallados()}</div></div>`;

  // Mientras se escribe solo cambia lo de debajo: repintar el campo cerraría el teclado.
  function refrescar() {
    const poner = (id, que) => { const e = document.getElementById(id); if (e) e.innerHTML = cubrir(que.html); };
    poner("q-filtros", filtros());
    poner("q-hallados", hallados());
    const x = document.getElementById("q-borrar");
    if (x) x.hidden = !b().texto;
  }
  function escribiendo() {
    const campo = b() && document.activeElement && document.activeElement.dataset && document.activeElement.dataset.campo;
    return !!campo && campo.startsWith("q.");
  }
  function escribir(campo, texto) {
    if (!b() || b()[campo] === texto) return; // al salir del campo avisa otra vez
    Object.assign(b(), { [campo]: texto, filas: DE_GOLPE });
    refrescar();
  }

  let arriba = 0; // por dónde iba el mes al abrirla
  function tocar(que, v) {
    if (que === "abrir") {
      arriba = window.scrollY;
      estado.buscar = vacio();
    } else if (que === "cerrar") delete estado.buscar;
    else if (!b()) return;
    else {
      if (que !== "panel") b().filas = que === "filas" ? b().filas + DE_GOLPE : DE_GOLPE;
      if (que === "cuando") b().cuando = v;
      if (que === "panel") b().panel = b().panel === v ? null : v;
      if (que === "cat") Object.assign(b(), { cats: b().cats.includes(v) ? b().cats.filter((c) => c !== v) : b().cats.concat(v), sin: false });
      if (que === "importe") { const [d, a] = v.split("-"); Object.assign(b(), b().desde === d && b().hasta === a ? { desde: "", hasta: "" } : { desde: d, hasta: a }); }
      if (que === "quien") b().quien = b().quien === v ? null : v;
      if (que === "si") b()[v] = !b()[v];
      if (que === "si" && v === "sin") b().cats = [];
      if (que === "orden") b().caros = v === "caros";
      if (que === "borrar") b().texto = "";
      if (que === "limpiar") estado.buscar = Object.assign(vacio(), { cuando: b().cuando });
    }
    pintar();
    if (que === "abrir") window.scrollTo(0, 0);
    if (que === "cerrar") window.scrollTo(0, arriba);
  }

  // Al lado de las personas; quien lleva sus gastos solo, no las tiene.
  const conLupa = (personas) => h`<div class="conlupa">${personas}<button class="lupa ${personas ? "" : "sola"}" data-ir="q.abrir:" aria-label="Buscar gastos">${LUPA}${personas ? "" : "Buscar un gasto"}</button></div>`;
  return { abierto: () => !!b(), ver, tocar, escribir, pedir: () => null, escribiendo, refrescar, conLupa };
}
module.exports = { ESTILO, buscador, llano };

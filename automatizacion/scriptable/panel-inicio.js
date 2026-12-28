// panel-inicio.js — la pestaña Inicio: los recuadros que ha elegido cada uno (panel-estilo: TIPOS), siempre con el mes en curso. Cada uno enseña
// la misma cifra que su pestaña. inicio() viaja como texto dentro del HTML, junto a pagina().
const { llano } = typeof importModule === "function" ? importModule("panel-buscar") : require("./panel-buscar.js");

const ESTILO = `
.par{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 12px}.par>.hoja{margin:0;min-width:0}
.ira{display:block;width:100%;min-height:44px}.ira h2,.ira .gr{overflow-wrap:anywhere}.ira .gr{display:block}.ira h2{margin-bottom:6px}
.par .gr,.catalogo>.medio .gr{font-size:clamp(17px,calc(6.2vw*var(--k)),calc(30px*var(--k)))}h1.saludo{min-width:0;overflow-wrap:anywhere}
.tocahoy{background:var(--accion);color:var(--sobre)}.tocahoy p{margin:0;font-weight:600;text-wrap:balance}.tocahoy small{display:block;margin-top:8px;color:inherit;opacity:.9}.tocahoy b{display:block;font-size:34px;line-height:1.2;margin:2px 0}
.cols{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-top:12px}.cols .col{display:flex;flex-direction:column;justify-content:flex-end;height:80px}.cols .col i{display:block;min-height:2px;border-radius:5px 5px 2px 2px}.cols small{text-align:center}
.propio h2,.propio .gr{overflow-wrap:anywhere}.propio>.pista{display:block}.propio>.lista{margin-top:8px}
.rapidos{display:flex;flex-wrap:wrap;gap:8px}.rapidos>*{flex:1 1 40%;min-width:0;min-height:48px;display:flex;align-items:center;justify-content:center;padding:4px 12px;border-radius:var(--radio2);background:var(--pista);color:inherit;font-size:15px;font-weight:600;text-align:center;text-decoration:none;overflow-wrap:anywhere}
.deshacer{display:flex;align-items:center;min-height:44px;color:var(--azul);font-weight:700;text-decoration:none}
`;

// Lo que se puede gastar hoy sin pasarse del tope para ahorrar. m: el mes en curso (panel-datos). fijos: los del iPhone de quien se mira, o
// ninguno. De lo gastado hoy se descuenta todo: así, gastar por la mañana baja la cifra de hoy y no solo un poco la de cada día que queda.
function parteDeFijo(f) {
  const { opcion, personas, miParte } = f.forma || {};
  if (opcion === "suyo") return 0;
  if (opcion === "fija") return Number(miParte) || 0;
  return (Number(f.importe) || 0) / (opcion === "medias" || opcion === "casa" ? 2 : opcion === "varios" ? personas || 1 : 1);
}
function puedesGastar(m, fijos) {
  if (!(m.ingresos > 0)) return { como: "sinIngresos", hoy: null, manana: null, pasado: 0 };
  const dias = new Date(Number(m.mes.slice(0, 4)), Number(m.mes.slice(5)), 0).getDate();
  // Los que aún no han llegado: su día o, si el mes es más corto, el último.
  const faltan = fijos.filter((f) => (f.moneda || "EUR") === "EUR" && Math.min(f.dia, dias) > m.hoy).reduce((s, f) => s + parteDeFijo(f), 0);
  const deHoy = m.dias ? m.dias[m.hoy - 1] || 0 : 0;
  const pasado = m.gastos + faltan - m.tope;
  const despues = dias - m.hoy; // los días que quedan sin contar hoy
  const hoy = (m.tope - (m.gastos - deHoy) - faltan) / (despues + 1) - deHoy;
  return { como: pasado > 0.005 ? "pasado" : hoy < 1 ? "porHoy" : "bien", hoy, manana: despues ? -pasado / despues : null, pasado };
}

// Un recuadro propio (p) en un mes (m). Las categorías y los sitios se suman las dos cosas; sin categorías, cuentan todas.
// Solo por categorías, la cifra es la de su barra, con lo escrito a mano en el Excel. Con sitios, o con una categoría que el Excel junta con
// otra, solo se puede contar lo que tiene día: soloConDia lo dice.
function loPropio(p, m) {
  const categorias = p.categorias || [];
  const sitios = (p.sitios || []).map(llano).filter(Boolean);
  const suya = (c) => !categorias.length || categorias.includes(c);
  const movs = (m.movimientos || []).filter((x) => (x.tipo === "gasto" || x.tipo === "aparte") && suya(x.categoria)
    && (!sitios.length || sitios.some((s) => llano(x.comercio).includes(s))) && (categorias.length || sitios.length || x.tipo === "gasto"));
  const suma = (xs) => xs.reduce((s, x) => s + x.parte, 0);
  if (sitios.length) return { total: suma(movs), movs, soloConDia: true };
  if (!categorias.length) return { total: m.gastos || 0, movs, soloConDia: false };
  const filas = (m.porFilas || []).filter((f) => f.categorias.every(suya));
  const enFilas = new Set(filas.flatMap((f) => f.categorias));
  const sueltas = categorias.filter((c) => !enFilas.has(c));
  return { total: filas.reduce((s, f) => s + f.importe, 0) + suma(movs.filter((x) => sueltas.includes(x.categoria))), movs, soloConDia: sueltas.length > 0 };
}

// Se ejecuta dentro de la página: solo puede usar lo que recibe.
// datos(), ajustes(), est(): lo de la página. E: estilos(). piezas: { delMes, mes, barra, comparado } de la pestaña Mes. euros, signo, dia, movimiento:
// los de la página. cuadrito, elegido: los dibujos. alA(pestaña, estado): ir a otra. form: el formulario de gastos.
function inicio({ h, form, justo, datos, ajustes, E, est, piezas, euros, enLista, signo, de, dia, movimiento, cuadrito, elegido, fotoDe, alA, cubrir }) {
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // Se guarda el nombre de siempre de cada categoría y se enseña el de ahora (apuntar.eran).
  const deSiempre = (n) => { const eran = (datos().apuntar || {}).eran || {}; return tiene(eran, n) ? eran[n] : n; };
  const deAhora = (n) => { const eran = (datos().apuntar || {}).eran || {}; return Object.keys(eran).find((c) => eran[c] === n) || n; };
  const recuadros = () => est().inicio || E.propuesto(datos());

  // ---- Apuntar de un toque. Lo pedido y sin contestar: { n, clave, boton }. Solo lo apuntado así se puede deshacer.
  let pedido = null;
  let deshaciendo = 0; // el n de lo que se está quitando
  const mios = new Set();
  let noQuitado = ""; // por qué no se ha podido deshacer
  // Los botones que valen: de una categoría que aún existe, con su nombre de ahora. clave: cuál es, para saber el que se ha tocado.
  function botones(r) {
    const { categorias, ingreso } = datos().apuntar || {};
    return (r.botones || []).map((b, i) => Object.assign({}, b, { clave: `${r.id}.${i}`, categoria: deAhora(b.categoria), texto: b.texto === b.categoria ? deAhora(b.categoria) : b.texto, comercio: b.comercio || (b.texto === b.categoria ? "" : b.texto) }))
      .filter((b) => categorias && [...categorias, ingreso].includes(b.categoria));
  }
  const elBoton = (clave) => recuadros().filter((r) => r.tipo === "rapidos").flatMap(botones).find((b) => b.clave === clave);
  // Con importe y sin nada que elegir, se apunta al tocarlo: es un enlace, que solo entiende el script. Si no, abre el formulario relleno.
  function rapido(b) {
    const nombre = b.importe ? `${b.texto} · ${justo(b.importe)}` : b.texto;
    const viaje = b.categoria === (datos().apuntar.deViajes || "Viajes") && (datos().apuntar.viajes || {}).EUR;
    if (!b.importe || viaje) return h`<button data-ir="n.abrir:${b.clave}">${nombre}</button>`;
    return h`<a href="#" data-pide="n.uno:${b.clave}" id="n-${b.clave}">${pedido && pedido.clave === b.clave ? "Apuntando…" : nombre}</a>`;
  }
  function rellenar(b) {
    form.abrir(null, { categoria: b.categoria, comercio: b.comercio, importe: b.importe ? formatoNumero(b.importe, Math.abs(b.importe % 1) < 0.005 ? 0 : 2) : "" });
    const campo = document.getElementById("f-importe");
    if (campo) campo.focus();
  }
  // El toque en un enlace: lo que se pide al script, o null. Sin repintar: el enlace tiene que seguir ahí.
  function pedir(que) {
    const [cual, clave] = [que.split(":")[0], que.slice(que.indexOf(":") + 1)];
    const decirlo = (id, texto) => { const n = document.getElementById(id); if (n) n.textContent = texto; };
    if (cual === "deshacer") {
      const { hecho } = datos();
      if (deshaciendo || !hecho || !mios.has(hecho.n) || !hecho.id) return null;
      deshaciendo = form.numero();
      noQuitado = "";
      decirlo("n-deshacer", "Deshaciendo…");
      return `gastos-panel://eliminar/${encodeURIComponent(JSON.stringify({ n: deshaciendo, id: hecho.id }))}`;
    }
    const b = !pedido && elBoton(clave);
    const listo = b && form.directo(b);
    if (!listo) return null;
    pedido = { n: listo.n, clave, boton: b };
    decirlo(`n-${clave}`, "Apuntando…");
    return listo.url;
  }
  // Ha llegado algo apuntado o quitado: solo se da por contestado eso, no lo que aún va de camino. true: era de un botón.
  function guardado(n) {
    if (deshaciendo && n === deshaciendo) { deshaciendo = 0; return true; }
    if (!pedido || n !== pedido.n) return false;
    mios.add(n);
    pedido = null;
    noQuitado = "";
    return true;
  }
  // El script dice que no vale, y de qué (n). Si era de «Deshacer», se dice; si de un botón, sale el formulario relleno con el motivo. false: no
  // era de aquí.
  function fallo(texto, n) {
    const es = (suyo) => !n || n === suyo;
    if (deshaciendo && es(deshaciendo)) { deshaciendo = 0; noQuitado = texto; return "deshacer"; }
    if (!pedido || !es(pedido.n)) return false;
    const { boton } = pedido;
    pedido = null;
    if (form.abierto()) return false;
    rellenar(boton);
    form.fallo(texto);
    return true;
  }
  const esMio = (n) => mios.has(n);
  const decir = () => (noQuitado ? h`<div class="aviso fallo" role="alert">No lo he podido quitar: ${noQuitado}</div>` : "");
  const deshacer = (hecho) => (hecho && mios.has(hecho.n) && hecho.id ? h`<a class="deshacer" href="#" data-pide="n.deshacer" id="n-deshacer">${deshaciendo ? "Deshaciendo…" : "Deshacer"}</a>` : "");

  // Hacia abajo: nunca se dice que se puede gastar un céntimo de más.
  const loQueSale = (n) => (est().centimos === "siempre" ? Math.floor(n * 100) / 100 : Math.floor(n));
  const haciaAbajo = (n) => euros(loQueSale(n));
  function hoyToca(m) {
    const { otros, modo } = datos();
    const mio = !otros.length || otros[0].modo === modo; // los fijos son de quien lleva este iPhone
    const fijos = mio ? (ajustes() || {}).fijos || [] : [];
    const r = puedesGastar(m, fijos);
    // A este paso: solo el mes en curso (m.hoy). Los fijos, los mismos que para «hoy puedes gastar».
    const diasMes = new Date(Number(m.mes.slice(0, 4)), Number(m.mes.slice(5)), 0).getDate();
    const ritmo = m.hoy ? ritmoDelMes({ hoy: m.hoy, diasMes, gastos: m.gastos, tope: m.ingresos > 0 ? m.tope : 0, fijos: fijos.filter((f) => (f.moneda || "EUR") === "EUR").map((f) => ({ dia: f.dia, parte: parteDeFijo(f) })) }) : null;
    const frase = fraseRitmo(ritmo, euros);
    const alFinal = frase ? h`<small>${frase}</small>` : "";
    const con = (parrafo) => h`${parrafo}${alFinal}`;
    if (r.como === "sinIngresos") return con(h`<p>Saldrá cuando entre el primer ingreso del mes</p>`);
    if (r.como === "pasado") return con(loQueSale(r.pasado) > 0 ? h`<p>Este mes te pasas <b>${haciaAbajo(r.pasado)}</b> de lo que querías gastar</p>` : h`<p>Este mes ya has llegado a lo que querías gastar</p>`);
    if (r.como === "bien") return con(h`<p>Hoy puedes gastar <b>${haciaAbajo(r.hoy)}</b> y acabas el mes ahorrando lo que querías</p>`);
    return con(r.manana === null || loQueSale(r.manana) <= 0 ? h`<p>Por hoy ya está.</p>` : h`<p>Por hoy ya está. Desde mañana, <b>${haciaAbajo(r.manana)}</b> al día</p>`);
  }

  // Una cifra grande con su nombre. Tocarla lleva a donde está entera.
  const grande = (nombre, valor, debajo, ir, mas = "", foto = "") => h`<section class="hoja"><button class="ira" data-ir="${ir}">${foto}<h2>${nombre}</h2><div class="gr">${valor}</div>${debajo ? h`<small>${debajo}</small>` : ""}${mas}</button></section>`;

  const dibujo = (p, m, x) => {
    if (p.ver === "barra" && p.limite > 0) {
      const lleno = x.total / p.limite;
      return h`<small>de ${enLista(p.limite)}</small><span class="pista"><i style="width:${Math.max(0, Math.min(1, lleno)) * 100}%;background:var(--${nivelBarra(lleno)})"></i></span>`;
    }
    if (p.ver === "columnas") {
      const meses = datos().mes.meses.slice(-5);
      const cuanto = meses.map((o) => (o.sinDatos ? 0 : loPropio(p, o).total));
      const mayor = Math.max(...cuanto, 0);
      return h`<div class="cols">${meses.map((o, i) => h`<span class="col" role="img" aria-label="${de(o.mes).split(" ")[0]}: ${enLista(cuanto[i])}"><i style="height:${mayor > 0 ? Math.round((Math.max(0, cuanto[i]) / mayor) * 1000) / 10 : 0}%;background:var(--${o.mes === m.mes ? "azul" : "apagado"})"></i></span>`)}</div>
        <div class="cols" style="margin-top:4px" aria-hidden="true">${meses.map((o) => h`<small>${dia(`${o.mes}-01`).slice(2)}</small>`)}</div>`;
    }
    if (p.ver === "lista" && x.movs.length) return h`<div class="lista">${x.movs.map((y) => movimiento(y, String(y.dia)))}</div>`;
    return "";
  };
  // Con las categorías que aún existen, con su nombre de ahora. Si tenía y no queda ninguna, no sale: no pasa a contarlo todo.
  function propio(r, c) {
    const hay = (datos().apuntar || {}).categorias;
    const categorias = (r.categorias || []).map(deAhora).filter((n) => !hay || hay.includes(n));
    if (!c || ((r.categorias || []).length && !categorias.length)) return "";
    const p = Object.assign({}, r, { categorias });
    const x = loPropio(p, c.m);
    const veces = x.movs.length ? `${x.movs.length === 1 ? "1 vez" : `${x.movs.length} veces`} este mes` : x.total ? "este mes" : "Nada este mes";
    const titulo = r.titulo || categorias.concat(r.sitios || []).join(", ") || "Gastos";
    return h`<section class="hoja propio"><h2>${titulo}</h2><div class="gr">${euros(x.total)}</div><small>${veces}${x.soloConDia ? " · solo lo que tiene día" : ""}</small>${dibujo(p, c.m, x)}</section>`;
  }

  // c: el mes en curso (piezas.delMes), o null si aún no hay datos suyos. Lo que no tiene qué enseñar devuelve vacío.
  const PONER = {
    propio,
    rapidos: (r) => { const suyos = botones(r); return suyos.length ? h`<section class="hoja"><h2>Apuntar de un toque</h2><div class="rapidos">${suyos.map(rapido)}</div></section>` : ""; },
    gastar: (r, c) => c && h`<section class="hoja tocahoy">${hoyToca(c.m)}</section>`,
    cifras: (r, c) => c && h`<section class="hoja">${piezas.mes.cifras(c)}</section>`,
    ritmo: (r, c) => { const g = c && piezas.mes.ritmo(c); return g && h`<section class="hoja"><h2>Cómo va el mes</h2>${g}</section>`; },
    dias: (r, c) => c && piezas.mes.dias(c),
    categorias: (r, c) => {
      if (!c || !c.m.barras.length) return "";
      const suyas = c.orden.slice(0, r.cuantas);
      return h`<section class="hoja"><h2>En qué se ha ido</h2>${piezas.comparado(c)}${suyas.map((b) => piezas.barra(b, c.m, c.dif(b)))}</section>`;
    },
    barra: (r, c) => {
      const b = c && c.m.barras.find((x) => x.etiqueta === r.cual || deSiempre(x.etiqueta) === deSiempre(r.cual));
      if (!b) return "";
      if (r.ancho === "entero") return h`<section class="hoja">${piezas.barra(b, c.m, c.dif(b))}</section>`;
      const lleno = b.limite > 0 ? b.gastado / b.limite : 0;
      return grande(b.etiqueta, euros(b.gastado), b.limite > 0 ? `de ${euros(b.limite)}` : "", `n.barra:${b.etiqueta}`,
        b.limite > 0 ? h`<span class="pista" style="display:block"><i style="width:${Math.max(0, Math.min(1, lleno)) * 100}%;background:var(--${nivelBarra(lleno)})"></i></span>` : "");
    },
    bote: (r) => {
      const b = ((datos().botes || {}).botes || []).find((x) => x.nombre === r.cual);
      if (!b) return "";
      const p = b.puntos[Math.max(0, b.hoy)], antes = b.puntos[b.hoy - 1];
      return grande([elegido(b.nombre) ? cuadrito(b.nombre) : "", b.nombre], euros(p.total), antes ? `${signo(p.total - antes.total)} este mes` : "", "n.ir:botes", "", fotoDe(b));
    },
    dinero: () => {
      const { puntos = [], hoy = 0 } = (datos().anio || {}).dinero || {};
      if (puntos.length < 2) return "";
      const k = Math.max(0, hoy);
      return grande("Dinero total", euros(puntos[k].total), k ? `${signo(puntos[k].total - puntos[k - 1].total)} este mes` : "", "n.ir:anio");
    },
    inversiones: () => { const v = datos().inversiones; return v && v.inversiones.length ? grande("Inversiones", euros(v.valor), `${signo(v.ganado)} en total`, "n.ir:inversiones") : ""; },
    patrimonio: () => { const p = datos().patrimonio; return p && (p.cosas.length || p.partes.length) ? grande("Patrimonio", euros(p.total), "", "n.ir:patrimonio") : ""; },
    // Lo más nuevo, también del mes anterior si este acaba de empezar.
    ultimos: (r) => {
      const lista = [];
      for (const m of datos().mes.meses.slice().reverse()) {
        for (const x of m.movimientos) if (lista.length < r.cuantos) lista.push(movimiento(x, dia(`${m.mes}-${String(x.dia).padStart(2, "0")}`)));
      }
      return lista.length ? h`<section class="hoja"><h2>Lo último</h2>${lista}</section>` : "";
    },
  };

  // Uno como se ve, sin nada que responda al toque y tapado si toca: para cambiar el Inicio viéndolo. "" si ahora no tiene qué enseñar.
  function dibujado(r) {
    const { meses } = datos().mes;
    const k = meses.length - 1;
    const x = PONER[r.tipo] ? PONER[r.tipo](r, meses[k].sinDatos ? null : piezas.delMes(k)) : "";
    return { html: cubrir(h`${x || ""}`.html.replace(/ (data-ir|data-pide|data-campo|data-grafica|href|id)="[^"]*"/g, "")) };
  }

  // Dos «medio» seguidos comparten fila. Sin datos del mes se dice, y sale lo que no depende de él.
  function ver() {
    const { meses } = datos().mes;
    const k = meses.length - 1;
    const c = meses[k].sinDatos ? null : piezas.delMes(k);
    const hechos = recuadros().map((r) => [r, PONER[r.tipo] ? PONER[r.tipo](r, c) : ""]).filter(([, x]) => x);
    const filas = [];
    for (let i = 0; i < hechos.length; i++) {
      const [r, x] = hechos[i];
      const otro = hechos[i + 1];
      if (r.ancho === "medio" && otro && otro[0].ancho === "medio") { filas.push(h`<div class="par">${x}${otro[1]}</div>`); i++; }
      else filas.push(x);
    }
    return h`${c ? "" : h`<div class="hoja vacio">${datos().leyendo ? "Leyendo tu Excel…" : "Aún no hay datos de este mes."}</div>`}${filas}
      <button class="elige suave" style="width:100%" data-ir="e.inicio:">Cambiar tu Inicio</button>`;
  }

  function tocar(que, v) {
    if (que === "abrir") { const b = elBoton(v); if (b) rellenar(b); }
    else if (que === "ir") alA(v);
    else if (que === "barra") alA("mes", { abierta: v });
  }

  // Quien no lo ha montado ni lo tiene en la barra no lo ve por ningún sitio.
  return { ver, dibujado, tocar, pedir, guardado, fallo, deshacer, esMio, decir, escribir: () => {}, hay: () => est().inicio !== null || est().pestanas.includes("inicio") };
}
module.exports = { inicio, puedesGastar, parteDeFijo, loPropio, ESTILO };

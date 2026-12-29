// panel-pagina.js — la página del panel: estilo, gráficas y toques. pagina() viaja como texto dentro del HTML.
const lib = typeof importModule === "function" ? importModule("gastos-lib") : require("./gastos-lib.js");
const { estilos, limpiar, css } = typeof importModule === "function" ? importModule("panel-estilo") : require("./panel-estilo.js");
const F = typeof importModule === "function" ? importModule("panel-formulario") : require("./panel-formulario.js");
const FI = typeof importModule === "function" ? importModule("panel-formulario-inv") : require("./panel-formulario-inv.js");
const FB = typeof importModule === "function" ? importModule("panel-formulario-bote") : require("./panel-formulario-bote.js");
const FP = typeof importModule === "function" ? importModule("panel-formulario-patrimonio") : require("./panel-formulario-patrimonio.js");
const FQ = typeof importModule === "function" ? importModule("panel-buscar") : require("./panel-buscar.js");
const FA = typeof importModule === "function" ? importModule("panel-formulario-ajustes") : require("./panel-formulario-ajustes.js");
const FC = typeof importModule === "function" ? importModule("panel-formulario-cuestionario") : require("./panel-formulario-cuestionario.js");
const FE = typeof importModule === "function" ? importModule("panel-formulario-estilo") : require("./panel-formulario-estilo.js");
const IN = typeof importModule === "function" ? importModule("panel-inicio") : require("./panel-inicio.js");
const ED = typeof importModule === "function" ? importModule("panel-editor") : require("./panel-editor.js");
const FS = typeof importModule === "function" ? importModule("panel-formulario-seguir") : require("./panel-formulario-seguir.js");

const ESTILO = `
:root{--fondo:#F1F4F2;--hoja:#fff;--tinta:#18201C;--tenue:#59635E;--linea:#DCE2DF;--pista:#E6EBE8;--verde:#3FA56B;--rojo:#C8402F;--azul:#2A6BB3;--accion:#2F72BC;--apagado:#C3CCC7;--gris:#7D8882;--bien:#1E7A45;--mal:#B5341F;--aviso:rgba(208,138,30,.2);--mancha:196,58,58;--elegida:#fff;--sobre:#fff;--tope:var(--azul);--holgado:#2E8B57;--justo:#D08A1E;--pasado:#C0392B;--peligro:#C8402F;--quitar:var(--mal);--letra:-apple-system,system-ui,sans-serif;--radio:18px;--radio2:14px;--k:1;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--fondo:#0E1210;--hoja:#171D1A;--tinta:#E3E8E5;--tenue:#97A29C;--linea:#2B3430;--pista:#242C28;--apagado:#46514C;--bien:#5CC48A;--mal:#F0806F;--azul:#5A9BE2;--elegida:#3A4640}}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:var(--fondo);color:var(--tinta);font:16px/1.4 var(--letra);-webkit-text-size-adjust:100%}
button:active,a:active{opacity:.6}button,a{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;text-decoration:none}
header{position:sticky;top:0;z-index:2;background:var(--fondo);display:flex;align-items:center;gap:4px;padding:max(6px,calc(env(safe-area-inset-top) - 4px)) 8px 4px 16px}header::after{content:"";position:absolute;left:0;right:0;top:100%;height:10px;background:linear-gradient(var(--fondo),transparent);pointer-events:none}
header h1{font-size:18px;line-height:1.15;margin:0;flex:1}header:has(.paso){padding-left:4px;gap:2px}header:has(.paso) h1{font-size:clamp(13px,4.1vw,17px);white-space:nowrap}header a,header button{min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:calc(var(--radio2) - 2px)}
header .hora{padding:0 4px}.hora span{display:flex;align-items:center;gap:5px;height:32px;min-width:32px;justify-content:center;padding:0 10px 0 8px;border-radius:16px;background:var(--pista);font-size:13px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}.hora svg{flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}.leyendo svg{animation:gira 1s linear infinite}@keyframes gira{to{transform:rotate(360deg)}}header .mas::before{content:"";width:32px;height:32px;border-radius:16px;background:linear-gradient(var(--sobre),var(--sobre)) center/14px 2px no-repeat,linear-gradient(var(--sobre),var(--sobre)) center/2px 14px no-repeat,var(--accion)}header .paso{font-size:26px;color:var(--azul)}header .paso[disabled]{opacity:.25}.cuadrito{--k:1;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;margin-right:8px;border-radius:8px;background:var(--pista);vertical-align:-7px;font-size:15px;line-height:1}.cuadrito svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}header .ojo{color:var(--tenue)}header:has(.paso):has(.ojo){gap:0;padding-right:4px}@media(max-width:350px){header:has(.ojo) .paso{margin:0 -5px}}header .ojo svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
main{padding:8px 12px calc(env(safe-area-inset-bottom) + 84px);max-width:560px;margin:auto}
.hoja{background:var(--hoja);border-radius:var(--radio);padding:14px 14px 12px;margin:0 0 12px}
h2{font-size:13px;letter-spacing:.02em;margin:0 0 10px;text-transform:uppercase}.q,small{font-size:13px;color:var(--tenue)}small{display:block}
.cifras{display:flex;justify-content:space-between;gap:10px}.cifras b{display:block;font-size:clamp(17px,5.7vw,22px);line-height:1.25;white-space:nowrap;font-variant-numeric:tabular-nums}.gr{font-size:30px;font-weight:700;line-height:1.15}
.bien{color:var(--bien)}.mal{color:var(--mal)}h3{font-size:12px;font-weight:600;color:var(--tenue);margin:12px 0 0}h3:first-of-type{margin-top:0}
.fila{display:flex;align-items:baseline;gap:8px;width:100%}.fila>:first-child{flex:1;min-width:0}.fila b,.fila span{font-variant-numeric:tabular-nums}
.barra{display:block;width:100%;padding:8px 0;min-height:44px}.pista{height:8px;border-radius:4px;background:var(--pista);margin-top:6px;overflow:hidden}.pista i{display:block;height:100%;border-radius:4px}
.tope{min-width:58px;text-align:right}.pct{min-width:50px;text-align:right}.flecha{font-size:0;width:12px;align-self:center;display:flex;justify-content:center;color:var(--tenue)}.flecha:not(:empty)::before{content:"";width:7px;height:7px;border:solid;border-width:0 1.8px 1.8px 0;transform:translateY(-2px) rotate(45deg)}[aria-expanded=true] .flecha::before{transform:translateY(2px) rotate(-135deg)}h3.eldia{font-size:14px;color:var(--tinta);margin:14px 0 2px}
.lista{margin:0 0 6px;border-left:2px solid var(--linea);padding-left:10px}.mov{display:flex;align-items:center;gap:8px;min-height:44px;border-bottom:1px solid var(--linea);font-size:15px}.mov:last-child{border:0}.mov:has(small){padding:5px 0}
.mov>span:first-child small{overflow:hidden;text-overflow:ellipsis}.mov>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mov b{font-weight:600;font-variant-numeric:tabular-nums}.mov .ir{color:var(--tenue)}
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.cal small{text-align:center;font-size:11px}.dia{height:48px;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}
.dia i{font:400 11px/1.2 var(--letra)}.dia.no{opacity:.4}.sel{outline:2px solid var(--tinta);outline-offset:-1px}
.mapa{display:grid;grid-template-columns:auto repeat(12,minmax(0,1fr));gap:2px;align-items:center}.mapa small{font-size:11px;text-align:center}.mapa span{font-size:11.5px;white-space:nowrap;padding-right:4px}
.celda{height:34px;border-radius:5px;text-align:center;font-size:9px;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--tinta)}@media(min-width:385px){.celda{font-size:10px}}@media(min-width:420px){.celda{font-size:11px}}
.partes{display:flex;gap:2px;margin:0 0 12px;padding:3px;border-radius:calc(var(--radio2) - 1px);background:var(--pista)}.partes a{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;min-height:44px;border-radius:calc(var(--radio2) - 4px);font-size:14px;color:var(--tenue);white-space:nowrap}.partes .si{background:var(--elegida);color:var(--tinta);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.14)}
.chips{display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding:1px}.chips button,.chips a{display:flex;align-items:center;min-height:44px;padding:0 14px;border-radius:22px;background:var(--hoja);white-space:nowrap;font-size:14px}.chips .si{background:var(--tinta);color:var(--hoja)}.hoja .chips{margin:0 0 12px}#l-anio{min-height:42px}.hoja .chips button{background:var(--pista)}.hoja .chips .si{background:var(--tinta)}
.lectura{min-height:22px;font-size:14px;margin:0 0 4px;font-variant-numeric:tabular-nums}.ley{display:flex;flex-wrap:wrap;gap:2px 14px;font-size:12px;color:var(--tenue);margin-top:6px}.ley i{display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-right:5px}
svg{display:block;width:100%;height:auto;touch-action:pan-y;user-select:none;-webkit-user-select:none}svg text{font:10px var(--letra);fill:var(--tenue)}
.aviso{display:block;background:var(--aviso);border-radius:calc(var(--radio2) - 2px);padding:11px 14px;margin:0 0 12px;font-size:14px;font-weight:600}.hecho{position:sticky;top:calc(env(safe-area-inset-top) + 56px);z-index:1;background:linear-gradient(rgba(63,165,107,.22),rgba(63,165,107,.22)),var(--fondo)}button.aviso{width:100%}a.aviso,button.aviso{min-height:44px}button.mov{width:100%}.hecho small{font-weight:400}.boton{display:inline-flex;align-items:center;min-height:44px;color:var(--azul);font-weight:600;font-size:15px}
nav{position:fixed;left:0;right:0;bottom:0;z-index:2;display:flex;background:var(--hoja);border-top:1px solid var(--linea);padding-bottom:max(0px,calc(env(safe-area-inset-bottom) - 10px))}nav button{flex:1;min-width:0;min-height:54px;padding-top:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:500;color:var(--tenue)}nav svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}nav .si{color:var(--azul);font-weight:600}nav .si svg{box-sizing:border-box;width:min(48px,100%);height:30px;margin:-3px 0;padding:3px 0;border-radius:15px;background:color-mix(in srgb,var(--azul) 16%,transparent)}
nav{font-family:-apple-system,system-ui,sans-serif}header,nav,.cal,.mapa{--k:1}
@media(max-width:380px){nav button{font-size:10px;letter-spacing:-.02em}}
@media(max-width:350px){.celda{font-size:0}header:has(.paso) .hora span{font-size:0;gap:0;padding:0}}
.esperando main>:not(.partes,.conlupa),.esperando .lupa{opacity:.3;filter:blur(7px);pointer-events:none;user-select:none;-webkit-user-select:none}
.gira{width:28px;height:28px;margin:0 auto 12px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;animation:gira 1s linear infinite}.elige.suave{background:var(--pista);color:var(--tinta)}
.deantes{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 66px);z-index:3;padding:8px 16px;border-radius:18px;background:var(--tinta);color:var(--hoja);font-size:13px;font-weight:600;white-space:nowrap;pointer-events:none}
.q.sub{margin:-10px 4px 16px;font-size:15px}.vacio{padding:26px 14px}.vacio:has(.elige){padding-bottom:14px}.vacio{text-align:center;color:var(--tenue)}
`;

// Se ejecuta dentro de la página: no puede usar nada de fuera, solo lo que recibe y las funciones de gastos-lib.
function pagina(datos, estado, otras, enCola, guardado, { formulario, inversiones, botes, patrimonio, ajustes, buscador, cuestionario, personalizar, inicio, editor, seguimiento }, seguidos) {
  const ABAJO = { inicio: "Inicio", mes: "Mes", anio: "Año", botes: "Botes", inversiones: "Inversiones", patrimonio: "Patrimonio", ajustes: "Ajustes" };
  const CORTOS = { inversiones: "Invertir" }; // abajo, los seis a la misma distancia sin que se toquen los nombres
  const ICONOS = { inicio: "M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z", mes: "M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4", anio: "M5 20v-7M12 20V5M19 20v-10", botes: "M7 4h10M8 4v3c-2 1-3 2.5-3 4.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5c0-2-1-3.5-3-4.5V4M5 13h14", inversiones: "M4 17l5-5 4 3 7-8M15 7h5v5", patrimonio: "M4 11.5l8-7 8 7M6.5 9.5V20h11V9.5M10 20v-5.5h4V20", ajustes: "M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9M15.5 5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M8.5 14a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5" };
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  // Cómo lo quiere quien lo mira (panel-estilo.js). Lo pintado sale de est(); los colores y la letra, de su hoja de estilo.
  const E = estilos();
  let per = null; // la pantalla «Personalizar» (panel-formulario-estilo): lo guardado o, mientras se elige, lo tocado
  const est = () => per.estilo();
  let vestido = E.css(E.limpiar(guardado && guardado.estilo)); // la página ya viene con lo guardado
  function vestir() {
    const css = E.css(est());
    if (css !== vestido) document.getElementById("estilo").textContent = vestido = css;
  }
  const sinRojo = () => !!est().gastos || est().pareja !== "rojo-verde"; // los gastos no van en rojo
  const de = (mes) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
  const dia = (d) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
  // Con espacio duro (\u00a0), para que el € no baje solo a la línea siguiente.
  // Las cifras, como las quiere cada uno (estilo.centimos): las de arriba llevan céntimos solo con «siempre», y las de las listas no los llevan con «nunca».
  const entero = (n) => `${Math.round(n) < 0 ? "−" : ""}${formatoNumero(Math.abs(Math.round(n)), 0)}`;
  const redondo = (n) => `${entero(n)}\u00a0€`;
  const euros = (n) => (est().centimos === "siempre" ? `${n < -0.004 ? "−" : ""}${formatoNumero(Math.abs(n), 2)}\u00a0€` : redondo(n));
  const justo = (n) => `${n < -0.004 ? "−" : ""}${formatoNumero(Math.abs(n), Math.abs(n % 1) < 0.005 ? 0 : 2)}\u00a0€`; // el de los formularios
  const enLista = (n) => (est().centimos === "normal" ? justo(n) : euros(n));
  const signo = (n) => `${(est().centimos === "siempre" ? n > 0.004 : Math.round(n) > 0) ? "+" : ""}${euros(n)}`;
  const corto = (n) => (Math.abs(n) < 9999.5 ? entero(n) : `${entero(n / 1000)}k`); // para lo que va en una casilla
  const pct = (n) => `${n < 0 ? "−" : ""}${formatoNumero(Math.abs(n), 1)}\u00a0%`;
  // Todo lo que se mete en la página pasa por aquí: un texto sale como texto aunque lleve < o comillas.
  const h = (trozos, ...valores) => ({ html: trozos.reduce((s, t, i) => s + valor(valores[i - 1]) + t) });
  const valor = (v) => (v === null || v === undefined || v === false ? "" : Array.isArray(v) ? v.map(valor).join("") : v.html !== undefined ? v.html
    : String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
  // ---- El dibujo de una categoría, una barra o un bote: lo elegido para su nombre; si no, para su primera categoría; si no, el de siempre.
  // Se guarda el nombre de siempre y se enseña el de ahora (apuntar.eran).
  const suyo = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
  const deSiempre = (c) => suyo((datos.apuntar || {}).eran || {}, c) || c;
  const elegido = (nombre) => suyo(est().iconos, deSiempre(nombre)) || suyo(est().iconos, nombre);
  function icono(nombre, categorias = []) {
    const todos = [nombre, ...categorias.slice(0, 1)];
    const cual = todos.map(elegido).find(Boolean) || todos.map((n) => suyo(E.DIBUJO_DE, deSiempre(n))).find(Boolean) || (nombre === (datos.apuntar || {}).ingreso ? "ingreso" : "etiqueta");
    return suyo(E.DIBUJOS, cual) ? h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${E.DIBUJOS[cual]}"/></svg>` : h`<span class="emoji" aria-hidden="true">${cual}</span>`;
  }
  const cuadrito = (nombre, categorias) => h`<span class="cuadrito">${icono(nombre, categorias)}</span>`;

  // ---- Tapar los importes. Se hace sobre lo ya pintado y solo en el texto entre etiquetas: un formulario nunca puede mandar puntos.
  const tapado = () => est().tapar !== "no" && (estado.tapado === undefined ? est().tapar === "siempre" : estado.tapado); // estado.tapado: lo que ha dicho el ojo
  const puntos = (t) => t.replace(/[−+-]?\d[\d.]*(?:,\d+)?(?=[ \u00a0](?:€|[A-Z]{3}\b))/g, "•••");
  // Y en lo que se lee en voz alta (aria-label). Lo que va en un data-fijo no es una cifra de la persona (un filtro): se deja.
  const cubrir = (x) => (!tapado() ? x : `>${x}<`.replace(/(data-fijo)?>([^<]+)</g, (todo, fijo, t) => (fijo ? todo : `>${puntos(t)}<`)).slice(1, -1).replace(/aria-label="[^"]*"/g, puntos));
  const OJO = "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z";
  const ojo = () => (est().tapar === "no" ? "" : h`<button class="ojo" data-ir="ojo:" aria-label="${tapado() ? "Ver los importes" : "Tapar los importes"}" aria-pressed="${String(tapado())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${OJO}${tapado() ? "M4 4l16 16" : ""}"/></svg></button>`);
  const abrir = (script, mas = "") => `scriptable:///run?scriptName=${script}${mas}&volver=${encodeURIComponent(JSON.stringify(Object.assign({}, estado, { modo: datos.modo })))}`;
  const leyenda = (partes) => h`<div class="ley">${partes.map(([color, texto]) => h`<span><i style="background:var(--${color})"></i>${texto}</span>`)}</div>`;

  // Lo último de cada persona, para enseñarla en cuanto se toca. Si aún no ha llegado, elegida es ya la tocada y datos sigue siendo lo de la anterior.
  const recordadas = {};
  let losAjustes = null; // lo de Ajustes es lo mismo para todos: vale lo último que llega
  const recordar = (d) => { losAjustes = d.ajustes; recordadas[d.modo] = Object.assign({}, d, { hecho: null, llego: Date.now() }); };
  [datos].concat(otras).forEach(recordar);
  const alDia = (modo) => !!recordadas[modo] && recordadas[modo].alDia && Date.now() - recordadas[modo].llego < 120000; // leída hace nada: no hay que pedirla
  let elegida = datos.modo;
  const esperando = () => elegida !== datos.modo;
  const personas = () => (datos.otros.length ? h`<div class="partes">${datos.otros.map((o) => h`<a href="gastos-panel://leer/${o.modo}" data-modo="${o.modo}" class="${o.modo === elegida ? "si" : ""}">${o.nombre}</a>`)}</div>` : "");

  // ---- Gráficas. Cada una guarda cómo leer lo que hay bajo el dedo.
  let lecturas = {};

  // series: [{ color, valores, desde }]; desde: a partir de qué punto es previsión y va discontinua.
  function lineas(id, { series, tope = null, abajo, lee, cero = false, alto = 170, sinCifras = false }) {
    const [ancho, izq, pie] = [330, sinCifras ? 0 : 34, 16];
    const n = Math.max(...series.map((s) => s.valores.length));
    const cifras = series.flatMap((s) => s.valores).concat(tope || []).filter((v) => v !== null);
    const menor = Math.min(...cifras, ...(cero ? [0] : []));
    // sinCifras: precios de céntimos o de miles, que no caben en el eje; la altura va del menor al mayor.
    const mayor = Math.max(...cifras);
    const marcas = sinCifras ? [menor, mayor > menor ? mayor : menor + 1] : marcasEje(menor, Math.max(mayor, menor + 3), 3);
    const [min, max] = [marcas[0], marcas[marcas.length - 1]];
    const x = (i) => izq + 4 + (i / Math.max(1, n - 1)) * (ancho - izq - 10);
    const y = (v) => 6 + (1 - (v - min) / (max - min || 1)) * (alto - pie - 10);
    const trozo = (vs, desde) => vs.map((v, i) => `${i ? "L" : "M"}${x(i + desde).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    lecturas[id] = { x: (px) => Math.max(0, Math.min(n - 1, Math.round(((px - izq - 4) / (ancho - izq - 10)) * (n - 1)))), ancho, marca: (i) => {
      const puntos = series.filter((s) => s.valores[i] !== undefined && s.valores[i] !== null);
      return h`<line x1="${x(i)}" x2="${x(i)}" y1="4" y2="${alto - pie}" stroke="var(--tenue)" stroke-width="1"/>${puntos.map((s) => h`<circle cx="${x(i)}" cy="${y(s.valores[i])}" r="4.5" fill="var(--${s.color})" stroke="var(--hoja)" stroke-width="2"/>`)}`.html;
    }, lee };
    const cortas = etiquetasEje(marcas);
    return h`<div class="lectura" id="l-${id}">${lee(null)}</div><svg viewBox="0 0 ${ancho} ${alto}" data-grafica="${id}" role="img" aria-label="${texto(lee(null))}">
      ${marcas.map((m, i) => h`<line x1="${izq}" x2="${ancho}" y1="${y(m)}" y2="${y(m)}" stroke="var(--linea)" stroke-width="1"/>${sinCifras ? "" : h`<text x="${izq - 4}" y="${y(m) + 3}" text-anchor="end">${tapado() ? "" : cortas[i]}</text>`}`)}
      ${tope ? h`<line x1="${izq}" x2="${ancho}" y1="${y(tope)}" y2="${y(tope)}" stroke="var(--tope)" stroke-width="1.5" stroke-dasharray="5 3"/>` : ""}
      ${series.map((s) => { const k = s.desde === undefined ? s.valores.length - 1 : s.desde; return h`<path d="${trozo(s.valores.slice(0, k + 1), 0)}" fill="none" stroke="var(--${s.color})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${k < s.valores.length - 1 ? h`<path d="${trozo(s.valores.slice(k), k)}" fill="none" stroke="var(--${s.color})" stroke-width="2" stroke-dasharray="4 4"/>` : ""}`; })}
      ${abajo.map(([i, t]) => h`<text x="${x(i)}" y="${alto - 3}" text-anchor="${i === 0 ? "start" : i === n - 1 ? "end" : "middle"}">${t}</text>`)}<g class="marca"></g></svg>`;
  }
  const texto = (v) => valor(v).replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c));

  function columnas(id, v, lee) {
    const [ancho, alto, izq, pie] = [330, 170, 34, 16];
    const marcas = marcasEje(0, v.maximo || 1, 3);
    const max = marcas[marcas.length - 1];
    const y = (n) => 6 + (1 - n / max) * (alto - pie - 10);
    const paso = (ancho - izq) / 12;
    const col = (x, n, color, claro) => (n > 0 ? h`<path d="M${x} ${y(0)}V${Math.min(y(0), y(n) + 2)}q0 -2 2 -2h${paso * 0.38 - 4}q2 0 2 2V${y(0)}z" fill="var(--${color})" opacity="${claro ? 0.4 : 1}"/>` : "");
    lecturas[id] = { ancho, x: (px) => Math.max(0, Math.min(11, Math.floor((px - izq) / paso))), lee,
      marca: (i) => h`<rect x="${izq + i * paso}" y="2" width="${paso}" height="${alto - pie}" rx="4" fill="var(--tenue)" opacity=".16"/>`.html };
    const cortas = etiquetasEje(marcas);
    return h`<div class="lectura" id="l-${id}">${lee(null)}</div><svg viewBox="0 0 ${ancho} ${alto}" data-grafica="${id}" role="img" aria-label="${texto(lee(null))}">
      ${marcas.map((m, i) => h`<line x1="${izq}" x2="${ancho}" y1="${y(m)}" y2="${y(m)}" stroke="var(--linea)" stroke-width="1"/><text x="${izq - 4}" y="${y(m) + 3}" text-anchor="end">${tapado() ? "" : cortas[i]}</text>`)}<g class="marca"></g>
      ${v.meses.map((m, i) => h`${col(izq + i * paso + paso * 0.1, m.ingresos, "verde", m.previsto)}${col(izq + i * paso + paso * 0.52, m.gastos, "rojo", m.previsto)}
        ${m.tope > 0 ? h`<line x1="${izq + i * paso + 1}" x2="${izq + (i + 1) * paso - 1}" y1="${y(m.tope)}" y2="${y(m.tope)}" stroke="var(--tope)" stroke-width="2"/>` : ""}
        <text x="${izq + (i + 0.5) * paso}" y="${alto - 3}" text-anchor="middle">${m.letra}</text>`)}</svg>`;
  }

  // ---- Pestañas
  // conDia: lo que va delante. Tocar uno abre el formulario. Los que solo están en el Excel, cuando se ha leído alguna vez.
  function movimiento(m, conDia, delBote = "del bote, no cuenta") {
    const enEuros = m.moneda === "EUR";
    const notas = [{ sin: "sin categoría", aparte: delBote }[m.tipo], { nuevo: "aún no en el Excel", cambio: "cambio sin enviar" }[m.espera], enEuros && m.tipo !== "sin" && m.total !== null && Math.abs(m.total - m.parte) > 0.01 && `de ${enLista(m.total)}`].filter(Boolean).join(" · ");
    const cifra = m.total === null ? "¿importe?" : enEuros ? enLista(m.tipo === "sin" ? m.total : m.parte) : `${formatoNumero(m.total, 2)} ${m.moneda}`;
    const dentro = h`<span>${conDia ? `${conDia} · ` : ""}${m.comercio}${notas ? h`<small>${notas}</small>` : ""}</span><b>${m.tipo === "ingreso" ? "+" : ""}${cifra}</b>`;
    if (datos.formas[m.id]) return h`<button class="mov" data-ir="editar:${m.id}">${dentro}<span class="ir">›</span></button>`;
    return h`<div class="mov">${dentro}</div>`;
  }
  const linea = (x) => h`<div class="mov"><span>${x.etiqueta}</span><b>${enLista(x.importe)}</b></div>`;

  // dif: cuánto más (o menos) que con lo que se compara.
  function barra(b, m, dif = 0) {
    const abierta = estado.abierta === b.etiqueta;
    const suyos = m.movimientos.filter((x) => (x.tipo === "gasto" || x.tipo === "aparte") && (b.categorias || []).includes(x.categoria));
    const lista = suyos.length + b.lineas.length;
    const lleno = b.limite > 0 ? b.gastado / b.limite : 0;
    const mas = Math.round(dif || 0);
    return h`<button class="barra" data-ir="abierta:${b.etiqueta}" aria-expanded="${String(abierta)}"><span class="fila"><span>${est().iconosEnMes ? cuadrito(b.etiqueta, b.categorias) : ""}${b.etiqueta}${mas ? h` <span class="q" style="white-space:nowrap">${mas > 0 ? "▲" : "▼"} ${redondo(Math.abs(mas))}</span>` : ""}${b.antes > 0 && m.anioPasado ? h` <span class="q" style="white-space:nowrap">· ${m.anioPasado.mes.slice(0, 4)}: ${redondo(b.antes)}</span>` : ""}</span><b>${euros(b.gastado)}</b><span class="q tope">${b.limite > 0 ? `de ${redondo(b.limite)}` : ""}</span><span class="flecha">${lista ? (abierta ? "▴" : "▾") : ""}</span></span>
      ${b.limite > 0 ? h`<span class="pista" style="display:block"><i style="width:${Math.max(0, Math.min(1, lleno)) * 100}%;background:var(--${nivelBarra(lleno)})"></i></span>` : ""}</button>
      ${abierta && lista ? h`<div class="lista">${suyos.map((x) => movimiento(x, String(x.dia)))}${b.lineas.map(linea)}</div>` : ""}`;
  }

  function acumulado(m) {
    let lleva = Math.max(0, m.sinDia);
    const puntos = m.dias.slice(0, m.hoy || m.dias.length).map((x) => (lleva += x));
    puntos[puntos.length - 1] = m.gastos; // con apuntes de más adelante o importes negativos, que acabe en la cifra de arriba
    return puntos;
  }

  // La media de los meses enteros de antes, hasta tres, de los que tienen días. n: cuántos han contado.
  function laMedia(meses, k) {
    const suyos = meses.slice(0, k).filter((x) => x.dias && x.entero).slice(-3);
    if (!suyos.length) return null;
    const media = (f) => suyos.reduce((s, x, i) => s + f(x, i), 0) / suyos.length;
    const cada = suyos.map(acumulado);
    return { n: suyos.length, mes: suyos[suyos.length - 1].mes,
      puntos: Array.from({ length: meses[k].dias ? meses[k].dias.length : 31 }, (_, d) => media((x, i) => cada[i][Math.min(d, cada[i].length - 1)])),
      hasta: (categorias, dia) => media((x) => x.movimientos.filter((y) => y.dia <= dia && categorias.includes(y.categoria)).reduce((s, y) => s + y.parte, 0)) };
  }

  // ---- Los recuadros de cada pestaña (panel-estilo: RECUADROS). Cada uno se pinta solo; cuáles salen y en qué orden, lo elige quien mira.
  // c: lo que hace falta de ese mes.
  function delMes(k) {
    const { meses } = datos.mes;
    const [m, antes] = [meses[k], meses[k - 1]];
    const fin = m.dias ? acumulado(m) : null;
    // Con lo que se compara: el mes pasado, la media de los de antes o nada (estilo.comparar).
    const como = est().comparar;
    const media = como === "media" ? laMedia(meses, k) : null;
    const pasado = media ? media.puntos : como === "mes" && antes && antes.dias && antes.entero ? acumulado(antes) : null;
    const elMes = (x) => de(x).split(" ")[0];
    const contra = media ? (media.n > 1 ? { corto: "de media", ley: `media de ${media.n} meses`, largo: `que la media de ${media.n} meses` } : { corto: `en ${elMes(media.mes)}`, ley: elMes(media.mes), largo: `que en ${elMes(media.mes)}` })
      : como === "mes" && antes ? { corto: `en ${elMes(antes.mes)}`, ley: elMes(antes.mes), largo: `que en ${elMes(antes.mes)}` } : null;
    // Como el Excel: cada categoría se compara solo con lo que tiene día, hasta el mismo día.
    const dif = (b) => {
      if (como === "mes") return b.diferencia;
      if (!media || !m.hoy || !b.categorias.length) return 0;
      return m.movimientos.filter((x) => x.dia <= m.hoy && b.categorias.includes(x.categoria)).reduce((s, x) => s + x.parte, 0) - media.hasta(b.categorias, m.hoy);
    };
    const hasta = fin && Math.max(fin.length, pasado ? Math.min(pasado.length, m.dias.length) : 0); // el último día de la gráfica
    const max = m.dias ? Math.max(...m.dias) : 0;
    const delDia = m.dias && estado.dia ? m.movimientos.filter((x) => x.dia === estado.dia) : [];
    const pasada = (b) => b.limite > 0 && Math.round(b.gastado) > Math.round(b.limite);
    const llena = (b) => (b.limite > 0 ? b.gastado / b.limite : 0);
    const orden = m.barras.slice().sort((x, y) => llena(y) - llena(x));
    const lee = (i) => {
      const d = i === null ? fin.length - 1 : i;
      return h`Día ${d + 1}: ${d < fin.length ? h`<b>${euros(fin[d])}</b>` : "–"}${pasado && pasado[Math.min(d, pasado.length - 1)] !== undefined ? h` <span class="q">· ${contra.corto}, ${euros(pasado[Math.min(d, pasado.length - 1)])}</span>` : ""}`;
    };
    return { m, fin, pasado, hasta, max, delDia, pasada, orden, lee, contra, dif };
  }
  const comparado = ({ m, contra, dif }) => (contra && m.barras.some((b) => Math.round(dif(b) || 0)) ? h`<p class="q" style="margin:-6px 0 10px">▲ ▼ más o menos ${contra.largo} a estas alturas</p>` : "");
  const PIEZAS = {};
  PIEZAS.mes = {
    cifras: ({ m }) => h`<div class="cifras"><div><small>Gastos</small><b class="mal">${euros(m.gastos)}</b></div><div><small>Ingresos</small><b class="bien">${euros(m.ingresos)}</b></div>
        <div><small>Ahorro</small><b class="${m.ahorroPct === null ? "" : m.ahorroPct >= m.objetivo ? "bien" : "mal"}">${m.ahorroPct === null ? "–" : `${m.ahorroPct < 0 ? "−" : ""}${Math.abs(Math.round(m.ahorroPct))}\u00a0%`}</b></div></div>`,
    ritmo: ({ m, fin, pasado, hasta, lee, contra }) => (!fin ? "" : h`${lineas("ritmo", { series: [...(pasado ? [{ color: "gris", valores: pasado.slice(0, m.dias.length) }] : []), { color: "rojo", valores: fin }], tope: m.tope, lee, cero: true,
          abajo: [[0, "1"], ...(hasta > 16 ? [[14, "15"]] : []), ...(hasta > 1 ? [[hasta - 1, String(hasta)]] : [])] })}
          ${leyenda([["rojo", "este mes"], ...(pasado ? [["gris", contra.ley]] : []), ...(m.tope > 0 ? [["tope", `tope para ahorrar: ${euros(m.tope)}`]] : [])])}`),
    categorias: ({ m, orden, pasada, contra, dif }) => h`<section class="hoja"><h2>En qué se ha ido</h2>${m.anioPasado && fraseAnioPasado(m.gastos, m.anioPasado.gastos, de(m.anioPasado.mes)) ? h`<p class="q" style="margin:-6px 0 10px">${fraseAnioPasado(m.gastos, m.anioPasado.gastos, de(m.anioPasado.mes))}</p>` : ""}${comparado({ m, contra, dif })}${[["Pasadas del límite", pasada], ["Dentro del límite", (b) => !pasada(b)]].map(([t, si]) => { const suyas = orden.filter(si); return suyas.length ? h`<h3>${t}</h3>${suyas.map((b) => barra(b, m, dif(b)))}` : ""; })}
        ${m.demas.length ? barra({ etiqueta: "Lo demás", categorias: [], gastado: m.demas.reduce((s, x) => s + x.importe, 0), limite: null, lineas: m.demas }, m) : ""}</section>`,
    dias: ({ m, max, delDia }) => (m.dias ? h`<section class="hoja"><h2>Día a día</h2><div class="cal">${["L", "M", "X", "J", "V", "S", "D"].map((d) => h`<small>${d}</small>`)}${Array(m.hueco).fill(h`<span></span>`)}
        ${m.dias.map((v, i) => h`<button class="dia ${m.hoy && i + 1 > m.hoy ? "no" : ""} ${estado.dia === i + 1 ? "sel" : ""}" data-ir="dia:${i + 1}" style="background:rgba(var(--mancha),${v > 0 ? (0.12 + 0.6 * Math.sqrt(v / max)).toFixed(2) : 0.04})" aria-label="Día ${i + 1}: ${enLista(v)}"><i>${i + 1}</i>${tapado() ? "" : Math.abs(v) > 0.5 ? corto(v) : m.movimientos.some((x) => x.dia === i + 1) ? "•" : ""}</button>`)}</div>
        ${estado.dia && estado.dia <= m.dias.length ? h`<h3 class="eldia">${SEMANA[(m.hueco + estado.dia - 1) % 7]} ${estado.dia} · ${enLista(m.dias[estado.dia - 1])}</h3><div class="lista">${delDia.length ? delDia.map((x) => movimiento(x)) : h`<div class="mov"><span class="q">Nada apuntado</span></div>`}</div>` : ""}
        <p class="q" style="margin:10px 0 0">${euros(m.gastos - m.sinDia)} con día y ${euros(m.sinDia)} sin día (alquiler, suscripciones y lo que escribes a mano en el Excel).</p></section>`
      : h`<p class="q" style="margin:0 14px">En ${de(m.mes)} no hay gastos con día: el calendario sale desde que apuntas con el iPhone.</p>`),
  };

  function verMes() {
    const { meses } = datos.mes;
    const k = Math.max(0, meses.findIndex((m) => m.mes === estado.mes));
    if (meses[k].sinDatos) return h`${busca.conLupa(personas())}<div class="hoja vacio">${datos.leyendo ? "Leyendo tu Excel…" : "Aún no hay datos de este mes."}</div>`;
    const c = delMes(k);
    const cuales = est().recuadros.mes;
    // La gráfica justo detrás de las cifras va en su mismo recuadro; en otro sitio, en uno suyo.
    const pieza = (r, i) => {
      if (r === "cifras") { const g = cuales[i + 1] === "ritmo" ? PIEZAS.mes.ritmo(c) : ""; return h`<section class="hoja">${PIEZAS.mes.cifras(c)}
        ${g ? h`<div style="height:12px"></div>${g}` : ""}</section>`; }
      if (r !== "ritmo") return PIEZAS.mes[r](c);
      const g = cuales[i - 1] === "cifras" ? "" : PIEZAS.mes.ritmo(c);
      return g ? h`<section class="hoja"><h2>Cómo va el mes</h2>${g}</section>` : "";
    };
    // Eliminar varios del mes: solo si hay alguno que se pueda tocar (los de este mes y el pasado).
    const eliminar = (c.m.movimientos || []).filter((x) => x.editable).length > 1 ? h`<button class="boton" style="margin:0 14px 14px" data-ir="eliminarMes:${c.m.mes}">Eliminar varios…</button>` : "";
    return h`${busca.conLupa(personas())}${cuales.map(pieza)}${eliminar}`;
  }

  PIEZAS.anio = {
    cifras: ({ v, chips, futuro, real, lee }) => h`<section class="hoja">${chips}
        <div class="cifras"><div><small>Gastos</small><b class="mal">${euros(v.gastos)}</b></div><div><small>Ingresos</small><b class="bien">${euros(v.ingresos)}</b></div><div><small>Ahorro</small><b class="${real !== null && real >= v.objetivo ? "bien" : "mal"}">${real === null ? "–" : `${Math.round(real)}\u00a0%`}</b></div></div>
        <small style="margin:4px 0 12px;text-wrap:balance">${v.ahorro < 0 ? `${futuro ? "Faltarán" : "Faltan"} ${euros(-v.ahorro)}` : `${futuro ? "Ahorrarás" : "Has ahorrado"} ${euros(v.ahorro)}`}${futuro ? ", según lo previsto en tu Excel" : ""}: ${euros(Math.abs(v.ahorro - v.meta))} ${v.ahorro >= v.meta ? "más" : "menos"} que tu objetivo (${formatoNumero(v.objetivo, Number.isInteger(v.objetivo) ? 0 : 1)}\u00a0%)</small>
        ${columnas("anio", v, lee)}${leyenda([["verde", "ingresos"], ["rojo", "gastos"], ["tope", "tope para ahorrar"]])}</section>`,
    mapa: ({ v, celda, enMes }) => (v.mapa.length ? h`<section class="hoja"><h2>Mapa por categorías</h2><div class="mapa"><span></span>${v.meses.map((m) => h`<small>${m.letra}</small>`)}
        ${v.mapa.map((f, a) => { const max = Math.max(...f.valores.map((x) => x || 0), 1); return h`<span>${f.etiqueta}</span>${f.valores.map((x, i) => h`<button class="celda ${estado.celda && estado.celda[0] === a && estado.celda[1] === i ? "sel" : ""}" data-ir="celda:${a}.${i}" style="background:rgba(var(--mancha),${x > 0 ? (0.1 + 0.62 * (x / max)).toFixed(2) : x === null ? 0 : 0.04})" aria-label="${f.etiqueta}, ${de(v.meses[i].mes)}: ${x === null ? "sin datos" : euros(x)}">${x > 0.5 && !tapado() ? formatoCorto(x) : ""}</button>`)}`; })}</div>
        <p class="lectura" style="margin:10px 0 0">${celda ? h`<b>${celda[0].etiqueta}</b>, ${de(celda[1].mes)}: ${celda[0].valores[estado.celda[1]] === null ? "sin datos" : euros(celda[0].valores[estado.celda[1]])}${enMes(celda[1].mes)}` : h`<span class="q">Más ${sinRojo() ? "color" : "rojo"}, más gasto. Cada fila tiene su propia escala.</span>`}</p></section>` : ""),
    dinero: ({ dinero }) => (dinero.puntos.length > 1 ? h`<section class="hoja"><h2>Dinero total</h2>${elHorizonte(dinero)}<p class="q" style="margin:4px 0 0">Discontinua: lo que prevé tu Excel. Al empezar cada mes.</p></section>` : ""),
  };

  function verAnio() {
    const { vistas, dinero } = datos.anio;
    const v = vistas.find((x) => x.nombre === estado.vista) || vistas[0];
    const futuro = v.meses.every((m) => m.previsto);
    const real = v.ingresos > 0 ? (v.ahorro / v.ingresos) * 100 : null;
    const enMes = (mes) => (datos.mes.meses.some((m) => m.mes === mes) ? h` <button class="boton" style="min-height:0" data-ir="mes:${mes}">Verlo ›</button>` : "");
    const lee = (i) => (i === null ? h`<span class="q">Toca un mes para ver sus cifras.</span>` : v.meses[i].hay ? h`<b>${de(v.meses[i].mes)}</b>: gastos ${euros(v.meses[i].gastos)} de ${euros(v.meses[i].ingresos)}, ${v.meses[i].ahorro < 0 ? "faltan" : "ahorro"} ${euros(Math.abs(v.meses[i].ahorro))}${v.meses[i].previsto ? " (previsto)" : enMes(v.meses[i].mes)}` : h`<b>${de(v.meses[i].mes)}</b>: sin datos`);
    const celda = estado.celda && v.mapa[estado.celda[0]] ? [v.mapa[estado.celda[0]], v.meses[estado.celda[1]]] : null;
    const chips = h`<div class="chips">${vistas.map((x) => h`<button data-ir="vista:${x.nombre}" class="${x === v ? "si" : ""}">${x.nombre}</button>`)}</div>`;
    const c = { v, dinero, chips, futuro, real, lee, celda, enMes };
    const cuales = est().recuadros.anio;
    // Sin las cifras, el año se sigue eligiendo arriba.
    return h`${personas()}${!cuales.includes("cifras") && cuales.includes("mapa") ? chips : ""}${cuales.map((r) => PIEZAS.anio[r](c))}`;
  }

  // El dinero total, hasta el final del año que se elija. Sin elegir, el que viene.
  function elHorizonte({ puntos, hoy }) {
    const { este } = datos.anio;
    const anios = [...new Set(puntos.map((p) => p.mes.slice(0, 4)))].filter((a) => a >= este && puntos.some((p) => p.mes === `${a}-12`));
    const hasta = anios.includes(estado.hasta) ? estado.hasta : anios.find((a) => a > este) || anios[anios.length - 1];
    const suyos = hasta ? puntos.filter((p) => p.mes <= `${Number(hasta) + 1}-01`) : puntos;
    const fin = suyos[suyos.length - 1];
    return h`${anios.length > 1 ? h`<small style="margin-bottom:6px">Hasta el final de</small><div class="chips">${anios.map((a) => h`<button data-ir="hasta:${a}" class="${a === hasta ? "si" : ""}">${a}</button>`)}</div>` : ""}${previsto("dinero", { puntos: suyos, hoy })}
      ${anios.length > 1 && fin.mes > `${este}-12` ? h`<p class="lectura" style="margin:8px 0 0">En ${de(fin.mes)}: <b>${euros(fin.total)}</b> <span class="q">previsto</span></p>` : ""}`;
  }

  // { puntos: [{ mes, total }], hoy }: lo pasado en continua y lo previsto en discontinua.
  function previsto(id, { puntos, hoy }, cero = false) {
    const lee = (i) => { if (cero && i === null) return h`<span class="q">Toca la gráfica para ver otro mes.</span>`; const k = i === null ? Math.max(0, hoy) : i; return h`${de(puntos[k].mes)}: <b>${euros(puntos[k].total)}</b>${k > hoy ? h` <span class="q">previsto</span>` : ""}`; };
    const anios = puntos.map((p, i) => [i, p.mes]).filter(([i, m]) => i && m.endsWith("-01") && i < puntos.length - 2).map(([i, m]) => [i, m.slice(0, 4)]);
    return lineas(id, { cero, series: [{ color: "azul", valores: puntos.map((p) => p.total), desde: Math.max(0, hoy) }], abajo: anios, lee });
  }

  // ---- Las fotos de los botes: las manda el script al abrir, de una en una. Van por el id del bote o, si no tiene, por su nombre.
  const lasFotos = {};
  const claveDeBote = (b) => b.id || b.suNombre || b.nombre; // en «Juntos», el nombre lleva detrás de quién es
  const fotoDe = (b) => { const f = lasFotos[claveDeBote(b)]; return f ? h`<img class="foto" src="${f}" alt="">` : ""; };
  const ponerFotos = (x) => { for (const [clave, f] of Object.entries(x)) if (f) lasFotos[clave] = f; else delete lasFotos[clave]; };

  function verBotes() {
    return h`${personas()}${datos.botes.botes.map((b, i) => { const p = b.puntos[Math.max(0, b.hoy)]; const antes = b.puntos[b.hoy - 1]; return h`<section class="hoja">${fotoDe(b)}<h2>${elegido(b.nombre) ? cuadrito(b.nombre) : ""}${b.nombre}</h2><div class="gr">${euros(p.total)}</div><small style="margin-bottom:10px">al acabar ${de(p.mes)}${antes ? ` · ${signo(p.total - antes.total)} este mes` : ""}</small>${b.puntos.some((x) => x.total !== p.total) ? previsto(`bote${i}`, b, true) : ""}${bote.acciones(b)}</section>`; })}${bote.pie()}
      ${datos.botes.botes.length ? h`<p class="q" style="margin:0 14px">${datos.botes.cuenta === false ? "" : "Lo que aportas cuenta como gasto ese mes: ya no está en tu dinero total. "}Discontinua: lo que se prevé.</p>` : ""}`;
  }

  function verInversiones() {
    const v = datos.inversiones;
    if (!v) return h`${personas()}${seg.seccion()}`; // sin inversiones, solo lo que se sigue
    const juntos = datos.modo === "juntos"; // las de los dos, solo para mirar
    const nombreDe = (modo) => (datos.otros.find((o) => o.modo === modo) || {}).nombre;
    const mio = !datos.otros.length || datos.otros[0].modo === datos.modo; // la primera es quien lleva este iPhone
    if (!v.inversiones.length) return h`${personas()}<section class="hoja vacio">${juntos ? "Aún no hay ninguna." : mio ? "Aún no has apuntado ninguna." : `${nombreDe(datos.modo)} aún no tiene ninguna.`}${juntos ? "" : h`<button class="elige" style="width:100%;margin-top:16px" data-ir="i.nuevo:">Apuntar la primera</button>`}</section>${seg.seccion()}`;
    const tramos = [["1 mes", 31], ["3 meses", 92], ["Todo", 9999]].filter((_, i, l) => !i || v.evolucion.length > l[i - 1][1]);
    const [nombre, cuantos] = tramos.find(([n]) => n === estado.tramo) || tramos[tramos.length - 1];
    const e = v.evolucion.slice(-cuantos);
    const lee = (i) => { const x = e[i === null ? e.length - 1 : i]; return h`${dia(x.dia)}: <b>${euros(x.valor)}</b> <span class="q">· puesto ${euros(x.puesto)}</span>`; };
    const color = (n) => (Math.round(n) === 0 ? "" : n < 0 ? "mal" : "bien");
    const viejo = (x) => (Date.parse(v.generado.slice(0, 10)) - Date.parse(x.dia)) / 86400000 > 6; // un fondo tarda hasta cinco días en publicar su precio
    const linea = (x) => h`<span>${juntos ? `${x.nombre} · ${nombreDe(x.de)}` : x.nombre}<small>${x.valor > 0.005 ? [x.esteMes !== null && `último mes ${signo(x.esteMes)}`, !x.isin ? `puesto a mano el ${dia(x.dia)}` : viejo(x) && `precio del ${dia(x.dia)}`].filter(Boolean).join(" · ") : "ya no te queda nada"}</small></span><span style="text-align:right"><b>${euros(x.valor)}</b><small class="${color(x.ganado)}">${signo(x.ganado)}</small></span>`;
    const c = { v, juntos, e, nombre, tramos, lee, color, linea };
    return h`${personas()}${est().recuadros.inversiones.map((r) => PIEZAS.inversiones[r](c))}${juntos ? h`<p class="q" style="margin:0 14px 12px">Para apuntar o corregir, toca arriba de quién es.</p>` : ""}${seg.seccion()}`;
  }
  PIEZAS.inversiones = {
    total: ({ v, e, nombre, tramos, lee, color }) => h`<section class="hoja"><div class="gr">${euros(v.valor)}</div>
        <div class="fila" style="margin-top:6px"><span class="q">Desde el principio</span><b class="${color(v.ganado)}">${signo(v.ganado)}</b><span class="q pct">${pct(v.pct * 100)}</span></div>
        <div class="fila" style="margin-bottom:12px"><span class="q">Último mes</span><b class="${color(v.esteMes)}">${signo(v.esteMes)}</b><span class="q pct">${v.mesPct === null ? "" : pct(v.mesPct * 100)}</span></div>
        ${e.length > 1 ? h`${tramos.length > 1 ? h`<div class="chips">${tramos.map(([n]) => h`<button data-ir="tramo:${n}" class="${n === nombre ? "si" : ""}">${n}</button>`)}</div>` : ""}
        ${lineas("cartera", { series: [{ color: "tenue", valores: e.map((x) => x.puesto) }, { color: "azul", valores: e.map((x) => x.valor) }], abajo: [[0, dia(e[0].dia)], [e.length - 1, dia(e[e.length - 1].dia)]], lee })}${leyenda([["azul", "lo que valen"], ["tenue", "lo que has puesto"]])}`
        : h`<p class="q">La gráfica sale con dos días apuntados.</p>`}</section>`,
    lista: ({ v, juntos, linea }) => h`<section class="hoja"><h2>Una a una</h2>${v.inversiones.slice().sort((a, b) => b.valor - a.valor).map((x) => (juntos ? h`<div class="mov">${linea(x)}</div>` : h`<button class="mov" data-ir="i.ficha:${x.nombre}">${linea(x)}<span class="ir">›</span></button>`))}</section>`,
  };

  // ---- Pintar y tocar
  per = personalizar({ h, datos: () => datos, E, guardado, vestir: () => vestir(), pintar: () => pintar(), icono, alMes: (donde) => { estado.pestana = donde; delete estado.buscar; }, lasFotos, claveDeBote, editor, dibujar: (r) => ini.dibujado(r) });
  const form = formulario({ h, justo, icono, est, datos: () => datos, pintar: () => pintar(), linea: (id, p) => h`<button class="mov" data-ir="editar:${id}"><span>${p.comercio}<small>${dia(p.fecha)}</small></span><b>${p.importe === null ? "¿importe?" : p.moneda === "EUR" ? enLista(p.importe) : `${formatoNumero(p.importe, 2)} ${p.moneda}`}</b><span class="ir">›</span></button>` });
  const seg = seguimiento({ h, justo, dia, pintar: () => pintar(), lineas, inicial: seguidos, alAnadir: () => { estado.pestana = "inversiones"; } });
  let elPaso = ""; // por dónde va lo que tarda
  const cola = (nueva) => (nueva ? (enCola = nueva) : enCola);
  const deQuien = (modo) => (modo === datos.modo ? datos : recordadas[modo] || datos);
  const inv = inversiones({ h, justo, datos: () => datos, deQuien, pintar: () => pintar(), dia, cola });
  const bote = botes({ h, justo, enLista, datos: () => datos, deQuien, pintar: () => pintar(), dia, de, cola, viaje: (mas) => form.abrir(null, Object.assign({ categoria: (datos.apuntar || {}).deViajes || "Viajes" }, mas)) });
  const pat = patrimonio({ h, justo, euros, datos: () => datos, personas, pintar: () => pintar(), dia, de, cola, estado, lineas, est });
  PIEZAS.patrimonio = pat.piezas;
  const aj = ajustes({ h, justo, fuera: () => Object.keys(ABAJO).filter((c) => hay(c) && !est().pestanas.includes(c)).map((c) => [c, ABAJO[c], ICONOS[c]]), hay: () => losAjustes, poner: (a) => { losAjustes = a; }, pintar: () => pintar(), dia, fijo: (x) => form.abrirFijo(x), empezada: () => !!datos.inversiones });
  const preg = cuestionario({ h, justo, hay: () => losAjustes, pintar: () => pintar(), cola, de, alMes: () => { estado.pestana = "mes"; }, empezada: () => !!datos.inversiones });
  const busca = buscador({ h, justo: enLista, cubrir, datos: () => datos, pintar: () => pintar(), movimiento, de, estado });
  const ini = inicio({ h, form, justo, enLista, de, datos: () => datos, ajustes: () => losAjustes, E, est, piezas: { delMes, mes: PIEZAS.mes, barra, comparado }, euros, signo, dia, movimiento, cuadrito, elegido, fotoDe, cubrir,
    alA: (c, mas) => { IR.pestana(c); if (mas) Object.assign(estado, { mes: datos.mes.meses[datos.mes.meses.length - 1].mes }, mas); pintar(); } });
  const hay = (c) => (c === "inicio" ? ini.hay() : !!datos[c] || (c === "inversiones" && seg.hay())); // Inicio no tiene datos suyos; Inversiones sale también si solo se sigue algo
  const FORMAS = [form, inv, bote, pat, aj, preg, per, seg];
  const abierta = () => FORMAS.find((x) => x.abierto());
  // Lo que aún no está en el Excel y lo que no ha valido.
  const enCamino = () => enCola.map((x) => (x.fallo ? h`<button class="aviso fallo" data-ir="${{ bote: "b", patrimonio: "p", cuestionario: "c" }[x.pedido.de] || "i"}.cola:${x.clave}">Sin apuntar: ${x.pedido.texto}<small style="color:inherit">${x.fallo} Toca para arreglarlo ›</small></button>`
    : h`<div class="aviso" role="status">${x.pedido.texto}<small>${x.espera ? `Aún no está en tu Excel. ${x.espera}` : h`<span id="paso">${elPaso || "Guardando en tu Excel…"}</span>`}</small></div>`));
  let visto = false; // lo último que se ha apuntado se dice hasta que se toca otra cosa
  const hecho = () => (datos.hecho && !visto ? h`<div class="aviso hecho" role="status">${datos.hecho.texto}<small>${datos.hecho.detalle ? datos.hecho.detalle : datos.hecho.enExcel ? "Ya está en tu Excel" : datos.leyendo ? "Enviando a tu Excel…" : datos.esperan ? "Se enviará al Excel más tarde" : "Ya está en tu Excel"}</small>${ini.deshacer(datos.hecho)}</div>` : "");
  const VER = { inicio: () => h`${personas()}${ini.ver()}`, mes: verMes, anio: verAnio, botes: verBotes, inversiones: verInversiones, patrimonio: pat.lista, ajustes: aj.lista };
  const EN_AJUSTES = { "Gastos-Pausa": "pausa", "Gastos-Actualizar": "actualizar" };
  const avisar = (a) => (a.lista ? h`<button class="aviso" data-ir="revisar:">${a.texto}</button>` : EN_AJUSTES[a.script] ? h`<a class="aviso" href="#" data-pide="a.abrir:${EN_AJUSTES[a.script]}">${a.texto}</a>` : h`<a class="aviso" ${a.script ? h`href="${abrir(a.script)}"` : ""}>${a.texto}</a>`);
  let porEditar = null; // el gasto de un aviso, si aún no se ha leído
  let perdido = false;
  const buscando = () => (porEditar ? h`<div class="aviso" role="status">Buscando ese gasto…</div>` : perdido ? h`<div class="aviso">No he podido abrir ese gasto: ya no está en tu Excel, o no hay conexión.</div>` : "");
  function reloj() {
    // Con las flechas no cabe el día y la hora; y con el ojo además, ni la hora.
    const laHora = (x) => (estado.pestana !== "mes" ? x : est().tapar === "no" ? x.replace(/^(\d+\/\d+) .*/, "$1") : "");
    const leyendo = datos.leyendo || esperando();
    const suya = (estado.pestana === "ajustes" || estado.pestana === "inicio" ? null : datos[estado.pestana]) || datos.mes;
    return h`<a class="hora ${leyendo ? "leyendo" : ""}" href="gastos-panel://leer/${elegida}" aria-label="${leyendo ? "Leyendo tu Excel" : "Actualizar"}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3.5V8h-4.5"/></svg>${laHora((suya || {}).hora || "")}</span></a>`;
  }
  let pintada = null; // la pestaña que se ve
  let porLlegar = {}; // la pestaña y el mes en que se estaba, si sus datos aún se están leyendo: al llegar se vuelve ahí
  function pintar() {
    vestir();
    const y = window.scrollY;
    const tiras = () => [...document.querySelectorAll(".chips")];
    const corridas = tiras().map((t) => t.scrollLeft); // que al repintar no vuelvan al principio
    lecturas = {};
    document.body.className = esperando() && !abierta() ? "esperando" : ""; // lo de la anterior, sin que se pueda leer
    if (abierta()) {
      document.body.innerHTML = abierta().ver(tapado() ? { html: cubrir(valor(hecho())) } : hecho()).html; // dentro, las cifras de verdad
      window.scrollTo(0, y);
      return;
    }
    const { meses } = datos.mes;
    Object.assign(estado, porLlegar);
    porLlegar = {};
    const aFalta = (campo, hay, otra) => {
      if (hay) return;
      if (datos.leyendo && estado[campo]) porLlegar[campo] = estado[campo];
      estado[campo] = otra;
    };
    aFalta("pestana", hay(estado.pestana), "mes");
    aFalta("mes", meses.some((m) => m.mes === estado.mes), meses[meses.length - 1].mes);
    const k = meses.findIndex((m) => m.mes === estado.mes);
    const enInicio = estado.pestana === "inicio"; // siempre con el mes en curso: sus avisos y sus preguntas son los de Mes
    const avisos = datos.avisos[enInicio ? "mes" : estado.pestana] || [];
    const titulo = estado.pestana === "mes" ? de(estado.mes) : (enInicio && est().saludo) || ABAJO[estado.pestana];
    const enBusca = estado.pestana === "mes" && busca.abierto();
    const sinGuardar = per.barra();
    document.body.innerHTML = cubrir(h`<header>${enBusca ? h`<button class="paso" data-ir="q.cerrar:" aria-label="Volver al mes">‹</button><h1>Buscar</h1>` : h`${estado.pestana === "mes" ? h`<button class="paso" data-ir="paso:-1" ${k > 0 ? "" : "disabled"} aria-label="Mes anterior">‹</button>` : ""}
        <h1 ${enInicio ? h`class="saludo"` : ""} style="${estado.pestana === "mes" ? "text-align:center" : ""}">${titulo.charAt(0).toUpperCase() + titulo.slice(1)}</h1>${estado.pestana === "mes" ? h`<button class="paso" data-ir="paso:1" ${k < meses.length - 1 ? "" : "disabled"} aria-label="Mes siguiente">›</button>` : ""}`}
        ${ojo()}${reloj()}${estado.pestana === "inversiones" ? (datos.modo === "juntos" || !datos.inversiones ? "" : h`<button class="mas" data-ir="i.nuevo:" aria-label="Apuntar una inversión"></button>`) : estado.pestana === "botes" && bote.hay() ? h`<button class="mas" data-ir="b.nuevo:" aria-label="Gastar, aportar o crear un bote"></button>` : estado.pestana === "patrimonio" ? (pat.puede() ? h`<button class="mas" data-ir="p.nuevo:" aria-label="Añadir algo a tu patrimonio"></button>` : "") : estado.pestana !== "ajustes" && datos.apuntar ? h`<button class="mas" data-ir="apuntar:" aria-label="Apuntar un gasto"></button>` : ""}</header>
      <main>${hecho()}${visto ? "" : ini.decir()}${aj.decir()}${per.decir()}${buscando()}${enCamino()}${enBusca ? h`${personas()}${busca.ver()}` : h`${estado.pestana === "mes" || enInicio ? preg.enElMes() : ""}${avisos.map(avisar)}${VER[estado.pestana]()}`}</main>${sinGuardar || (datos.deAntes ? h`<div class="deantes" role="status">Actualizando las cifras…</div>` : "")}
      <nav>${est().pestanas.filter(hay).map((c) => h`<button data-ir="pestana:${c}" class="${c === estado.pestana ? "si" : ""}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONOS[c]}"/></svg>${CORTOS[c] || ABAJO[c]}</button>`)}</nav>`.html);
    window.scrollTo(0, y);
    if (estado.pestana === pintada) tiras().forEach((t, i) => { t.scrollLeft = corridas[i] || 0; });
    pintada = estado.pestana;
  }

  const alternar = (campo, v) => { estado[campo] = estado[campo] === v ? null : v; };
  const IR = {
    // Lo abierto en Inicio no sigue abierto en Mes, ni al revés.
    pestana: (v) => { if (v === "inicio" || estado.pestana === "inicio") Object.assign(estado, { dia: null, abierta: null }); estado.pestana = v; delete estado.buscar; window.scrollTo(0, 0); },
    paso: (v) => { const { meses } = datos.mes; const k = meses.findIndex((m) => m.mes === estado.mes) + Number(v); if (meses[k]) Object.assign(estado, { mes: meses[k].mes, dia: null }); },
    mes: (v) => { Object.assign(estado, { pestana: "mes", mes: v, dia: null, abierta: null }); window.scrollTo(0, 0); },
    abierta: (v) => alternar("abierta", v), dia: (v) => alternar("dia", Number(v)), vista: (v) => { Object.assign(estado, { vista: v, celda: null }); },
    celda: (v) => { estado.celda = v.split(".").map(Number); }, ojo: () => { estado.tapado = !tapado(); }, tramo: (v) => { estado.tramo = v; }, hasta: (v) => { estado.hasta = v; },
  };
  const SUYAS = { "i.": inv, "b.": bote, "p.": pat, "a.": aj, "c.": preg, "e.": per, "q.": busca, "n.": ini, "s.": seg }; // de quién es cada toque y cada campo; los demás, del formulario de gastos o de la página
  // Guardar es un enlace que solo entiende el script (Gastos-Panel); la página no sale de aquí.
  function pedir(e) {
    const b = e.target.closest("[data-pide]");
    if (!b) return;
    const que = b.dataset.pide;
    const suya = SUYAS[que.slice(0, 2)];
    const url = suya ? suya.pedir(que.slice(2)) : form.pedir(que);
    if (url) b.href = url;
    else e.preventDefault();
  }
  const alEscribir = (e) => {
    if (e.target.dataset && e.target.dataset.foto !== undefined) { if (e.type === "change") per.foto(e.target.files && e.target.files[0]); return; }
    const campo = e.target.dataset && e.target.dataset.campo;
    const suya = campo && SUYAS[campo.slice(0, 2)];
    if (suya) suya.escribir(campo.slice(2), e.target.value);
    else if (campo) form.escribir(campo, e.target.value);
  };
  document.addEventListener("touchstart", () => {}, { passive: true }); // sin esto, iOS no enseña que se está pulsando
  // Arrastrar hacia abajo estando arriba del todo = tocar el botón de actualizar.
  let arrastre = null;
  document.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    arrastre = e.touches.length === 1 && window.scrollY <= 0 && t ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    const a = arrastre;
    arrastre = null;
    const t = e.changedTouches && e.changedTouches[0];
    if (!a || !t || window.scrollY > 0) return;
    const dy = t.clientY - a.y, dx = Math.abs(t.clientX - a.x);
    const boton = document.querySelector("a.hora:not(.leyendo)");
    if (dy >= 80 && dy > 2 * dx && boton && !document.activeElement.matches("input,textarea,select")) boton.click();
  }, { passive: true });
  document.addEventListener("input", alEscribir);
  document.addEventListener("change", alEscribir);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && (busca.escribiendo() || preg.abierto() || seg.escribiendo())) e.target.blur(); }); // cierra el teclado y deja ver lo encontrado, o el botón de seguir
  function poner(nuevos) {
    if (nuevos.modo !== datos.modo) estado.celda = null; // en la otra persona, esa fila del mapa puede ser otra categoría
    // Lo apuntado con un botón sigue dicho, con su «Deshacer», hasta que se toque otra cosa.
    if (!nuevos.hecho && datos.hecho && !visto && ini.esMio(datos.hecho.n)) nuevos = Object.assign({}, nuevos, { hecho: datos.hecho });
    datos = nuevos;
  }
  // Lo recordado. Si no está al día, el script está leyendo lo nuevo: sin los avisos de entonces, que puede que ya no valgan.
  const ponerRecordada = () => { if (recordadas[elegida]) poner(alDia(elegida) ? recordadas[elegida] : Object.assign({}, recordadas[elegida], { leyendo: true, avisos: {} })); };
  // El enlace sigue su curso hasta el script. No se repinta durante el toque: el enlace que se está pulsando tiene que seguir ahí.
  function cambiar(enlace) {
    const { modo } = enlace.dataset;
    if (modo === elegida) return;
    enlace.href = `gastos-panel://${alDia(modo) ? "ver" : "leer"}/${modo}`;
    elegida = modo;
    setTimeout(() => { ponerRecordada(); pintar(); }, 0);
  }
  document.addEventListener("click", (e) => {
    const otra = e.target.closest("[data-modo]");
    if (otra) return cambiar(otra);
    const b = e.target.closest("[data-ir]");
    if (!b) return pedir(e);
    if (b.disabled) return;
    const [que, ...v] = b.dataset.ir.split(":");
    visto = true;
    perdido = false;
    porEditar = null; // ha seguido con otra cosa
    aj.olvidar();
    per.olvidar();
    if (que.startsWith("f.")) return form.tocar(que.slice(2), v.join(":"));
    if (SUYAS[que.slice(0, 2)]) return SUYAS[que.slice(0, 2)].tocar(que.slice(2), v.join(":"));
    if (que === "apuntar") return form.abrir(null);
    if (que === "editar") return form.abrir(v.join(":"));
    if (que === "revisar") return form.revisar();
    if (que === "eliminarMes") return form.revisarMes(v.join(":"));
    porLlegar = {}; // ha seguido desde donde está
    IR[que](v.join(":"));
    pintar();
  });
  const leer = (e) => {
    const svg = e.target.closest && e.target.closest("[data-grafica]");
    if (!svg || (e.type === "pointermove" && e.pointerType === "mouse" && !e.buttons)) return;
    const g = lecturas[svg.dataset.grafica];
    const caja = svg.getBoundingClientRect();
    const i = g.x(((e.clientX - caja.left) / caja.width) * g.ancho);
    svg.querySelector(".marca").innerHTML = g.marca(i);
    document.getElementById(`l-${svg.dataset.grafica}`).innerHTML = cubrir(valor(g.lee(i)));
  };
  // El mismo dedo que lee una gráfica arrastra un recuadro al cambiar el Inicio.
  document.addEventListener("pointerdown", (e) => { per.coger(e); leer(e); });
  document.addEventListener("pointermove", (e) => { per.llevar(e); leer(e); });
  document.addEventListener("pointerup", (e) => per.soltar(e));
  document.addEventListener("pointercancel", () => per.dejar());
  const escribiendo = () => FORMAS.some((x) => x.escribiendo());
  // Ha llegado algo. Con un formulario abierto no se toca nada: se ve al cerrarlo. Escribiendo en el buscador, todo menos el campo.
  function alLlegar() {
    if (escribiendo()) return;
    if (!busca.escribiendo()) return pintar();
    busca.refrescar();
    const [r, p] = [document.querySelector("header .hora"), document.querySelector(".deantes")];
    if (r) r.outerHTML = reloj().html;
    if (p && !datos.deAntes) p.remove();
  }
  let dicho = null; // lo último que se ha dicho que ya está
  // La respuesta a un botón vale aunque llegue con lo de quien ya no se mira: se dice donde se esté, con su «Deshacer».
  const deBoton = (nuevos) => !!nuevos.hecho && ini.guardado(nuevos.hecho.n);
  const decirDeBoton = (suHecho) => { datos = Object.assign({}, datos, { hecho: suHecho }); visto = false; alLlegar(); };
  window.recibir = (nuevos) => {
    recordar(nuevos);
    const deUnBoton = deBoton(nuevos);
    if (nuevos.modo !== elegida) { if (deUnBoton) decirDeBoton(nuevos.hecho); return; } // ha llegado después de tocar a otra
    poner(nuevos);
    const cerrado = datos.hecho && form.guardado(datos.hecho.n);
    const otraDicha = datos.hecho && datos.hecho.enExcel && datos.hecho.enExcel !== dicho;
    if (otraDicha) dicho = datos.hecho.enExcel;
    if (cerrado || deUnBoton || otraDicha) visto = false;
    if (porEditar && datos.formas[porEditar] && !abierta()) form.abrir(porEditar);
    if (porEditar && !datos.leyendo && !datos.formas[porEditar]) perdido = true;
    if (porEditar && (datos.formas[porEditar] || !datos.leyendo)) porEditar = null;
    if (cerrado) pintar();
    else alLlegar();
    if (cerrado) form.subir();
  };
  // Lo de otra persona, para cuando se toque. Si ya se está esperando por ella, sale.
  window.tener = (suyos) => {
    recordar(suyos);
    if (deBoton(suyos)) decirDeBoton(suyos.hecho);
    if (suyos.modo !== elegida || !esperando()) return;
    ponerRecordada();
    alLlegar();
  };
  window.fallo = (texto, yaCuenta, n) => {
    const deAqui = ini.fallo(texto, n);
    if (deAqui === "deshacer") { visto = false; pintar(); } else if (!deAqui) form.fallo(texto, yaCuenta);
  };
  window.fotos = (x) => { ponerFotos(x); alLlegar(); };
  window.laFoto = () => per.porGuardar(); // la elegida y ya reducida: el script la recoge de aquí
  window.ajuste = (r) => {
    if (r.ajustes) losAjustes = r.ajustes;
    if (r.fotos) ponerFotos(r.fotos);
    if (preg.contestado(r) || per.contestado(r)) return;
    aj.contestado(r);
    if (r.inversiones) porLlegar = { pestana: "inversiones" };
  };
  window.paso = (texto) => { elPaso = texto; const s = document.getElementById("paso"); if (s) s.textContent = texto; };
  window.cola = (lista) => {
    elPaso = "";
    enCola = lista;
    alLlegar();
  };
  window.encontrado = (x) => inv.encontrado(x);
  window.seguido = (r) => { if (!seg.contestado(r)) alLlegar(); }; // lo que se sigue: una respuesta o precios nuevos
  // Lo que se ha tocado en el widget o en un aviso: { apuntar: [categorías] }, { editar: id }, { revisar: true } o { ajuste: pantalla }.
  const { apuntar, editar, revisar, ajuste } = estado;
  for (const campo of ["apuntar", "editar", "revisar", "ajuste"]) delete estado[campo];
  if (editar && !datos.formas[editar]) porEditar = editar;
  pintar();
  if (apuntar && datos.apuntar) {
    const primeras = apuntar.filter((c) => datos.apuntar.categorias.includes(c));
    form.abrir(null, { primeras, categoria: primeras.length === 1 ? primeras[0] : null });
  } else if (editar && !porEditar) form.abrir(editar);
  else if (revisar) form.revisar();
  else if (ajuste) { // la pide el script al abrir
    if (ajuste === "cuestionario") preg.abrir(false, "inicio");
    else aj.abrir(ajuste, "inicio");
    pintar();
  }
  const abierto = document.querySelector("[aria-expanded=true],.sel");
  if (abierto) abierto.scrollIntoView({ block: "center" });
}

const json = (x) => JSON.stringify(x).replace(/</g, "\\u003c");
// cola: lo pedido que aún no está en el Excel (panel-cola).
// guardado: lo de Gastos/estilo.json, { version, estilo, antes }, o nada.
function html(datos, estado = {}, otras = [], cola = [], guardado = null, seguidos = null) {
  // Todas las letras crecen con --k (el tamaño que se elija).
  const hojas = `${ESTILO}${F.ESTILO}${FQ.ESTILO}${FI.ESTILO}${FC.ESTILO}${FE.ESTILO}${IN.ESTILO}${ED.ESTILO}${FS.ESTILO}${FA.ESTILO}${FB.ESTILO}`.replace(/(font-size:|font:(?:\d+ )?)([\d.]+)px/g, "$1calc($2px*var(--k))");
  const suyo = limpiar(guardado && guardado.estilo);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:"><title>Gastos</title><style>${hojas}</style><style id="estilo">${css(suyo)}</style></head><body><script>${[lib.formatoNumero, lib.formatoCorto, lib.marcasEje, lib.etiquetasEje, lib.nivelBarra, estilos, lib.parseNumero, lib.noEsTexto, FC.losNombres, FC.sumas, FC.reparto, IN.parteDeFijo, IN.puedesGastar, lib.ritmoDelMes, lib.fraseRitmo, lib.fraseAnioPasado, FQ.llano, IN.loPropio, ED.dondeCae, ED.reordenado].join("\n")}
(${pagina})(${json(datos)}, ${json(Object.assign({ pestana: suyo.abre }, estado))}, ${json(otras)}, ${json(cola)}, ${json(guardado)}, { formulario: ${F.formulario}, inversiones: ${FI.inversiones}, botes: ${FB.botes}, patrimonio: ${FP.patrimonio}, ajustes: ${FA.ajustes}, buscador: ${FQ.buscador}, cuestionario: ${FC.cuestionario}, personalizar: ${FE.personalizar}, inicio: ${IN.inicio}, editor: ${ED.editor}, seguimiento: ${FS.seguimiento} }, ${json(seguidos)})</script></body></html>`;
}
module.exports = { html, json };

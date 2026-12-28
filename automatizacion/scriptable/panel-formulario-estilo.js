// panel-formulario-estilo.js — la pantalla «Personalizar»: cómo quiere ver la app quien la mira. Lo que se toca se ve al momento y no se guarda
// hasta «Guardar». personalizar() viaja como texto dentro del HTML, junto a pagina().

const ESTILO = `
.mov>.q{flex:none;max-width:55%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.opc.tres{grid-template-columns:repeat(3,minmax(0,1fr))}.opc.tres button:last-child:nth-child(odd){grid-column:auto}
.punto{display:inline-block;width:11px;height:11px;border-radius:6px;margin-right:5px}
.pegado{display:block;width:100%;min-height:96px;margin:0 0 10px;padding:10px;border:0;border-radius:var(--radio2);background:var(--pista);color:inherit;font-family:inherit;font-size:16px}.cambio{margin:0 0 6px;overflow-wrap:anywhere}.cambio+h2{margin-top:14px}
.muestras{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.muestras button,.form .muestras input{width:44px;height:44px;border-radius:22px;border:2px solid var(--linea)}
.form .muestras input{padding:3px;font-size:16px}.muestras .del-tema{width:auto;padding:0 14px;font-size:14px}.muestras .si,.form .muestras input.si{border-color:var(--hoja);box-shadow:0 0 0 3px var(--tinta)}
.orden{gap:8px}.orden>span:first-child{min-width:0;line-height:1.2}.mov>span .cuadrito{vertical-align:middle;margin-top:-3px}.ajuste .paso[disabled]{opacity:.25}.interruptor{display:flex;align-items:center;justify-content:flex-end;width:50px;min-height:44px}
.singuardar{position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 58px);z-index:3;display:flex;flex-wrap:wrap;align-items:center;gap:2px;max-width:544px;margin:auto;padding:4px 6px 4px 14px;border-radius:var(--radio2);background:var(--tinta);color:var(--hoja);font-size:14px;font-weight:600}
.singuardar span{flex:1;white-space:nowrap}.singuardar a,.singuardar button{display:flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 8px}.singuardar small{width:100%;color:inherit;padding-top:6px}
body:has(.singuardar) main{padding-bottom:calc(env(safe-area-inset-bottom) + 160px)}
.foto{display:block;width:100%;aspect-ratio:2/1;object-fit:cover;border-radius:var(--radio2);margin-bottom:10px}input[type=file]{font-size:16px}
.recuadro{gap:6px}.recuadro>.mov{flex:1;min-width:0;padding-left:0;border:0}.recuadro>.mov>span:first-child{min-width:0;overflow-wrap:anywhere}
`;

// Se ejecuta dentro de la página: solo puede usar lo que recibe.
// datos(): lo que hay en la página. E: estilos() (panel-estilo). guardado: lo de Gastos/estilo.json, o nada. vestir(): pone el CSS de ahora.
// icono(nombre, categorias): el dibujo de una categoría, barra o bote. alMes(): para enseñar la app.
function personalizar({ h, datos, E, guardado, vestir, pintar, icono, alMes, lasFotos, claveDeBote, editor, dibujar }) {
  let suyo = guardado || null; // { version, estilo, antes }
  let puesto = E.limpiar(suyo && suyo.estilo); // lo guardado
  let borrador = null; // lo tocado y aún sin guardar
  let f = null; // la pantalla abierta: { que, cual (el nombre, en «icono»), id (el del recuadro), sitio (el que se está escribiendo) }
  let mandado = null; // lo que se le ha pedido al script: { que, clave, estilo, desdePantalla }
  let error = null;
  let dicho = "";
  let peticion = ""; // lo escrito en «¿Cómo la quieres?»
  let pegado = ""; // lo que hay en el cuadro de pegar
  let porGuardar = null; // la foto que se le está pidiendo guardar al script
  let arriba = 0;
  let numero = 0;
  // Cambiando el Inicio: si se ha entrado desde él, qué había sin guardar al entrar, lo último quitado y por dónde se iba.
  let desdeInicio = false;
  let alEntrar = null;
  let quitado = null; // { r, i }
  let porDonde = 0;
  const estilo = () => borrador || puesto;
  const COLORES = [["#C8402F", "Rojo"], ["#D9601A", "Naranja"], ["#1E7A45", "Verde"], ["#0F6E63", "Turquesa"], ["#2F72BC", "Azul"], ["#6A4CE2", "Morado"]];
  const LETRAS = { normal: "-apple-system,sans-serif", redonda: "ui-rounded,sans-serif", clasica: "ui-serif,Georgia,serif" };
  const TITULOS = { menu: "Personalizar", aspecto: "Aspecto", pestanas: "Pestañas", recuadros: "Qué sale en cada una", cifras: "Cifras", iconos: "Iconos y categorías", inicio: "Tu Inicio", nuevo: "Añadir un recuadro", ia: "Pedírselo a tu IA", pegar: "Pegar un estilo" };
  const TOPES = { cuantas: [3, 8], cuantos: [3, 10] };
  const TAPAR = { no: "Sin tapar", boton: "Con un ojo", siempre: "Tapadas al abrir" };
  const DE_UNA = ["tema", "modo", "pareja", "letra", "tamano", "esquinas", "titulos", "centimos", "tapar", "comparar", "abre"];
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // Se guarda el nombre de siempre y se enseña el de ahora (apuntar.eran).
  const deSiempre = (n) => { const eran = (datos().apuntar || {}).eran || {}; return tiene(eran, n) ? eran[n] : n; };
  const elegido = (n) => { const { iconos } = estilo(); return (tiene(iconos, deSiempre(n)) && iconos[deSiempre(n)]) || (tiene(iconos, n) && iconos[n]) || null; };
  const deAhora = (n) => { const eran = (datos().apuntar || {}).eran || {}; return Object.keys(eran).find((c) => eran[c] === n) || n; };
  // Lo que puede llevar icono, con su nombre de ahora: las categorías, las barras del mes que no son una categoría y los botes.
  function losNombres() {
    const d = datos();
    const categorias = (d.apuntar || {}).categorias || [];
    const meses = (d.mes || {}).meses || [];
    const barras = ((meses[meses.length - 1] || {}).barras || []).filter((b) => !categorias.includes(b.etiqueta));
    return { categorias, barras, botes: ((d.botes || {}).botes || []).map((b) => b.nombre) };
  }

  // ---- Cambiar
  function cambiar(e, repintar = true) {
    borrador = JSON.stringify(e) === JSON.stringify(puesto) ? null : e;
    error = null;
    dicho = "";
    vestir();
    if (repintar) pintar();
  }
  const poner = (x, repintar) => cambiar(E.mezclar(estilo(), x).estilo, repintar); // x: { campo: valor }
  // El icono de una categoría, barra o bote; v vacío: el de siempre.
  const iconoDe = (n, v) => ({ iconos: Object.assign({ [deSiempre(n)]: v || null }, deSiempre(n) === n ? {} : { [n]: null }) });
  const lista = (donde) => (donde === "pestanas" ? estilo().pestanas : estilo().recuadros[donde]);
  const ordenar = (donde, l) => poner(donde === "pestanas" ? { pestanas: l } : { recuadros: { [donde]: l } });
  function mover(v, hacia) {
    const [donde, c] = v.split(".");
    const l = lista(donde).slice();
    const i = l.indexOf(c);
    if (i < 0 || !l[i + hacia]) return;
    [l[i], l[i + hacia]] = [l[i + hacia], l[i]];
    ordenar(donde, l);
  }

  // ---- Tu Inicio
  const enBarra = () => estilo().pestanas.includes("inicio");
  // El que se propone, con los nombres de siempre. Vale para quien lo tiene en la barra sin haberlo montado.
  const propuesto = () => E.renombrar(Object.assign({}, E.DE_SERIE, { inicio: E.propuesto(datos()) }), deSiempre).inicio;
  const losRecuadros = () => estilo().inicio || (enBarra() ? propuesto() : []);
  const elDe = (id) => losRecuadros().find((r) => r.id === id);
  const elSuyo = () => elDe(f.id);
  const ponerRecuadros = (l, repintar) => poner({ inicio: l }, repintar);
  const cambiarRecuadro = (mas, repintar) => ponerRecuadros(losRecuadros().map((r) => (r.id === f.id ? Object.assign({}, r, mas) : r)), repintar);
  // Entra la primera y se abre con él. Sin montar, se propone con lo que tenga. Si para eso sale otra pestaña, se dice.
  function ponerInicio() {
    const e = estilo();
    const x = { pestanas: ["inicio", ...e.pestanas.filter((p) => p !== "inicio")], abre: "inicio" };
    if (e.inicio === null) x.inicio = propuesto();
    const r = E.mezclar(e, x);
    cambiar(r.estilo, false);
    dicho = r.ignorado.join(". ");
    subir();
  }
  const botesQueHay = () => ((datos().botes || {}).botes || []).map((b) => b.nombre);
  const lasBarras = () => { const meses = (datos().mes || {}).meses || []; return ((meses[meses.length - 1] || {}).barras || []).map((b) => b.etiqueta); };
  // Los 20 sitios que más se repiten en el último año, y detrás los que el recuadro ya tenga.
  function losSitios(r) {
    const veces = new Map();
    for (const m of (datos().mes || {}).meses || []) {
      for (const x of m.movimientos || []) if ((x.tipo === "gasto" || x.tipo === "aparte") && x.comercio) veces.set(x.comercio, (veces.get(x.comercio) || 0) + 1);
    }
    const mas = [...veces].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map(([n]) => n);
    return mas.concat(r.sitios.filter((x) => !mas.includes(x)));
  }
  const ponerSitios = (sitios) => { if (sitios.length > 10) { dicho = "Caben diez sitios"; return pintar(); } cambiarRecuadro({ sitios }); };

  function nombreDelRecuadro(r) {
    const t = E.TIPOS[r.tipo].nombre;
    const cual = r.tipo === "barra" ? r.cual && deAhora(r.cual) : r.tipo === "bote" ? r.cual : r.tipo === "propio" ? r.titulo || r.categorias.map(deAhora).concat(r.sitios).join(", ") : "";
    return cual ? `${t} · ${cual}` : t;
  }
  // Por qué un recuadro no se va a ver, o "".
  function porque(r) {
    const d = datos();
    const { categorias, ingreso } = d.apuntar || {};
    const hay = (c) => !categorias || [...categorias, ingreso].includes(deAhora(c));
    if (r.tipo === "bote" || r.tipo === "barra") {
      if (!r.cual) return "Falta elegir cuál";
      if (r.tipo === "bote") return botesQueHay().includes(r.cual) ? "" : "Ese bote ya no está";
      const barras = lasBarras();
      return !barras.length || barras.some((n) => deSiempre(n) === deSiempre(r.cual)) ? "" : `Ya no sale «${deAhora(r.cual)}» en Mes`;
    }
    if (r.tipo === "propio") return r.categorias.length && !r.categorias.some(hay) ? "Sus categorías ya no existen" : "";
    if (r.tipo === "rapidos") return !r.botones.length ? "Sin botones todavía" : r.botones.some((b) => hay(b.categoria)) ? "" : "Sus categorías ya no existen";
    if (r.tipo === "inversiones") return d.inversiones && d.inversiones.inversiones.length ? "" : "Aún no tienes inversiones";
    if (r.tipo === "patrimonio") return d.patrimonio && (d.patrimonio.cosas.length || d.patrimonio.partes.length) ? "" : "Aún no hay nada en Patrimonio";
    if (r.tipo === "dinero") return d.anio && d.anio.dinero && d.anio.dinero.puntos.length > 1 ? "" : "Saldrá cuando haya dos meses";
    return "";
  }
  const DE_UNA_CIFRA = ["barra", "bote", "dinero", "inversiones", "patrimonio"]; // entran estrechos
  // Uno nuevo, ya con algo dentro cuando se puede.
  function deNuevo(tipo) {
    return Object.assign(conAlgo(tipo), DE_UNA_CIFRA.includes(tipo) ? { ancho: "medio" } : {});
  }
  function conAlgo(tipo) {
    const l = losRecuadros();
    const libre = (todos) => todos.find((n) => !l.some((r) => r.tipo === tipo && r.cual === n)) || todos[0] || "";
    if (tipo === "barra") return { tipo, cual: libre(lasBarras().map(deSiempre)) };
    if (tipo === "bote") return { tipo, cual: libre(botesQueHay()) };
    if (tipo === "propio") return { tipo, titulo: "", categorias: [], sitios: [], ver: "cifra", limite: null };
    if (tipo === "rapidos") return { tipo, botones: (propuesto().find((r) => r.tipo === "rapidos") || { botones: [] }).botones };
    return { tipo };
  }

  // ---- Las pantallas
  const fila = (que, texto, valor) => h`<button class="mov" data-ir="e.ver:${que}"><span>${texto}</span>${valor ? h`<span class="q">${valor}</span>` : ""}<span class="ir">›</span></button>`;
  const caja = (titulo, cuerpo) => h`<section class="hoja"><h2>${titulo}</h2>${cuerpo}</section>`;
  const nota = (texto) => h`<p class="q" style="margin:10px 0 0">${texto}</p>`;
  const punto = (color) => h`<i class="punto" style="background:${color}"></i>`;
  const opciones = (campo, claves, antes = () => "", letra = () => "") => h`<div class="opc ${claves.length === 3 ? "tres" : ""}">${claves.map((c) => h`<button data-ir="e.${campo}:${c}" class="${estilo()[campo] === c ? "si" : ""}" style="${letra(c)}">${antes(c)}${campo === "abre" ? E.NOMBRES.pestanas[c] : E.NOMBRES[campo][c]}</button>`)}</div>`;

  // El color que se está viendo, para el selector.
  const seVe = (campo) => estilo()[campo] || (campo === "acento" ? E.TEMAS[estilo().tema].claro.accion : E.PARES[estilo().pareja].claro[campo === "gastos" ? "rojo" : "verde"]);
  const esOtro = (v) => !!v && !COLORES.some(([c]) => c === v);
  function colores(campo) {
    const v = estilo()[campo];
    return h`<div class="muestras"><button id="e-${campo}-tema" data-ir="e.color:${campo}:" class="del-tema ${v ? "" : "si"}">El del tema</button>${COLORES.map(([c, nombre], i) => h`<button id="e-${campo}-${i}" data-ir="e.color:${campo}:${c}" class="${v === c ? "si" : ""}" style="background:${c}" aria-label="${nombre}" aria-pressed="${String(v === c)}"></button>`)}<input id="e-${campo}-otro" type="color" data-campo="e.color:${campo}" class="${esOtro(v) ? "si" : ""}" value="${seVe(campo).toLowerCase()}" aria-label="Otro color"></div>`;
  }
  // Con el selector abierto no se puede repintar (se cerraría): solo se mueve la marca.
  function marcar(campo) {
    const v = estilo()[campo];
    const clase = (id, si, mas = "") => { const n = document.getElementById(`e-${campo}-${id}`); if (n) n.className = `${mas} ${si ? "si" : ""}`; };
    clase("tema", !v, "del-tema");
    COLORES.forEach(([c], i) => clase(i, v === c));
    clase("otro", esOtro(v));
  }

  function menu() {
    const e = estilo();
    const n = losRecuadros().length;
    const tuyo = !e.inicio && !enBarra() ? "Sin montar" : n === 1 ? "1 recuadro" : `${n} recuadros`;
    return h`<section class="hoja">${fila("aspecto", "Aspecto", E.NOMBRES.tema[e.tema])}${fila("pestanas", "Pestañas", e.pestanas.map((c) => E.NOMBRES.pestanas[c]).join(", "))}${fila("recuadros", "Qué sale en cada una")}${fila("cifras", "Cifras", TAPAR[e.tapar])}${fila("iconos", "Iconos y categorías")}${fila("inicio", "Tu Inicio", tuyo)}</section>
      <section class="hoja"><h2>Ya hechos</h2><div class="opc"><button data-ir="e.hecho:sencillo">Sencillo</button><button data-ir="e.hecho:completo">Completo</button></div>${nota("Sencillo: letra grande y lo justo. Completo: de todo. Tus colores e iconos se quedan.")}</section>
      <section class="hoja">${fila("ia", "Pedírselo a tu IA")}<a class="mov" href="#" data-pide="e.pasar"><span>Pasar tu estilo a otra persona</span><span class="ir">›</span></a>${fila("pegar", "Pegar un estilo")}${nota("Al pasarlo van los nombres que hayas puesto a botones y recuadros, pero no tus cifras ni tus sitios guardados.")}</section>
      <section class="hoja">${suyo && suyo.antes ? h`<a class="mov" href="#" data-pide="e.volver"><span>Volver a como estaba</span></a>` : ""}<button class="mov" data-ir="e.serie:"><span>Como viene de serie</span></button></section>
      <button class="elige" style="width:100%" data-ir="e.probar:">Ver cómo queda</button>`;
  }

  // ---- Con la IA y pegando
  const cuadro = () => h`<section class="hoja"><textarea class="pegado" data-campo="e.texto" placeholder="O pégalo aquí a mano" aria-label="Lo que vas a pegar">${pegado}</textarea><button class="elige suave" style="width:100%" data-ir="e.leer:">Ver qué cambia</button></section>`;
  function leido() {
    const x = f.leido;
    if (!x) return "";
    if (x.error) return h`<div class="aviso fallo" role="alert">${x.error}</div>`;
    const lineas = (titulo, textos, clase = "") => (textos.length ? h`<h2>${titulo}</h2>${textos.map((t) => h`<p class="cambio ${clase}">${t}</p>`)}` : "");
    return h`<section class="hoja">${x.cambia.length ? lineas("Qué cambia", x.cambia) : h`<p class="cambio">Con esto se queda como está.</p>`}${lineas("Qué no he entendido", x.ignorado, "q")}</section>
      ${x.cambia.length ? h`<button class="elige" style="width:100%" data-ir="e.probar:">Ver cómo queda</button>` : ""}`;
  }
  const ia = () => h`<section class="hoja"><p class="cambio">1. Di cómo la quieres, o déjalo en blanco.</p><input class="que" style="text-align:left" data-campo="e.peticion" autocomplete="off" placeholder="¿Cómo la quieres?" aria-label="¿Cómo la quieres?" value="${peticion}">
      <a class="elige" style="margin-top:10px" href="#" data-pide="e.copiarIA">Copiar para tu IA</a>${nota("Lleva los nombres de tus categorías, botes, botones y recuadros. No lleva cifras, gastos ni los sitios que tengas guardados en ellos.")}</section>
      <section class="hoja"><p class="cambio">2. Pégalo en Claude, ChatGPT o la que uses, copia lo que conteste y vuelve aquí.</p><a class="elige suave" href="#" data-pide="e.pegar">Pegar su respuesta</a></section>
      ${cuadro()}${leido()}`;
  const pegar = () => h`<section class="hoja"><p class="cambio">Copia el estilo que te han pasado y pégalo aquí.</p><a class="elige" href="#" data-pide="e.pegar">Pegar</a></section>${cuadro()}${leido()}`;

  // Lee lo pegado sobre lo que hay ahora, con los nombres de ahora; lo que vuelve se guarda con los de siempre. No escribe nada en el iPhone.
  // De lo pegado, lo que no va a salir en Inicio porque aquí no existe o aún no hay nada que enseñar: se dice al pegarlo.
  function noSaldran(nuevos, tenia) {
    const { categorias, ingreso } = datos().apuntar || {};
    const lineas = [];
    for (const x of nuevos || []) {
      if ((tenia || []).some((y) => JSON.stringify(y) === JSON.stringify(x))) continue;
      for (const c of (x.categorias || []).concat((x.botones || []).map((b) => b.categoria))) if (categorias && ![...categorias, ingreso].includes(deAhora(c))) lineas.push(`No tienes «${deAhora(c)}»`);
      const por = porque(x);
      const dicho = { "Ese bote ya no está": "no tienes ese bote", "Sus categorías ya no existen": "no tienes esas categorías" }[por] || (por && por[0].toLowerCase() + por.slice(1));
      if (por) lineas.push(`${nombreDelRecuadro(x)}: ${dicho}, no saldrá`);
    }
    return lineas;
  }
  function leerPegado() {
    const base = E.renombrar(estilo(), deAhora);
    const r = E.leer(pegado, base);
    if (r.error) { f.leido = { error: r.error }; return pintar(); }
    // Un nombre que no tiene no se queda: se dice.
    const { categorias, barras, botes } = losNombres();
    const hay = [...categorias, ...categorias.map(deSiempre), ...barras.map((b) => b.etiqueta), ...botes];
    const falta = (n, antes) => !antes && !hay.includes(n);
    const sobran = Object.keys(r.estilo.iconos).filter((n) => falta(n, tiene(base.iconos, n))).concat(r.estilo.primero.filter((n) => falta(n, base.primero.includes(n))));
    for (const n of sobran) {
      delete r.estilo.iconos[n];
      r.estilo.primero = r.estilo.primero.filter((x) => x !== n);
    }
    // Qué cambia se cuenta contra lo guardado, no contra lo pegado antes: así otra vez lo mismo no parece que no haga nada.
    const avisos = r.ignorado.concat(sobran.map((n) => `No tienes «${n}»`), noSaldran(r.estilo.inicio, base.inicio));
    f.leido = { cambia: E.cambios(E.renombrar(puesto, deAhora), r.estilo), ignorado: avisos.filter((t, i) => avisos.indexOf(t) === i) };
    cambiar(E.renombrar(r.estilo, deSiempre));
  }

  const aspecto = () => h`${caja(E.TITULOS.tema, opciones("tema", Object.keys(E.TEMAS), (c) => punto(E.TEMAS[c].claro.accion)))}
    ${caja(E.TITULOS.modo, opciones("modo", ["auto", "claro", "oscuro"]))}${caja(E.TITULOS.acento, colores("acento"))}
    ${caja(E.TITULOS.pareja, opciones("pareja", Object.keys(E.PARES), (c) => [punto(E.PARES[c].claro.rojo), punto(E.PARES[c].claro.verde)]))}
    ${caja(E.TITULOS.gastos, colores("gastos"))}${caja(E.TITULOS.ingresos, colores("ingresos"))}
    ${caja(E.TITULOS.letra, opciones("letra", ["normal", "redonda", "clasica"], undefined, (c) => `font-family:${LETRAS[c]}`))}
    ${caja(E.TITULOS.tamano, opciones("tamano", ["normal", "grande", "enorme"]))}${caja(E.TITULOS.esquinas, opciones("esquinas", ["normales", "redondas", "rectas"]))}
    ${caja(E.TITULOS.titulos, opciones("titulos", ["mayusculas", "normales"]))}`;

  // Una fila que se ordena con las flechas y se quita con el interruptor. i: su sitio entre las puestas, o -1.
  function ordenable(donde, c, nombre, i, cuantas, fija) {
    const flecha = (que, signo, texto, no) => h`<button class="paso" data-ir="e.${que}:${donde}.${c}" aria-label="${texto} ${nombre}" ${no ? "disabled" : ""}>${signo}</button>`;
    return h`<div class="ajuste orden"><span>${nombre}</span>${i < 0 ? "" : [flecha("subir", "↑", "Subir", i === 0), flecha("bajar", "↓", "Bajar", i === cuantas - 1)]}${fija ? h`<span class="interruptor"></span>` : h`<button class="interruptor" data-ir="e.pon:${donde}.${c}" role="switch" aria-checked="${String(i >= 0)}" aria-label="Enseñar ${nombre}"><span class="tic ${i < 0 ? "" : "si"}"></span></button>`}</div>`;
  }
  // Las puestas, en su orden, y detrás las quitadas.
  const ordenables = (donde, nombres, fijas = []) => { const l = lista(donde); return l.concat(Object.keys(nombres).filter((c) => !l.includes(c))).map((c) => ordenable(donde, c, nombres[c], l.indexOf(c), l.length, fijas.includes(c))); };

  const pestanas = () => h`<section class="hoja">${ordenables("pestanas", E.NOMBRES.pestanas, ["mes", "ajustes"])}</section>
    <p class="q" style="margin:-4px 14px 12px">Mes y Ajustes no se pueden quitar: en Mes salen los avisos y en Ajustes se vuelve atrás.</p>
    ${caja(E.TITULOS.abre, opciones("abre", estilo().pestanas))}`;

  const recuadros = () => h`${Object.keys(E.RECUADROS).map((p) => caja(E.NOMBRES.pestanas[p], ordenables(p, E.RECUADROS[p])))}`;

  const cifras = () => h`${caja(E.TITULOS.centimos, [opciones("centimos", ["normal", "siempre", "nunca"]), nota("«Como viene»: los totales sin céntimos y cada gasto con ellos.")])}
    ${caja(E.TITULOS.tapar, [opciones("tapar", ["no", "boton", "siempre"]), nota("Un ojo arriba los cambia por «•••». Con «Al abrir», la app se abre ya tapada.")])}
    ${caja(E.TITULOS.comparar, opciones("comparar", ["mes", "media", "no"]))}`;

  function iconos() {
    const { categorias, barras, botes } = losNombres();
    const una = (n, dibujo) => h`<button class="mov" data-ir="e.icono:${n}"><span><span class="cuadrito">${dibujo}</span>${n}</span><span class="ir">›</span></button>`;
    const enMes = estilo().iconosEnMes;
    const { primero } = estilo();
    return h`<section class="hoja"><button class="ajuste" data-ir="e.enmes:" role="switch" aria-checked="${String(enMes)}"><span>Icono delante de cada categoría del mes</span><span class="tic ${enMes ? "si" : ""}"></span></button></section>
      ${categorias.length ? caja("Categorías", categorias.map((c) => una(c, icono(c, [c])))) : ""}
      ${barras.length ? caja("Barras del mes", barras.map((b) => una(b.etiqueta, icono(b.etiqueta, b.categorias)))) : ""}
      ${botes.length ? caja("Botes", botes.map((n) => una(n, elegido(n) ? icono(n) : ""))) : ""}
      ${categorias.length ? caja("Primero al apuntar", [h`<p class="q" style="margin:0 0 10px">Toca en el orden en que quieras verlas.</p>`, h`<div class="opc">${categorias.map((c) => { const i = primero.indexOf(deSiempre(c)); return h`<button data-ir="e.primero:${c}" class="${i < 0 ? "" : "si"}" aria-pressed="${String(i >= 0)}">${i < 0 ? "" : `${i + 1}. `}${c}</button>`; })}</div>`]) : ""}`;
  }

  const elBote = (nombre) => ((datos().botes || {}).botes || []).find((b) => b.nombre === nombre);
  // La foto de un bote: se elige, se ve ya reducida y se guarda al tocar «Usar esta foto».
  function suFoto(bote) {
    const puesta = lasFotos[claveDeBote(bote)];
    const seVeAhora = f.nueva || puesta;
    return caja("Foto", [seVeAhora ? h`<img class="foto" src="${seVeAhora}" alt="">` : "",
      f.nueva ? h`<a class="elige" style="margin-bottom:10px" href="#" data-pide="e.guardarFoto">Usar esta foto</a>` : "",
      h`<label class="elige suave">${seVeAhora ? "Elegir otra" : "Elegir una foto"}<input type="file" accept="image/*" data-foto="" hidden></label>`,
      puesta && !f.nueva ? h`<a class="mov" href="#" data-pide="e.quitarFoto"><span>Quitar la foto</span></a>` : "",
      nota("Se guarda con Scriptable, en tu iCloud: no va al Excel ni a nadie.")]);
  }
  // Lado largo de 900 como mucho, en JPEG; si aun así pesa mucho, con menos calidad.
  async function reducir(archivo) {
    const imagen = await createImageBitmap(archivo);
    const k = Math.min(1, 900 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * k);
    lienzo.height = Math.round(imagen.height * k);
    const dibujo = lienzo.getContext("2d");
    dibujo.fillStyle = "#fff"; // el JPEG no tiene transparencias: saldrían negras
    dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
    dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const url = lienzo.toDataURL("image/jpeg", 0.7);
    return url.length * 0.75 > 250 * 1024 ? lienzo.toDataURL("image/jpeg", 0.5) : url;
  }
  async function foto(archivo) {
    const suya = f;
    if (!suya || suya.que !== "icono" || !archivo) return;
    let url = null;
    try { url = await reducir(archivo); } catch (e) { /* no es una imagen */ }
    if (f !== suya) return; // se ha ido a otra pantalla
    suya.nueva = url;
    error = url ? null : "No puedo abrir esa foto";
    dicho = "";
    pintar();
  }

  function unIcono() {
    const v = elegido(f.cual);
    const bote = elBote(f.cual);
    return h`${bote ? suFoto(bote) : ""}<section class="hoja"><div class="opc cat">${Object.keys(E.DIBUJOS).map((c) => h`<button data-ir="e.dibujo:${c}" class="${v === c ? "si" : ""}" aria-label="${c}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${E.DIBUJOS[c]}"/></svg></button>`)}</div></section>
      <section class="hoja"><label class="ajuste"><span>O un emoji</span><input data-campo="e.emoji" autocomplete="off" placeholder="Escríbelo" value="${v && !tiene(E.DIBUJOS, v) ? v : ""}"></label></section>
      <button class="elige suave" style="width:100%" data-ir="e.dibujo:">El de siempre</button>`;
  }

  // ---- Tu Inicio: la lista, añadir y cambiar uno
  const si = (x) => (x ? "si" : "");
  const escribe = (texto, campo, valor, falta, teclado = "text") => h`<label class="ajuste"><span>${texto}</span><input data-campo="e.${campo}" autocomplete="off" maxlength="40" inputmode="${teclado}" placeholder="${falta}" value="${valor}"></label>`;
  const elegir = (que, nombres, marcada) => h`<div class="opc">${nombres.map((n) => h`<button data-ir="e.${que}:${n}" class="${si(marcada(n))}" aria-pressed="${String(marcada(n))}">${n}</button>`)}</div>`;
  const enCifra = (n) => (n ? (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")) : "");

  const hayEditor = () => enBarra() || estilo().inicio !== null;
  const ed = editor({ h, E, dibujar, nombre: nombreDelRecuadro, porque });
  function tuInicio() {
    const e = estilo();
    if (!hayEditor()) return h`<section class="hoja"><p class="cambio">Una pestaña más, la primera, con lo que quieras ver del mes.</p><button class="elige" style="width:100%" data-ir="e.crear:">Montar mi Inicio</button></section>`;
    const l = losRecuadros();
    return h`${enBarra() ? "" : h`<section class="hoja"><p class="cambio">Ahora no está abajo.</p><button class="elige" style="width:100%" data-ir="e.enBarra:">Ponerlo en la barra</button></section>`}
      ${l.length ? h`<p class="q ed-como">Toca un recuadro para cambiarlo. Arrástralo por ≡ para moverlo.</p>` : ""}
      ${ed.lienzo(l)}
      <button class="elige suave" style="width:100%;margin-bottom:12px" data-ir="e.nuevo:">＋ Añadir un recuadro</button>
      <section class="hoja"><label class="ajuste"><span>Título</span><input data-campo="e.saludo" autocomplete="off" maxlength="40" placeholder="Inicio" value="${e.saludo}"></label></section>
      ${enBarra() ? h`<section class="hoja"><button class="mov" data-ir="e.quitarInicio:"><span>Quitar Inicio de la barra</span></button></section>` : ""}
      ${quitado && l.length < 12 ? h`<div class="ed-quitado" role="status"><span>Quitado «${nombreDelRecuadro(quitado.r)}»</span><button data-ir="e.devolver:">Deshacer</button></div>` : ""}`;
  }

  // Como quedaría puesto. f.tras: el recuadro detrás del cual hay un hueco, y entonces solo caben estrechos.
  const comoEntra = (tipo) => Object.assign(deNuevo(tipo), f.tras ? { ancho: "medio" } : {});
  const deMuestra = (tipo) => E.mezclar(estilo(), { inicio: [comoEntra(tipo)] }).estilo.inicio[0];
  function nuevo() {
    const l = losRecuadros();
    if (l.length >= 12) return h`<section class="hoja"><p class="cambio">Solo caben doce recuadros. Quita alguno para poner otro.</p></section>`;
    const tipos = Object.keys(E.TIPOS).filter((t) => !(E.TIPOS[t].una && l.some((r) => r.tipo === t)) && (!f.tras || E.TIPOS[t].medio));
    return h`<p class="q ed-como">${f.tras ? "Toca el que quieras poner en el hueco." : "Toca el que quieras."}</p>${ed.catalogo(tipos.map(deMuestra))}`;
  }

  const cuenta = (r, campo, texto) => h`<div class="ajuste orden"><span>${texto}: <b>${r[campo]}</b></span><button class="paso" data-ir="e.restar:${campo}" aria-label="Menos">−</button><button class="paso" data-ir="e.sumar:${campo}" aria-label="Más">+</button></div>`;

  function susBotones(r) {
    const { categorias = [], ingreso } = datos().apuntar || {};
    const todas = categorias.concat(ingreso || []);
    const uno = (b, i) => caja(`Botón ${i + 1}`, [
      h`<label class="ajuste"><span>Nombre</span><input data-campo="e.b.texto.${i}" autocomplete="off" maxlength="30" placeholder="${deAhora(b.categoria)}" value="${b.texto === b.categoria ? "" : b.texto}"></label>`,
      h`<label class="ajuste"><span>Categoría</span><select data-campo="e.b.categoria.${i}">${todas.map((c) => h`<option ${c === deAhora(b.categoria) ? "selected" : ""}>${c}</option>`)}</select></label>`,
      h`<label class="ajuste"><span>Sitio</span><input data-campo="e.b.comercio.${i}" autocomplete="off" maxlength="40" placeholder="Si quieres" value="${b.comercio}"></label>`,
      h`<label class="ajuste"><span>Importe</span><input data-campo="e.b.importe.${i}" autocomplete="off" inputmode="decimal" placeholder="Si quieres" value="${enCifra(b.importe)}"></label>`,
      h`<button class="mov" data-ir="e.quitaBoton:${i}"><span>Quitar este botón</span></button>`]);
    return h`${r.botones.map(uno)}${r.botones.length < 6 && categorias.length ? h`<button class="elige suave" style="width:100%;margin-bottom:12px" data-ir="e.masBoton:">Añadir un botón</button>` : ""}
      <p class="q" style="margin:-4px 14px 12px">Con importe, al tocarlo se apunta ya. Sin importe, se abre para escribirlo.</p>`;
  }

  function loSuyo(r) {
    const categorias = (datos().apuntar || {}).categorias || [];
    const suyas = r.categorias.map(deAhora);
    const sitios = losSitios(r);
    return h`<section class="hoja">${escribe("Título", "titulo", r.titulo, "Si quieres")}</section>
      ${caja("Categorías", [elegir("cat", categorias, (n) => suyas.includes(n)), nota("Sin ninguna, cuentan todas.")])}
      ${caja("Sitios", [h`<div class="opc">${sitios.map((n, i) => h`<button data-ir="e.sitio:${i}" class="${si(r.sitios.includes(n))}" aria-pressed="${String(r.sitios.includes(n))}">${n}</button>`)}</div>`,
        escribe("Otro", "sitioNuevo", f.sitio || "", "Escríbelo"), h`<button class="elige suave" style="width:100%" data-ir="e.otroSitio:">Añadir ese sitio</button>`, nota("Vale una parte del nombre. Como mucho, diez. Sin ninguno, cuentan todos.")])}
      ${caja("Cómo se ve", h`<div class="opc">${Object.entries(E.VER_COMO).map(([c, n]) => h`<button data-ir="e.como:${c}" class="${si(r.ver === c)}">${n}</button>`)}</div>`)}
      ${r.ver === "barra" ? h`<section class="hoja">${escribe("Límite", "limite", enCifra(r.limite), "Escríbelo", "decimal")}</section>` : ""}`;
  }

  function unRecuadro() {
    const r = elSuyo();
    const t = E.TIPOS[r.tipo];
    const falta = porque(r);
    const campos = r.tipo === "categorias" ? h`<section class="hoja">${cuenta(r, "cuantas", "Cuántas salen")}</section>`
      : r.tipo === "ultimos" ? h`<section class="hoja">${cuenta(r, "cuantos", "Cuántos salen")}</section>`
      : r.tipo === "barra" ? caja("Cuál", elegir("cual", lasBarras(), (n) => deSiempre(n) === deSiempre(r.cual)))
      : r.tipo === "bote" ? caja("Cuál", elegir("cual", botesQueHay(), (n) => n === r.cual))
      : r.tipo === "rapidos" ? susBotones(r) : r.tipo === "propio" ? loSuyo(r) : "";
    const ancho = t.medio && (r.tipo !== "propio" || r.ver === "cifra")
      ? caja("Ancho", [h`<div class="opc">${[["entero", "Entero"], ["medio", "Medio"]].map(([c, n]) => h`<button data-ir="e.ancho:${c}" class="${si(r.ancho === c)}">${n}</button>`)}</div>`, nota("Dos medios seguidos van en la misma fila.")]) : "";
    const l = losRecuadros();
    const i = l.findIndex((x) => x.id === r.id);
    const sitio = caja("Sitio en Inicio", h`<div class="opc"><button data-ir="e.arriba:${r.id}" ${i === 0 ? "disabled" : ""}>↑ Subir</button><button data-ir="e.abajo:${r.id}" ${i === l.length - 1 ? "disabled" : ""}>↓ Bajar</button></div>`);
    return h`${falta ? h`<p class="q" style="margin:0 14px 12px">${falta}: así no se ve en Inicio.</p>` : ""}${campos}${ancho}${sitio}
      <section class="hoja"><button class="mov" data-ir="e.quitar:"><span>Quitar este recuadro</span></button></section>`;
  }

  const VER = { menu, aspecto, pestanas, recuadros, cifras, iconos, icono: unIcono, inicio: tuInicio, nuevo, recuadro: unRecuadro, ia, pegar };
  const hecho = () => (dicho ? h`<div class="aviso hecho" role="status">${dicho}</div>` : "");
  const fallo = () => (error ? h`<div class="aviso fallo" role="alert">${error}</div>` : "");
  function ver(aviso) {
    if (f.que === "recuadro" && !elSuyo()) f.que = "inicio"; // ha cambiado por otro lado
    const alPrincipio = f.que === "menu";
    // Se guarda desde él (también tras quitarlo de la barra); si se ha entrado desde Inicio, también se cancela desde él.
    const elInicio = f.que === "inicio" && (hayEditor() || !!borrador);
    const titulo = f.que === "icono" ? f.cual : f.que === "recuadro" ? E.TIPOS[elSuyo().tipo].nombre : TITULOS[f.que];
    return h`<div class="form"><header>${alPrincipio || (f.que === "inicio" && desdeInicio) ? h`<button data-ir="e.cancelar:">Cancelar</button>` : h`<button data-ir="e.atras:">Atrás</button>`}<h1>${titulo}</h1>${alPrincipio || elInicio ? h`<a class="guardar" href="#" data-pide="e.guardar">Guardar</a>` : h`<span style="width:64px"></span>`}</header>
      <main>${aviso}${fallo()}${hecho()}${VER[f.que]()}</main></div>`;
  }

  // Lo tocado y sin guardar, mientras se mira la app.
  const barra = () => (f || !borrador ? "" : h`<div class="singuardar" role="status">${error ? h`<small role="alert">${error}</small>` : ""}<span>${mandado ? "Guardando…" : "Sin guardar"}</span><a href="#" data-pide="e.guardar">Guardar</a><button data-ir="e.seguir:">Seguir</button><button data-ir="e.dejar:">Dejarlo</button></div>`);

  // ---- Tocar, escribir y pedir
  const subir = () => { pintar(); window.scrollTo(0, 0); };
  const abrir = () => { arriba = window.scrollY; f = { que: "menu" }; desdeInicio = false; quitado = null; subir(); };
  // Del editor a otra pantalla y vuelta: se sigue por donde se iba.
  const salirDelEditor = (a) => { if (f.que === "inicio") porDonde = window.scrollY; f = a; subir(); };
  const alEditor = () => { f = { que: "inicio" }; pintar(); window.scrollTo(0, porDonde); };
  function cerrar() {
    f = null;
    quitado = null;
    pintar();
    window.scrollTo(0, arriba);
  }
  const FUERA = { abrir, seguir: abrir, inicio: () => { abrir(); f.que = "inicio"; desdeInicio = true; alEntrar = borrador; subir(); }, dejar: () => { borrador = null; error = null; vestir(); pintar(); } }; // sin la pantalla abierta
  const DENTRO = {
    ver: (v) => { f.que = v; f.leido = null; pegado = ""; subir(); },
    leer: leerPegado,
    atras: () => {
      if (f.que === "recuadro" || f.que === "nuevo") return alEditor();
      if (f.que === "inicio") quitado = null;
      f.que = f.que === "icono" ? "iconos" : "menu";
      subir();
    },
    // Desde el Inicio solo se deshace lo de ahora: lo que hubiera sin guardar de antes, se queda.
    cancelar: () => { borrador = f.que === "inicio" && desdeInicio ? alEntrar : null; error = null; vestir(); cerrar(); },
    // Si se ha tocado el Inicio, o se abre con él, se enseña él.
    probar: () => {
      const elInicio = enBarra() && (estilo().abre === "inicio" || JSON.stringify(estilo().inicio) !== JSON.stringify(puesto.inicio));
      f = null;
      alMes(elInicio ? "inicio" : "mes");
      subir();
    },
    serie: () => cambiar(JSON.parse(JSON.stringify(E.DE_SERIE))),
    color: (v) => { const [campo, c] = v.split(":"); poner({ [campo]: c || null }); },
    subir: (v) => mover(v, -1), bajar: (v) => mover(v, 1),
    pon: (v) => {
      const [donde, c] = v.split(".");
      const l = lista(donde);
      if (donde === "pestanas" && c === "inicio" && !l.includes(c)) return ponerInicio();
      ordenar(donde, l.includes(c) ? l.filter((x) => x !== c) : l.concat(c));
    },
    crear: ponerInicio, enBarra: ponerInicio,
    quitarInicio: () => poner({ pestanas: estilo().pestanas.filter((p) => p !== "inicio") }),
    nuevo: () => salirDelEditor({ que: "nuevo" }),
    // Con algo que elegir, a sus opciones; si no, de vuelta al Inicio, a verlo.
    poner: (tipo) => {
      const l = losRecuadros().slice();
      if (l.length >= 12) return;
      const tras = f.tras ? l.findIndex((r) => r.id === f.tras) : -1;
      const donde = tras < 0 ? l.length : tras + 1;
      l.splice(donde, 0, comoEntra(tipo));
      ponerRecuadros(l, false);
      const { id } = estilo().inicio[donde];
      if (E.TIPOS[tipo].campos.length) { f = { que: "recuadro", id }; return subir(); }
      alEditor();
      const suyo = document.querySelector(`[data-ed="${id}"]`);
      if (suyo) suyo.scrollIntoView({ block: "center" });
    },
    aqui: (id) => salirDelEditor({ que: "nuevo", tras: id }),
    editar: (id) => salirDelEditor({ que: "recuadro", id }),
    arriba: (id) => moverRecuadro(id, -1), abajo: (id) => moverRecuadro(id, 1),
    // Desde el Inicio dibujado llega cuál; desde sus opciones, es el abierto.
    quitar: (id) => {
      const l = losRecuadros();
      const i = l.findIndex((r) => r.id === (id || f.id));
      if (i < 0) return;
      quitado = { r: l[i], i };
      ponerRecuadros(l.filter((r, k) => k !== i), false);
      if (f.que === "inicio") pintar(); else alEditor();
    },
    devolver: () => {
      const l = losRecuadros().slice();
      if (!quitado || l.length >= 12) return;
      l.splice(quitado.i, 0, quitado.r);
      quitado = null;
      ponerRecuadros(l);
    },
    mitad: (id) => ponerRecuadros(losRecuadros().map((r) => (r.id === id ? Object.assign({}, r, { ancho: r.ancho === "medio" ? "entero" : "medio" }) : r))),
    ancho: (v) => cambiarRecuadro({ ancho: v }),
    sumar: (campo) => contar(campo, 1), restar: (campo) => contar(campo, -1),
    cual: (n) => cambiarRecuadro({ cual: elSuyo().tipo === "bote" ? n : deSiempre(n) }),
    cat: (n) => { const l = elSuyo().categorias, s = deSiempre(n); cambiarRecuadro({ categorias: l.includes(s) ? l.filter((x) => x !== s) : l.concat(s) }); },
    sitio: (i) => { const r = elSuyo(), s = losSitios(r)[Number(i)]; ponerSitios(r.sitios.includes(s) ? r.sitios.filter((x) => x !== s) : r.sitios.concat(s)); },
    otroSitio: () => {
      const r = elSuyo(), s = String(f.sitio || "").trim();
      if (!s) return;
      f.sitio = "";
      if (r.sitios.includes(s)) return pintar();
      ponerSitios(r.sitios.concat(s));
    },
    como: (v) => cambiarRecuadro({ ver: v, ancho: v === "cifra" ? elSuyo().ancho : "entero" }),
    masBoton: () => cambiarRecuadro({ botones: elSuyo().botones.concat({ texto: "", categoria: deSiempre(datos().apuntar.categorias[0]), comercio: "", importe: null }) }),
    quitaBoton: (i) => cambiarRecuadro({ botones: elSuyo().botones.filter((b, k) => k !== Number(i)) }),
    hecho: (v) => {
      const h0 = E.HECHOS[v];
      poner(Object.fromEntries(["tamano", "pestanas", "abre", "recuadros", "inicio", "iconosEnMes"].map((k) => [k, h0[k]])), false);
      dicho = "Puesto. Toca «Ver cómo queda».";
      subir();
    },
    icono: (n) => { f.que = "icono"; f.cual = n; f.nueva = null; error = null; subir(); },
    dibujo: (v) => poner(iconoDe(f.cual, v)),
    enmes: () => poner({ iconosEnMes: !estilo().iconosEnMes }),
    primero: (n) => { const s = deSiempre(n), l = estilo().primero; poner({ primero: l.includes(s) ? l.filter((x) => x !== s) : l.concat(s) }); },
  };
  function moverRecuadro(id, hacia) {
    const l = losRecuadros().slice();
    const i = l.findIndex((r) => r.id === id);
    if (i < 0 || !l[i + hacia]) return;
    [l[i], l[i + hacia]] = [l[i + hacia], l[i]];
    ponerRecuadros(l);
  }
  function contar(campo, mas) {
    const [min, max] = TOPES[campo];
    cambiarRecuadro({ [campo]: Math.max(min, Math.min(max, elSuyo()[campo] + mas)) });
  }
  function tocar(que, v) {
    if (FUERA[que]) return FUERA[que]();
    if (!f) return;
    if (DE_UNA.includes(que)) poner({ [que]: v });
    else if (DENTRO[que]) DENTRO[que](v);
  }

  function escribir(campo, v) {
    if (!f) return;
    if (campo === "peticion") peticion = v;
    if (campo === "texto") pegado = v;
    if (campo === "sitioNuevo") f.sitio = v;
    if (campo === "saludo") poner({ saludo: v }, false);
    if (campo === "titulo" || campo === "limite") cambiarRecuadro({ [campo]: v }, false);
    if (campo.startsWith("b.")) escribirBoton(campo.split(".")[1], Number(campo.split(".")[2]), v);
    if (campo.startsWith("color:")) {
      const cual = campo.slice(6);
      if (!/^#[0-9a-f]{6}$/i.test(v)) return;
      poner({ [cual]: v }, false);
      marcar(cual);
    } else if (campo === "emoji" && v.trim() && !E.mezclar(estilo(), iconoDe(f.cual, v.trim())).ignorado.length) poner(iconoDe(f.cual, v.trim()), false);
  }

  function escribirBoton(que, i, v) {
    const cambiado = (b) => {
      if (que !== "categoria") return Object.assign({}, b, { [que]: v });
      const c = deSiempre(v); // sin nombre propio, sigue llamándose como su categoría
      return Object.assign({}, b, { categoria: c, texto: b.texto === b.categoria ? c : b.texto });
    };
    cambiarRecuadro({ botones: elSuyo().botones.map((b, k) => (k === i ? cambiado(b) : b)) }, false);
  }

  const orden = (x) => `gastos-panel://ajuste/${encodeURIComponent(JSON.stringify(x))}`;
  // Devuelve la dirección que le llega al script. Nunca se repinta durante el toque: el enlace tiene que seguir ahí.
  function mandar(que, envio = {}, guarda = envio) {
    const clave = `e${Date.now()}-${++numero}`;
    mandado = Object.assign({ que, clave, desdePantalla: !!f }, guarda);
    error = null;
    dicho = "";
    setTimeout(pintar, 0);
    return orden(Object.assign({ que, clave }, envio));
  }
  const copiar = (texto, hecho) => mandar("copiarTexto", { texto }, { hecho });
  function pedir(que) {
    if (mandado) return null;
    if (que === "guardar") {
      if (borrador) return mandar("guardarEstilo", { estilo: borrador });
      setTimeout(cerrar, 0);
      return null;
    }
    if (que === "copiarIA") {
      const { categorias, botes } = losNombres();
      const tiene = (c) => c === "inicio" || c === "mes" || c === "ajustes" || datos()[c];
      return copiar(E.paraLaIA(E.renombrar(estilo(), deAhora), { pestanas: Object.keys(E.NOMBRES.pestanas).filter(tiene), categorias, botes, peticion }), "Copiado. Pégalo en tu IA.");
    }
    if (que === "pasar") return copiar(E.paraPasar(estilo()), "Copiado. Mándaselo a quien quieras: lo pega en Ajustes → Personalizar → Pegar un estilo.");
    if (que === "pegar") return mandar("pegarTexto");
    if (que === "guardarFoto" || que === "quitarFoto") {
      const bote = f && elBote(f.cual);
      if (!bote || (que === "guardarFoto" && !f.nueva)) return null;
      porGuardar = f.nueva;
      return mandar(que, { bote: claveDeBote(bote) });
    }
    return que === "volver" && suyo && suyo.antes ? mandar("volverEstilo") : null;
  }

  // Lo que contesta el script: { hecho, estilo: { version, estilo, antes } }, { copiado }, { pegado } o { error }. Devuelve si era para esto.
  function contestado(r) {
    if (!mandado || r.clave !== mandado.clave) return false;
    const { que, estilo: enviado, desdePantalla, hecho: copiado } = mandado;
    mandado = null;
    if (r.error || que === "copiarTexto") {
      if (r.error) error = r.error;
      else dicho = copiado;
      pintar();
      if (f) window.scrollTo(0, 0);
      return true;
    }
    if (que === "guardarFoto" || que === "quitarFoto") { // las fotos ya las ha puesto la página
      porGuardar = null;
      if (f) f.nueva = null;
      dicho = r.hecho;
      pintar();
      return true;
    }
    if (que === "pegarTexto") {
      if (f) { pegado = String(r.pegado || ""); leerPegado(); }
      return true;
    }
    const despues = que === "guardarEstilo" && borrador && JSON.stringify(borrador) !== JSON.stringify(enviado) ? borrador : null; // tocado mientras se guardaba
    suyo = r.estilo;
    puesto = E.limpiar(suyo.estilo);
    borrador = despues;
    dicho = r.hecho;
    vestir();
    if (que === "guardarEstilo" && desdePantalla) f = null;
    pintar();
    window.scrollTo(0, 0);
    return true;
  }

  // Arrastrar un recuadro: solo con el Inicio dibujado a la vista.
  const coger = (e) => { if (f && f.que === "inicio") ed.coger(e); };
  function soltar(e) {
    const x = ed.soltar(e);
    if (!x || !f) return;
    const l = losRecuadros();
    ponerRecuadros(reordenado(l.map((r) => r.id), x.id, x.destino, x.despues).map((id) => l.find((r) => r.id === id)));
  }

  return { coger, llevar: ed.llevar, soltar, dejar: ed.dejar, foto, porGuardar: () => porGuardar, abierto: () => !!f, escribiendo: () => !!f, ver, tocar, escribir, pedir, contestado, estilo, barra, decir: () => (f ? "" : hecho()), olvidar: () => { dicho = ""; } };
}
module.exports = { personalizar, ESTILO };

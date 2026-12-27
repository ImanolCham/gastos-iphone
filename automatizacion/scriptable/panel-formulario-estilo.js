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
`;

// Se ejecuta dentro de la página: solo puede usar lo que recibe.
// datos(): lo que hay en la página. E: estilos() (panel-estilo). guardado: lo de Gastos/estilo.json, o nada. vestir(): pone el CSS de ahora.
// icono(nombre, categorias): el dibujo de una categoría, barra o bote. alMes(): para enseñar la app.
function personalizar({ h, datos, E, guardado, vestir, pintar, icono, alMes }) {
  let suyo = guardado || null; // { version, estilo, antes }
  let puesto = E.limpiar(suyo && suyo.estilo); // lo guardado
  let borrador = null; // lo tocado y aún sin guardar
  let f = null; // la pantalla abierta: { que, cual (el nombre, en «icono») }
  let mandado = null; // lo que se le ha pedido al script: { que, clave, estilo, desdePantalla }
  let error = null;
  let dicho = "";
  let peticion = ""; // lo escrito en «¿Cómo la quieres?»
  let pegado = ""; // lo que hay en el cuadro de pegar
  let arriba = 0;
  let numero = 0;
  const estilo = () => borrador || puesto;
  const COLORES = [["#C8402F", "Rojo"], ["#D9601A", "Naranja"], ["#1E7A45", "Verde"], ["#0F6E63", "Turquesa"], ["#2F72BC", "Azul"], ["#6A4CE2", "Morado"]];
  const LETRAS = { normal: "-apple-system,sans-serif", redonda: "ui-rounded,sans-serif", clasica: "ui-serif,Georgia,serif" };
  const TITULOS = { menu: "Personalizar", aspecto: "Aspecto", pestanas: "Pestañas", recuadros: "Qué sale en cada una", cifras: "Cifras", iconos: "Iconos y categorías", ia: "Pedírselo a tu IA", pegar: "Pegar un estilo" };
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
    return h`<section class="hoja">${fila("aspecto", "Aspecto", E.NOMBRES.tema[e.tema])}${fila("pestanas", "Pestañas", e.pestanas.map((c) => E.NOMBRES.pestanas[c]).join(", "))}${fila("recuadros", "Qué sale en cada una")}${fila("cifras", "Cifras", TAPAR[e.tapar])}${fila("iconos", "Iconos y categorías")}</section>
      <section class="hoja">${fila("ia", "Pedírselo a tu IA")}<a class="mov" href="#" data-pide="e.pasar"><span>Pasar tu estilo a otra persona</span><span class="ir">›</span></a>${fila("pegar", "Pegar un estilo")}</section>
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
      <a class="elige" style="margin-top:10px" href="#" data-pide="e.copiarIA">Copiar para tu IA</a>${nota("Lleva los nombres de tus categorías y tus botes. No lleva cifras, sitios ni gastos.")}</section>
      <section class="hoja"><p class="cambio">2. Pégalo en Claude, ChatGPT o la que uses, copia lo que conteste y vuelve aquí.</p><a class="elige suave" href="#" data-pide="e.pegar">Pegar su respuesta</a></section>
      ${cuadro()}${leido()}`;
  const pegar = () => h`<section class="hoja"><p class="cambio">Copia el estilo que te han pasado y pégalo aquí.</p><a class="elige" href="#" data-pide="e.pegar">Pegar</a></section>${cuadro()}${leido()}`;

  // Lee lo pegado sobre lo que hay ahora, con los nombres de ahora; lo que vuelve se guarda con los de siempre. No escribe nada en el iPhone.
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
    f.leido = { cambia: E.cambios(E.renombrar(puesto, deAhora), r.estilo), ignorado: r.ignorado.concat(sobran.filter((n, i) => sobran.indexOf(n) === i).map((n) => `No tienes «${n}»`)) };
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

  function unIcono() {
    const v = elegido(f.cual);
    return h`<section class="hoja"><div class="opc cat">${Object.keys(E.DIBUJOS).map((c) => h`<button data-ir="e.dibujo:${c}" class="${v === c ? "si" : ""}" aria-label="${c}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${E.DIBUJOS[c]}"/></svg></button>`)}</div></section>
      <section class="hoja"><label class="ajuste"><span>O un emoji</span><input data-campo="e.emoji" autocomplete="off" placeholder="Escríbelo" value="${v && !tiene(E.DIBUJOS, v) ? v : ""}"></label></section>
      <button class="elige suave" style="width:100%" data-ir="e.dibujo:">El de siempre</button>`;
  }

  const VER = { menu, aspecto, pestanas, recuadros, cifras, iconos, icono: unIcono, ia, pegar };
  const hecho = () => (dicho ? h`<div class="aviso hecho" role="status">${dicho}</div>` : "");
  const fallo = () => (error ? h`<div class="aviso fallo" role="alert">${error}</div>` : "");
  function ver(aviso) {
    const inicio = f.que === "menu";
    return h`<div class="form"><header>${inicio ? h`<button data-ir="e.cancelar:">Cancelar</button>` : h`<button data-ir="e.atras:">Atrás</button>`}<h1>${f.que === "icono" ? f.cual : TITULOS[f.que]}</h1>${inicio ? h`<a class="guardar" href="#" data-pide="e.guardar">Guardar</a>` : h`<span style="width:64px"></span>`}</header>
      <main>${aviso}${fallo()}${hecho()}${VER[f.que]()}</main></div>`;
  }

  // Lo tocado y sin guardar, mientras se mira la app.
  const barra = () => (f || !borrador ? "" : h`<div class="singuardar" role="status">${error ? h`<small role="alert">${error}</small>` : ""}<span>${mandado ? "Guardando…" : "Sin guardar"}</span><a href="#" data-pide="e.guardar">Guardar</a><button data-ir="e.seguir:">Seguir</button><button data-ir="e.dejar:">Dejarlo</button></div>`);

  // ---- Tocar, escribir y pedir
  const subir = () => { pintar(); window.scrollTo(0, 0); };
  const abrir = () => { arriba = window.scrollY; f = { que: "menu" }; subir(); };
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }
  const FUERA = { abrir, seguir: abrir, dejar: () => { borrador = null; error = null; vestir(); pintar(); } }; // sin la pantalla abierta
  const DENTRO = {
    ver: (v) => { f.que = v; f.leido = null; pegado = ""; subir(); },
    leer: leerPegado,
    atras: () => { f.que = f.que === "icono" ? "iconos" : "menu"; subir(); },
    cancelar: () => { borrador = null; error = null; vestir(); cerrar(); },
    probar: () => { f = null; alMes(); subir(); },
    serie: () => cambiar(JSON.parse(JSON.stringify(E.DE_SERIE))),
    color: (v) => { const [campo, c] = v.split(":"); poner({ [campo]: c || null }); },
    subir: (v) => mover(v, -1), bajar: (v) => mover(v, 1),
    pon: (v) => { const [donde, c] = v.split("."); const l = lista(donde); ordenar(donde, l.includes(c) ? l.filter((x) => x !== c) : l.concat(c)); },
    icono: (n) => { f.que = "icono"; f.cual = n; subir(); },
    dibujo: (v) => poner(iconoDe(f.cual, v)),
    enmes: () => poner({ iconosEnMes: !estilo().iconosEnMes }),
    primero: (n) => { const s = deSiempre(n), l = estilo().primero; poner({ primero: l.includes(s) ? l.filter((x) => x !== s) : l.concat(s) }); },
  };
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
    if (campo.startsWith("color:")) {
      const cual = campo.slice(6);
      if (!/^#[0-9a-f]{6}$/i.test(v)) return;
      poner({ [cual]: v }, false);
      marcar(cual);
    } else if (campo === "emoji" && v.trim() && !E.mezclar(estilo(), iconoDe(f.cual, v.trim())).ignorado.length) poner(iconoDe(f.cual, v.trim()), false);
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
      const tiene = (c) => c === "mes" || c === "ajustes" || datos()[c];
      return copiar(E.paraLaIA(E.renombrar(estilo(), deAhora), { pestanas: Object.keys(E.NOMBRES.pestanas).filter(tiene), categorias, botes, peticion }), "Copiado. Pégalo en tu IA.");
    }
    if (que === "pasar") return copiar(E.paraPasar(estilo()), "Copiado. Mándaselo a quien quieras: lo pega en Ajustes → Personalizar → Pegar un estilo.");
    if (que === "pegar") return mandar("pegarTexto");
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

  return { abierto: () => !!f, escribiendo: () => !!f, ver, tocar, escribir, pedir, contestado, estilo, barra, decir: () => (f ? "" : hecho()), olvidar: () => { dicho = ""; } };
}
module.exports = { personalizar, ESTILO };

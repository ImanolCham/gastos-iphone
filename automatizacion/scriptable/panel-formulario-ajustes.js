// panel-formulario-ajustes.js — la pestaña Ajustes del panel y sus pantallas. ajustes() viaja como texto dentro del HTML, junto a pagina().

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
// fijo(x): abre el formulario de un gasto fijo (x: uno de los que hay, o null). empezada(): ya hay pestañas de inversiones.
function ajustes({ h, justo, hay, poner, pintar, dia, fijo, empezada, fuera }) {
  let f = null; // la pantalla abierta: { que, clave, r: lo que ha contestado el script, espera, error }
  let numero = 0;
  let arriba = 0;
  let dicho = null; // lo que se acaba de hacer: { texto, mal }
  const importan = new Set(["fijo"]); // lo que se ha mandado hacer: si falla se dice aunque se haya cerrado la pantalla
  const euros = (n) => justo(Math.round(n));
  const enTexto = (n) => (n > 0 ? String(n).replace(".", ",") : ""); // en blanco: sin límite
  const orden = (x) => `gastos-panel://ajuste/${encodeURIComponent(JSON.stringify(x))}`;
  const TITULOS = { limites: "Límites de gasto", barras: "Barras del mes", fijos: "Gastos fijos", resumen: "Cómo fue", empezar: "Tus inversiones", enlace: "Enlazar con el año", pausa: "Pausar", compartir: "Compartir", copia: "Copia del Excel", actualizar: "Actualizar" };
  const lento = { limites: "Mirando lo que gastas…", barras: "Leyendo tu Excel…", resumen: "Haciendo las cuentas…", enlace: "Mirando tu Excel…", actualizar: "Mirando si hay algo nuevo…" };

  // Pone lo que ha contestado el script. Lo que ya se haya cambiado aquí se queda.
  function rellenar(r) {
    const antes = f.r;
    if (r.limites) f.escrito = Object.fromEntries(r.limites.map((l) => {
      const era = antes && antes.limites.find((x) => x.clave === l.clave);
      return [l.clave, era && f.escrito[l.clave] !== enTexto(era.limite) ? f.escrito[l.clave] : enTexto(l.limite)];
    }));
    if (r.elegidas && !(antes && JSON.stringify(antes.elegidas) !== JSON.stringify(f.elegidas))) f.elegidas = r.elegidas.map((b) => Object.assign({}, b));
    if (r.fijas && !(antes && antes.fijas && JSON.stringify(antes.fijas.filter((x) => x.puesta).map((x) => x.quien)) !== JSON.stringify(f.fijas))) f.fijas = r.fijas.filter((x) => x.puesta).map((x) => x.quien);
    f.r = r;
  }

  // Abre una pantalla. Lo que no necesita al script se enseña ya; lo demás lo pide el enlace que se toca. Si se abrió otra vez, sale con lo de
  // entonces mientras se vuelve a mirar (nota).
  function abrir(que, clave) {
    if (!f) arriba = window.scrollY;
    dicho = null;
    f = { que, clave: clave || `${Date.now()}-${++numero}`, espera: que === "fijos" ? null : lento[que] || "Un momento…", error: null, r: null, nota: null, quitadas: {} };
    const vista = ((hay() || {}).vistas || {})[que];
    if (vista) { rellenar(vista); Object.assign(f, { espera: null, nota: "Comprobando tu Excel…" }); }
    return que === "fijos" ? null : orden({ que, clave: f.clave });
  }
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }

  // El dibujo de cada fila, del color de su grupo.
  const DIBUJOS = {
    personalizar: "M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2.5A3.5 3.5 0 0 0 21 11.5C21 7 17 3 12 3zM7.5 12h.01M9.5 7.5h.01M14.5 7.5h.01",
    limites: "M5 19a9 9 0 1 1 14 0M12 14l4-4", barras: "M4 7h16M4 12h11M4 17h7", fijos: "M4 12a8 8 0 0 1 14-5.3V4m0 3h-3M20 12a8 8 0 0 1-14 5.3V20m0-3h3", resumen: "M7 3v3M17 3v3M4 8h16M5 5h14v15H5zM9 14l2 2 4-4",
    enlace: "M10 14l4-4M8.5 11.5l-2 2a3.5 3.5 0 0 0 5 5l2-2M15.5 12.5l2-2a3.5 3.5 0 0 0-5-5l-2 2", empezar: "M12 20v-9M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2-5-6-5 0 3 2 5 6 5z",
    seguir: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", preguntas: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4", pausa: "M9 6v12M15 6v12",
    compartir: "M12 15V4M8 8l4-4 4 4M6 12v8h12v-8", copia: "M9 9h11v11H9zM5 15H4V4h11v1", actualizar: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14", ensayo: "M8 5.5v13l10.5-6.5z",
  };
  const [GUSTO, MES, INVERSIONES, EXCEL, PROGRAMA] = ["#7A5AE0", "#2A6BB3", "#1E7A45", "#8A6212", "#59635E"];
  const dibujo = (d, color) => h`<i class="ico" style="background:${color}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></i>`;
  const dentro = (ico, texto, detalle) => h`${ico}<span>${texto}<small>${detalle}</small></span><span class="ir">›</span>`;
  const enlace = (pide, ico, texto, detalle) => h`<a class="mov" href="#" data-pide="${pide}">${dentro(ico, texto, detalle)}</a>`;
  const pulsa = (ir, ico, texto, detalle) => h`<button class="mov" data-ir="${ir}">${dentro(ico, texto, detalle)}</button>`;
  const fila = (que, color, texto, detalle) => enlace(`a.abrir:${que}`, dibujo(DIBUJOS[que], color), texto, detalle);
  // La pestaña.
  function lista() {
    const a = hay();
    const { falta: faltan, hasta, ensayo } = a.cuestionario || {}; // las preguntas del principio (panel-formulario-cuestionario)
    const grupo = (titulo, filas) => h`<section class="hoja"><h2>${titulo}</h2>${filas}</section>`;
    return h`${grupo("A tu gusto", pulsa("e.abrir:", dibujo(DIBUJOS.personalizar, GUSTO), "Personalizar", "Colores, letra, iconos y pestañas"))}
      ${grupo("El mes", [fila("limites", MES, "Límites de gasto", "Lo máximo al mes en cada cosa"), fila("barras", MES, "Barras del mes", "Qué se ve en el mes y en el widget"),
        fila("fijos", MES, "Gastos fijos", a.fijos.length ? `${a.fijos.length} ${a.fijos.length === 1 ? "se apunta solo" : "se apuntan solos"} cada mes` : "Los que se repiten, que se apunten solos"), fila("resumen", MES, "Cómo fue el mes pasado", "Ahorro, límites y previsión")])}
      ${grupo("Inversiones", [empezada() ? fila("enlace", INVERSIONES, "Enlazar con la pestaña del año", "Que el año coja el total de Cartera") : fila("empezar", INVERSIONES, "Empezar con inversiones", "Fondos, ETF, acciones y lo que tengas"), pulsa("s.buscar:", dibujo(DIBUJOS.seguir, INVERSIONES), "Seguir precios", "Cripto, ETF y acciones, sin tenerlas")])}
      ${grupo("Tu Excel", [faltan ? enlace("c.abrir", dibujo(DIBUJOS.preguntas, EXCEL), "Poner tus cifras", "Unas preguntas y tu Excel se rellena solo") : hasta ? enlace("c.abrir", dibujo(DIBUJOS.preguntas, EXCEL), "Repetir las preguntas", `Para corregir tus cifras. Hasta el ${dia(hasta)}`) : "", fila("pausa", EXCEL, a.pausa ? "En pausa" : "Pausar", a.pausa ? `Desde ${a.pausa}. Toca para reanudar o cambiar de Excel` : "Para cambiar tu Excel por otro"),
        a.dueno ? fila("compartir", EXCEL, "Compartir", "Un enlace para otra persona") : "", fila("copia", EXCEL, "Copia de seguridad", a.copia ? `Última, el ${dia(a.copia)}` : "Una cada semana en tu OneDrive")])}
      ${grupo("Este programa", [fila("actualizar", PROGRAMA, "Buscar una versión nueva", `Tienes la ${a.version}`), ensayo ? enlace("c.ensayo", dibujo(DIBUJOS.ensayo, PROGRAMA), "Ensayar las preguntas del principio", "Las de quien empieza de cero. No toca tu Excel") : ""])}
      ${fuera().length ? grupo("Fuera de la barra", fuera().map(([c, t, d]) => h`<button class="mov" data-ir="pestana:${c}">${dibujo(d, PROGRAMA)}<span>${t}</span><span class="ir">›</span></button>`)) : ""}<p class="q" style="margin:0 14px">Para salir, desliza hacia arriba. Para volver a Scriptable, toca la X dos veces seguidas.</p>`;
  }

  // ---- Pantallas
  function verLimites({ limites }) {
    return h`<section class="hoja">${limites.map((l) => h`<label class="ajuste"><span>${l.etiqueta}<small id="a-nota-${l.clave}">${l.gastos.length ? `Gastaste ${l.gastos.map((n) => formatoNumero(n, 0)).join(", ")}\u00a0€` : "Aún sin datos"}</small></span><input data-campo="a.${l.clave}" inputmode="decimal" autocomplete="off" aria-label="Límite de ${l.etiqueta}" placeholder="Sin límite" value="${f.escrito[l.clave]}"><span style="flex:none">€</span></label>`)}</section>
      ${limites.some((l) => l.propuesta) ? h`<section class="hoja"><h2>Según lo que gastas</h2><div class="opc">${limites.filter((l) => l.propuesta).map((l) => h`<button data-ir="a.propuesta:${l.clave}" class="${f.escrito[l.clave] === String(l.propuesta) ? "si" : ""}">${l.etiqueta}: ${euros(l.propuesta)}</button>`)}</div></section>` : ""}
      ${limites.some((l) => l.enlazado) ? h`<p class="q" style="margin:0 14px">${limites.filter((l) => l.enlazado).map((l) => l.etiqueta).join(", ")}: en tu Excel ${limites.filter((l) => l.enlazado).length === 1 ? "sale" : "salen"} de una fórmula. Si lo cambias aquí, dejará de seguirla.</p>` : ""}`;
  }

  function verBarras({ opciones, maximo, fijas }) {
    const puesto = (o) => f.elegidas.findIndex((b) => b.quien === o.quien);
    const filas = f.elegidas.filter((b) => b.fila);
    return h`<p class="q" style="margin:0 14px 10px">Toca en el orden en que quieras verlas: ${f.elegidas.length} de ${maximo}. En el widget mediano salen las dos primeras.</p>
      <section class="hoja"><div class="opc">${opciones.map((o) => { const i = puesto(o); return h`<button data-ir="a.barra:${o.quien}" class="${i >= 0 ? "si" : ""}" aria-pressed="${String(i >= 0)}">${i >= 0 ? `${i + 1}. ` : ""}${o.etiqueta}</button>`; })}</div></section>
      ${fijas && fijas.length && f.elegidas.some((b) => b.clave === "fijos") ? h`<section class="hoja"><h2>Qué cuenta como «Fijos»</h2><p class="q" style="margin:0 14px 10px">Toca para poner o quitar: alquiler, suscripciones, lo que apartas a los botes…</p><div class="opc">${fijas.map((o) => { const si = (f.fijas || []).includes(o.quien); return h`<button data-ir="a.fija:${o.quien}" class="${si ? "si" : ""}" aria-pressed="${String(si)}">${o.etiqueta}</button>`; })}</div></section>` : ""}
      ${filas.length ? h`<section class="hoja"><h2>Límite, si quieres barra</h2>${filas.map((b) => h`<label class="ajuste"><span>${b.etiqueta}</span><input data-campo="a.fila:${b.quien}" inputmode="decimal" autocomplete="off" placeholder="Sin límite" value="${typeof b.limite === "number" ? enTexto(b.limite) : b.limite || ""}"></label>`)}</section>` : ""}
      <a class="boton" href="#" data-pide="a.siempre" style="padding:0 6px">Volver a las de siempre</a>`;
  }

  function verFijos() {
    const { fijos } = hay();
    return h`<p class="q" style="margin:0 14px 10px">Se apuntan solos el día que toca. No pongas lo que pagas con Apple Pay ni lo que tu Excel ya cuenta, como el alquiler: contaría dos veces.</p>
      ${fijos.length ? h`<section class="hoja">${fijos.map((x) => h`<button class="mov" data-ir="a.fijo:${x.id}"><span>${x.comercio}<small>Día ${x.dia} · ${x.categoria}${x.reparto ? ` · ${x.reparto}` : ""}</small></span><b>${x.moneda === "EUR" ? justo(x.importe) : `${formatoNumero(x.importe, 2)} ${x.moneda}`}</b><span class="ir">›</span></button>`)}</section>` : ""}
      <button class="elige" style="width:100%" data-ir="a.fijo:">Añadir un gasto fijo</button>`;
  }

  // Los botones que hablan con el script son enlaces; los que abren otra app, también.
  const boton = ([texto, , estilo], i) => h`<a class="elige ${estilo || ""}" style="margin-top:10px" href="#" data-pide="a.boton:${i}">${texto}</a>`;
  function verTexto(r) {
    return h`<section class="hoja">${r.parrafos.map((p) => h`<p style="margin:0 0 10px;white-space:pre-line;overflow-wrap:anywhere">${p}</p>`)}
      ${r.campo ? h`<input class="que" style="text-align:left" data-campo="a.campo" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="${r.campo}" aria-label="Enlace" value="${f.campo || ""}">` : ""}
      ${(r.lista || []).map(([texto, detalle], i) => h`<a class="mov" href="#" data-pide="a.lista:${i}"><span>${texto}<small>${detalle}</small></span><span class="ir">›</span></a>`)}</section>${(r.botones || []).map(boton)}`;
  }

  function ver(aviso) {
    const { r } = f;
    const guarda = r && (r.limites || r.opciones);
    return h`<div class="form"><header><button data-ir="a.cerrar:">Cerrar</button><h1>${(r && r.titulo) || TITULOS[f.que]}</h1>${guarda && !f.espera ? h`<a class="guardar" href="#" data-pide="a.guardar">Guardar</a>` : h`<span style="width:64px"></span>`}</header>
      <main>${aviso}${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}<p class="q" id="a-nota" role="status" style="margin:0 14px 10px">${f.nota && !f.espera ? f.nota : ""}</p>
      ${f.espera ? h`<div class="vacio" role="status"><svg class="gira" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/></svg>${f.espera}</div>` : f.que === "fijos" ? verFijos() : !r ? "" : r.limites ? verLimites(r) : r.opciones ? verBarras(r) : verTexto(r)}</main>
      ${guarda && !f.espera ? h`<div class="pie"><a href="#" data-pide="a.guardar">Guardar</a></div>` : ""}</div>`;
  }

  const TOCAR = {
    cerrar, propuesta: (c) => { f.escrito[c] = String(f.r.limites.find((l) => l.clave === c).propuesta); pintar(); },
    // Quitar una y volver a ponerla cambia su orden, no su límite.
    barra: (q) => { const i = f.elegidas.findIndex((b) => b.quien === q); if (i >= 0) [f.quitadas[q]] = f.elegidas.splice(i, 1); else if (f.elegidas.length < f.r.maximo) f.elegidas.push(Object.assign({}, f.quitadas[q] || f.r.opciones.find((o) => o.quien === q))); pintar(); },
    fija: (q) => { const i = (f.fijas || []).indexOf(q); if (i >= 0) f.fijas.splice(i, 1); else (f.fijas = f.fijas || []).push(q); pintar(); },
    fijo: (id) => fijo(hay().fijos.find((x) => x.id === id) || null),
  };

  function escribir(campo, v) {
    if (!f) return;
    if (campo === "campo") f.campo = v;
    else if (campo.startsWith("fila:")) f.elegidas.find((b) => b.quien === campo.slice(5)).limite = v;
    else f.escrito[campo] = v;
  }

  // Nunca durante el toque: el enlace tiene que seguir ahí.
  const luego = () => setTimeout(() => { pintar(); window.scrollTo(0, 0); }, 0);
  const falta = (texto) => { f.error = texto; pintar(); window.scrollTo(0, 0); return null; };
  function mandar(x, espera) {
    Object.assign(f, { espera: espera || "Guardando…", error: null, clave: `${Date.now()}-${++numero}` });
    importan.add(f.clave);
    luego();
    return orden(Object.assign({}, x, { clave: f.clave }));
  }
  function pedir(que) {
    const [accion, ...resto] = que.split(":");
    const v = resto.join(":");
    if (accion === "abrir") {
      const url = abrir(v);
      if (url) luego();
      else pintar();
      return url;
    }
    if (!f || f.espera) return null;
    if (accion === "boton") {
      const [, x, , espera] = f.r.botones[Number(v)];
      if (x.abrir) return x.abrir;
      return mandar(Object.assign({}, x, f.r.campo ? { campo: f.campo || "" } : {}), espera);
    }
    if (accion === "lista") return mandar(f.r.lista[Number(v)][2], f.r.mientras);
    if (accion === "siempre") return mandar({ que: "guardarBarras", barras: [] });
    if (f.r.opciones) return f.elegidas.length ? mandar({ que: "guardarBarras", barras: f.elegidas, fijas: f.r.fijas ? f.fijas : undefined }) : falta("Elige al menos una.");
    const cambios = Object.fromEntries(f.r.limites.filter((l) => f.escrito[l.clave] !== enTexto(l.limite)).map((l) => [l.clave, f.escrito[l.clave]]));
    if (!Object.keys(cambios).length) return cerrar(), null;
    const vale = (texto) => { try { return !texto.trim() || parseNumero(texto) >= 0; } catch (e) { return false; } };
    if (!Object.values(cambios).every(vale)) return falta("No entiendo uno de los límites. Déjalo en blanco si no quieres ponerlo.");
    return mandar({ que: "guardarLimites", cambios });
  }

  // Lo que contesta el script. Si ya se ha cerrado esa pantalla, lo hecho se dice igual.
  function contestado(r) {
    if (r.ajustes) poner(r.ajustes);
    const suya = f && f.clave === r.clave;
    if (r.hecho) dicho = { texto: r.hecho };
    else if (r.error && !suya && importan.has(r.clave)) dicho = { texto: r.error, mal: true };
    if (r.error && r.clave === "fijo" && f && f.que === "fijos") { dicho = null; return falta(r.error); } // no se ha quitado
    if (!f && dicho) pintar();
    if (r.hecho && (suya || !f)) {
      f = null;
      pintar();
      window.scrollTo(0, 0);
      return;
    }
    if (r.hecho && f.que === "fijos") return pintar(); // se ha quitado uno
    if (!suya) return;
    if (f.nota && !f.espera) { // ya se estaba viendo: ni se mueve ni se le quita el campo a quien escribe
      f.nota = r.error ? `No he podido mirar tu Excel: esto es lo de la última vez. ${r.error}` : null;
      if (!r.error) rellenar(r);
      const campo = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.campo;
      const nota = document.getElementById("a-nota");
      if (campo && nota) nota.textContent = f.nota || "";
      else pintar();
      return;
    }
    f.espera = null;
    if (r.error) return falta(r.error);
    rellenar(r);
    pintar();
    window.scrollTo(0, 0);
  }

  return { abierto: () => !!f, escribiendo: () => !!f, ver, lista, decir: () => (dicho ? h`<div class="aviso ${dicho.mal ? "fallo" : "hecho"}" role="status">${dicho.texto}</div>` : ""), olvidar: () => { dicho = null; }, tocar: (que, v) => { if (TOCAR[que] && f) TOCAR[que](v); }, escribir, pedir, contestado, abrir };
}
const ESTILO = `.mov:has(.ico){gap:12px;padding:6px 0}.mov .ico{flex:none;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:calc(var(--radio2) - 5px);color:#fff}.mov .ico svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.mov>.ico+span{flex:1;min-width:0}
`;
module.exports = { ajustes, ESTILO };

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

  const enlace = (pide, texto, detalle) => h`<a class="mov" href="#" data-pide="${pide}"><span>${texto}<small>${detalle}</small></span><span class="ir">›</span></a>`;
  const fila = (que, texto, detalle) => enlace(`a.abrir:${que}`, texto, detalle);
  // La pestaña.
  function lista() {
    const a = hay();
    const { falta: faltan, hasta, ensayo } = a.cuestionario || {}; // las preguntas del principio (panel-formulario-cuestionario)
    const grupo = (titulo, filas) => h`<section class="hoja"><h2>${titulo}</h2>${filas}</section>`;
    return h`${grupo("A tu gusto", h`<button class="mov" data-ir="e.abrir:"><span>Personalizar<small>Colores, letra, iconos y pestañas</small></span><span class="ir">›</span></button>`)}
      ${grupo("El mes", [fila("limites", "Límites de gasto", "Lo máximo al mes en cada cosa"), fila("barras", "Barras del mes", "Qué se ve en el mes y en el widget"),
        fila("fijos", "Gastos fijos", a.fijos.length ? `${a.fijos.length} ${a.fijos.length === 1 ? "se apunta solo" : "se apuntan solos"} cada mes` : "Los que se repiten, que se apunten solos"), fila("resumen", "Cómo fue el mes pasado", "Ahorro, límites y previsión")])}
      ${grupo("Inversiones", empezada() ? fila("enlace", "Enlazar con la pestaña del año", "Que el año coja el total de Cartera") : fila("empezar", "Empezar con inversiones", "Fondos, ETF, acciones y lo que tengas"))}
      ${grupo("Tu Excel", [faltan ? enlace("c.abrir", "Poner tus cifras", "Unas preguntas y tu Excel se rellena solo") : hasta ? enlace("c.abrir", "Repetir las preguntas", `Para corregir tus cifras. Hasta el ${dia(hasta)}`) : "", fila("pausa", a.pausa ? "En pausa" : "Pausar", a.pausa ? `Desde ${a.pausa}. Toca para reanudar o cambiar de Excel` : "Para cambiar tu Excel por otro"),
        a.dueno ? fila("compartir", "Compartir", "Un enlace para otra persona") : "", fila("copia", "Copia de seguridad", a.copia ? `Última, el ${dia(a.copia)}` : "Una cada semana en tu OneDrive")])}
      ${grupo("Este programa", [fila("actualizar", "Buscar una versión nueva", `Tienes la ${a.version}`), ensayo ? enlace("c.ensayo", "Ensayar las preguntas del principio", "Las de quien empieza de cero. No toca tu Excel") : ""])}
      ${fuera().length ? grupo("Fuera de la barra", fuera().map(([c, t]) => h`<button class="mov" data-ir="pestana:${c}"><span>${t}</span><span class="ir">›</span></button>`)) : ""}<p class="q" style="margin:0 14px">Para salir, desliza hacia arriba. Para volver a Scriptable, toca la X dos veces seguidas.</p>`;
  }

  // ---- Pantallas
  function verLimites({ limites }) {
    return h`<section class="hoja">${limites.map((l) => h`<label class="ajuste"><span>${l.etiqueta}<small id="a-nota-${l.clave}">${l.gastos.length ? `Gastaste ${l.gastos.map((n) => formatoNumero(n, 0)).join(", ")}\u00a0€` : "Aún sin datos"}</small></span><input data-campo="a.${l.clave}" inputmode="decimal" autocomplete="off" aria-label="Límite de ${l.etiqueta}" placeholder="Sin límite" value="${f.escrito[l.clave]}"><span style="flex:none">€</span></label>`)}</section>
      ${limites.some((l) => l.propuesta) ? h`<section class="hoja"><h2>Según lo que gastas</h2><div class="opc">${limites.filter((l) => l.propuesta).map((l) => h`<button data-ir="a.propuesta:${l.clave}" class="${f.escrito[l.clave] === String(l.propuesta) ? "si" : ""}">${l.etiqueta}: ${euros(l.propuesta)}</button>`)}</div></section>` : ""}
      ${limites.some((l) => l.enlazado) ? h`<p class="q" style="margin:0 14px">${limites.filter((l) => l.enlazado).map((l) => l.etiqueta).join(", ")}: en tu Excel ${limites.filter((l) => l.enlazado).length === 1 ? "sale" : "salen"} de una fórmula. Si lo cambias aquí, dejará de seguirla.</p>` : ""}`;
  }

  function verBarras({ opciones, maximo }) {
    const puesto = (o) => f.elegidas.findIndex((b) => b.quien === o.quien);
    const filas = f.elegidas.filter((b) => b.fila);
    return h`<p class="q" style="margin:0 14px 10px">Toca en el orden en que quieras verlas: ${f.elegidas.length} de ${maximo}. En el widget mediano salen las dos primeras.</p>
      <section class="hoja"><div class="opc">${opciones.map((o) => { const i = puesto(o); return h`<button data-ir="a.barra:${o.quien}" class="${i >= 0 ? "si" : ""}" aria-pressed="${String(i >= 0)}">${i >= 0 ? `${i + 1}. ` : ""}${o.etiqueta}</button>`; })}</div></section>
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
    if (f.r.opciones) return f.elegidas.length ? mandar({ que: "guardarBarras", barras: f.elegidas }) : falta("Elige al menos una.");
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
module.exports = { ajustes };

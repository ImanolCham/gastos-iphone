// panel-editor.js — «Tu Inicio», cambiándolo encima de sí mismo: cada recuadro dibujado, con ✕ para quitarlo, ≡ para arrastrarlo y ↔ para
// ponerlo estrecho o ancho. Aquí se pinta y se arrastra; lo que se guarda lo lleva panel-formulario-estilo. Todo viaja como texto dentro del
// HTML, junto a pagina().

const ESTILO = `
.lienzo{padding-top:8px}.lienzo>*{margin-bottom:32px}.lienzo>.par{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.ed{position:relative;min-width:0;display:flex;flex-direction:column}.ed-dentro{flex:1;display:flex;flex-direction:column;pointer-events:none}.ed-dentro>*{flex:1;margin:0;min-width:0}
.ed::after{content:"";position:absolute;inset:0;border:2px dashed var(--azul);border-radius:var(--radio);pointer-events:none}
.ed>button{position:absolute;z-index:1;display:flex;align-items:center;justify-content:center;width:44px;height:44px}.ed>.ed-abrir{inset:0;z-index:0;width:100%;height:100%;border-radius:var(--radio)}
.ed>button>i{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:14px;font:700 14px/1 -apple-system,system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.3)}
.ed>.ed-quitar{top:-22px;left:-6px}.ed-quitar i{background:var(--pasado);color:#fff}
.ed>.ed-asa{top:-22px;right:-6px;touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}.ed-asa i{background:var(--tinta);color:var(--hoja)}
.ed>.ed-mitad{bottom:-10px;right:-6px}.ed-mitad i{background:var(--accion);color:var(--sobre)}
.ed-vacio h2{overflow-wrap:anywhere}
.ed-hueco{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:0;min-height:88px;padding:8px;border:2px dashed var(--linea);border-radius:var(--radio);color:var(--tenue);text-align:center;font-size:13px;font-weight:600}
.ed-hueco b{font-size:20px;color:var(--azul)}.ed-como{margin:0 4px 10px;text-align:center}.opc button[disabled]{opacity:.3}
.ed-quitado{position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 12px);z-index:3;display:flex;align-items:center;gap:8px;max-width:544px;margin:auto;padding:4px 6px 4px 14px;border-radius:var(--radio2);background:var(--tinta);color:var(--hoja);font-size:14px;font-weight:600}
.catalogo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px;margin-bottom:12px}
.catalogo>div{position:relative;display:flex;flex-direction:column;gap:4px;min-width:0;grid-column:1/-1}.catalogo>.medio{grid-column:auto}
.catalogo .ed-dentro{max-height:230px;overflow:hidden;border-radius:var(--radio)}.catalogo>div>button{position:absolute;inset:0;width:100%;height:100%;border-radius:var(--radio)}
.catalogo>div>span{color:var(--azul);font-size:14px;font-weight:700;text-align:center}
.ed.en-el-aire{z-index:5;opacity:.92}.ed.en-el-aire .ed-dentro>*{box-shadow:0 8px 24px rgba(0,0,0,.28)}
.ed.cae-antes::before,.ed.cae-despues::before{content:"";position:absolute;left:0;right:0;z-index:6;height:6px;border-radius:3px;background:var(--accion)}.ed.cae-antes::before{top:-19px}.ed.cae-despues::before{bottom:-19px}
.par>.ed.cae-antes.de-lado::before,.par>.ed.cae-despues.de-lado::before{top:0;bottom:0;height:auto;width:6px}.par>.ed.cae-antes.de-lado::before{left:-9px;right:auto}.par>.ed.cae-despues.de-lado::before{left:auto;right:-9px}
.ed-quitado span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ed-quitado button{display:flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 10px;font-weight:700}
`;

// Dónde caería lo que se arrastra, en (x, y). cajas: [{ id, x, y, ancho, alto, medias, fin }]. Manda la más cercana: en las que van de dos en
// dos (medias) decide la mitad izquierda o derecha; en las otras, la de arriba o la de abajo. fin: el último de una fila que no se parte.
function dondeCae(cajas, x, y) {
  if (!cajas.length) return null;
  const lejos = (c) => Math.hypot(Math.max(c.x - x, 0, x - c.x - c.ancho), Math.max(c.y - y, 0, y - c.y - c.alto));
  const c = cajas.reduce((a, b) => (lejos(b) < lejos(a) ? b : a));
  const deLado = c.medias && y >= c.y && y <= c.y + c.alto;
  const despues = deLado ? x > c.x + c.ancho / 2 : y > c.y + c.alto / 2;
  return { id: despues && c.fin ? c.fin : c.id, despues };
}
// La lista con «id» delante o detrás de «destino».
function reordenado(ids, id, destino, despues) {
  if (id === destino || !ids.includes(id) || !ids.includes(destino)) return ids;
  const l = ids.filter((x) => x !== id);
  l.splice(l.indexOf(destino) + (despues ? 1 : 0), 0, id);
  return l;
}

// Se ejecuta dentro de la página: solo puede usar lo que recibe, y dondeCae.
// dibujar(r): el recuadro como se ve en Inicio, sin nada que responda, o "". nombre(r) y porque(r): cómo se llama y por qué no se ve.
function editor({ h, E, dibujar, nombre, porque }) {
  const puedeMedio = (r) => E.TIPOS[r.tipo].medio && (r.tipo !== "propio" || r.ver === "cifra");
  // Lo que se ve de uno: él, o un recuadro que dice cuál es y por qué no se ve.
  function cara(r) {
    const x = dibujar(r);
    return x && x.html ? x : h`<section class="hoja ed-vacio"><h2>${nombre(r)}</h2><p class="q">${porque(r) || "Ahora no hay nada que enseñar"}</p></section>`;
  }
  function uno(r) {
    const n = nombre(r);
    return h`<div class="ed" data-ed="${r.id}"><div class="ed-dentro" inert>${cara(r)}</div>
      <button class="ed-abrir" data-ir="e.editar:${r.id}" aria-label="Opciones de ${n}"></button>
      <button class="ed-quitar" data-ir="e.quitar:${r.id}" aria-label="Quitar ${n}"><i>✕</i></button>
      <button class="ed-asa" data-asa="${r.id}" aria-label="Mover ${n}"><i>≡</i></button>
      ${puedeMedio(r) ? h`<button class="ed-mitad" data-ir="e.mitad:${r.id}" aria-label="${r.ancho === "medio" ? "Ponerlo ancho" : "Ponerlo estrecho"}"><i>↔</i></button>` : ""}</div>`;
  }
  // Como en Inicio: dos «medio» seguidos comparten fila. Uno solo se dibuja a la mitad, con un hueco al lado: en Inicio se verá entero.
  function lienzo(l) {
    const filas = [];
    for (let i = 0; i < l.length; i++) {
      const [r, otro] = [l[i], l[i + 1]];
      if (r.ancho !== "medio") filas.push(uno(r));
      else if (otro && otro.ancho === "medio") { filas.push(h`<div class="par">${uno(r)}${uno(otro)}</div>`); i++; }
      else filas.push(h`<div class="par">${uno(r)}<button class="ed-hueco" data-ir="e.aqui:${r.id}"><b>＋</b>Aquí cabe otro estrecho<small>Si no, se verá entero</small></button></div>`);
    }
    return h`<div class="lienzo">${filas}</div>`;
  }
  // Lo que se puede añadir, cada uno como quedaría y, debajo, su nombre. Los estrechos, de dos en dos.
  function catalogo(lista) {
    return h`<div class="catalogo">${lista.map((r) => h`<div class="${r.ancho === "medio" ? "medio" : ""}" data-muestra="${r.tipo}"><div class="ed-dentro" inert>${cara(r)}</div><span>＋ ${E.TIPOS[r.tipo].nombre}</span><button data-ir="e.poner:${r.tipo}" aria-label="Añadir ${E.TIPOS[r.tipo].nombre}"></button></div>`)}</div>`;
  }
  // ---- Arrastrar, cogiendo por ≡. lleva: { id, dedo, x, y (donde se cogió, en la página), px, py (el dedo, en la pantalla), alto, bajo (lo más
  // arriba y abajo que ha estado), tope (hasta dónde llegaba la página), nodo, hueco (dónde estaba), destino, movido, reloj }
  let lleva = null;
  const enPagina = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top + window.scrollY, ancho: r.width, alto: r.height }; };
  const enPantalla = (c) => Object.assign({}, c, { y: c.y - window.scrollY });
  const quitarMarcas = () => { for (const n of document.querySelectorAll(".cae-antes,.cae-despues")) n.classList.remove("cae-antes", "cae-despues", "de-lado"); };
  // Las cajas donde puede caer. Donde estaba cuenta como suyo (soltarlo ahí no cambia nada), y uno entero no parte una fila de dos estrechos.
  function cajas() {
    const entero = !lleva.nodo.closest(".par");
    const r = [Object.assign({ id: lleva.id }, enPantalla(lleva.hueco))];
    for (const n of document.querySelectorAll(".lienzo>*")) {
      const suyos = [...(n.matches(".ed") ? [n] : n.querySelectorAll(".ed"))].filter((x) => x !== lleva.nodo);
      if (!suyos.length) continue;
      if (entero && suyos.length > 1) r.push(Object.assign({ id: suyos[0].dataset.ed, fin: suyos[1].dataset.ed, nodos: suyos }, enPantalla(enPagina(n))));
      else for (const x of suyos) r.push(Object.assign({ id: x.dataset.ed, medias: n !== x, nodos: [x] }, enPantalla(enPagina(x))));
    }
    return r;
  }
  function seguir() {
    if (!lleva.nodo.isConnected) return dejar(); // se ha repintado a medias
    lleva.nodo.style.transform = `translate(${lleva.px - lleva.x}px,${lleva.py + window.scrollY - lleva.y}px) scale(1.02)`;
    const todas = cajas();
    lleva.destino = dondeCae(todas, lleva.px, lleva.py);
    quitarMarcas();
    const d = lleva.destino;
    if (!d || d.id === lleva.id) return;
    const caja = todas.find((c) => c.id === d.id || c.fin === d.id);
    for (const nodo of caja.nodos) { // uno entero sobre una fila de dos va delante o detrás de ambos: la raya cruza los dos
      nodo.classList.add(d.despues ? "cae-despues" : "cae-antes");
      if (caja.medias) nodo.classList.add("de-lado");
    }
  }
  // Cerca de un borde, la pantalla se desplaza sola: solo hacia donde va el dedo, y no más allá de lo que la página tenía al coger (lo que
  // se arrastra cuelga por debajo y la alargaría sin fin).
  function correr() {
    if (!lleva) return;
    const sube = lleva.py < 90 && lleva.py < lleva.bajo - 8, baja = lleva.py > window.innerHeight - 90 && lleva.py > lleva.alto + 8;
    const cuanto = sube ? -Math.min(12, window.scrollY) : baja ? Math.max(0, Math.min(12, lleva.tope - window.scrollY)) : 0;
    if (cuanto && lleva.movido) { window.scrollBy(0, cuanto); seguir(); }
    if (lleva) lleva.reloj = window.requestAnimationFrame(correr);
  }
  function coger(e) {
    if (lleva && !lleva.nodo.isConnected) dejar(); // se repintó y el «levantar» no llegó
    const asa = !lleva && e.target.closest && e.target.closest("[data-asa]");
    if (!asa) return;
    const nodo = asa.closest(".ed");
    const tope = document.documentElement.scrollHeight - window.innerHeight;
    lleva = { id: asa.dataset.asa, dedo: e.pointerId, x: e.clientX, y: e.clientY + window.scrollY, px: e.clientX, py: e.clientY, alto: e.clientY, bajo: e.clientY, tope, nodo, hueco: enPagina(nodo), destino: null, movido: false };
    nodo.classList.add("en-el-aire");
    e.preventDefault();
    lleva.reloj = window.requestAnimationFrame(correr);
  }
  function llevar(e) {
    if (!lleva || e.pointerId !== lleva.dedo) return;
    lleva.px = e.clientX;
    lleva.py = e.clientY;
    lleva.alto = Math.min(lleva.alto, lleva.py);
    lleva.bajo = Math.max(lleva.bajo, lleva.py);
    lleva.movido = lleva.movido || Math.hypot(lleva.px - lleva.x, lleva.py + window.scrollY - lleva.y) > 8;
    if (lleva.movido) seguir();
  }
  function dejar() {
    if (!lleva) return;
    window.cancelAnimationFrame(lleva.reloj);
    lleva.nodo.style.transform = "";
    lleva.nodo.classList.remove("en-el-aire");
    quitarMarcas();
    lleva = null;
  }
  // Devuelve { id, destino, despues } si hay que moverlo, o null.
  function soltar(e) {
    if (!lleva || e.pointerId !== lleva.dedo) return null;
    const { id, destino, movido } = lleva;
    dejar();
    return movido && destino && destino.id !== id ? { id, destino: destino.id, despues: destino.despues } : null;
  }
  return { lienzo, catalogo, coger, llevar, soltar, dejar };
}
module.exports = { editor, dondeCae, reordenado, ESTILO };

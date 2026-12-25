// panel-formulario-bote.js — la pantalla del panel para apartar en un bote y gastar de él. botes() viaja como texto dentro del HTML, junto a pagina().

// Se ejecuta dentro de la página: solo puede usar lo que recibe y parseNumero, formatoNumero (gastos-lib).
function botes({ h, justo, datos, pintar, dia, cola, viaje }) {
  let f = null; // lo escrito
  let numero = 0;
  let arriba = 0;
  const hay = () => (datos().botes || { botes: [] }).botes;
  const uno = (nombre) => hay().find((b) => b.nombre === nombre);
  const usables = () => hay().filter((b) => b.abierto && (b.aparta || !b.viajes));
  const leer = (texto) => { try { return texto.trim() ? Math.abs(parseNumero(texto)) : null; } catch (e) { return null; } };
  const ancho = (texto) => `${Math.max(1, texto.length) * 0.62 + 0.15}em`;
  const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
  const saldo = (b) => b.puntos[Math.max(0, b.hoy)].total;
  const deViajes = (b) => b.viajes && (datos().apuntar || { categorias: [] }).categorias.includes("Viajes");

  function poner(lo) {
    if (!f) arriba = window.scrollY;
    f = Object.assign({ de: "bote", clave: `b${Date.now()}-${++numero}`, que: "gastar", bote: null, importe: "", concepto: "", dia: hoy() }, lo);
    pintar();
    window.scrollTo(0, 0);
    const campo = document.getElementById("b-importe");
    if (campo && !campo.value) campo.focus();
  }
  function cerrar() {
    f = null;
    pintar();
    window.scrollTo(0, arriba);
  }
  // Gastar del de los viajes es apuntar un gasto de «Viajes»: con su reparto, y el bote ya lo resta.
  function abrir(que, nombre) {
    const b = uno(nombre);
    if (que === "gastar" && b && deViajes(b)) return viaje();
    return poner({ que, bote: nombre || null });
  }

  const casillas = (que, pares, elegida) => h`<div class="opc">${pares.map(([v, t]) => h`<button data-ir="b.${que}:${v}" class="${v === elegida ? "si" : ""}" aria-pressed="${String(v === elegida)}">${t}</button>`)}</div>`;
  function queda() {
    const b = uno(f.bote);
    const n = leer(f.importe);
    return b && n ? `Quedarán ${justo(saldo(b) + (f.que === "apartar" ? n : -n))}` : b ? `Ahora hay ${justo(saldo(b))}` : "";
  }

  function ver() {
    const b = uno(f.bote);
    if (f.que === "quitar") {
      const x = b && b.apuntes.find((a) => a.clave === f.apunte);
      return h`<div class="form"><header><button data-ir="b.cerrar:">Cerrar</button><h1>${f.bote}</h1><span style="width:64px"></span></header><main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}
        ${x ? h`<section class="hoja"><div class="gr">${justo(x.importe)}</div><small>${x.que === "apartar" ? "Apartado" : "Gastado"} el ${dia(x.dia)}${x.concepto ? ` · ${x.concepto}` : ""}</small></section>
        <section class="hoja"><p style="margin:0 0 12px">¿Borrarlo? Tu Excel vuelve a quedar como antes de apuntarlo.</p><a class="quitar" href="#" data-pide="b.guardar">Borrar</a><button class="quitar" style="color:inherit" data-ir="b.cerrar:">No, dejarlo</button></section>` : h`<p class="vacio">Eso ya no está apuntado.</p>`}
        ${f.fallida ? h`<a class="quitar" href="#" data-pide="b.descartar" style="background:none;color:var(--mal)">Quitar este aviso</a>` : ""}</main></div>`;
    }
    return h`<div class="form"><header><button data-ir="b.cerrar:">Cancelar</button><h1>Botes</h1><a class="guardar" href="#" data-pide="b.guardar">Apuntar</a></header>
      <main>${f.error ? h`<div class="aviso fallo" role="alert">${f.error}</div>` : ""}
      <div class="partes">${[["gastar", "Gastar"], ["apartar", "Apartar"]].map(([v, t]) => h`<a data-ir="b.que:${v}" role="button" class="${v === f.que ? "si" : ""}">${t}</a>`)}</div>
      <section class="hoja"><h2>¿De qué bote?</h2>${casillas("cual", hay().filter((x) => x.abierto && (f.que === "gastar" || x.aparta)).map((x) => [x.nombre, x.nombre]), f.bote)}</section>
      <section class="hoja"><label class="cuanto"><input id="b-importe" data-campo="b.importe" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Importe" style="width:${ancho(f.importe)}" value="${f.importe}"><span>€</span></label>
        <input class="que" data-campo="b.concepto" autocomplete="off" placeholder="Qué es (opcional)" aria-label="Qué es" value="${f.concepto}"><p class="partido" id="b-queda" style="text-align:center">${queda()}</p></section>
      <p class="q" style="margin:0 6px">${f.que === "apartar" ? "Sube el bote y cuenta como gasto de este mes." : "Baja el bote. No cuenta en el gasto del mes: ya lo contaste al apartarlo."}</p>
      ${f.fallida ? h`<a class="quitar" href="#" data-pide="b.descartar" style="background:none;color:var(--mal)">No apuntarlo</a>` : ""}</main><div class="pie"><a href="#" data-pide="b.guardar">Apuntar</a></div></div>`;
  }

  // En la pestaña: los botones de cada bote y lo apuntado desde el iPhone.
  function acciones(b) {
    if (!b.abierto) return "";
    const pares = [["gastar", "Gastar"], ...(b.aparta ? [["apartar", "Apartar"]] : [])];
    const suyos = (b.apuntes || []).slice(0, 6);
    return h`<div class="opc" style="margin-top:12px">${pares.map(([v, t]) => h`<button data-ir="b.${v}:${b.nombre}">${t}</button>`)}</div>
      ${suyos.length ? h`<div style="margin-top:8px">${suyos.map((x) => h`<button class="mov" data-ir="b.apunte:${b.nombre}|${x.clave}"><span>${x.concepto || (x.que === "apartar" ? "Apartado" : "Gastado")}<small>${dia(x.dia)}${x.concepto ? ` · ${x.que === "apartar" ? "apartado" : "gastado"}` : ""}</small></span><b class="${x.que === "apartar" ? "bien" : ""}">${x.que === "apartar" ? "+" : "−"}${justo(x.importe)}</b><span class="ir">›</span></button>`)}</div>` : ""}`;
  }

  const TOCAR = {
    cerrar, gastar: (n) => abrir("gastar", n), apartar: (n) => abrir("apartar", n), nuevo: () => { const u = hay().filter((b) => b.abierto); abrir("gastar", u.length === 1 && !deViajes(u[0]) ? u[0].nombre : null); },
    apunte: (v) => { const [bote, clave] = v.split("|"); poner({ que: "quitar", bote, apunte: clave }); },
    // Uno que no se pudo apuntar: vuelve con lo que se escribió y el motivo.
    cola: (clave) => { const x = cola().find((o) => o.clave === clave); if (x) poner({ ...x.pedido, error: x.fallo, fallida: true }); },
    que: (v) => { f.que = v; f.error = null; if (v === "apartar" && f.bote && !uno(f.bote).aparta) f.bote = null; pintar(); },
    cual: (v) => { const b = uno(v); if (f.que === "gastar" && deViajes(b)) { const { importe, concepto } = f; f = null; return viaje({ importe, comercio: concepto }); } f.bote = v; f.error = null; return pintar(); },
  };

  function escribir(campo, v) {
    if (!f) return;
    f[campo] = v;
    const importe = campo === "importe" && document.getElementById("b-importe");
    if (importe) importe.style.width = ancho(v);
    const donde = document.getElementById("b-queda");
    if (donde) donde.textContent = queda();
  }

  function pedir(que) {
    if (!f || f.guardando) return null;
    const { clave } = f;
    const falta = (texto) => { f.error = texto; pintar(); window.scrollTo(0, 0); return null; };
    const { error, fallida, guardando, ...pedido } = f;
    if (que !== "descartar") {
      if (f.que !== "quitar" && !f.bote) return falta("Elige un bote.");
      if (f.que !== "quitar" && !leer(f.importe)) return falta("Pon cuánto.");
      const b = uno(f.bote);
      const x = f.que === "quitar" && b && b.apuntes.find((a) => a.clave === f.apunte);
      pedido.texto = f.que === "quitar" ? `Borrar de ${f.bote}: ${x ? justo(x.importe) : ""}` : `${f.bote}: ${f.que === "apartar" ? "apartas" : "gastas"} ${justo(leer(f.importe))}`;
    }
    f.guardando = true;
    // Nunca durante el toque: el enlace tiene que seguir ahí.
    setTimeout(() => { f = null; cola(cola().filter((o) => o.clave !== clave).concat(que === "descartar" ? [] : [{ clave, pedido, fallo: null, espera: null }])); pintar(); window.scrollTo(0, 0); }, 0);
    return `gastos-panel://${que === "descartar" ? "descartar" : "anotar"}/${encodeURIComponent(JSON.stringify(que === "descartar" ? { clave } : pedido))}`;
  }

  return { abierto: () => !!f, escribiendo: () => !!f, ver, acciones, hay: () => usables().length > 0, tocar: (que, v) => { if (TOCAR[que] && (f || !["que", "cual"].includes(que))) TOCAR[que](v); }, escribir, pedir };
}
module.exports = { botes };

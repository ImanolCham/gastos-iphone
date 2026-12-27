// panel-estilo.js — cómo se ve el panel a gusto de cada uno: qué es un estilo, qué vale de lo guardado o pegado y el CSS que sale de él.
// Sin iPhone ni red. estilos() viaja como texto dentro del HTML: no usa nada de fuera.
function estilos() {
  const PESTANAS = { mes: "Mes", anio: "Año", botes: "Botes", inversiones: "Inversiones", patrimonio: "Patrimonio", ajustes: "Ajustes" };
  const RECUADROS = {
    mes: { cifras: "Gastos, ingresos y ahorro", ritmo: "Cómo va el mes", categorias: "En qué se ha ido", dias: "Día a día" },
    anio: { cifras: "El año en cifras", mapa: "Mapa por categorías", dinero: "Dinero total" },
    inversiones: { total: "Cuánto valen", lista: "Una a una" },
    patrimonio: { total: "Cuánto es", lista: "Una a una" },
  };
  const DE_SERIE = { tema: "serie", modo: "auto", acento: null, pareja: "rojo-verde", gastos: null, ingresos: null, letra: "normal", tamano: "normal", esquinas: "normales", titulos: "mayusculas",
    pestanas: Object.keys(PESTANAS), abre: "mes", recuadros: Object.fromEntries(Object.entries(RECUADROS).map(([p, r]) => [p, Object.keys(r)])),
    centimos: "normal", tapar: "no", comparar: "mes", iconos: {}, iconosEnMes: false, primero: [] };
  const [MAXIMO_ICONOS, MAXIMO_PRIMERO, LARGO] = [60, 30, 60];

  // ---- Los colores (comprobados en el diseño). Cada tema, en claro y en oscuro: fondo, hoja, tinta, tenue, linea, pista, apagado, gris, azul, accion, elegida.
  const juego = (nombres, valores) => Object.fromEntries(valores.split(" ").map((v, i) => [nombres[i], v]));
  const T = (claro, oscuro) => [claro, oscuro].map((v) => juego(["fondo", "hoja", "tinta", "tenue", "linea", "pista", "apagado", "gris", "azul", "accion", "elegida"], v));
  const tema = (nombre, pone, claro, oscuro) => { const [c, o] = T(claro, oscuro); return { nombre, pone, claro: c, oscuro: o }; };
  const TEMAS = {
    serie: tema("De serie", {}, "#F1F4F2 #FFFFFF #18201C #59635E #DCE2DF #E6EBE8 #C3CCC7 #7D8882 #3B82D0 #2F72BC #FFFFFF", "#0E1210 #171D1A #E3E8E5 #97A29C #2B3430 #242C28 #46514C #7D8882 #3B82D0 #2F72BC #3A4640"),
    noche: tema("Noche", { modo: "oscuro", pareja: "naranja-azul" }, "#F3F2F8 #FFFFFF #1C1A26 #5F5C70 #DFDCE8 #E9E7F0 #C6C2D3 #85819A #6A4CE2 #6A4CE2 #FFFFFF", "#0A0A0D #16161B #ECECF1 #A0A0AE #2A2A33 #25252E #4A4A57 #7F7F8E #A89AF5 #6A4CE2 #35353F"),
    papel: tema("Papel", { modo: "claro", letra: "redonda", esquinas: "redondas", titulos: "normales" }, "#F6EFE6 #FFFBF5 #2A211A #6E6257 #E6DBCD #EDE3D6 #CFC2B1 #8E8172 #0F6E63 #0F6E63 #FFFBF5", "#14100C #1F1914 #EFE6DB #A99C8D #362D25 #2C241D #54483C #887B6D #4DB6A8 #0F6E63 #463A2F"),
    mar: tema("Mar", {}, "#EEF4F8 #FFFFFF #13202B #53626F #D8E2EA #E2EAF1 #BCCAD6 #768795 #0B6FA8 #0B6FA8 #FFFFFF", "#081018 #111C27 #E2EAF1 #93A4B3 #243342 #1D2A37 #415467 #728496 #56B4E9 #0B6FA8 #2F4254"),
    cereza: tema("Cereza", {}, "#FBF1F3 #FFFFFF #2A171C #6E575E #EEDDE1 #F4E6E9 #D6C0C6 #92797F #B3285A #B3285A #FFFFFF", "#150A0E #21131A #F3E4E9 #B098A1 #3B2630 #302029 #5B424C #8D747D #F08BB0 #B3285A #4A323C"),
    contraste: tema("Contraste", {}, "#E9E9E9 #FFFFFF #000000 #3A3A3A #8A8A8A #D4D4D4 #8A8A8A #5E5E5E #0033A0 #0033A0 #FFFFFF", "#000000 #141414 #FFFFFF #CFCFCF #6A6A6A #333333 #6A6A6A #9A9A9A #8CC8FF #0B57D0 #555555"),
  };
  // Los de gastos e ingresos: mal, bien (texto), rojo, verde (gráfica), mancha (calendario) y el semáforo de las barras.
  const P = (valores) => juego(["mal", "bien", "rojo", "verde", "mancha", "holgado", "justo", "pasado"], valores);
  const PARES = {
    "rojo-verde": { nombre: "Rojo y verde", pone: {}, claro: P("#B5341F #1E7A45 #C8402F #3FA56B 196,58,58 #2E8B57 #D08A1E #C0392B"), oscuro: P("#F0806F #5CC48A #C8402F #3FA56B 196,58,58 #2E8B57 #D08A1E #C0392B") },
    "naranja-azul": { nombre: "Naranja y azul", pone: {}, claro: P("#A8440B #1B62B0 #D9601A #2F7FD6 217,96,26 #2F7FD6 #CC8E14 #A33C00"), oscuro: P("#F08A4B #5AA6F5 #E76624 #338CED 217,96,26 #338CED #C38F1D #C0420A") },
  };
  const LETRAS = { normal: "-apple-system,system-ui,sans-serif", redonda: "ui-rounded,-apple-system,system-ui,sans-serif", clasica: "ui-serif,Georgia,serif" };
  const TAMANOS = { normal: 1, grande: 1.12, enorme: 1.25 };
  const ESQUINAS = { normales: [18, 14], redondas: [24, 18], rectas: [6, 5] };
  const NOMBRES = {
    tema: Object.fromEntries(Object.entries(TEMAS).map(([c, t]) => [c, t.nombre])), modo: { auto: "Como el iPhone", claro: "Claro", oscuro: "Oscuro" },
    pareja: Object.fromEntries(Object.entries(PARES).map(([c, t]) => [c, t.nombre])), letra: { normal: "Normal", redonda: "Redonda", clasica: "Clásica" },
    tamano: { normal: "Normal", grande: "Grande", enorme: "Enorme" }, esquinas: { normales: "Normales", redondas: "Redondas", rectas: "Rectas" }, titulos: { mayusculas: "En mayúsculas", normales: "Normales" },
    centimos: { normal: "Como viene", siempre: "Siempre", nunca: "Nunca" }, tapar: { no: "No", boton: "Con un botón", siempre: "Al abrir" }, comparar: { mes: "Mes pasado", media: "Media de 3", no: "Nada" },
    pestanas: PESTANAS,
  };
  const DE_UNA = ["tema", "modo", "pareja", "letra", "tamano", "esquinas", "titulos", "centimos", "tapar", "comparar"]; // se elige una de las de NOMBRES
  const TITULOS = { tema: "Tema", modo: "Claro u oscuro", acento: "Color de los botones", pareja: "Gastos e ingresos", gastos: "Color de los gastos", ingresos: "Color de los ingresos", letra: "Letra",
    tamano: "Tamaño de letra", esquinas: "Esquinas", titulos: "Títulos", pestanas: "Pestañas", abre: "Se abre en", recuadros: "Qué sale en", centimos: "Céntimos", tapar: "Tapar los importes",
    comparar: "Comparar con", iconos: "Iconos", iconosEnMes: "Iconos en Mes", primero: "Primero al apuntar" };

  // ---- Los dibujos, para las categorías y los botes. Sus nombres se guardan en los estilos: no se cambian.
  const DIBUJOS = {
    carrito: "M3 5h2.5l2 10h10l2-7.5H6.2M9 19.5h.01M16 19.5h.01", gota: "M12 3.5c3 4 5.5 6.6 5.5 10a5.5 5.5 0 0 1-11 0c0-3.4 2.5-6 5.5-10z", casa: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
    copa: "M5.5 4.5h13L12 12.5zM12 12.5v7M8.5 19.5h7", estrella: "M12 4l2.3 5.2 5.7.6-4.3 3.8 1.2 5.6-4.9-2.9-4.9 2.9 1.2-5.6L4 9.8l5.7-.6z", maleta: "M4 8h16v11H4zM9 8V5h6v3M8.5 8v11M15.5 8v11",
    surtidor: "M5 20V5h8v15M3.5 20h11M7.5 8.5h3M13 11h2.5v5.5a1.5 1.5 0 0 0 3 0V9L16 6.5", autobus: "M5 5h14v12H5zM5 11.5h14M8 17v2.5M16 17v2.5M8.5 14.3h.01M15.5 14.3h.01", camiseta: "M9 4L4 6.5 5.5 11 8 10v10h8V10l2.5 1L20 6.5 15 4a3 3 0 0 1-6 0z",
    corazon: "M12 19.5C5 15 4 11.5 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 2.5-1 6-8 10.5z", tijeras: "M8.2 7.8L19 19M8.2 16.2L19 5M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
    etiqueta: "M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5zM8 8h.01", ingreso: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14",
    taza: "M5 9h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2.5M12.5 3.5v2.5",
  };
  const DIBUJO_DE = { "Compra comida": "carrito", "Limpieza": "gota", "Cosas de la casa": "casa", "Ocio": "copa", "Extras": "estrella", "Viajes": "maleta", "Gasolina": "surtidor", "Transporte": "autobus",
    "Ropa": "camiseta", "Cuidado personal": "corazon", "Peluquería": "tijeras" };
  // Uno solo: con variaciones, tonos de piel, unidos (una familia), banderas o teclas.
  const EMOJI = /^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:[\u{E0020}-\u{E007E}]+\u{E007F})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)$/u;

  // ---- Que todo se lea
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const hex = (x) => `#${x.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  const mezcla = (a, b, parte) => { const [x, y] = [rgb(a), rgb(b)]; return hex(x.map((v, i) => v + (y[i] - v) * parte)); };
  const luz = (c) => rgb(c).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  // El color, acercado al negro (fondo claro) o al blanco (oscuro), de 5 en 5 %, hasta que se lee sobre todos los fondos.
  function legible(color, fondos, minimo = 4.5) {
    const hacia = contraste(fondos[0], "#000000") >= contraste(fondos[0], "#FFFFFF") ? "#000000" : "#FFFFFF";
    for (let p = 0; p < 20; p++) {
      const c = mezcla(color, hacia, p / 20);
      if (fondos.every((f) => contraste(c, f) >= minimo)) return c;
    }
    return hacia;
  }

  // ---- Lo que vale de lo guardado o pegado
  const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const copia = (e) => JSON.parse(JSON.stringify(e));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const corto = (x) => String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 40);
  const esNombre = (x) => typeof x === "string" && x.length > 0 && x.length <= LARGO && x !== "__proto__";
  const sinRepetir = (l) => l.filter((x, i) => l.indexOf(x) === i);
  // Las que se ven abajo: Mes y Ajustes no se pueden quitar, solo mover. En Mes salen los avisos y en Ajustes se vuelve atrás.
  const conLasFijas = (l) => l.concat(["mes", "ajustes"].filter((p) => !l.includes(p)));

  // Cambia en e lo que valga de x. Lo demás se apunta en no.
  function ponerEn(e, x, no) {
    const mal = (campo, valor) => { no.push(`«${campo}»: «${corto(valor)}» no vale`); };
    const lista = (campo, valor, vale) => {
      if (!Array.isArray(valor)) { mal(campo, valor); return null; }
      for (const v of valor) if (!vale(v)) mal(campo, v);
      return sinRepetir(valor.filter(vale));
    };
    for (const [campo, v] of Object.entries(x)) {
      if (campo === "version") continue;
      if (!tiene(DE_SERIE, campo)) { no.push(`«${corto(campo)}»: no existe`); continue; }
      if (DE_UNA.includes(campo)) {
        if (typeof v === "string" && tiene(NOMBRES[campo], v)) e[campo] = v;
        else mal(campo, v);
      } else if (campo === "acento" || campo === "gastos" || campo === "ingresos") {
        if (v === null) e[campo] = null;
        else if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) e[campo] = v.toUpperCase();
        else mal(campo, v);
      } else if (campo === "iconosEnMes") {
        if (typeof v === "boolean") e[campo] = v;
        else mal(campo, v);
      } else if (campo === "pestanas") {
        const suyas = lista(campo, v, (p) => typeof p === "string" && tiene(PESTANAS, p));
        if (suyas) e.pestanas = conLasFijas(suyas);
      } else if (campo === "abre") {
        if (typeof v === "string" && tiene(PESTANAS, v)) e.abre = v;
        else mal(campo, v);
      } else if (campo === "primero") {
        const suyas = lista(campo, v, esNombre);
        if (suyas) e.primero = suyas.slice(0, MAXIMO_PRIMERO);
      } else if (campo === "recuadros") {
        if (!esObjeto(v)) { mal(campo, v); continue; }
        for (const [p, cuales] of Object.entries(v)) {
          if (!tiene(RECUADROS, p)) { no.push(`«recuadros»: «${corto(p)}» no existe`); continue; }
          const suyas = lista(`recuadros de ${PESTANAS[p]}`, cuales, (r) => typeof r === "string" && tiene(RECUADROS[p], r));
          if (suyas && suyas.length) e.recuadros[p] = suyas; // una pestaña no se queda en blanco
        }
      } else if (campo === "iconos") {
        if (!esObjeto(v)) { mal(campo, v); continue; }
        for (const [nombre, dibujo] of Object.entries(v)) {
          if (!esNombre(nombre)) { mal("iconos", nombre); continue; }
          if (dibujo === null || dibujo === "") delete e.iconos[nombre];
          else if (typeof dibujo !== "string" || !(tiene(DIBUJOS, dibujo) || (dibujo.length <= 16 && EMOJI.test(dibujo)))) mal(`icono de ${corto(nombre)}`, dibujo);
          else if (tiene(e.iconos, nombre) || Object.keys(e.iconos).length < MAXIMO_ICONOS) e.iconos[nombre] = dibujo;
        }
      }
    }
    if (!e.pestanas.includes(e.abre)) e.abre = e.pestanas[0];
    return e;
  }

  // Elegir un tema pone lo que iba con él; antes se quita lo que puso el de antes, si sigue igual.
  function conTema(estilo, nombre) {
    const e = copia(estilo);
    for (const [campo, v] of Object.entries(TEMAS[e.tema].pone)) if (e[campo] === v) e[campo] = DE_SERIE[campo];
    return Object.assign(e, { tema: nombre }, TEMAS[nombre].pone);
  }

  // Lo que ha cambiado, dicho para una persona.
  function dicho(antes, ahora) {
    const nombres = (p, l) => l.map((r) => RECUADROS[p][r]).join(", ");
    const de = (campo) => {
      const v = ahora[campo];
      if (campo === "recuadros") return Object.keys(RECUADROS).filter((p) => !igual(antes.recuadros[p], v[p])).map((p) => `${TITULOS.recuadros} ${PESTANAS[p]}: ${nombres(p, v[p])}`);
      if (campo === "iconos") return sinRepetir(Object.keys(antes.iconos).concat(Object.keys(v))).filter((n) => antes.iconos[n] !== v[n]).map((n) => `Icono de ${n}: ${v[n] || "el de siempre"}`);
      const texto = campo === "pestanas" ? v.map((p) => PESTANAS[p]).join(", ") : campo === "abre" ? PESTANAS[v] : campo === "primero" ? v.join(", ") || "ninguna"
        : campo === "iconosEnMes" ? (v ? "sí" : "no") : NOMBRES[campo] ? NOMBRES[campo][v] : v || "el del tema";
      return [`${TITULOS[campo]}: ${texto}`];
    };
    return Object.keys(DE_SERIE).filter((campo) => !igual(antes[campo], ahora[campo])).flatMap(de);
  }

  // x (guardado o pegado) sobre base: { estilo, cambia: [texto], ignorado: [texto] }.
  function mezclar(base, x) {
    const ignorado = [];
    let e = copia(base);
    if (esObjeto(x)) {
      if (typeof x.tema === "string" && tiene(TEMAS, x.tema) && x.tema !== e.tema) e = conTema(e, x.tema);
      ponerEn(e, x, ignorado);
    }
    return { estilo: e, cambia: dicho(base, e), ignorado };
  }
  const limpiar = (x) => mezclar(DE_SERIE, x).estilo;

  // Con cada nombre de categoría pasado por f: para cuando se le ha cambiado el nombre.
  function renombrar(estilo, f) {
    const e = copia(estilo);
    e.iconos = Object.fromEntries(Object.entries(e.iconos).map(([n, v]) => [f(n), v]));
    e.primero = sinRepetir(e.primero.map(f));
    return e;
  }

  // ---- El CSS. "" si no hay nada que cambiar.
  function paleta(e, modo) {
    const t = TEMAS[e.tema][modo], par = PARES[e.pareja][modo], deSiempre = PARES["rojo-verde"][modo];
    const fondos = [t.fondo, t.hoja];
    const azul = e.acento ? legible(e.acento, fondos) : t.azul;
    const accion = !e.acento ? t.accion : contraste(e.acento, t.hoja) < 1.25 ? legible(e.acento, [t.hoja], 1.25) : e.acento;
    const texto = (propio, suyo) => legible(propio || suyo, fondos);
    const linea = (propio, suyo) => legible(propio || suyo, [t.hoja], 3);
    const rojo = linea(e.gastos, par.rojo), verde = linea(e.ingresos, par.verde);
    // La mancha del calendario y del mapa sale del color de los gastos, y se aclara hasta que se lee la cifra encima.
    let mancha = par.mancha;
    if (e.gastos) for (let p = 0, c = rojo; p <= 20; c = mezcla(rojo, t.hoja, ++p / 20)) {
      mancha = rgb(c).join(",");
      if (contraste(t.tinta, mezcla(t.hoja, c, 0.72)) >= 4.5) break;
    }
    const enVerde = e.pareja === "rojo-verde" && !e.ingresos;
    return Object.assign({ fondo: t.fondo, hoja: t.hoja, tinta: t.tinta, tenue: t.tenue, linea: t.linea, pista: t.pista, apagado: t.apagado, gris: t.gris, azul, accion, elegida: t.elegida,
      sobre: contraste("#FFFFFF", accion) >= contraste("#000000", accion) ? "#FFFFFF" : "#000000", tope: enVerde ? "var(--azul)" : "var(--tinta)",
      mal: texto(e.gastos, par.mal), bien: texto(e.ingresos, par.bien), rojo, verde, mancha, holgado: par.holgado, justo: par.justo, pasado: par.pasado,
      peligro: PARES["rojo-verde"].claro.rojo, quitar: legible(deSiempre.mal, fondos) });
  }
  const variables = (v) => Object.entries(v).map(([c, x]) => `--${c}:${x}`).join(";");
  function css(estilo) {
    const e = estilo, cambia = (campo) => e[campo] !== DE_SERIE[campo];
    const otras = [];
    if (cambia("letra")) otras.push(`--letra:${LETRAS[e.letra]}`);
    if (cambia("tamano")) otras.push(`--k:${TAMANOS[e.tamano]}`);
    if (cambia("esquinas")) otras.push(`--radio:${ESQUINAS[e.esquinas][0]}px;--radio2:${ESQUINAS[e.esquinas][1]}px`);
    let colores = "";
    if (["tema", "modo", "acento", "pareja", "gastos", "ingresos"].some(cambia)) {
      colores = e.modo === "auto" ? `:root{${variables(paleta(e, "claro"))};color-scheme:light dark}@media(prefers-color-scheme:dark){:root{${variables(paleta(e, "oscuro"))}}}`
        : `:root{${variables(paleta(e, e.modo === "claro" ? "claro" : "oscuro"))};color-scheme:${e.modo === "claro" ? "light" : "dark"}}`;
    }
    // Con los céntimos, unas cifras grandes no caben las tres en una fila.
    const enteras = e.centimos === "siempre" ? ".cifras{flex-wrap:wrap}" : "";
    return `${colores}${otras.length ? `:root{${otras.join(";")}}` : ""}${cambia("titulos") ? "h2{text-transform:none;letter-spacing:0}" : ""}${enteras}`;
  }

  // ---- Con la IA de cada uno, pasarlo y pegarlo
  const NO_HAY = "No he encontrado ningún estilo en lo que has pegado. Copia la respuesta entera y vuelve a probar";
  // El JSON como a veces lo escriben las IA: con comillas curvas, comentarios o comas de más. Lo que va dentro de un texto no se toca.
  function arreglado(json) {
    const s = json.replace(/[\u201C\u201D\u201E]/g, '"');
    let r = "", dentro = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (dentro) {
        r += c;
        if (c === "\\") r += s[++i] || "";
        else if (c === '"') dentro = false;
      } else if (c === "/" && s[i + 1] === "/") {
        while (i + 1 < s.length && s[i + 1] !== "\n") i++;
      } else if (c === "/" && s[i + 1] === "*") {
        const fin = s.indexOf("*/", i + 2);
        i = fin < 0 ? s.length : fin + 1;
      } else if (/[\u200b\ufeff]/.test(c)) {
        // Letras que no se ven y que a veces vienen al copiar de la pantalla: fuera.
      } else {
        if (c === '"') dentro = true;
        if (c === "}" || c === "]") r = r.replace(/,\s*$/, "");
        r += /\s/.test(c) && c !== "\n" ? " " : c; // los espacios raros, como uno normal
      }
    }
    return r;
  }
  function entender(json) {
    for (const t of [json, arreglado(json)]) {
      try {
        const x = JSON.parse(t);
        if (esObjeto(x)) return x;
      } catch (e) { /* con ese no se entiende */ }
    }
    return null;
  }
  // Los trozos que van de una llave a la suya, sin contar las que van dentro de un texto o de un comentario.
  function trozos(texto) {
    const r = [];
    let hondo = 0, desde = 0, dentro = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (dentro) {
        if (c === "\\") i++;
        else if (/["\u201C\u201D\u201E]/.test(c)) dentro = false;
      } else if (c === "{") {
        if (!hondo++) desde = i;
      } else if (!hondo) {
        continue; // lo que va fuera de las llaves es la charla
      } else if (/["\u201C\u201D\u201E]/.test(c)) {
        dentro = true;
      } else if (c === "/" && texto[i + 1] === "/") {
        while (i + 1 < texto.length && texto[i + 1] !== "\n") i++;
      } else if (c === "}" && !--hondo) {
        r.push(texto.slice(desde, i + 1));
      }
    }
    return r;
  }
  // De lo pegado, se mira primero en los bloques ```, del último al primero, y si no, en todo. Vale el último trozo con algún campo conocido.
  // { estilo, cambia, ignorado } o { error }.
  function leer(texto, base) {
    const todo = String(texto).slice(0, 20000);
    const bloques = [...todo.matchAll(/```[a-z]*([\s\S]*?)```/gi)].map((m) => m[1]).reverse();
    const sinEnvoltura = (x) => (Object.keys(x).length === 1 && esObjeto(x.estilo) ? x.estilo : x);
    const conocido = (x) => Object.keys(x).some((k) => Object.prototype.hasOwnProperty.call(DE_SERIE, k));
    let otro = null; // se entiende pero no trae nada de aquí: sirve para decir qué no vale
    for (const donde of [...bloques, todo]) {
      for (const t of trozos(donde).reverse()) {
        const x = entender(t);
        if (!x) continue;
        if (conocido(sinEnvoltura(x))) return mezclar(base, sinEnvoltura(x));
        otro = otro || sinEnvoltura(x);
      }
    }
    return otro ? mezclar(base, otro) : { error: NO_HAY };
  }

  const paraPasar = (estilo) => `Mi estilo de Gastos. Cópialo entero y pégalo en Ajustes → Personalizar → Pegar un estilo.\n${JSON.stringify(estilo)}`;
  // El texto que se le pega a la IA. estilo, categorias y botes, con los nombres de ahora. No lleva cifras, sitios ni gastos.
  function paraLaIA(estilo, { pestanas, categorias, botes, peticion }) {
    const comillas = (l) => l.map((x) => `"${x}"`).join(", ");
    return `Quiero cambiar cómo se ve mi app de gastos del iPhone. Contéstame en mi idioma y con un solo bloque de código JSON que lleve únicamente lo que cambia: lo copiaré y lo pegaré en la app. No inventes campos ni valores. Si pido algo que no está en la lista, dímelo fuera del bloque y proponme lo más parecido.

Lo que quiero: ${String(peticion || "").trim() || "Pregúntame primero qué me gustaría cambiar"}

Lo que se puede cambiar:
- "tema": "serie", "noche" (casi negro y morado), "papel" (crema y verde oscuro), "mar" (azul), "cereza" (rosa oscuro) o "contraste" (blanco y negro puros)
- "modo": "auto" (como el iPhone), "claro" u "oscuro"
- "acento": un color "#RRGGBB" para botones y enlaces, o null
- "pareja": "rojo-verde" o "naranja-azul", los colores de gastos e ingresos
- "gastos" e "ingresos": un color "#RRGGBB" para cada uno, o null
- "letra": "normal", "redonda" o "clasica" · "tamano": "normal", "grande" o "enorme"
- "esquinas": "normales", "redondas" o "rectas" · "titulos": "mayusculas" o "normales"
- "pestanas": las de abajo, en orden y seis como mucho, de: ${comillas(pestanas)}. "mes" y "ajustes" tienen que estar
- "abre": la pestaña con la que se abre
- "recuadros": qué sale en cada pestaña y en qué orden. "mes": "cifras", "ritmo" (gráfica del mes), "categorias", "dias" (calendario). "anio": "cifras", "mapa", "dinero". "inversiones" y "patrimonio": "total", "lista"
- "centimos": "normal", "siempre" o "nunca" · "comparar": "mes", "media" (de tres meses) o "no"
- "tapar": "no", "boton" (un ojo para esconder los importes) o "siempre" (se abre con ellos escondidos)
- "iconos": por cada nombre, un emoji o uno de estos: ${comillas(Object.keys(DIBUJOS))}. Ejemplo: {"Ocio": "🍿"}
- "iconosEnMes": true para ver el icono en cada categoría del mes
- "primero": las categorías que salen antes al apuntar

Mis categorías: ${categorias.join(", ")}
Mis botes: ${botes.join(", ") || "ninguno"}
Cómo la tengo ahora: ${JSON.stringify(estilo)}`;
  }

  return { DE_SERIE, TEMAS, PARES, RECUADROS, DIBUJOS, DIBUJO_DE, NOMBRES, TITULOS, contraste, legible, mezclar, limpiar, conTema, renombrar, cambios: dicho, css, leer, paraPasar, paraLaIA };
}
module.exports = { estilos, ...estilos() };

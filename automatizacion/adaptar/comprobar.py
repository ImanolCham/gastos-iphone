"""Comprueba un Excel adaptado antes de dárselo a nadie:

    python3 comprobar.py <su Excel original.xlsx> <ficha.json> <Excel adaptado.xlsx>

1. Sus hojas siguen igual: solo cambian las casillas que dice la ficha, y ninguna cifra más.
2. Con pagos inventados (uno de cada categoría, en varios meses y de cada persona), cada importe suma en su casilla, en su
   mes y en el total, y en ningún sitio más.
3. Los scripts del iPhone leen esas mismas cifras.

Los pagos se prueban en copias que se borran. Acaba en OK o con la lista de fallos.
"""
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from datetime import date, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from adaptar import INGRESO, MESES, SUFIJOS, Error, calcular, casilla, construir, leer_ficha, letra  # noqa: E402

LIB = Path(__file__).parent.parent / "scriptable" / "gastos-lib.js"


def es_error(v):
    return isinstance(v, str) and re.match(r"#|Err:", v)


def distinto(a, b):
    if isinstance(a, (int, float)) or isinstance(b, (int, float)):
        a, b = a or 0, b or 0
        return not (isinstance(a, (int, float)) and isinstance(b, (int, float))) or abs(a - b) > 1e-6 * max(1, abs(a))
    return (a or "") != (b or "")


def dif(a, b):
    a, b = (x if isinstance(x, (int, float)) else 0 for x in (a, b))
    return b - a


def fila(hoja, texto):
    return next(int(r[1:]) for r, v in hoja.items() if re.fullmatch(r"A\d+", r) and v == texto)


def meses_de_prueba(ficha, anios):
    """El primero, el siguiente, el último de su Excel y uno del año de más."""
    todos = [(a, m) for a in anios for m in range(1, 13) if f"{a}-{m:02d}" >= ficha["desde"]]
    suyos = [x for x in todos if any((x[0], p) in ficha["bloques"] for p in (1, 2))]
    return sorted({*suyos[:2], *suyos[-1:], *[x for x in todos if x not in suyos][:1]})


def pagos_de_prueba(ficha, meses):
    """Pagos y lo que le toca a cada persona: { (persona, categoría, mes): importe }. Ningún importe se repite."""
    pagos, toca, n = [], {}, 0
    personas = ficha["personas"]
    for mes in meses:
        for c in [*ficha["categorias"], {"nombre": INGRESO, "tipo": "normal"}]:
            for p, quien in enumerate(personas, 1):
                n += 1
                importe = 1000 + 2 * n
                medias = len(personas) == 2 and (c["tipo"] == "casa" or c["tipo"] == "reparto")
                pagos.append({"fecha": datetime(*mes, 5 + p, 12), "categoria": c["nombre"], "importe": importe, "personas": 2 if medias else 1,
                              "otra": medias, "quien": quien})
                for q in (1, 2) if medias else (p,):
                    clave = (q, c["nombre"], mes)
                    toca[clave] = toca.get(clave, 0) + importe / (2 if medias else 1)
    return pagos, toca


def nombres_del_libro(valores, ajustes):
    """Lo que lee el alta: los nombres definidos de la hoja de ajustes."""
    hoja = valores[ajustes]
    f = fila(hoja, "Ficha")
    r = {"FichaGastos": hoja[f"B{f}"], "Persona1": hoja["B1"], "Persona2": hoja.get("C1", ""), "SufijoPersona1": hoja[f"B{f - 2}"]}
    if r["Persona2"]:
        r["SufijoPersona2"] = hoja[f"B{f - 1}"]
    return r


def iphone(valores, info, mes):
    """Lo que lee cada iPhone ese mes, con los mismos scripts: { nombre de la hoja: resumen }."""
    hojas = {n: [[h.get(f"{letra(c)}{f}", "") for c in range(1, 15)] for f in range(1, 151)] for n, h in valores.items() if n in info["puentes"]}
    datos = {"nombres": nombres_del_libro(valores, info["ajustes"]), "hojas": hojas, "todas": list(valores), "mes": f"{mes[0]}-{mes[1]:02d}"}
    js = f"""const L = require({json.dumps(str(LIB))}); const d = JSON.parse(require("fs").readFileSync(0, "utf8"));
const config = L.configDesdeLibro(d.nombres, d.todas); L.usarFicha(config.ficha); const r = {{}};
for (const modo of config.persona2 ? ["persona1", "persona2", "juntos"] : ["persona1"]) {{
  const hoja = L.hojaDe(config, modo, d.mes.slice(0, 4));
  r[hoja] = Object.assign(L.resumenDesdeValores(d.hojas[hoja], d.mes, {{}}, [], 0, ""), {{ historico: Object.keys(L.hojasPorAnio(d.todas, config, modo)) }});
}}
console.log(JSON.stringify({{ resumenes: r, menu: L.CATEGORIAS_MENU, barras: L.BARRAS }}));"""
    return json.loads(subprocess.run(["node", "-e", js], input=json.dumps(datos), capture_output=True, text=True, check=True).stdout)


def comprobar(original, ficha, adaptado):
    fallos, avisos = [], []
    with tempfile.TemporaryDirectory() as tmp:
        ruta = lambda n: Path(tmp) / n
        info = construir(original, ficha, ruta("vacio.xlsx"))
        # 1. Lo suyo, igual.
        antes, despues = calcular(original), calcular(adaptado)
        tocadas = {(x["hoja"], x["ref"]) for x in info["casillas"]}
        for h in info["originales"]:
            if h not in despues:
                fallos.append(f"Ha desaparecido la hoja «{h}»")
                continue
            for r in sorted(set(antes[h]) | set(despues[h])):
                a, b = antes[h].get(r), despues[h].get(r)
                if distinto(a, b):
                    avisos.append(f"{h}!{r}: {a} → {b}" + (" (casilla de la ficha)" if (h, r) in tocadas else ""))
        cambian = [x for x in info["casillas"] if distinto(antes[x["hoja"]].get(x["ref"]), despues[x["hoja"]].get(x["ref"]))]
        if avisos and not cambian:
            fallos.append("Cambian cifras suyas sin que cambie ninguna casilla de la ficha")
        for h, celdas in despues.items():
            nuevos = [r for r, v in celdas.items() if es_error(v) and not es_error(antes.get(h, {}).get(r))]
            fallos += [f"{h}!{r}: ahora da {celdas[r]}" for r in nuevos[:5]]
        malas = sum(bool(es_error(v)) for h in info["originales"] for v in antes[h].values())
        if malas:
            avisos.append(f"{malas} casillas ya daban error aquí con su Excel sin tocar (o LibreOffice no conoce esa función): míralas en Excel")
        with zipfile.ZipFile(original) as a, zipfile.ZipFile(adaptado) as b:
            de_todos = {"[Content_Types].xml", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/calcChain.xml"}
            fallos += [f"Falta o cambia una parte suya: {n}" for n in a.namelist() if n not in de_todos and not n.startswith("xl/worksheets/sheet")
                       and (n not in b.namelist() or a.read(n) != b.read(n))]
            fallos += [f"El Excel adaptado no es el que sale de esta ficha: {n}" for n in zipfile.ZipFile(ruta("vacio.xlsx")).namelist() if n not in b.namelist()]

        # 2. Cada pago, en su sitio. Se compara con el mismo día sin ningún pago.
        meses = meses_de_prueba(ficha, info["anios"])
        a, m = meses[-1]
        hoy = date(a, m, 28)
        pagos, toca = pagos_de_prueba(ficha, meses)
        construir(original, ficha, ruta("sin.xlsx"), pagos=[], hoy=hoy)
        construir(original, ficha, ruta("con.xlsx"), pagos=pagos, hoy=hoy)
        sin, con = calcular(ruta("sin.xlsx")), calcular(ruta("con.xlsx"))

        def esperar(donde, sale, esperado):
            if abs(sale - esperado) > 1e-6:
                fallos.append(f"{donde}: tenía que subir {esperado:g} y sube {sale:g}")

        cuentan = [c["nombre"] for c in ficha["categorias"] if c["tipo"] != "aparte"]
        for anio in sorted({x[0] for x in meses}):
            for p in range(1, len(ficha["personas"]) + 1):
                h = f"{anio} {SUFIJOS[p - 1]}"
                for mes in range(1, 13):
                    c = letra(mes + 1)
                    da = lambda nombre: toca.get((p, nombre, (anio, mes)), 0)
                    sube = lambda texto: dif(sin[h].get(f"{c}{fila(sin[h], texto)}"), con[h].get(f"{c}{fila(con[h], texto)}"))
                    esperar(f"{h}, {MESES[mes - 1]}, ingresos", sube("INGRESOS"), da(INGRESO))
                    esperar(f"{h}, {MESES[mes - 1]}, TOTAL GASTO", sube("TOTAL GASTO"), sum(map(da, cuentan)))
                    for x in ficha["categorias"]:
                        esperar(f"{h}, {MESES[mes - 1]}, {x['nombre']}", sube(x["nombre"]), da(x["nombre"]))
                    for x in ficha["leidas"]:
                        esperar(f"{h}, {MESES[mes - 1]}, {x['nombre']}", sube(x["nombre"]), 0)
        for x in info["casillas"]:
            a, m = map(int, x["mes"].split("-"))
            p = next(p for p in (1, 2) for c in [*ficha["categorias"], ficha["ingresos"]] if (a, p) in ficha["bloques"] and casilla(ficha, a, p, m, c) == (x["hoja"], x["ref"]))
            nombre = INGRESO if x["concepto"] == "ingresos" else x["concepto"]
            esperar(f"Su casilla {x['hoja']}!{x['ref']} ({x['concepto']}, {x['mes']})", dif(sin[x["hoja"]].get(x["ref"]), con[x["hoja"]].get(x["ref"])),
                    toca.get((p, nombre, (a, m)), 0))

        # 3. Lo que ve el iPhone.
        for mes in meses:
            r = iphone(con, info, mes)
            if r["menu"] != [c["nombre"] for c in ficha["categorias"]]:
                fallos.append(f"El iPhone no ofrece sus categorías: {r['menu']}")
            for h, resumen in r["resumenes"].items():
                c = letra(mes[1] + 1)
                de = lambda texto: dif(0, con[h].get(f"{c}{fila(con[h], texto)}"))  # si da error, ya está en la lista de arriba
                lee = {"ingresos": (resumen["ingresos"], de("INGRESOS")), "gastos": (resumen["gastos"], de("TOTAL GASTO"))}
                for b in ficha["barras"]:
                    lee[b["etiqueta"]] = resumen[b["clave"]]["gastado"], sum(de(t) for t in b["categorias"] + b["leidas"])
                fallos += [f"iPhone, {h}, {mes}: en {k} lee {v} y en el Excel pone {e}" for k, (v, e) in lee.items() if v is None or abs(v - e) > 1e-6]
    return fallos, avisos, {"meses": meses, "pagos": len(pagos), "casillas": len(info["casillas"]), "cambian": cambian}


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    try:
        fallos, avisos, r = comprobar(sys.argv[1], leer_ficha(sys.argv[2]), sys.argv[3])
    except Error as e:
        sys.exit(f"No se puede: {e}")
    if avisos:
        print(f"Cambia respecto a su Excel ({len(avisos)}). Confírmalo con esa persona:")
        print("\n".join(f"  {x}" for x in avisos[:40]))
    print(f"{r['pagos']} pagos de prueba en {', '.join(f'{a}-{m:02d}' for a, m in r['meses'])}; {r['casillas']} casillas suyas revisadas")
    print("\n".join(["FALLOS:", *fallos[:40]]) if fallos else "OK")
    sys.exit(bool(fallos))

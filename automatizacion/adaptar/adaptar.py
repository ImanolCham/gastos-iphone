"""Prepara el Excel de otra persona para que lo use el iPhone, sin cambiarle el diseño.

    python3 adaptar.py <su Excel.xlsx> <ficha.json> <Excel adaptado.xlsx>

- Añade Movimientos (donde apunta el iPhone), una hoja de ajustes y, por cada año, una hoja oculta que copia con fórmulas
  las casillas de sus hojas al formato que leen los scripts. Los scripts son los mismos para todos.
- Si la ficha lo pide, sus casillas pasan a sumar solas lo apuntado. Lo demás del libro no se toca: se edita el XML, no se
  guarda con openpyxl, que pierde gráficos y formatos.
- Se puede repetir sobre un libro ya adaptado, para añadirle un año o una categoría: conserva lo apuntado y los límites.

La ficha se explica en .claude/skills/adaptar-excel/SKILL.md. Necesita openpyxl, lxml y LibreOffice.
"""
import json
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import warnings
import zipfile
from datetime import date, datetime
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

import openpyxl
from lxml import etree
from openpyxl.formula.translate import Translator
from openpyxl.utils import column_index_from_string as numero, get_column_letter as letra
from openpyxl.utils.datetime import to_excel

NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
TIPOS_XML = "http://schemas.openxmlformats.org/package/2006/content-types"
TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml."
CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE",
         "DICIEMBRE"]
SUFIJOS = ["app", "app2"]
INGRESO = "Ingreso extra"
RESERVADAS = {"INGRESOS", "TOTAL GASTO", "TOTAL", "GASTO", "GASTOS", "INGRESO EXTRA", "SIN CATEGORIA", "RECHAZADO"}
DE_SIEMPRE = ["Compra comida", "Limpieza", "Cosas de la casa", "Ocio", "Extras", "Viajes", "Gasolina", "Transporte", "Ropa",
              "Cuidado personal", "Peluquería"]
MODOS = ("leer", "sumar", "prever", "sustituir")
TIPOS = ("normal", "reparto", "casa", "aparte")
ANIOS_DE_MAS = 2
BOTES = "GASTO OTROS BOTES"  # la fila que añade el iPhone a las hojas ocultas para contar lo que se aporta a los botes (gastos-botes.js)
AHORRO = 40  # % de lo que se ingresa; el mismo que usan los scripts si no se dice otro

T = "tblMov[[#This Row],[{}]]"
COLUMNAS = ["ID", "Fecha", "Comercio", "Categoría", "Importe €", "Reparto", "Personas", "Otra persona incluida",
            "Mi parte fija €", "Mi parte €", "Parte del otro €", "Va a", "Moneda", "Importe original", "Origen", "Nota", "Mes",
            "Quién"]
CALCULADAS = {
    "Mi parte €": f'IF({T.format("Importe €")}="","",IF(ISNUMBER({T.format("Mi parte fija €")}),{T.format("Mi parte fija €")},'
                  f'{T.format("Importe €")}/MAX(1,N({T.format("Personas")}))))',
    "Parte del otro €": f'IF({T.format("Importe €")}="","",IF({T.format("Otra persona incluida")}="Sí",'
                        f'{T.format("Importe €")}/MAX(1,N({T.format("Personas")})),0))',
    "Va a": f'IF({T.format("Categoría")}="","",IF({T.format("Categoría")}="Sin categoría","Pendiente de clasificar",'
            f'IF({T.format("Categoría")}="Rechazado","No cuenta",{T.format("Categoría")})))',
    "Mes": f'IF({T.format("Fecha")}="","",DATE(YEAR({T.format("Fecha")}),MONTH({T.format("Fecha")}),1))',
}
ANCHOS = [23, 17, 28, 20, 11, 13, 9, 13, 14, 11, 15, 24, 9, 15, 11, 34, 10, 12]


class Error(Exception):
    pass


def normalizar(t):
    t = "".join(c for c in unicodedata.normalize("NFD", str(t)) if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", t.upper()).strip().rstrip(":").strip()


def exigir(condicion, mensaje):
    if not condicion:
        raise Error(mensaje)


# ---------------------------------------------------------------------------------------------- la ficha
def leer_ficha(ruta):
    ficha = json.loads(Path(ruta).read_text(encoding="utf-8"))
    sobran = set(ficha) - {"personas", "desde", "categorias", "leidas", "ingresos", "gastos", "total", "barras", "anios", "ahorro"}
    exigir(not sobran, f"La ficha tiene claves que no conozco: {sorted(sobran)}")
    personas = ficha.get("personas") or []
    exigir(len(personas) in (1, 2) and all(isinstance(p, str) and p.strip() for p in personas), "personas: uno o dos nombres")
    exigir(len({normalizar(p) for p in personas}) == len(personas), "Las dos personas no pueden llamarse igual")
    exigir(re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", ficha.get("desde", "")), "desde: el primer mes que se apunta, como 2027-01")
    vistos = set()
    exigir(ficha.get("categorias"), "Hace falta al menos una categoría")
    ficha.setdefault("leidas", [])
    for c in ficha["categorias"] + ficha["leidas"]:
        n = c.get("nombre", "")
        exigir(n.strip() and len(n) <= 40 and not re.search(r'[*?~"<>=|]', n), f"Nombre no válido: «{n}»")
        exigir(normalizar(n) not in RESERVADAS, f"«{n}» es un nombre reservado: pon otro")
        exigir(normalizar(n) not in vistos, f"«{n}» está repetida")
        vistos.add(normalizar(n))
    for c in ficha["categorias"]:
        raras = set(c) - {"nombre", "tipo", "equivale", "pistas", "en", "modo", "primer_mes"}
        exigir(not raras, f"{c['nombre']}: no conozco {sorted(raras)}")
        exigir(all(re.search(r"[A-Z0-9]", normalizar(p)) for p in c.get("pistas", [])), f"{c['nombre']}: hay una pista vacía")
        c.setdefault("tipo", "normal")
        exigir(c["tipo"] in TIPOS, f"{c['nombre']}: tipo tiene que ser {', '.join(TIPOS)}")
        exigir(c["tipo"] != "casa" or len(personas) == 2, f"{c['nombre']}: «casa» es a medias entre dos personas y solo hay una")
        exigir(c.get("equivale") in (None, *DE_SIEMPRE), f"{c['nombre']}: equivale tiene que ser {', '.join(DE_SIEMPRE)}")
    for clave in ("ingresos", "gastos", "total"):
        ficha.setdefault(clave, {})
    for quien, c, modos in [*((x["nombre"], x, MODOS) for x in ficha["categorias"]), ("ingresos", ficha["ingresos"], ("leer", "sumar"))]:
        c.setdefault("modo", "leer")
        exigir(c["modo"] in modos, f"{quien}: modo tiene que ser {', '.join(modos)}")
    cats, leidas = {c["nombre"] for c in ficha["categorias"]}, {c["nombre"] for c in ficha["leidas"]}
    barras = ficha.get("barras") or []
    exigir(1 <= len(barras) <= 8, "barras: entre 1 y 8")
    claves, puestas = set(), []
    for b in barras:
        b.setdefault("categorias", []), b.setdefault("leidas", [])
        exigir(set(b["categorias"]) <= cats and set(b["leidas"]) <= leidas, f"Barra {b['etiqueta']}: nombra algo que no está en la ficha")
        exigir(b["categorias"] or b["leidas"], f"Barra {b['etiqueta']}: está vacía")
        b["clave"] = "b" + re.sub(r"[^A-Z0-9]", "", normalizar(b["etiqueta"])).capitalize()
        exigir(len(b["clave"]) > 1 and b["clave"] not in claves, f"Barra {b['etiqueta']}: repetida o sin letras")
        claves.add(b["clave"])
        puestas += b["categorias"]
        limites = b.get("limite")
        b["limite"] = limites if isinstance(limites, list) else [limites] * len(personas)
        exigir(len(b["limite"]) == len(personas), f"Barra {b['etiqueta']}: un límite por persona")
    exigir(len(puestas) == len(set(puestas)), "Una categoría no puede estar en dos barras")
    ahorro = ficha.get("ahorro", AHORRO)
    ficha["ahorro"] = ahorro if isinstance(ahorro, list) else [ahorro] * len(personas)
    exigir(len(ficha["ahorro"]) == len(personas) and all(isinstance(x, (int, float)) and 0 <= x < 100 for x in ficha["ahorro"]), "ahorro: un tanto por ciento, de 0 a 99, o uno por persona")
    exigir(ficha.get("anios"), "anios: al menos uno")
    nombres = cats | leidas | {"ingresos", "gastos", "total"}
    bloques = {}
    for a in ficha["anios"]:
        a.setdefault("persona", 1)
        exigir(a["persona"] in range(1, len(personas) + 1), f"{a['anio']}: persona {a['persona']} no existe")
        exigir(len(a["meses"]) == 12, f"{a['anio']}: meses tiene que llevar 12 posiciones (null si falta alguno)")
        exigir(all(m is None or "!" in m and "{}" in m for m in a["meses"]), f"{a['anio']}: cada mes es «'Hoja'!B{{}}» o «Hoja!{{}}5»")
        exigir(set(a.get("en", {})) <= nombres, f"{a['anio']}: en nombra algo que no está en la ficha")
        exigir((a["anio"], a["persona"]) not in bloques, f"{a['anio']}: repetido")
        bloques[a["anio"], a["persona"]] = a
    ficha["bloques"] = bloques
    return ficha


def casilla(ficha, anio, persona, mes, concepto):
    """(hoja, referencia) de un concepto en sus hojas, o None. concepto: categoría, leída o ficha["ingresos"]…"""
    b = ficha["bloques"].get((anio, persona))
    if not b:
        return None
    nombre = concepto.get("nombre") or next(k for k in ("ingresos", "gastos", "total") if ficha[k] is concepto)
    en = b.get("en", {}).get(nombre, concepto.get("en"))
    ref = en[mes - 1] if isinstance(en, list) else en and b["meses"][mes - 1] and b["meses"][mes - 1].replace("{}", str(en))
    if not ref:
        return None
    m = re.fullmatch(r"(?:'((?:[^']|'')+)'|([^'!]+))!\$?([A-Z]{1,3})\$?([1-9]\d*)", ref)
    exigir(m, f"{anio}-{mes:02d}, {nombre}: «{ref}» no es una casilla")
    return (m.group(1) or m.group(2)).replace("''", "'"), m.group(3) + m.group(4)


def citar(hoja):
    return "'" + hoja.replace("'", "''") + "'"


def apuntado(ficha, categoria, anio, mes, persona):
    """Lo de esa categoría y ese mes en Movimientos que le toca a esa persona."""
    suma = lambda columna, quien="": f'SUMIFS(tblMov[{columna}],tblMov[Categoría],"{categoria}",tblMov[Mes],DATE({anio},{mes},1){quien})'
    if len(ficha["personas"]) == 1:
        return suma("Mi parte €")
    # Las filas sin «Quién» son de la primera persona.
    mias, suyas = ',tblMov[Quién],"<>"&Persona2', ",tblMov[Quién],Persona2"
    if persona == 2:
        mias, suyas = suyas, mias
    return f"{suma('Mi parte €', mias)}+{suma('Parte del otro €', suyas)}"


# ---------------------------------------------------------------------------------------------- hojas nuevas
def celda(ref, valor, estilo=0, calculado=None):
    s = f' s="{estilo}"' if estilo else ""
    if valor is None:
        return f'<c r="{ref}"{s}/>'
    if isinstance(valor, str) and valor.startswith("="):
        if calculado is None:
            return f'<c r="{ref}"{s}><f>{escape(valor[1:])}</f></c>'
        tipo = ' t="str"' if isinstance(calculado, str) else ""
        return f'<c r="{ref}"{s}{tipo}><f>{escape(valor[1:])}</f><v>{escape(str(calculado))}</v></c>'
    if isinstance(valor, str):
        return f'<c r="{ref}"{s} t="inlineStr"><is><t xml:space="preserve">{escape(valor)}</t></is></c>'
    return f'<c r="{ref}"{s}><v>{valor}</v></c>'


def hoja_xml(celdas, anchos=(), fijar="", cola="", calculados=None):
    """celdas: { ref: (valor, estilo) }."""
    filas = {}
    for ref, (v, s) in celdas.items():
        col, fila = re.match(r"([A-Z]+)(\d+)", ref).groups()
        filas.setdefault(int(fila), []).append((numero(col), ref, v, s))
    datos = "".join(f'<row r="{f}">' + "".join(celda(r, v, s, (calculados or {}).get(r)) for _, r, v, s in sorted(filas[f], key=lambda x: x[0]))
                    + "</row>" for f in sorted(filas))
    cols = "".join(f'<col min="{i}" max="{i}" width="{a}" customWidth="1"/>' for i, a in enumerate(anchos, 1))
    panel = '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' if fijar else ""
    return (f'{CAB}<worksheet xmlns="{NS}" xmlns:r="{REL}"><sheetViews><sheetView workbookViewId="0">{panel}</sheetView></sheetViews>'
            f'<sheetFormatPr defaultRowHeight="15"/>{f"<cols>{cols}</cols>" if cols else ""}<sheetData>{datos}</sheetData>{cola}</worksheet>')


def movimientos(ficha, estilos, pagos):
    """pagos: [{ fecha, categoria, importe, personas, otra, quien }], solo para las comprobaciones."""
    celdas = {f"{letra(i)}1": (c, estilos["negrita"]) for i, c in enumerate(COLUMNAS, 1)}
    formato = {"Fecha": "fecha", "Mes": "mes", **dict.fromkeys([c for c in COLUMNAS if "€" in c], "euro")}
    for f, p in enumerate(pagos or [None], 2):
        v = {} if p is None else {
            "ID": f"PRUEBA{f}", "Fecha": to_excel(p["fecha"]), "Comercio": "PRUEBA", "Categoría": p["categoria"], "Importe €": p["importe"],
            "Personas": p.get("personas", 1), "Otra persona incluida": "Sí" if p.get("otra") else "No", "Quién": p.get("quien", "")}
        for i, c in enumerate(COLUMNAS, 1):
            valor = f"={CALCULADAS[c]}" if c in CALCULADAS else v.get(c)
            celdas[f"{letra(i)}{f}"] = (valor, estilos.get(formato.get(c), 0))
    lista = desplegable(ficha)
    validar = "" if not lista else (
        '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="D2:D5000">'
        f'<formula1>{escape(lista)}</formula1></dataValidation></dataValidations>')
    return celdas, validar


def desplegable(ficha):
    """La lista que sale en Excel al escribir una categoría a mano, o None si no cabe."""
    lista = [c["nombre"] for c in ficha["categorias"]] + [INGRESO, "Sin categoría"]
    return None if any("," in n for n in lista) or len(",".join(lista)) > 250 else f'"{",".join(lista)}"'


def tabla(ident, filas):
    cols = "".join(f'<tableColumn id="{i}" name={quoteattr(c)}>' + (
        f"<calculatedColumnFormula>{escape(CALCULADAS[c])}</calculatedColumnFormula>" if c in CALCULADAS else "") + "</tableColumn>"
        for i, c in enumerate(COLUMNAS, 1))
    ref = f"A1:R{filas + 1}"
    return (f'{CAB}<table xmlns="{NS}" id="{ident}" name="tblMov" displayName="tblMov" ref="{ref}" totalsRowShown="0"><autoFilter ref="{ref}"/>'
            f'<tableColumns count="{len(COLUMNAS)}">{cols}</tableColumns><tableStyleInfo name="TableStyleLight9" showFirstColumn="0" '
            'showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>')


def ajustes(ficha, estilos, hoja, limites):
    """Hoja con los nombres y los límites (lo único que se toca a mano) y la ficha que lee el iPhone. Devuelve también los nombres definidos."""
    barras = [{"clave": b["clave"], "etiqueta": b["etiqueta"], "categorias": b["categorias"], "leidas": b["leidas"]} for b in ficha["barras"]]
    cats = [{k: c[k] for k in ("nombre", "tipo", "equivale", "pistas") if c.get(k)} for c in ficha["categorias"]]
    texto = json.dumps({"hoja": hoja, "categorias": cats, "barras": barras}, ensure_ascii=False, separators=(",", ":"))
    exigir(len(texto) < 32000, "La ficha no cabe en una celda: quita categorías o pistas")
    celdas = {"A1": ("Límites al mes", estilos["negrita"])}
    nombres = {}
    for i, p in enumerate(ficha["personas"]):
        c = letra(i + 2)
        celdas[f"{c}1"] = (p, estilos["negrita"])
        nombres[f"Persona{i + 1}"] = f"${c}$1"
        for f, b in enumerate(ficha["barras"], 2):
            nombre = "Limite" + ("Persona2" if i else "") + b["clave"][0].upper() + b["clave"][1:]
            celdas[f"A{f}"] = (b["etiqueta"], 0)
            celdas[f"{c}{f}"] = (limites.get(nombre, b["limite"][i]), estilos["euro"])
            nombres[nombre] = f"${c}${f}"
        objetivo = f"Objetivo{'Persona2' if i else ''}Ahorro"
        f = len(ficha["barras"]) + 2
        celdas[f"A{f}"], celdas[f"{c}{f}"] = ("Ahorro objetivo, % de lo que ingresas", 0), (limites.get(objetivo, ficha["ahorro"][i]), 0)
        nombres[objetivo] = f"${c}${f}"
    f = len(ficha["barras"]) + 4
    celdas[f"A{f}"] = ("Lo de abajo lo lee el iPhone: no lo cambies.", estilos["negrita"])
    for i, s in enumerate(SUFIJOS[:len(ficha["personas"])], 1):
        celdas[f"A{f + i}"], celdas[f"B{f + i}"] = (f"Hojas de {ficha['personas'][i - 1]}", 0), (s, 0)
        nombres[f"SufijoPersona{i}"] = f"$B${f + i}"
    celdas[f"A{f + 3}"], celdas[f"B{f + 3}"] = ("Ficha", 0), (texto, 0)
    nombres["FichaGastos"] = f"$B${f + 3}"
    return celdas, nombres


def fila_de_botes(ws):
    """Lo que suma de los botes la fila que añadió el iPhone, de enero a diciembre, o None. Puede haberla puesto encima de una leída: solo su parte."""
    f = next((f for f in range(2, ws.max_row + 1) if normalizar(ws.cell(f, 1).value or "") == BOTES), None)
    suma = lambda v: "=" + v[v.index("SUMIFS(tblBotes"):] if isinstance(v, str) and "SUMIFS(tblBotes" in v else 0
    return f and [suma(ws.cell(f, m + 1).value) for m in range(1, 13)]


def puente(ficha, anio, persona, anios, botes):
    """La hoja «2027 app»: meses en columnas y, por filas, ingresos, cada categoría, el total y el dinero. botes: { (año, persona): fila_de_botes }."""
    celdas = {"A1": (anio, 0)}
    normales = [c for c in ficha["categorias"] if c["tipo"] != "aparte"]
    aparte = [c for c in ficha["categorias"] if c["tipo"] == "aparte"]
    gastos = [(c, True) for c in normales] + [(c, False) for c in ficha["leidas"]]
    con_botes = any((anio, p) in botes for p in (1, 2))  # las dos hojas llevan las mismas filas: la de los dos las suma una a una
    f_total = len(gastos) + 3 + con_botes
    textos = {2: "INGRESOS", f_total: "TOTAL GASTO", f_total + 1: "TOTAL", **{i: c["nombre"] for i, (c, _) in enumerate(gastos, 3)},
              **{i: c["nombre"] for i, c in enumerate(aparte, f_total + 3)}, **({f_total - 1: BOTES} if con_botes else {})}
    for f, t in textos.items():
        celdas[f"A{f}"] = (t, 0)
    lee = lambda x: f"N({citar(x[0])}!{x[1]})" if x else None

    def suyo(concepto, categoria, m):
        """Lo de su casilla y, si no se rellena sola, más lo apuntado. Devuelve también eso apuntado que falta en su hoja."""
        x = casilla(ficha, anio, persona, m, concepto)
        falta = None if categoria is None or escribe(ficha, concepto, anio, m) and x else apuntado(ficha, categoria, anio, m, persona)
        return "+".join(p for p in (lee(x), falta) if p) or "0", falta

    for m in range(1, 13):
        c = letra(m + 1)
        celdas[f"{c}1"] = (MESES[m - 1], 0)
        celdas[f"{c}2"] = ("=" + suyo(ficha["ingresos"], INGRESO, m)[0], 0)
        faltan = []
        for f, (concepto, es_categoria) in enumerate(gastos, 3):
            formula, falta = suyo(concepto, concepto["nombre"] if es_categoria else None, m)
            celdas[f"{c}{f}"] = (f"={formula}", 0)
            faltan += [falta] if falta else []
        for f, concepto in enumerate(aparte, f_total + 3):
            celdas[f"{c}{f}"] = ("=" + suyo(concepto, concepto["nombre"], m)[0], 0)
        if con_botes:
            celdas[f"{c}{f_total - 1}"] = ((botes.get((anio, persona)) or [0] * 12)[m - 1], 0)
            faltan.append(f"{c}{f_total - 1}")
        total = lee(casilla(ficha, anio, persona, m, ficha["gastos"]))
        celdas[f"{c}{f_total}"] = ("=" + "+".join([total, *faltan]) if total else f"=SUM({c}3:{c}{f_total - 1})", 0)
        dinero = casilla(ficha, anio, persona, m, ficha["total"])
        if dinero:
            r = f"{citar(dinero[0])}!{dinero[1]}"
            celdas[f"{c}{f_total + 1}"] = (f'=IF(ISNUMBER({r}),{r},"")', 0)
    if casilla(ficha, anio + 1, persona, 1, ficha["total"]) and anio + 1 in anios:  # el dinero al acabar el año
        celdas["N1"], celdas[f"N{f_total + 1}"] = ("ENERO", 0), (f"='{anio + 1} {SUFIJOS[persona - 1]}'!B{f_total + 1}", 0)
    return celdas


def juntos(celdas1, anio):
    a, b = (f"'{anio} {s}'" for s in SUFIJOS)
    dinero = next(r[1:] for r, (v, _) in celdas1.items() if v == "TOTAL")
    return {r: (v if r[0] == "A" or r.endswith("1") and r[1:] == "1" else
                f'=IF(AND(ISNUMBER({a}!{r}),ISNUMBER({b}!{r})),{a}!{r}+{b}!{r},"")' if r[1:] == dinero else f"={a}!{r}+{b}!{r}", s)
            for r, (v, s) in celdas1.items()}


def escribe(ficha, concepto, anio, mes):
    return concepto.get("modo", "leer") != "leer" and f"{anio}-{mes:02d}" >= ficha["desde"]


# ---------------------------------------------------------------------------------------------- el libro
class Libro:
    def __init__(self, ruta):
        exigir(zipfile.is_zipfile(ruta), "No es un .xlsx (o tiene contraseña). Guárdalo en Excel como «Libro de Excel (.xlsx)», sin contraseña")
        with zipfile.ZipFile(ruta) as z:
            self.partes = {n: z.read(n) for n in z.namelist()}
        rels = self.arbol("_rels/.rels")
        self.ruta = next(r.get("Target").lstrip("/") for r in rels if r.get("Type").endswith("/officeDocument"))
        self.libro = self.arbol(self.ruta)
        exigir(self.libro.tag == f"{{{NS}}}workbook", "Es un .xlsx «estricto»: guárdalo en Excel como «Libro de Excel (.xlsx)»")
        self.tipos = self.arbol("[Content_Types].xml")
        exigir(not any("macroEnabled" in (t.get("ContentType") or "") for t in self.tipos), "Tiene macros: el iPhone solo puede usar .xlsx")
        pr = self.libro.find(f"{{{NS}}}workbookPr")
        exigir(pr is None or pr.get("date1904") not in ("1", "true"), "Cuenta las fechas desde 1904: quítalo en Excel (Opciones, Avanzadas) y revisa sus fechas")
        self.carpeta = posixpath.dirname(self.ruta)
        self.ruta_rels = posixpath.join(self.carpeta, "_rels", posixpath.basename(self.ruta) + ".rels")
        self.rels = self.arbol(self.ruta_rels)
        self.arboles = {}

    def arbol(self, parte):
        return etree.fromstring(self.partes[parte], etree.XMLParser(resolve_entities=False, huge_tree=True))

    def destino(self, objetivo):
        return objetivo.lstrip("/") if objetivo.startswith("/") else posixpath.normpath(posixpath.join(self.carpeta, objetivo))

    def hojas(self):
        ids = {r.get("Id"): self.destino(r.get("Target")) for r in self.rels}
        return {h.get("name"): ids[h.get(f"{{{REL}}}id")] for h in self.libro.find(f"{{{NS}}}sheets")}

    def hoja(self, nombre):
        parte = self.hojas()[nombre]
        if parte not in self.arboles:
            self.arboles[parte] = self.arbol(parte)
        return self.arboles[parte]

    def nombres(self):
        n = self.libro.find(f"{{{NS}}}definedNames")
        return {} if n is None else {x.get("name"): x.text for x in n if x.get("localSheetId") is None}

    def poner_nombre(self, nombre, valor):
        n = self.libro.find(f"{{{NS}}}definedNames")
        if n is None:
            n = etree.Element(f"{{{NS}}}definedNames")
            previo = [x for x in self.libro if etree.QName(x).localname in ("sheets", "functionGroups", "externalReferences")][-1]
            previo.addnext(n)
        x = next((x for x in n if x.get("name") == nombre and x.get("localSheetId") is None), None)
        if x is None:
            x = etree.SubElement(n, f"{{{NS}}}definedName", name=nombre)
        x.text = valor

    def quitar_nombre(self, nombre):
        for x in list(self.libro.find(f"{{{NS}}}definedNames")):
            if x.get("name") == nombre:
                x.getparent().remove(x)

    def nueva_parte(self, molde, xml, tipo):
        i = 1
        while molde.format(i) in self.partes:
            i += 1
        self.partes[molde.format(i)] = xml.encode("utf-8")
        etree.SubElement(self.tipos, f"{{{TIPOS_XML}}}Override", PartName="/" + molde.format(i), ContentType=tipo)
        return molde.format(i)

    def poner_hoja(self, nombre, xml, oculta=False):
        """Crea la hoja al final o, si ya está, cambia su contenido. Devuelve su parte."""
        if nombre in self.hojas():
            parte = self.hojas()[nombre]
            self.partes[parte] = xml.encode("utf-8")
            return parte
        parte = self.nueva_parte("xl/worksheets/sheet{}.xml", xml, TIPO + "worksheet+xml")
        usados = {r.get("Id") for r in self.rels}
        rid = next(f"rId{i}" for i in range(1, 100000) if f"rId{i}" not in usados)
        etree.SubElement(self.rels, f"{{{PKG}}}Relationship", Id=rid, Type=f"{REL}/worksheet", Target="/" + parte)
        hojas = self.libro.find(f"{{{NS}}}sheets")
        h = etree.SubElement(hojas, f"{{{NS}}}sheet", name=nombre, sheetId=str(max(int(x.get("sheetId")) for x in hojas) + 1))
        if oculta:
            h.set("state", "hidden")
        h.set(f"{{{REL}}}id", rid)
        return parte

    def estilos(self):
        """Añade los cuatro formatos que usan las hojas nuevas y devuelve sus números."""
        parte = next(self.destino(r.get("Target")) for r in self.rels if r.get("Type").endswith("/styles"))
        raiz = self.arbol(parte)
        q = lambda t: raiz.find(f"{{{NS}}}{t}")
        formatos = q("numFmts")
        if formatos is None:
            formatos = etree.Element(f"{{{NS}}}numFmts")
            raiz.insert(0, formatos)
        libre = max([163, *(int(x.get("numFmtId")) for x in formatos)]) + 1
        codigos = {"fecha": "dd/mm/yyyy\\ hh:mm", "mes": "mmm\\ yyyy", "euro": "#,##0.00"}
        ids = {}
        for k, codigo in codigos.items():
            hay = next((x for x in formatos if x.get("formatCode") == codigo), None)
            if hay is None:
                hay = etree.SubElement(formatos, f"{{{NS}}}numFmt", numFmtId=str(libre), formatCode=codigo)
                libre += 1
            ids[k] = hay.get("numFmtId")
        formatos.set("count", str(len(formatos)))
        fuentes = q("fonts")
        negrita = etree.fromstring(etree.tostring(fuentes[0]))
        if negrita.find(f"{{{NS}}}b") is None:
            negrita.insert(0, etree.Element(f"{{{NS}}}b"))
        fuentes.append(negrita)
        fuentes.set("count", str(len(fuentes)))
        xfs, r = q("cellXfs"), {}
        for k in ("fecha", "mes", "euro", "negrita"):
            xf = etree.SubElement(xfs, f"{{{NS}}}xf", numFmtId=ids.get(k, "0"), fontId=str(len(fuentes) - 1) if k == "negrita" else "0",
                                  fillId="0", borderId="0", xfId="0")
            xf.set("applyFont" if k == "negrita" else "applyNumberFormat", "1")
            r[k] = len(xfs) - 1
        xfs.set("count", str(len(xfs)))
        self.partes[parte] = self.xml(raiz)
        return r

    @staticmethod
    def xml(arbol):
        return etree.tostring(arbol, xml_declaration=True, encoding="UTF-8", standalone=True)

    def casilla(self, hoja, ref):
        """El elemento <c>, creándolo si no está."""
        datos = self.hoja(hoja).find(f"{{{NS}}}sheetData")
        col, n = re.match(r"([A-Z]+)(\d+)", ref).groups()
        fila = next((f for f in datos if int(f.get("r", 0)) >= int(n)), None)
        exigir(all(f.get("r") for f in datos), f"{hoja}: sus filas no llevan número; ábrelo y guárdalo en Excel")
        if fila is None or fila.get("r") != n:
            nueva = etree.Element(f"{{{NS}}}row", r=n)
            datos.append(nueva) if fila is None else fila.addprevious(nueva)
            fila = nueva
        c = next((c for c in fila if numero(re.match("[A-Z]+", c.get("r")).group()) >= numero(col)), None)
        if c is None or c.get("r") != ref:
            nueva = etree.Element(f"{{{NS}}}c", r=ref)
            fila.append(nueva) if c is None else c.addprevious(nueva)
            c = nueva
            fila.attrib.pop("spans", None)
        return c

    def separar_compartida(self, hoja, si):
        """Una fórmula compartida entre varias celdas pasa a estar escrita en cada una: así se puede cambiar una sola."""
        celdas = [(c, c.find(f"{{{NS}}}f")) for c in self.hoja(hoja).iter(f"{{{NS}}}c")]
        celdas = [(c, f) for c, f in celdas if f is not None and f.get("t") == "shared" and f.get("si") == si]
        madre = next((c, f.text) for c, f in celdas if f.text)
        for c, f in celdas:
            f.text = f.text or Translator("=" + madre[1], origin=madre[0].get("r")).translate_formula(c.get("r"))[1:]
            for a in ("t", "si", "ref"):
                f.attrib.pop(a, None)

    def rellenar(self, hoja, ref, hacer, calculado=None):
        """hacer(lo que había como fórmula, o None) → fórmula nueva. No toca una casilla que ya sume lo apuntado."""
        for u in self.hoja(hoja).iter(f"{{{NS}}}mergeCell"):
            a, b = (re.match(r"([A-Z]+)(\d+)", x).groups() for x in u.get("ref").split(":"))
            col, n = re.match(r"([A-Z]+)(\d+)", ref).groups()
            dentro = numero(a[0]) <= numero(col) <= numero(b[0]) and int(a[1]) <= int(n) <= int(b[1])
            exigir(not dentro or ref == a[0] + a[1], f"{hoja}!{ref} está dentro de una celda combinada: usa {a[0]}{a[1]}")
        c = self.casilla(hoja, ref)
        f = c.find(f"{{{NS}}}f")
        if f is not None and f.get("t") == "shared":
            self.separar_compartida(hoja, f.get("si"))
        if f is not None and f.get("t") in ("array", "dataTable"):
            exigir(f.get("t") == "array" and f.get("ref") == ref, f"{hoja}!{ref} es parte de una fórmula de varias celdas: no la puedo cambiar")
        if f is not None:
            antes = f.text
        else:
            v = c.find(f"{{{NS}}}v")
            exigir(c.get("t") not in ("s", "str", "inlineStr", "b", "e") or v is None and c.get("t") != "inlineStr", f"{hoja}!{ref} tiene un texto, no una cifra")
            antes = v.text if v is not None else None
        if antes and "tblMov[" in antes:
            nueva = antes
        else:
            nueva = hacer(antes)
        if f is None:
            f = etree.Element(f"{{{NS}}}f")
            c.insert(0, f)
        f.text = nueva
        for v in c.findall(f"{{{NS}}}v"):
            c.remove(v)
        c.attrib.pop("t", None)
        if calculado is not None:
            etree.SubElement(c, f"{{{NS}}}v").text = str(calculado)
            if isinstance(calculado, str):
                c.set("t", "str")
        return antes, nueva

    def guardar(self, ruta):
        for parte, arbol in self.arboles.items():
            self.partes[parte] = self.xml(arbol)
        for r in [r for r in self.rels if r.get("Type").endswith("/calcChain")]:  # Excel la rehace
            parte = self.destino(r.get("Target"))
            self.partes.pop(parte, None)
            self.rels.remove(r)
            for t in [t for t in self.tipos if t.get("PartName") == "/" + parte]:
                self.tipos.remove(t)
        calc = self.libro.find(f"{{{NS}}}calcPr")
        if calc is None:
            calc = etree.Element(f"{{{NS}}}calcPr", calcId="191029")
            self.libro.find(f"{{{NS}}}definedNames").addnext(calc)
        calc.attrib.pop("calcMode", None)  # en manual, lo apuntado no se sumaría
        calc.set("fullCalcOnLoad", "1")
        self.partes.update({self.ruta: self.xml(self.libro), self.ruta_rels: self.xml(self.rels), "[Content_Types].xml": self.xml(self.tipos)})
        with zipfile.ZipFile(ruta, "w", zipfile.ZIP_DEFLATED) as z:
            for n in ["[Content_Types].xml", *(n for n in self.partes if n != "[Content_Types].xml")]:
                z.writestr(n, self.partes[n])


def hoja_de(nombre_definido):
    return nombre_definido.rsplit("!", 1)[0].strip("'").replace("''", "'")


def construir(origen, ficha, destino, pagos=None, hoy=None, calculados=None):
    """pagos (lista) y hoy (fecha): solo para las comprobaciones; ponen unos pagos inventados y paran el reloj ese día."""
    calculados = calculados or {}
    libro = Libro(origen)
    hojas, nombres = libro.hojas(), libro.nombres()
    ya, botes = "FichaGastos" in nombres, {}
    mayus = {h.upper() for h in hojas}
    libre = lambda base: next(n for n in (base, f"{base} iPhone", *(f"{base} iPhone {i}" for i in range(2, 99))) if n.upper() not in mayus)
    tablas = {p: libro.arbol(p) for p in libro.partes if re.match(r"xl/tables/[^/]+\.xml$", p)}
    suya = next((p for p, t in tablas.items() if t.get("name") == "tblMov"), None)
    if ya:
        h_ajustes = hoja_de(nombres["FichaGastos"])
        wb = openpyxl.load_workbook(origen, read_only=False)
        limites = {n: wb[hoja_de(v)][v.rsplit("!", 1)[1].replace("$", "")].value for n, v in nombres.items() if re.match(r"Limite(Persona2)?B|Objetivo(Persona2)?Ahorro$", n)}
        viejos = [n for n in nombres if re.match(r"Limite(Persona2)?B|Objetivo(Persona2)?Ahorro$|Persona[12]$|SufijoPersona[12]$|FichaGastos$", n)]
        h_mov = json.loads(wb[h_ajustes][nombres["FichaGastos"].rsplit("!", 1)[1].replace("$", "")].value)["hoja"]
        botes = {(int(n[:4]), p): x for n in wb.sheetnames for p, s in enumerate(SUFIJOS, 1) if re.fullmatch(rf"\d{{4}} {s}", n) for x in [fila_de_botes(wb[n])] if x}
        for n in viejos:
            libro.quitar_nombre(n)
    else:
        exigir(suya is None, "Ya tiene una tabla «tblMov» de estos scripts: no hace falta adaptarlo")
        choque = [n for n in nombres if re.match(r"(?i)(Limite(Persona2)?B\w|Objetivo(Persona2)?Ahorro$|Persona[12]$|SufijoPersona[12]$|FichaGastos$|FechaHoy$)", n)]
        exigir(not choque, f"Ya usa estos nombres definidos, que hacen falta: {choque}")
        h_ajustes, h_mov, limites = libre("Ajustes"), libre("Movimientos"), {}
    estilos = libro.estilos()

    anios = sorted({a for a, _ in ficha["bloques"]})
    anios += [anios[-1] + i for i in range(1, ANIOS_DE_MAS + 1)]
    informe, vistas = [], {}
    for (anio, persona), _ in sorted(ficha["bloques"].items()):
        for concepto in [*ficha["categorias"], ficha["ingresos"]]:
            for m in range(1, 13):
                x = casilla(ficha, anio, persona, m, concepto)
                if x:
                    exigir(x[0] in hojas, f"No hay ninguna hoja «{x[0]}»")
                if not x or not escribe(ficha, concepto, anio, m):
                    continue
                otra = vistas.setdefault(x, (concepto.get("nombre", "ingresos"), f"{anio}-{m:02d}", persona))
                exigir(otra == (concepto.get("nombre", "ingresos"), f"{anio}-{m:02d}", persona), f"{x[0]}!{x[1]} está en la ficha para dos cosas: {otra} y {concepto.get('nombre', 'ingresos')} {anio}-{m:02d}")
                suma = apuntado(ficha, concepto.get("nombre", INGRESO), anio, m, persona)
                primero = f"{anio}-{m:02d}" == ficha["desde"] and concepto["modo"] == "prever" and concepto.get("primer_mes") == "sumar"
                modo = "sumar" if primero else concepto["modo"]

                def nueva(antes, modo=modo, suma=suma, anio=anio, m=m):
                    if modo == "prever":
                        return f"IF(FechaHoy<DATE({anio},{m},1),{antes or 0},{suma})"
                    suyo = f"N({antes})" if '""' in (antes or "") else f"({antes})"  # la que se queda en blanco con «""» no se puede sumar
                    return f"{suyo}+{suma}" if modo == "sumar" and antes else suma
                antes, ahora = libro.rellenar(x[0], x[1], nueva, calculados.get(x[0], {}).get(x[1]))
                informe.append({"hoja": x[0], "ref": x[1], "concepto": concepto.get("nombre", "ingresos"), "mes": f"{anio}-{m:02d}", "modo": modo,
                                "antes": antes, "ahora": ahora})
        for concepto in (*ficha["leidas"], ficha["gastos"], ficha["total"]):
            for m in range(1, 13):
                x = casilla(ficha, anio, persona, m, concepto)
                exigir(not x or x[0] in hojas, f"No hay ninguna hoja «{x and x[0]}»")

    if not ya or pagos is not None:
        celdas, validar = movimientos(ficha, estilos, pagos)
        n = max(1, len(pagos or []))
        xml = lambda rid: hoja_xml(celdas, ANCHOS, "A2", f'{validar}<tableParts count="1"><tablePart r:id="{rid}"/></tableParts>', calculados.get(h_mov))
        if ya:
            parte = hojas[h_mov]
            rid = re.search(rb'<tablePart [^>]*?r:id="([^"]+)"', libro.partes[parte]).group(1).decode()
            libro.poner_hoja(h_mov, xml(rid))
            libro.partes[suya] = tabla(tablas[suya].get("id"), n).encode("utf-8")
        else:
            parte = libro.poner_hoja(h_mov, xml("rId1"))
            t = libro.nueva_parte("xl/tables/table{}.xml", tabla(max([0, *(int(x.get("id")) for x in tablas.values())]) + 1, n), TIPO + "table+xml")
            libro.partes[f"{posixpath.dirname(parte)}/_rels/{posixpath.basename(parte)}.rels"] = (
                f'{CAB}<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/table" Target="/{t}"/></Relationships>').encode("utf-8")
    else:  # las categorías nuevas, también en la lista que sale al escribir a mano
        for v in libro.hoja(h_mov).iter(f"{{{NS}}}dataValidation"):
            if (v.get("sqref") or "").startswith("D2") and desplegable(ficha):
                v.find(f"{{{NS}}}formula1").text = desplegable(ficha)
    celdas, definidos = ajustes(ficha, estilos, h_mov, limites)
    libro.poner_hoja(h_ajustes, hoja_xml(celdas, [44, 16, 16], calculados=calculados.get(h_ajustes)))
    for n, ref in definidos.items():
        libro.poner_nombre(n, f"{citar(h_ajustes)}!{ref}")
    libro.poner_nombre("FechaHoy", f"DATE({hoy.year},{hoy.month},{hoy.day})" if hoy else "TODAY()")

    puentes = []
    for anio in anios:
        suyos = [puente(ficha, anio, p, anios, botes) for p in range(1, len(ficha["personas"]) + 1)]
        nuevas = {f"{anio} {SUFIJOS[i]}": c for i, c in enumerate(suyos)}
        if len(suyos) == 2:
            nuevas[f"{anio} {SUFIJOS[0]} + {anio} {SUFIJOS[1]}"] = juntos({**suyos[1], **suyos[0]}, anio)
        for n, c in nuevas.items():
            exigir(ya or n.upper() not in mayus, f"Ya tiene una hoja «{n}»")
            libro.poner_hoja(n, hoja_xml(c, [30], calculados=calculados.get(n)), oculta=True)
            puentes.append(n)
    libro.guardar(destino)
    return {"casillas": informe, "movimientos": h_mov, "ajustes": h_ajustes, "puentes": puentes, "originales": [h for h in hojas if not ya or h not in (h_mov, h_ajustes, *puentes)],
            "anios": anios}


def calcular(ruta):
    """{ hoja: { ref: valor } } según LibreOffice. Las fechas, como número."""
    programa = shutil.which("soffice") or shutil.which("libreoffice")
    exigir(programa, "Falta LibreOffice (en Linux: apt-get install -y libreoffice-calc)")
    with tempfile.TemporaryDirectory() as tmp:
        copia = Path(tmp) / "libro.xlsx"
        # Sin los valores guardados: LibreOffice se fiaría de ellos en vez de volver a calcular.
        with zipfile.ZipFile(ruta) as z, zipfile.ZipFile(copia, "w", zipfile.ZIP_DEFLATED) as w:
            for n in z.namelist():
                b = z.read(n)
                w.writestr(n, re.sub(rb"(</f>|<f\b[^>]*/>)\s*<v>[^<]*</v>", rb"\1", b) if n.startswith("xl/worksheets/") else b)
        subprocess.run([programa, f"-env:UserInstallation=file://{tmp}/perfil", "--headless", "--convert-to", "xlsx", "--outdir", f"{tmp}/sale", str(copia)],
                       check=True, capture_output=True, timeout=300)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            wb = openpyxl.load_workbook(Path(tmp) / "sale" / "libro.xlsx", data_only=True)
        valores = {}
        for ws in wb.worksheets:
            hoja = valores.setdefault(ws.title, {})
            for fila in ws.iter_rows():
                for c in fila:
                    v = c.value
                    if isinstance(v, (datetime, date)):
                        v = to_excel(v)
                    if v is not None and not isinstance(v, bool) and isinstance(v, (int, float, str)):
                        hoja[c.coordinate] = v
        return valores


def adaptar(origen, ficha, destino):
    warnings.filterwarnings("ignore")
    construir(origen, ficha, destino)
    return construir(origen, ficha, destino, calculados=calcular(destino))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    try:
        exigir(Path(sys.argv[1]).resolve() != Path(sys.argv[3]).resolve(), "Guárdalo con otro nombre: el original no se toca")
        r = adaptar(sys.argv[1], leer_ficha(sys.argv[2]), sys.argv[3])
    except Error as e:
        sys.exit(f"No se puede: {e}")
    print(f"Creado: {sys.argv[3]}\nHojas nuevas: {r['movimientos']}, {r['ajustes']} y, ocultas, {', '.join(r['puentes'])}")
    print(f"Casillas suyas que ahora suman solas: {len(r['casillas'])}")
    for x in r["casillas"][:4]:
        print(f"  {x['hoja']}!{x['ref']} ({x['concepto']}, {x['mes']}): {x['antes'] or 'vacía'} → ={x['ahora'][:150]}")
    print("Ahora pasa comprobar.py: no se lo des sin que diga OK.")

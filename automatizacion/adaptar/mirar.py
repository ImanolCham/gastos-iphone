"""Enseña cómo está montado un Excel, para saber qué preguntar y rellenar la ficha. No cambia nada.

    python3 mirar.py <Excel.xlsx>                      todas las hojas, por encima
    python3 mirar.py <Excel.xlsx> "Hoja" [A1:P80]      una hoja, casilla a casilla: valor y, si la hay, fórmula
"""
import re
import sys
import warnings
import zipfile
from datetime import datetime
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).parent))
from adaptar import MESES, normalizar  # noqa: E402

CORTOS = [m[:3] for m in MESES]


def es_mes(v):
    if isinstance(v, datetime):
        return v.day == 1
    t = normalizar(v).rstrip(".") if isinstance(v, str) else ""
    return bool(t) and any(re.fullmatch(rf"{m}|{m[:3]}|{m[:4]}|{m}[ /-]*(DE )?\d{{2,4}}", t) for m in MESES)


def corto(v, n=26):
    t = v.strftime("%d/%m/%Y") if isinstance(v, datetime) else f"{v:g}" if isinstance(v, float) else str(getattr(v, "text", v)).replace("\n", " ")
    return t if len(t) <= n else t[:n - 1] + "…"


def todas(ruta, wb):
    with zipfile.ZipFile(ruta) as z:
        partes = z.namelist()
    cuenta = {t: sum(bool(re.search(p, n)) for n in partes) for t, p in (("gráficos", r"charts/chart\d"), ("tablas dinámicas", r"pivotTables/pivotTable\d"),
              ("enlaces a otros libros", r"externalLinks/externalLink\d"))}
    print("Lleva:", ", ".join(f"{n} {t}" for t, n in cuenta.items() if n) or "solo hojas")
    print("Nombres definidos:", ", ".join(wb.defined_names) or "ninguno")
    for ws in wb.worksheets:
        celdas = [c for f in ws.iter_rows() for c in f if c.value is not None]
        formulas = sum(isinstance(c.value, str) and c.value.startswith("=") for c in celdas)
        meses = [c for c in celdas if es_mes(c.value)]
        oculta = "" if ws.sheet_state == "visible" else ", oculta"
        print(f"\n== {ws.title} ({ws.dimensions}{oculta}): {len(celdas)} casillas, {formulas} con fórmula")
        if ws.tables:
            print("   Tablas:", ", ".join(f"{t.name} {t.ref}" for t in ws.tables.values()))
        if meses:
            print("   Meses en:", ", ".join(c.coordinate for c in meses[:26]) + (" …" if len(meses) > 26 else ""))
        for f in list(ws.iter_rows(max_row=min(ws.max_row, 45), max_col=min(ws.max_column, 5))):
            if any(c.value is not None for c in f):
                print(f"   {f[0].row:>3} | " + " | ".join("" if c.value is None else corto(c.value) for c in f))


def una(wb, valores, hoja, rango):
    for f in wb[hoja][rango or wb[hoja].dimensions]:
        for c in f:
            if c.value is not None:
                v = valores[hoja][c.coordinate].value
                formula = str(getattr(c.value, "text", c.value))
                print(f"{c.coordinate}: " + (f"{corto(v, 60)}   {formula[:200]}" if formula.startswith("=") else corto(c.value, 60)))


if __name__ == "__main__":
    if not 2 <= len(sys.argv) <= 4:
        sys.exit(__doc__)
    warnings.filterwarnings("ignore")
    libro = openpyxl.load_workbook(sys.argv[1])
    if len(sys.argv) == 2:
        todas(sys.argv[1], libro)
    else:
        una(libro, openpyxl.load_workbook(sys.argv[1], data_only=True), sys.argv[2], sys.argv[3] if len(sys.argv) == 4 else None)

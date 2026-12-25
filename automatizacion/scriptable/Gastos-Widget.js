// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: chart-pie;
// Widget del mes, mediano o grande: ingresos, gastos, % de ahorro y barras de cada categoría.
const d = importModule("gastos-dibujo");

if (d.soloToque()) await importModule("gastos-clasificar").tocado(args.widgetAction);
else await d.mostrar(await importModule("vista-mes").construir());
Script.complete();

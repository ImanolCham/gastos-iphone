// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: chart-bar;
// Widget mediano o grande: ingresos y gastos de los últimos 12 meses, lo ahorrado encima (en miles) y los totales a la derecha.
// Parameter: un año entero (los meses que aún no han llegado salen más claros, con lo que prevé el Excel), «juntos» o un nombre.
const d = importModule("gastos-dibujo");

if (!d.soloToque()) await d.mostrar(await importModule("vista-anual").construir());
Script.complete();

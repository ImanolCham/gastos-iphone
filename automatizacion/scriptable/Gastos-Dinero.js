// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: chart-line;
// Widget mediano o grande: dinero total al empezar cada mes, desde el primer año del Excel. La línea continua es lo que
// ha pasado y la discontinua, lo que prevé el Excel. Parameter: desde cuándo («2025» o «5/2026»), «juntos» o un nombre.
const d = importModule("gastos-dibujo");

if (!d.soloToque()) await d.mostrar(await importModule("vista-dinero").construir());
Script.complete();

// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: chart-pie;
// Widget mediano o grande: lo que valen tus inversiones, lo ganado desde el principio y en el último mes. Al dibujarse pone los precios en el Excel.
const d = importModule("gastos-dibujo");

if (!d.soloToque()) await d.mostrar(await importModule("vista-inversiones").construir());
Script.complete();

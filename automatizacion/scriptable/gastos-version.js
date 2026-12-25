// gastos-version.js — versión instalada y de dónde salen las nuevas. Al publicar cambios: sube «numero» y añade la novedad
// en instalador/novedades.json.
module.exports = {
  numero: 14,
  junto: true, // el código interno va en gastos-todo: los sueltos de antes ya se pueden quitar (gastos-limpieza)
  origen: "https://raw.githubusercontent.com/ImanolCham/gastos-iphone/main",
  // Enlace de iCloud del atajo «Gastos Apple Pay»: trae la automatización, apagada y sin tarjetas. También está en GUIA.md.
  atajo: "https://www.icloud.com/shortcuts/c26d90b958624c92bded4ea32b056f9f",
};

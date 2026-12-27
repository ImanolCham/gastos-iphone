// gastos-perfil.js — quién usa este iPhone y con qué libro. Lo guarda el alta (Gastos-Alta) en el Keychain.
const lib = importModule("gastos-lib");
const K_CONFIG = "gastos_config";
const K_ORIGINAL = "gastos_original"; // configuración del primer libro, que no lleva dentro los nombres; la pone su instalador

function original() {
  return Keychain.contains(K_ORIGINAL) ? JSON.parse(Keychain.get(K_ORIGINAL)) : null;
}

// Móviles dados de alta antes de que existiera la configuración: tienen sesión o perfil, pero no configuración.
function esAntiguo() {
  return !Keychain.contains(K_CONFIG) &&
    ["gastos_perfil", "gastos_refresh", "gastos_acceso"].some((k) => Keychain.contains(k));
}

function config() {
  if (Keychain.contains(K_CONFIG)) return Object.assign({}, lib.CONFIG_NUEVA, JSON.parse(Keychain.get(K_CONFIG)));
  const primero = original();
  if (!esAntiguo() || !primero) return Object.assign({}, lib.CONFIG_NUEVA);
  const esLaSegunda = Keychain.contains("gastos_perfil") && Keychain.get("gastos_perfil") === primero.persona2;
  return Object.assign({}, primero, { soy: esLaSegunda ? 2 : 1 });
}

function guardarConfig(c) {
  Keychain.set(K_CONFIG, JSON.stringify(c));
  if (!c.ficha) lib.usarNombres(c.nombres); // desde ya, sin volver a abrir el script
}

function configurado() {
  return config().completa === true;
}

function perfil() {
  return lib.perfilDesde(config());
}

module.exports = { config, guardarConfig, configurado, esAntiguo, original, perfil };

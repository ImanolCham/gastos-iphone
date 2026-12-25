# Gastos: guía de instalación

Con esto, cada vez que pagas con Apple Pay el iPhone te pregunta qué era y lo apunta en tu Excel. Un widget te enseña cómo va el mes.

Calcula una media hora. Hazlo en orden: cada paso necesita el anterior.

| Paso | Qué haces | |
|---|---|---|
| 1 | Rellenas tu Excel | imprescindible |
| 2 | Instalas los scripts | imprescindible |
| 3 | Conectas el iPhone con el Excel | imprescindible |
| 4 | Haces que salte al pagar | imprescindible |
| 5 | Pones los widgets | el del mes, al menos |
| 6 | Lo pruebas | imprescindible |
| 7 | Apuntas tus inversiones | si inviertes, y cuando quieras |

## Qué hay en la carpeta

- **Gastos.xlsx**: tu Excel, vacío.
- **Instalar-Gastos.scriptable**: el instalador. Lleva dentro todos los scripts.
- **Instalar-Gastos.txt**: el mismo instalador en texto, por si el otro no se abre.
- **Scripts/**: los 22 scripts sueltos. No los necesitas si el instalador funciona.

## Qué necesitas

- Un iPhone con Apple Pay y iCloud Drive activado.
- Una cuenta personal de Microsoft (Outlook, Hotmail o similar). Las de trabajo o estudios no sirven.
- Las apps **Scriptable**, **Atajos**, **OneDrive** y **Excel**. Son gratis. Abre Scriptable una vez después de instalarla.

Si has recibido un ZIP, guárdalo en la app **Archivos** y tócalo: se crea la carpeta con todo.

## 1. Prepara el Excel

1. Sube **Gastos.xlsx** a tu OneDrive y ábrelo desde ahí. Es más cómodo hacerlo en un ordenador.
2. En la hoja **Empezar**, escribe tu nombre y tus saldos. Rellena solo las casillas amarillas. Si vas a hacer el paso 7, deja a 0 las cuatro de inversión.
3. En la hoja **Presupuesto**, pon lo que ingresas y lo que esperas gastar al mes. Escribe en la columna 2027: los otros años la copian. Más abajo puedes cambiar tu **objetivo de ahorro**, que viene en 40 %.
4. Espera a que se guarde y ciérralo.

## 2. Instala los scripts

1. En **Archivos**, toca **Instalar-Gastos.scriptable**. Si no se abre en Scriptable, usa el botón de compartir y elige Scriptable.
2. Añádelo a tus scripts.
3. En Scriptable, toca **Instalar-Gastos** para ejecutarlo. Debe salir **«Listo»**.
4. Ya puedes borrar Instalar-Gastos.

**Si no se abre:** abre **Instalar-Gastos.txt**, selecciona todo y cópialo. En Scriptable toca **+**, pégalo en el editor vacío y toca **▶**.

## 3. Conecta tu Excel

1. En Scriptable, toca **Gastos-Alta**.
2. Elige **En mi OneDrive**.
3. Toca **Abrir**, pega el código (ya está copiado) y entra con tu cuenta de Microsoft. Te pedirá permiso para leer y cambiar tus archivos: lo necesita para escribir en el Excel.
4. Vuelve a Scriptable y toca **Sí, ya está**.
5. Deja el nombre **Gastos**, acepta y elige tu archivo.

Debe salir **«Listo»** con tu nombre. La conexión se guarda solo en tu iPhone.

## 4. Haz que salte al pagar

1. Al terminar **Gastos-Alta**, toca **Añadir el atajo de los pagos** y luego **Añadir atajo**. Si ya habías cerrado esa ventana, está aquí: [Gastos Apple Pay](https://www.icloud.com/shortcuts/c26d90b958624c92bded4ea32b056f9f).
2. En **Atajos**, abre **Gastos Apple Pay**. Llega apagado: en el bloque con el icono de Wallet, toca la flecha y enciende **Automatización** (*Automation*).
3. Toca **▶** para probarlo y acepta los permisos que pida. Debe salir el aviso **«No ha llegado ningún pago»**: como no has pagado, es lo correcto.

Salta con todas tus tarjetas. Si solo quieres algunas, toca **Cualquier tarjeta** (*Any Card*) en ese mismo bloque y márcalas.

**Con iOS 26 o anterior** ese bloque no sale. Haz los puntos 1 y 3 de arriba y crea tú la automatización:

1. En la pestaña **Automatización**, crea una nueva de tipo **Transacción**.
2. Marca tus tarjetas y elige **Ejecutar inmediatamente**.
3. Ponle el atajo **Gastos Apple Pay**.

Ten encendida solo una automatización: con dos, cada pago se apunta dos veces.

**Si el enlace no se abre,** crea un atajo llamado **Gastos Apple Pay** con estas dos acciones y después su automatización, como arriba:

1. Añade la acción **Diccionario** con tres entradas de tipo texto: `comercio`, `importe` y `tarjeta`, en minúsculas. En el valor de cada una pon la variable **Entrada del atajo**, tócala y elige el dato que corresponde.
2. Añade la acción de Scriptable **Run Script**, elige el script **Gastos-Registrar** y toca la flecha para ver las opciones. En **Input Type** elige **Dictionary or List (JSON)**, en **JSON Input** pon la variable **Diccionario**, y activa **Allow Long Running** y **Open When Run**. En versiones antiguas de Scriptable solo verás **Parameter**, donde va el diccionario, y **Run In App**, que hay que activar.

## 5. Pon el widget

1. Mantén pulsada la pantalla de inicio y añade un widget de **Scriptable**, mediano, grande o, desde iOS 27, grande vertical.
2. Mantén pulsado el widget, toca **Editar widget** y en **Script** elige **Gastos-Widget**.

El mediano enseña ingresos, gastos, ahorro, ocio y ropa. El grande añade el resto de categorías: si apuntas mucho a mano, pon ese, porque tocando una barra el gasto va directo a su categoría.

Hay tres más. Se añaden igual, eligiendo otro script:

| Script | Qué enseña |
|---|---|
| **Gastos-Widget** | Cómo va el mes: ingresos, gastos, ahorro y cada categoría con su límite. |
| **Gastos-Anual** | Ingresos en verde y gastos en rojo de los últimos 12 meses, contando el actual, y lo que has ahorrado en ellos. |
| **Gastos-Dinero** | Tu dinero total, mes a mes. La línea discontinua es lo que prevé el Excel. |
| **Gastos-Inversiones** | Cuánto valen tus inversiones y lo que ganas o pierdes. Ponlo después del paso 7. |

Valen en mediano y grande. Desde iOS 27 también en **grande vertical**, que es donde más se ve: el del mes añade una gráfica del gasto día a día frente al mes pasado.

Antes de ponerlos, ejecuta cada uno una vez en Scriptable: la primera lectura es la más lenta.

**La raya azul** de las gráficas es lo máximo que puedes gastar ese mes para llegar a tu objetivo de ahorro. En Gastos-Anual, **’27** marca enero de 2027: a su izquierda están los meses del año anterior.

En el campo **Parameter** de Gastos-Anual y Gastos-Dinero puedes escribir un año, por ejemplo `2027`. Gastos-Anual enseña entonces ese año de enero a diciembre, con los meses que faltan más claros, según lo que prevé el Excel. En Gastos-Dinero es desde cuándo empezar, y también vale con mes: `5/2027`.

### Varios en el mismo sitio

1. Añade varios widgets de Scriptable del mismo tamaño y elige el script de cada uno.
2. Con la pantalla temblando, arrastra uno encima de otro, y los demás encima de esos. iOS los junta en un grupo y los ves deslizando.
3. Para que no cambien solos, mantén pulsado el grupo, toca **Editar grupo** y desactiva la rotación inteligente.

### El botón de actualizar

Cada widget lleva arriba a la derecha un botón **↻** con la hora de los datos. Tócalo y se vuelve a leer el Excel sin salir de la pantalla de inicio. No hay que configurar nada.

Necesita Scriptable 1.8 o posterior. Si al tocarlo dice que no encuentra el atajo «Actualizar gastos», actualiza Scriptable en el App Store.

### El panel

Es una pantalla dentro de Scriptable con lo mismo que los widgets y más detalle. Se abre tocando el nombre del mes en **Gastos-Widget**, tocando **Gastos-Anual** o **Gastos-Dinero**, o ejecutando **Gastos-Panel**.

- **Mes:** en qué se ha ido. Toca una barra y salen sus gastos; toca un gasto y lo corriges o lo eliminas ahí mismo. Debajo tienes lo de cada día y, con las flechas, los meses anteriores.
- **Año:** ingresos, gastos, un mapa por categorías y tu dinero total. Toca una gráfica para leer la cifra.
- **Botes** e **Inversiones:** solo salen si tu Excel los lleva. Un gasto de un bote no cuenta en el mes, porque ya contó al apartarlo. En Botes, el **＋** gasta de un bote o aparta dinero en él. En Inversiones, apunta lo que metes, lo que vendes o una inversión nueva; toca una para ver sus apuntes, corregirlos o borrarlos.
- **Ajustes:** límites, barras, gastos fijos, cómo fue el mes pasado, pausar o cambiar el Excel, compartirlo, copia de seguridad y actualizar.
- **＋:** apunta un gasto o un ingreso sin salir del panel: importe, qué es, categoría y cómo se reparte. Debajo tienes devoluciones, otra moneda y repartir en varios meses. Los sitios donde más apuntas salen arriba: tócalos y se rellena todo, menos el importe si cambia cada vez. Al apuntarlo vuelves al panel y se envía al Excel mientras sigues; no hace falta esperar. Sin internet, se guarda y se envía más tarde.
- **El aviso «sin categoría»:** abre los que faltan por clasificar.

Si compartís el Excel, arriba eliges ver lo tuyo, lo de la otra persona o lo de los dos.

Sale al momento con lo último guardado y se pone al día solo. El calendario solo puede enseñar lo que tiene día: lo que escribes a mano en la hoja del año sale aparte, como «sin día».

Para tenerlo como un icono más, crea un atajo en la app Atajos con la acción **Abrir URL** y esta dirección: `scriptable:///run?scriptName=Gastos-Panel`. Ponle de nombre «Gastos» y elige **Añadir a pantalla de inicio**.

## 6. Pruébalo

1. Toca una barra del widget y añade un gasto de 1 €.
2. Abre el Excel: tiene que estar en la hoja **Movimientos**.
3. Para borrarlo, tócalo en el panel y elige **Eliminar gasto**.
4. En tu próximo pago con Apple Pay, comprueba que sale la pregunta.

## 7. Tus inversiones (si quieres)

Sáltate este paso si no inviertes. Puedes hacerlo otro día.

**Ten a mano**, de cada fondo, ETF o acción, su **ISIN** (12 letras y números; sale en su ficha, en la app de tu banco o bróker) y cuántas participaciones o acciones tienes.

1. En el panel, **Ajustes** → **Empezar con inversiones** → **Crearlas**. Añade a tu Excel tres pestañas: **Cartera**, **Aportaciones** y **Evolución**.
2. En **Inversiones**, toca **＋** y luego **Nueva**. Pega el ISIN y toca **Buscar**. Comprueba que el nombre es el de tu inversión. Si no tiene ISIN, toca **No tiene ISIN**: su valor lo pones tú.
3. Ponle un nombre corto y toca **Ya la tenía**.
4. Escribe las participaciones, o lo que vale hoy, y lo que has puesto en total. Si no sabes cuánto has puesto, déjalo en blanco: lo ganado se cuenta desde hoy.
5. Repite con las demás. Compara el total con el de tu bróker: puede variar un poco, porque los precios de los fondos llegan con unos días de retraso.
6. Cuando estén **todas**, en **Ajustes** toca **Enlazar con la pestaña del año**. Así la hoja del año cuenta tus inversiones a precio de hoy. Repítelo cada año, en diciembre o enero.
7. Añade el widget **Gastos-Inversiones**, como en el paso 5.

**Desde entonces:**

- **Cuando metas dinero:** **Inversiones** → **＋** → **Aportar**. Basta con los euros: las participaciones las calcula con el precio de ese día. Si vendes, **Vender**.
- **Si te equivocas:** toca la inversión y luego el apunte, para corregirlo o borrarlo. Ahí mismo le cambias el nombre.
- **Si no cuadra con tu bróker:** toca la inversión, **No cuadra**, y pon lo que ves allí. Con las que no tienen ISIN, haz lo mismo para poner su valor al día.
- Los precios se ponen solos cuando se refresca el widget. Vienen de Yahoo Finance.
- La gráfica sale a partir del segundo día.

## El día a día

- **Al pagar:** eliges la categoría y, si hace falta, cómo se reparte. Arriba salen las que más repites con su reparto ya puesto: un toque y listo. Con el tiempo aprende tus comercios y los apunta sin preguntar.
- **Si vuelves a un sitio:** el primer botón repite la categoría y el reparto de la última vez.
- **Si te acercas a un límite:** el aviso del gasto te dice cuánto te queda o cuánto llevas.
- **El día 1 a las 10:00:** te llega cómo fue el mes. Tócalo para ver el detalle, o míralo cuando quieras en el panel, en **Ajustes** → **Cómo fue el mes pasado**.
- **Si no contestas o tocas «Luego»:** se guarda como «Sin categoría». A las 20:00 te lo recuerda.
- **Si Apple Pay no dice el importe** (pasa en algunas gasolineras): te lo pregunta. Si aún no lo sabes, toca **Luego** y lo pones al clasificarlo.
- **Si no quieres apuntar un pago:** elige **Eliminar: no lo apuntes**. No va a ningún sitio.
- **Para clasificar un pago con un toque:** en los tamaños grandes, el widget del mes enseña el último sin categoría con tres botones. Si te equivocas, toca **Deshacer** antes de diez minutos. Hace falta Scriptable 1.8 o posterior.
- **Para clasificar o eliminar pagos pendientes:** toca el aviso de «sin categoría» del widget o del panel. Con **Eliminar varios** marcas los que quieras y los quitas de una vez.
- **Si te equivocas:** toca el aviso «Gasto apuntado» y cámbialo o elimínalo.
- **Para corregir un gasto de otro día:** búscalo en el panel, en su barra o en su día, y tócalo. Vale para los de este mes y el pasado: puedes cambiar la categoría, el reparto o el importe, o eliminarlo. También salen los que hayas escrito o copiado a mano en **Movimientos**.
- **Lo que no pagas con el iPhone (efectivo, tarjeta física, Bizum, internet):** en el widget del mes, toca la barra de su categoría. Se abre el panel con el formulario listo: escribe el importe y toca **Apuntar**. «Qué es» es opcional: en blanco, se queda con el nombre de la categoría.
- **Un gasto que es entero de la otra persona** (si compartís el Excel): al apuntarlo elige **Todo de…** y su nombre. Va a su pestaña y a ti no te cuenta. Si te equivocas, lo corriges desde tu iPhone, en el aviso o con **Gastos-Revisar**. Al pagar con Apple Pay solo lo pregunta en ocio, extras y viajes. Comida, limpieza y cosas de la casa van siempre a medias.
- **Ingresos, devoluciones, otra moneda o una categoría sin barra:** toca las cifras de arriba del widget, escribe el importe y elige la categoría. Las devoluciones y la moneda están en el botón de debajo. Si compartís el Excel, en los ingresos eliges de quién es.
- **Para apuntar desde la pantalla de bloqueo:** en **Atajos**, crea uno que abra la URL `scriptable:///run?scriptName=Gastos-Panel&en=%7B%22apuntar%22%3A%5B%5D%7D`. Ponlo en el sitio de la linterna o de la cámara al personalizar la pantalla de bloqueo, o en el botón de acción si tu iPhone lo tiene.
- **Para repartir un gasto grande en varios meses:** en el formulario, toca **Devolución, otra moneda, varios meses** y di en cuántos, contando el actual. Si ya estaba apuntado, tócalo en el panel. Cada mes cuenta su parte.
- **Para que otra persona use el mismo Excel:** en el panel, **Ajustes** → **Compartir**, y mándale el enlace. Podrá ver y cambiar todo el archivo.
- **Para elegir qué sale en el widget del mes:** en el panel, **Ajustes** → **Barras del mes**. Toca hasta 8 filas en el orden en que quieras verlas. En el mediano salen las dos primeras.
- **Flechas ▲ ▼ en el widget grande:** cuánto más o menos llevas que el mes pasado a estas alturas. Salen cuando ya tienes apuntado el mes anterior entero.
- **Para poner límites realistas:** en el panel, **Ajustes** → **Límites de gasto**. Ves lo gastado en los tres últimos meses y te propone uno; puedes poner otra cantidad.
- **Para lo que se repite cada mes:** en el panel, **Ajustes** → **Gastos fijos**. Añádelo con su día. Se apunta solo. No pongas lo que pagas con Apple Pay ni lo que el Excel ya cuenta, como el alquiler.
- **Para cambiar tu objetivo de ahorro:** en el Excel, hoja **Presupuesto**, casilla **Ahorro objetivo**. Viene en 40, que es el 40 % de lo que ingresas.
- **Copia de seguridad:** el widget del mes guarda una copia del Excel cada semana en la carpeta **Copias de Gastos** de tu OneDrive, y conserva las 8 últimas. Si pasa un día sin conseguirla, te avisa. Para hacer una ya o ver la fecha de la última, en el panel, **Ajustes** → **Copia de seguridad**.
- **Para actualizar los scripts:** cuando el widget diga **Hay versión nueva**, tócalo y luego **Actualizar**. También está en el panel, en **Ajustes**. Si el panel no se abre, ejecuta **Gastos-Actualizar** en Scriptable. No pierdes nada: antes se guarda una copia.
- **No hace falta esperar:** el aviso sale en cuanto el gasto está guardado en el iPhone, y el Excel se rellena después. Si no hay conexión, te llega otro aviso y se envía más tarde.

## Apuntar con Siri

1. En **Atajos**, crea uno nuevo y llámalo `Nuevo gasto`.
2. Añade **Dictar texto**.
3. Añade la acción de Scriptable **Run Script**, elige **Gastos-Voz** y toca la flecha para ver las opciones. En **Input Type** elige el tipo de texto y pon **Texto dictado** como entrada. Desactiva **Open When Run**.
4. Añade **Leer texto** con el resultado de Run Script.

Di «Oye Siri, nuevo gasto» y, cuando escuche, «12 euros en cena» o «30 euros en cena a medias». Si no sabe la categoría, queda en **Sin categoría**. Para probarlo sin Siri, ejecuta **Gastos-Voz** y escribe la frase.

## Parar el Excel o cambiarlo por otro

Sirve para usar una versión nueva de tu Excel, o para hacer cambios grandes en él, sin perder ningún pago.

1. En el panel, **Ajustes** → **Pausar**. Los widgets dirán **En pausa**.
2. Puedes seguir pagando: los gastos se guardan en el iPhone.
3. Cierra el Excel en el ordenador y en los demás dispositivos. Si lo comparte otra persona que usa los scripts, tiene que pausarlo también en su iPhone.
4. Haz los cambios. Si es un archivo nuevo, súbelo a tu OneDrive **con otro nombre**. No borres el de antes hasta el final.
5. Vuelve a **Ajustes** → **En pausa**:
   - **Si es el mismo archivo:** toca **Reanudar**.
   - **Si es otro:** toca **Cambiar de Excel** y elígelo. Antes de cambiar comprueba que tiene todos los gastos y movimientos de inversión del anterior. Si falta alguno, te dice cuál y no cambia. Después toca **Reanudar**.

Al reanudar se apuntan los pagos que esperaban. Si se te olvida, te avisa a las 4 horas.

Si compartes el Excel y has cambiado de archivo, manda el enlace nuevo: **Ajustes** → **Compartir**.

## Si ya lo usabas

Ejecuta **Gastos-Actualizar** en Scriptable. Tu Excel sirve igual y no tienes que repetir ningún paso. Lo nuevo de la versión 8:

- **Inversiones:** haz el paso 7.
- **Grande vertical y gráficas nuevas:** paso 5.
- **Objetivo de ahorro:** se usa el 40 %. Para poder cambiarlo, abre el Excel en un ordenador, escribe tu número en una casilla vacía de **Presupuesto**, déjala seleccionada, escribe `ObjetivoAhorro` en el recuadro que hay a la izquierda de la barra de fórmulas y pulsa Intro.
- **Parar o cambiar el Excel:** con **Gastos-Pausa**.

## Para que no se rompa

- No cambies el nombre de las hojas del Excel.
- No añadas, quites ni muevas columnas en **Movimientos**.
- Si mueves el Excel, le cambias el nombre o cambias el tuyo, ejecuta otra vez **Gastos-Alta**. Para cambiarlo por otro archivo, usa **Gastos-Pausa**.

## Si algo falla

- **«No encuentro ningún Excel»:** comprueba que está en el OneDrive de la misma cuenta con la que has entrado. Si acabas de subirlo, espera un minuto.
- **«Aún no está conectado»:** toca **Abrir la página otra vez**, pega el código y acepta hasta que diga que ya puedes cerrar. Entrar en tu cuenta sin poner el código no basta.
- **El widget enseña un aviso abajo:** dice por qué no puede leer el Excel. Si pone «Toca», tócalo para arreglarlo. Si pone «Se reintenta solo», espera.
- **El widget tiene una hora vieja arriba y ningún aviso:** el iPhone no lo está refrescando. Ejecuta **Gastos-Widget** en Scriptable o quita el widget y vuelve a ponerlo.
- **Pagas y no pregunta nada:** en **Atajos**, abre **Gastos Apple Pay** y mira que **Automatización** esté encendida, como en el paso 4. Abre también su información (ⓘ) y, en privacidad, deja que se ejecute con el iPhone bloqueado y sin pedir confirmación. Con iOS 26 o anterior, la automatización tiene que estar en **Ejecutar inmediatamente** y con tu tarjeta marcada. En las compras dentro de apps o por internet no salta.
- **Cada pago se apunta dos veces:** tienes dos automatizaciones encendidas. Deja solo una.
- **Al pagar sale «No ha llegado ningún pago», o el importe o el comercio salen mal:** borra el atajo y añádelo otra vez con el enlace del paso 4.
- **El widget dice «En pausa»:** tócalo y elige **Reanudar**.
- **No encuentra un ISIN:** cópialo otra vez de su ficha. Si sigue sin salir, usa **No tiene ISIN** y pon su valor a mano.
- **El instalador no funciona:** añade a Scriptable los 22 archivos de la carpeta **Scripts**, sin cambiarles el nombre, y sigue por el paso 3.

# Gastos para iPhone

Pagas con Apple Pay, el iPhone te pregunta qué era y lo apunta en tu propio Excel. Un widget te enseña cómo va el mes.

- **Gastos:** categoría, reparto con otra persona, límites y gastos fijos.
- **Ahorro:** pones un objetivo y las gráficas te dicen cuánto puedes gastar.
- **Inversiones**, si quieres: das de alta tus fondos y ETF con su ISIN y ves cada día cuánto valen.

## Instalarlo

1. En el iPhone, descarga **[Gastos-para-instalar.zip](https://github.com/ImanolCham/gastos-iphone/raw/main/Gastos-para-instalar.zip)** y ábrelo en la app Archivos. No necesitas cuenta de GitHub.
2. Sigue la **[guía paso a paso](GUIA.md)**. Se tarda una media hora.

Hace falta un iPhone con Apple Pay, una cuenta personal de Microsoft y las apps gratuitas [Scriptable](https://scriptable.app), Atajos, OneDrive y Excel.

Cuando haya una versión nueva, el widget te avisa y la instalas con un toque.

## ¿Ya tienes tu propio Excel?

Claude puede adaptarlo: tus hojas se quedan como están y el iPhone apunta en ellas, con tus categorías. Hace falta una cuenta de Claude con [Claude Code](https://claude.com/claude-code).

1. Abre este repositorio con Claude Code. En un ordenador: descárgalo (**Code → Download ZIP**), descomprímelo y abre esa carpeta. En la web: haz antes tu copia en GitHub con **Fork**.
2. Pásale tu Excel en la conversación y escribe: **«Adapta esto a mi Excel»**.
3. Te hará unas preguntas sobre cómo lo llevas y te dirá los pasos que quedan.

No subas tu Excel a GitHub: una copia hecha con Fork es pública. Pásaselo solo en la conversación.

## Tus datos

- Tu Excel está en tu OneDrive. Los scripts no envían tus gastos a nadie más.
- La sesión de Microsoft se guarda solo en el llavero de tu iPhone. El permiso que pide vale para todos tus archivos de OneDrive, no solo para el Excel.
- No instales en Scriptable scripts de desconocidos: podrían leer esa sesión.
- Es un proyecto personal, sin garantía. Guarda una copia de tu Excel de vez en cuando.

## Qué hay aquí

- `Gastos-para-instalar.zip`: instalador, guía, Excel vacío y scripts.
- `excel-vacio.json`: el Excel vacío que guarda en tu OneDrive **Gastos-Alta** si empiezas de cero.
- `gastos.json` y `version.json`: la versión 28, que descarga **Gastos-Actualizar**.
- `automatizacion/`: el código de los scripts y la herramienta para adaptar un Excel. `CLAUDE.md` y `.claude/`: las instrucciones para Claude.

Se genera solo; no lo edites a mano.

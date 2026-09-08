<div align="center">

# Craft Visual Experience

![Craft Visual Experience: de la idea a la experiencia, con bocetos, interfaces y colaboración visual](docs/previews/Craft-hero.png)

**De una idea a una interfaz que puedes explorar, comentar y mejorar.**

Skill para agentes locales · Prototipos interactivos · Excalidraw · Feedback visual

[Instalar](#instala-en-pi) · [Ver ejemplos](#explora-lo-que-incluye) · [Guía completa](docs/installation.md) · [Cómo funciona](docs/workflow.md)

</div>

Craft convierte una solicitud de diseño en un proceso revisable: entender la intención, mostrar alternativas visuales, elegir una dirección, navegar un prototipo y validar la implementación con evidencia. Está pensado para web, escritorio y móvil; adapta el nivel de detalle al usuario.

## Pruébalo con un producto nuevo

**Brisa** es una app de ejemplo para organizar el trabajo de un equipo pequeño. Compara tres direcciones del mismo producto: agenda editorial, panel operativo y tablero visual.

![Tres direcciones visuales originales para Brisa](docs/previews/Brisa-directions.svg)

Los visuales de arriba son bocetos. La [demo interactiva](examples/brisa/index.html) permite crear tareas, abrir detalles, completarlas, cambiar a móvil y exportar comentarios. Los datos duran esta sesión; no hay backend.

Desde la carpeta del repositorio ejecuta `python -m http.server 8080 --bind 127.0.0.1` y abre [Brisa en tu navegador](http://127.0.0.1:8080/examples/brisa/). También puedes abrir directamente el HTML.

**[Prompts por etapas: de tu idea a un producto](docs/new-product-prompts.md)** · **[Diagrama completo del flujo](docs/craft-flow.html)** · **[Publicaciones para X y Discord](docs/announcements.md)**

Las referencias WEGcode se conservan como [ejemplo de otro proyecto](examples/desktop/GUIA-DE-VISTAS.md). No definen la marca ni la composición de nuevos productos. También están disponibles las [12 vistas móviles editables](examples/mobile/Mobile-views.excalidraw).

## Instala en Pi

Con Pi instalado:

```sh
pi install git:github.com/Maicololiveras/Craft_Visual_Experience
```

Reinicia Pi o recarga sus recursos. Luego escribe:

```text
/craft-visual Diseña una app de proyectos para mi equipo. Muéstrame tres direcciones visuales antes de implementar.
```

También puedes pedir directamente: «Usa craft-visual-experience para diseñar esta interfaz».

El paquete registra la skill y el prompt. No instala automáticamente la extensión, Playwright ni un servidor MCP. No requiere una publicación en npm.

## Explora lo que incluye

| Contenido | Qué puedes hacer | Abrir |
|---|---|---|
| Skill | Descubrimiento, alternativas, diseño, movimiento, validación y feedback | [Flujo y referencias](docs/workflow.md) |
| Prototipo interactivo | Navegar, cambiar densidad y dispositivo, comentar, simular errores y revisar Debug | [HTML autocontenido](examples/interactive/index.html) |
| Escritorio | Editar 32 pantallas: 14 Dev, 12 Work y 6 compartidas | [Excalidraw completo](examples/desktop/WEGcode-todas-las-vistas.excalidraw) · [Índice](examples/desktop/GUIA-DE-VISTAS.md) |
| Móvil | Editar 12 pantallas en iOS 390, Android 360 y Android 412 | [Excalidraw móvil](examples/mobile/Mobile-views.excalidraw) |
| Extensión | Señalar elementos, comentar, capturar opcionalmente y exportar JSON | [Instalación y recorrido](docs/browser-extension.md) |
| Debug | Inspección DOM y comprobaciones con Playwright | [Validación y límites](docs/validation.md) |
| Instalador | Copiar la skill a Pi, Gentle AI, Codex o Claude con respaldo | [Instalación detallada](docs/installation.md) |
| Integración | Entender contratos, capacidades y cómo extender | [Arquitectura](docs/architecture.md) |

Para abrir un `.excalidraw`, descárgalo y arrástralo a Excalidraw o ábrelo con su menú. Los elementos son editables. Las imágenes del README se generan con la misma geometría; la tipografía puede variar en Excalidraw.

### Prueba el prototipo

```sh
git clone https://github.com/Maicololiveras/Craft_Visual_Experience.git
cd Craft_Visual_Experience
python -m http.server 8080 --bind 127.0.0.1
```

Abre [el prototipo local](http://127.0.0.1:8080/examples/interactive/). En Windows también puedes usar `py -3 -m http.server 8080 --bind 127.0.0.1`.

1. Cambia entre escritorio, iOS y Android.
2. Explora inicio, conversación, archivos y documento.
3. Prueba las composiciones y la opción de movimiento reducido.
4. Añade comentarios y expórtalos.
5. Abre **Debug** para revisar los eventos simulados del prototipo.

GitHub muestra el código del HTML; para interactuar debes abrirlo localmente. El prototipo usa datos simulados y no contiene un backend ni ejecuta agentes reales.

## Así trabaja el agente

**Idea → preguntas útiles → opciones visuales → selección → prototipo → implementación → revisión.**

Las alternativas deben tener bocetos reales comparables. Tras elegir, el agente prepara estados, navegación y movimiento antes de construir la aplicación de producción. Durante la implementación recoge comentarios, reproduce fallos, modifica el código y verifica con las herramientas disponibles.

Para Android pregunta dónde quieres revisar: navegador, emulador o dispositivo físico. La simulación del tamaño de un teléfono ayuda a explorar el diseño; la validación nativa se realiza en el entorno correspondiente.

## Extensión en Chrome

![Recorrido ilustrativo de anotación y revisión](docs/previews/Extension-flow.svg)

1. Clona o descarga este repositorio.
2. Abre `chrome://extensions` y activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige `browser-extension/chrome`.
4. Fija **Visual Feedback — Craft UI** y abre tu web.
5. Selecciona un elemento, escribe un comentario y exporta el JSON para tu agente.

También incluye una variante para Firefox y funciona con la carpeta Chrome en Edge. [Recorrido completo, permisos y límites](docs/browser-extension.md).

## Calidad y estado

Incluye pruebas del instalador, pruebas del background de la extensión con APIs simuladas, validación de manifiestos y documentos, y CI para Windows, Linux y macOS. Consulta [qué valida cada prueba](docs/validation.md).

La skill guía al agente; no garantiza por sí sola un resultado perfecto. La extensión todavía necesita validación en navegadores reales. El prototipo no equivale a una aplicación WPF, SwiftUI o Android terminada. En iOS puedes revisar las vistas web y trabajar con un agente en otro equipo; no se entrega un instalador nativo de Pi ni una extensión Safari.

## Desarrollo

Requiere Python 3.9+ y Node.js para las comprobaciones locales.

```sh
python scripts/validate.py
npm test
python scripts/package_extension.py
```

El ZIP de la extensión se genera en `dist/`. Pillow es opcional para generar imágenes de las vistas. [Contribuir](CONTRIBUTING.md) · [Historial](CHANGELOG.md) · [Licencia MIT](LICENSE)

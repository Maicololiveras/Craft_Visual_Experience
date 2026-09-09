# Usar Codegraft en el día a día

[Arquitectura y contratos completos](../.codegraft/ARCHITECTURE.md) · [Inventario del propio repositorio](../.codegraft/PROJECT.md)

## Construir el motor

Go 1.23+; Node/Python para adaptadores y bootstrap. No hay dependencias Go externas.

```sh
go -C engine test ./...
go -C engine build -o ../dist/codegraft ./cmd/codegraft
```

En Windows cambia el archivo de salida a `../dist/codegraft.exe`. Para captura de ventanas instala Pillow en el Python que usarás con el registrador (`python -m pip install Pillow`). La integración del navegador sigue la [guía de Studio](studio.md); el registrador ahora instala el binario Go, no el antiguo host Python.

## Explorar un proyecto existente

```sh
./dist/codegraft explore --project /ruta/al/proyecto
./dist/codegraft check-scope --project /ruta/al/proyecto --allow src/ExistingView.tsx,src/ExistingView.css
```

`explore` no ejecuta el proyecto: genera `.codegraft/PROJECT.md`, `project.json` y la primera `baseline.json`. El JSON guarda hashes y reutiliza extracción de archivos iguales. Las notas manuales se conservan en `NOTES.md`. `check-scope` devuelve error si detecta fuentes cambiadas fuera de la lista exacta permitida, incluida la eliminación de archivos. Es una señal de alcance, no una prueba de compatibilidad funcional.

Prompt inicial:

```text
Usa craft-visual-experience. Explora este proyecto con Codegraft y lee .codegraft/PROJECT.md y NOTES.md. Conserva la UI/TUI existente y sus componentes. Necesito agregar [componente]. Captura la vista actual, muestra la adición en su contexto y revisa tú mismo el prototipo. Registra hallazgos con evidencia; solicita aprobación únicamente para implementar mejoras adicionales al alcance pedido.
```

## Generar el diseño con pocos tokens

El agente describe intención y contenido en JSON compacto; el binario construye siempre los artefactos visuales y controla el orden del flujo:

```sh
./dist/codegraft shape --project . --spec design.json --base-url http://127.0.0.1:4173
./dist/codegraft select --project . --direction focus
./dist/codegraft screens --project . --spec screens.json --base-url http://127.0.0.1:4173
./dist/codegraft workflow --project .
```

`shape` produce exactamente tres direcciones comparables como SVG. `screens` produce todas las cards de la dirección elegida; para TUI crea ANSI real, no una falsa terminal web. Cada envío de comentarios mueve el flujo a `changes_requested`; volver a ejecutar `screens` incrementa la revisión. Después de aprobar la revisión actual:

Para recorrer una TUI generada en una terminal o pane tmux ejecuta `./dist/codegraft preview-tui --project .`; acepta siguiente, anterior, número de vista y salir.

```sh
./dist/codegraft implementation --project . --stack react
./dist/codegraft stage --project . --event implementation.started
./dist/codegraft stage --project . --event validation.started
./dist/codegraft compare --project . --approved approved.png --actual runtime.png
./dist/codegraft stage --project . --event validation.passed
```

El contrato `.codegraft/IMPLEMENTATION.md` traduce las vistas al stack detectado y obliga a registrar documentación oficial, estados, pruebas y evidencia. `compare` genera diff y métricas determinísticas; el agente sigue siendo responsable de interpretar si una diferencia es correcta.

## Hacer que el agente navegue la web

Instala Playwright en el proyecto de prueba y su Chromium. Define `.craft/session.json` con las vistas del prototipo y prepara un flujo:

```json
{"directionId":"editorial","steps":[
  {"action":"view","viewId":"home"},
  {"action":"click","selector":"#new"},
  {"action":"fill","selector":"#title","text":"Revisar prototipo"},
  {"action":"capture"},
  {"action":"key","key":"Escape"}
]}
```

```sh
node adapters/browser_review.mjs /ruta/al/proyecto /ruta/al/flow.json
```

El agente debe leer el PNG original, no solo las señales de consola. Las peticiones se restringen a los orígenes declarados y los flows se limitan a 30 acciones. Usar prototipos/datos de prueba: un click o Enter puede tener efectos reales en la app que se esté probando. No se exportan cookies ni se conecta a una sesión personal del navegador.

## Ver escritorio, móvil y TUI

```sh
python adapters/screenview_lite.py capabilities
python adapters/screenview_lite.py list-windows
python adapters/screenview_lite.py capture --surface windows --target 123456 --foreground --project .
python adapters/screenview_lite.py capture --surface android --target SERIAL_AUTORIZADO --project .
python adapters/screenview_lite.py capture --surface ios-simulator --target UDID --project .
python adapters/screenview_lite.py capture --surface tui --target demo:0.0 --project .
```

Reemplaza los destinos por los reales: no hay selección automática del primer móvil/ventana. Windows intenta traer el HWND al frente y falla si no puede verificarlo. TUI captura ANSI, no píxeles; para una captura gráfica de la terminal en Windows selecciona su HWND.

Android y TUI admiten entrada acotada:

```sh
python adapters/screenview_lite.py key --surface tui --target demo:0.0 --key tab
python adapters/screenview_lite.py tap --surface android --target SERIAL_AUTORIZADO --x 120 --y 240
```

Para abrir la captura nativa desde el panel, registra una vista dentro de una dirección:

```json
{"id":"settings","title":"Configuración","surface":"windows","target":"123456"}
```

`surface` también admite `android`, `ios-simulator`, `tui`. Pulsar la vista ejecuta la captura del destino registrado, muestra una miniatura cuando hay PNG y permite comentarios de la vista. El host usa el adaptador registrado en el instalador.

## Comentarios propios del agente

```sh
./dist/codegraft finding --project . --direction editorial --view home --text "El botón queda oculto al abrir el diálogo en este viewport" --evidence .codegraft/evidence/ID.png
./dist/codegraft findings --project .
```

En el panel pulsa **Conectar proyecto**: aparecen el comentario del agente y la miniatura de su evidencia. Selecciona los hallazgos deseados y pulsa **Aprobar hallazgos seleccionados**. Con `/craft-listen`, Pi recibe los IDs concretos. No se ejecutan hallazgos por el simple hecho de crearlos. La aprobación conserva el texto mostrado y la evidencia mediante hashes y el snapshot `approvedFindings`; el motor valida ruta/revisión/hash; el análisis visual corresponde al modelo.

Para nuevos proyectos, el agente puede iterar los prototipos autorizados antes de pedir elección. Para existentes, el trabajo originalmente solicitado mantiene su autorización; se pide aprobación para hallazgos adicionales. Detenerse tras dos intentos sin nueva evidencia y explicar qué impide verificar. No pedir al usuario capturas que el adaptador disponible pueda obtener del destino ya autorizado.

## Qué falta validar

Las APIs de Windows, ADB y Simulator requieren sus entornos reales. El motor y los contratos se prueban localmente; la documentación de [validación](validation.md) distingue lo ejecutado de lo pendiente. Una inspección estática, un benchmark del explorador o un PNG no demuestran que todas las plataformas funcionen perfectamente.

# Craft Studio · revisión nativa en el navegador

Craft tiene su propia extensión Manifest V3 para Chrome/Edge. Un panel lateral del navegador muestra primero propuestas; al elegir una, abre el recorrido por las vistas de esa propuesta. Los comentarios se escriben sobre elementos de la página y se guardan localmente. El host Native Messaging los entrega al proyecto, y la extensión de Pi escucha los envíos.

## Instalar y probar en Windows

Desde la carpeta del repositorio, con Python 3.9+:

```powershell
go -C engine build -o ../dist/codegraft.exe ./cmd/codegraft
python scripts/package_extension.py
```

Descomprime `dist/craft-studio-chrome.zip`. En `chrome://extensions` activa Modo de desarrollador → Cargar descomprimida → selecciona la carpeta que contiene **manifest.json** directamente. También puedes seleccionar `browser-extension/chrome` sin crear un ZIP. Copia el ID que Chrome asigna a Craft.

Prepara el ejemplo:

```powershell
New-Item -ItemType Directory -Force .craft
Copy-Item examples/brisa/session.json .craft/session.json
python scripts/install_native_host.py --extension-id TU_ID_DE_32_LETRAS --project . --browser chrome
python -m http.server 8080 --bind 127.0.0.1
```

En otra terminal, dentro del mismo proyecto:

```sh
pi install .
```

Reinicia Pi y abre el proyecto: la escucha comienza automáticamente, incluso si el agente aún no creó la sesión de revisión. `/craft-stop` la detiene y `/craft-listen` permite reiniciarla manualmente. Para probar directamente el checkout: `pi -e ./extensions/craft-review.ts`. Para instalar también el MCP y compilar su motor, sigue la [guía de instalación](installation.md#motor-go-y-binario-local).

En Chrome: icono de Craft → **Abrir Craft Studio** → **Conectar proyecto**. Elige una de las tres direcciones; la selección se persiste para el agente. Este genera todas las vistas con `codegraft screens`. Abre cada card, comenta y pulsa **Enviar comentarios** para solicitar una nueva revisión. Cuando no haya comentarios pendientes, **Aprobar diseño y preparar implementación** congela la revisión y permite generar el contrato de código.

El agente debe actualizar `revision` al cambiar el diseño. Pulsa Conectar proyecto para recuperar esa nueva revisión. Los ejemplos son ilustrativos: en un producto nuevo el agente genera sus propuestas, URLs y vistas específicas.

## Qué se instala

El registrador copia el motor Go, el adaptador Python de captura y su configuración a `~/.craft-native` y lo registra para el usuario actual. Windows usa HKCU, macOS/Linux el directorio NativeMessagingHosts del navegador. Solo el ID indicado puede invocarlo. Para Edge, cambia `--browser edge` y usa el ID asignado por Edge. El host apunta a un único proyecto; ejecuta el registrador de nuevo para cambiarlo.

No abre puertos ni ejecuta comandos enviados desde páginas. El puente admite lectura de la sesión y eventos de revisión. No lee cookies, contraseñas ni historial. El permiso activeTab permite anotar la pestaña al pulsar el control de la extensión. La captura es opcional y permanece en almacenamiento/exportación local; el envío nativo contiene metadatos y texto, sin la imagen.

Para desinstalar: elimina la extensión, la entrada `Software\Google\Chrome\NativeMessagingHosts\dev.craft.visual` de HKCU (Edge: `Software\Microsoft\Edge\…`) o el manifiesto NativeMessagingHosts en macOS/Linux y la carpeta `~/.craft-native`. Conserva `.craft` si deseas conservar las revisiones.

## Contrato y límites

- `.craft/session.json`: proyecto, revisión, tres propuestas y cards web, móvil, escritorio o TUI; también puede registrar vistas ejecutables/capturables.
- `.codegraft/workflow.json`: etapa, dirección, revisión aprobada, comentarios pendientes e historial de transiciones.
- `.codegraft/IMPLEMENTATION.md`: contrato determinístico entre diseño aprobado y stack real.
- `.craft/events/<UUID>.json`: evento persistido, con comentarios y referencias a sus vistas.
- `.craft/handled/<UUID>.json`: Pi encoló la petición; no demuestra que haya terminado de implementarla.
- Un comentario pertenece a proyecto + dirección + vista + revisión. No se envían comentarios de otras revisiones.
- Hay un máximo de 20 comentarios locales, compartido con el popup clásico. Tras exportar o enviar los que quieras conservar puedes vaciarlos desde ese popup.
- El panel no modifica CSS directamente: conserva comentarios por card/vista y el agente regenera la siguiente revisión. No es un editor de píxeles tipo Figma.
- Firefox conserva la extensión clásica de anotación/exportación, sin este panel/puente.
- Las vistas nativas registradas se capturan con el adaptador Go/Python y se comentan por vista. Chrome no permite inyección en páginas internas ni tiendas. Los cambios de ruta exigen abrir la vista correspondiente desde el panel; no se atribuyen silenciosamente a la vista anterior.
- Pi debe estar abierto y escuchando. Otros hosts necesitan adaptar la bandeja de eventos a sus mecanismos de ejecución.
- Un fallo al entregar conserva los comentarios pendientes y permite reintentar. El recibo confirma persistencia, no ejecución del agente.

## Referencias revisadas

- [Claude en Chrome](https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn): referencia pública de interacción con panel lateral. No se encontró un instalable de Claude en los archivos accesibles; no se inspeccionó el perfil Windows del usuario ni se copió su implementación.
- [Chrome sidePanel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) y [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging): APIs utilizadas por nuestra extensión y host.
- [Impeccable](https://github.com/pbakaus/impeccable): referencia de exploración y revisión visual. La composición de Craft y sus tarjetas son propias; no se importó código ni marca.
- BrowserSkill: el nombre no permitió identificar inequívocamente un repositorio o instalable público. No se afirma compatibilidad con un contrato no inspeccionado.

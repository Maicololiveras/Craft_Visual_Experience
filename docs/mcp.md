# MCP Browser y Craft Studio

Craft incluye un servidor MCP stdio y una MCP App interactiva. En Pi se instala así:

```sh
pi install npm:pi-mcp-adapter
pi install git:github.com/Maicololiveras/Craft_Visual_Experience
```

Tras `/reload`, la extensión del paquete registra `craft_browser` de forma lazy, fija `CRAFT_PROJECT` al proyecto de la sesión y escucha automáticamente los eventos de selección/comentarios. El agente descubre un conjunto deliberadamente pequeño. `craft_review` queda marcado como `visibility: ["app"]`: la UI puede guardar clicks y el host no se lo presenta al modelo.

| Herramienta | Función |
|---|---|
| `craft_studio` | Muestra cards, vistas, comentarios y aprobación humana mediante MCP Apps |
| `craft_project` | Explora el proyecto, consulta sesión/workflow y comprueba alcance |
| `craft_design` | Genera direcciones, pantallas y contrato de implementación con el binario Go |
| `craft_browser` | Abre una ventana aislada visible, conserva su sesión entre llamadas, inspecciona DOM/texto, ejecuta acciones y captura evidencia; conserva el modo headless |
| `craft_finding` | Registra hallazgos del agente ligados a vista y evidencia |
| `craft_compare` | Compara capturas aprobadas y reales dentro del proyecto |

El flujo visual es `shape → craft_studio → elección humana → screens → comentarios → nueva revisión → aprobación humana → implementation`. El agente nunca selecciona ni aprueba por la persona. Los clicks de navegación automatizada solo aceptan el vocabulario permitido por `adapters/browser_session.mjs`; no ejecutan JavaScript arbitrario ni salen del origen registrado.

`craft_studio` declara `ui://craft-visual-experience/studio.html` con MIME `text/html;profile=mcp-app`. Un host compatible la muestra dentro de la conversación y devuelve las acciones como llamadas de herramienta. Si el host no renderiza MCP Apps, conserva el resultado estructurado y se puede usar Craft Studio para Chrome/Edge como superficie completa.

`mcp.json` sirve como configuración de checkout para otros clientes. Como las rutas relativas dependen del cliente, fuera de Pi es preferible configurar la ruta absoluta de `mcp/craft-mcp.mjs` y definir `CRAFT_PROJECT` explícitamente.

## Límites

### Navegador visible y persistente

Instala Playwright 1.48+ en el proyecto y su Chromium (`npm install -D playwright` y `npx playwright install chromium`). Registra las vistas HTTP en `.craft/session.json` y mantén encendido el servidor de la aplicación. Después invoca `craft_browser` con estos argumentos, en orden:

```json
{"action":"open","mode":"visible","directionId":"focus","viewId":"home"}
```

```json
{"action":"act","viewport":{"width":390,"height":844},"steps":[{"action":"fill","selector":"#name","text":"Prueba"},{"action":"click","selector":"#save"},{"action":"expect-text","selector":"#status","text":"Guardado"},{"action":"capture"}]}
```

```json
{"action":"inspect"}
```

```json
{"action":"close"}
```

Usa los IDs y selectores reales del proyecto. La ventana aparece en el equipo que ejecuta el MCP; un servidor remoto sin escritorio no la muestra en el equipo del usuario. La persona puede hacer click en esa ventana mientras está abierta. Coordina los turnos de interacción para que no coincidan con acciones del agente.

Cada apertura usa un perfil temporal y un contexto nuevo, sin conectarse al Chrome personal ni importar cookies/historial. El MCP serializa sus operaciones. Las peticiones HTTP se limitan a los orígenes de las vistas de la dirección; se admiten hasta ocho pestañas y WebSockets del mismo conjunto de orígenes registrados. No se expone ejecución de JavaScript arbitrario. `inspect` devuelve título, URL, viewport y texto del DOM acotado; no devuelve HTML completo ni campos de contraseña. La revisión se comprueba antes de nuevas acciones: si cambia, hay que reabrir la sesión. `close`, EOF y SIGINT/SIGTERM cierran Chromium; una terminación forzada por el sistema no puede garantizar limpieza.

Para CI, omite `action` o usa `"action":"run"` con `directionId` y `steps`: abre en headless, ejecuta y cierra en `finally`, como antes. `open` también acepta `"mode":"headless"` para pruebas de sesiones persistentes.

### Inicialización y previews

Las redirecciones HTTP se siguen únicamente si el destino pertenece a los orígenes registrados. Cada salto se verifica antes de enviarlo. El control de red también aplica a imágenes, scripts y fuentes.

La aplicación envía `appInfo` y `appCapabilities` en `ui/initialize`, luego `ui/notifications/initialized` antes de llamar herramientas. La prueba usa el esquema de MCP Apps 1.7.2. El recurso publica `csp.resourceDomains` derivado exclusivamente de URLs/previews registradas, sin comodines ni dominios tomados de argumentos de herramientas. Para aplicaciones externas, si el servidor cambia de puerto/origen, registra las nuevas URLs y vuelve a abrir Studio para que el host recargue su CSP. `frameDomains` permite únicamente los orígenes registrados para prototipos en iframes con sandbox. Las conexiones de red directas del recurso MCP permanecen deshabilitadas.

### Requisitos

- Node.js 20+ y Go 1.23+ para compilar. La instalación desde Git no contiene binarios precompilados: ejecuta `npm run build:native` en el checkout. El MCP detecta ese ejecutable; si no existe, usa `go run`. También acepta una ruta absoluta en `CRAFT_CODEGRAFT_BIN`. Consulta [instalación del motor](installation.md#motor-go-y-binario-local).
- Playwright/Chromium se requieren solo al invocar navegación automatizada.
- La UI web no sustituye validación nativa WPF, UIKit, Compose o TUI; sus adaptadores producen evidencia separada.
- El proyecto queda fijado al arrancar el servidor. Comparaciones y evidencia no aceptan rutas fuera de esa raíz.

## Studio local, revisión compartida e inspección incremental

Consulta [Open Design Studio](open-design-studio.md) para los contratos de v1.5: `craft_studio local`, `craft_design bind`, `craft_project feedback/resolve_comment`, control humano y `craft_browser inspect` con `since`. La UI local funciona aunque el cliente no renderice MCP Apps.

## Previsualizaciones en hosts aislados (1.7.3)

El panel MCP carga los recursos de `.codegraft/cards` mediante `craft_review` con `action: resource` y `path`. Es una acción con visibilidad `app`: el resultado visible contiene únicamente ruta, tipo y tamaño; los bytes van en `_meta["craft/resource"]` (`mimeType`, `blob` base64). El host debe conservar esos metadatos al devolver la respuesta a la app. No se requiere abrir puertos al exterior, habilitar CORS ni ampliar permisos de red del iframe.

Studio muestra las imágenes como datos y los prototipos en `srcdoc` con sandbox y una CSP que bloquea red, marcos adicionales y envío de formularios. La navegación de los prototipos determinísticos se adapta en memoria a mensajes de cambio de vista; los archivos archivados permanecen intactos. Las interacciones, estados, formularios locales, anclas y propiedades siguen funcionando. Las descargas preparadas se entregan al usuario desde el propio panel; el host debe permitir descargas.

La caché se separa por revisión y ruta, limita cuatro lecturas concurrentes, 24 entradas y 32 MiB de payload base64 una vez resueltas. Biblioteca y Referencias cargan sus imágenes al abrirse. Tanto HTTP local como MCP comprueban rutas reales dentro de cards, tipos admitidos y un máximo de 8 MiB por archivo. La visibilidad `app` es una decisión del host, no una credencial.

Si el host elimina `_meta`, prohíbe `srcdoc` o restringe las descargas, usa **Abrir Studio local** (o `craft_studio` con `{"action":"local"}`). Abre esa URL en el equipo que ejecuta el MCP. Una app externa conserva su URL registrada y puede requerir el navegador compartido; esta entrega está limitada a los recursos generados del proyecto.

La prueba `tests/mcp-embedded-flow.cjs` usa el MCP stdio real y Chromium con `sandbox="allow-scripts allow-forms allow-downloads"`, sin `allow-same-origin`, sin acceso HTTP a los recursos y con CSP restrictiva. Verifica tres cards, exploración, navegación, formularios, edición guardada, biblioteca, descarga SVG y comentarios recibidos por el agente. No sustituye una prueba de cada host o instalación del usuario.

Referencia: [CSP y CORS de MCP Apps](https://apps.extensions.modelcontextprotocol.io/api/documents/csp-and-cors.html).

## Lienzo y actualización de revisiones (1.8)

Las respuestas de Studio entregan `editableScreens` y `editableProposals` por `_meta["craft/editor"]`, exclusivo de la presentación de la app, junto al resumen normal de la sesión. El host debe conservar estos metadatos y los recursos de `_meta["craft/resource"]`. La app consulta cambios cada dos segundos sin inferencia; los cambios manuales se guardan con `craft_review edit`, en lotes de hasta 24 propiedades/componentes, y las adiciones usan `operations:[{op:"add",viewId,node}]`.

El agente no llama a acciones humanas. Consume comentarios con cursor y regenera `shape` mientras la etapa sea `directions_ready`, o `screens` después de elegir, siempre con `baseRevision` actual. El listener de Pi aplica esta distinción; otros hosts deben implementar el consumo de eventos. No se exige un proveedor de IA específico.

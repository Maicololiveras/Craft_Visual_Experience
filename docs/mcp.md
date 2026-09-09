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
| `craft_browser` | Recorre vistas HTTP registradas con clicks, campos, teclas, assertions y capturas acotadas |
| `craft_finding` | Registra hallazgos del agente ligados a vista y evidencia |
| `craft_compare` | Compara capturas aprobadas y reales dentro del proyecto |

El flujo visual es `shape → craft_studio → elección humana → screens → comentarios → nueva revisión → aprobación humana → implementation`. El agente nunca selecciona ni aprueba por la persona. Los clicks de navegación automatizada solo aceptan el vocabulario permitido por `adapters/browser_review.mjs`; no ejecutan JavaScript arbitrario ni salen del origen registrado.

`craft_studio` declara `ui://craft-visual-experience/studio.html` con MIME `text/html;profile=mcp-app`. Un host compatible la muestra dentro de la conversación y devuelve las acciones como llamadas de herramienta. Si el host no renderiza MCP Apps, conserva el resultado estructurado y se puede usar Craft Studio para Chrome/Edge como superficie completa.

`mcp.json` sirve como configuración de checkout para otros clientes. Como las rutas relativas dependen del cliente, fuera de Pi es preferible configurar la ruta absoluta de `mcp/craft-mcp.mjs` y definir `CRAFT_PROJECT` explícitamente.

## Límites

- Node.js 20+ y Go 1.23+ para compilar. La instalación desde Git no contiene binarios precompilados: ejecuta `npm run build:native` en el checkout. El MCP detecta ese ejecutable; si no existe, usa `go run`. También acepta una ruta absoluta en `CRAFT_CODEGRAFT_BIN`. Consulta [instalación del motor](installation.md#motor-go-y-binario-local).
- Playwright/Chromium se requieren solo al invocar navegación automatizada.
- La UI web no sustituye validación nativa WPF, UIKit, Compose o TUI; sus adaptadores producen evidencia separada.
- El proyecto queda fijado al arrancar el servidor. Comparaciones y evidencia no aceptan rutas fuera de esa raíz.

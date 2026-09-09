# Instalación

## Pi: paquete completo

```sh
pi install npm:pi-mcp-adapter
pi install git:github.com/Maicololiveras/Craft_Visual_Experience
```

El registro `pi` de `package.json` expone `skills/` y `prompts/`. Pi administra el paquete. Para limitarlo al proyecto utiliza `pi install -l git:github.com/Maicololiveras/Craft_Visual_Experience` dentro de ese proyecto. Desde una copia local también puedes usar `pi install .`.

Reinicia o ejecuta `/reload` y utiliza `/craft-visual Tu idea`. La extensión registra `craft_browser` en `pi-mcp-adapter` con el directorio del proyecto bloqueado; el proxy carga sus herramientas solo al utilizarlas. Si el prompt o MCP no aparece, confirma que ambos paquetes están instalados en el mismo ámbito.

Para otros hosts MCP, copia `mcp.json` al proyecto o configura `node /ruta/absoluta/Craft_Visual_Experience/mcp/craft-mcp.mjs` con `CRAFT_PROJECT` apuntando al proyecto autorizado. Consulta [MCP Browser y Studio](mcp.md).

## Motor Go y binario local

La instalación desde Git entrega el código fuente, no binarios precompilados. Requiere Node.js 20+ para el MCP y Go 1.23+ para compilar el motor. Sin binario, el MCP ejecuta `go run`; compilar una vez evita repetir ese arranque durante las revisiones.

Desde un checkout del repositorio, tanto en PowerShell como en Linux/macOS:

```sh
npm run build:native
pi install npm:pi-mcp-adapter
pi install .
```

El comando compila para el equipo actual y coloca el ejecutable donde lo busca el MCP: `dist/codegraft-windows-amd64.exe` en Windows x64, `dist/codegraft-darwin-arm64` en macOS ARM y `dist/codegraft` en Linux. En otras arquitecturas usa `dist/codegraft` o `dist/codegraft.exe`. Recompila después de actualizar el motor.

Para usar un ejecutable situado fuera del paquete, define `CRAFT_CODEGRAFT_BIN` con su ruta absoluta antes de iniciar Pi. Los jobs `native-go` de GitHub Actions también ofrecen binarios como artefactos de cada ejecución exitosa; tras descargarlos y extraerlos, configura esa variable. Esos artefactos no son una release ni forman parte del checkout Git.

La escucha de eventos empieza automáticamente al abrir la sesión de Pi. `/craft-stop` la detiene y `/craft-listen` la reinicia; no necesitas ejecutarlo en cada arranque.

## Instalador de copia local

Alternativa para agentes que descubren carpetas de skills. Requiere Python 3.9+ y un directorio de proyecto existente. No necesitas usar ambos métodos en Pi.

```sh
git clone https://github.com/Maicololiveras/Craft_Visual_Experience.git
cd Craft_Visual_Experience
python3 scripts/install.py --project /ruta/a/mi-proyecto --host pi --dry-run
python3 scripts/install.py --project /ruta/a/mi-proyecto --host pi
```

Windows PowerShell:

```powershell
py -3 scripts/install.py --project "C:\Proyectos\MiApp" --host pi --dry-run
py -3 scripts/install.py --project "C:\Proyectos\MiApp" --host pi
```

También hay envoltorios `./install.sh --project ... --host pi` y `./install.ps1 -Project "C:\Proyectos\MiApp" -AgentHost pi`. Si la política corporativa impide scripts PowerShell, utiliza el comando Python permitido por tu entorno.

| Host | Destino relativo al proyecto |
|---|---|
| `pi` | `.pi/skills/craft-visual-experience` |
| `gentle` (predeterminado) | `skills/craft-visual-experience` |
| `codex` | `.agents/skills/craft-visual-experience` |
| `claude` | `.claude/skills/craft-visual-experience` |

La copia local instala la skill; el prompt `/craft-visual` se registra mediante el paquete Pi. Para Gentle AI, si tu versión ofrece el registro, ejecuta `gentle-ai skill-registry refresh`. La compatibilidad del registro depende de la distribución instalada; la skill sigue siendo un archivo Markdown portable.

El instalador no cambia ajustes del agente. Una instalación idéntica no se duplica. Si hay cambios locales, se detiene; `--replace` conserva una copia `*.backup-*`. Para desinstalar una copia, retira únicamente su carpeta después de conservar tus cambios. Para un paquete Pi usa su administrador de paquetes.

## Plataformas

Windows, Linux y macOS pueden ejecutar el instalador con Python. iPhone/iPad sirven para revisar la interfaz web; el agente y sus herramientas se ejecutan en un equipo compatible. No se entrega un ejecutable iOS.

## Herramientas opcionales

La generación de PNG requiere `python -m pip install -r requirements-dev.txt`. La comprobación web requiere Playwright y Chromium instalados en el proyecto donde ejecutes el script. Consulta [validación](validation.md). Ninguna de estas dependencias se instala silenciosamente.

Referencia del formato de paquetes: [documentación de Pi](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/packages.md).

## Confirmar conexión y proyecto, también en Codex

Hay tres comprobaciones distintas: la skill aparece en el host, el MCP responde y el navegador puede abrirse. El instalador `--host codex` solo copia la skill a `.agents/skills/` del proyecto. Registra además el servidor `mcp/craft-mcp.mjs` mediante la configuración MCP del host, con rutas absolutas y `CRAFT_PROJECT` apuntando a la aplicación que vas a diseñar. Usa el formato de `mcp.json` como referencia de comando y entorno; no sobrescribas la configuración completa del host con ese archivo.

Conserva los ajustes ajenos a Craft. Si usas el gestor de configuración del host, revisa el cambio y verifica que no haya modificado otras tablas. Reconecta el MCP o reinicia la sesión del host después de registrar/cambiar su entorno. Una entrada configurada no significa que las herramientas estén disponibles en una conversación que ya estaba abierta.

Pide `craft_project {"action":"status"}` y confirma `path`, `binding`, `mcp` y `engine.mode`. Studio muestra esa ruta bajo «Proyecto activo». El estado localiza el ejecutable; no prueba su ejecución ni la captura/entrada de plataformas nativas. Si no defines `CRAFT_PROJECT`, se fija el directorio de trabajo inicial. Para cambiar de proyecto configura su ruta y reconecta; no existe cambio por llamada.

`engine.mode: binary` indica un ejecutable localizado; `go-run` indica compilación al invocar el motor. Un `CRAFT_CODEGRAFT_BIN` explícito que no existe ahora produce un error accionable. Después de actualizar, recompila en el checkout instalado y reconecta. Esto no actualiza automáticamente otras copias de la skill ni instalaciones activas.

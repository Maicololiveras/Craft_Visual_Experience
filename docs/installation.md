# Instalación

## Pi: paquete completo

```sh
pi install npm:pi-mcp-adapter
pi install git:github.com/Maicololiveras/Craft_Visual_Experience
```

El registro `pi` de `package.json` expone `skills/` y `prompts/`. Pi administra el paquete. Para limitarlo al proyecto utiliza `pi install -l git:github.com/Maicololiveras/Craft_Visual_Experience` dentro de ese proyecto. Desde una copia local también puedes usar `pi install .`.

Reinicia o ejecuta `/reload` y utiliza `/craft-visual Tu idea`. La extensión registra `craft_browser` en `pi-mcp-adapter` con el directorio del proyecto bloqueado; el proxy carga sus herramientas solo al utilizarlas. Si el prompt o MCP no aparece, confirma que ambos paquetes están instalados en el mismo ámbito.

Para otros hosts MCP, copia `mcp.json` al proyecto o configura `node /ruta/absoluta/Craft_Visual_Experience/mcp/craft-mcp.mjs` con `CRAFT_PROJECT` apuntando al proyecto autorizado. Consulta [MCP Browser y Studio](mcp.md).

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

# Gentle AI y hosts

Esta es una skill estándar SKILL.md; no es un fork ni integración oficial. Gentle AI configura agentes y registra skills. Instalar la carpeta en `skills/craft-visual-experience` del proyecto permite que su registro la descubra. Tras instalar: `gentle-ai skill-registry refresh` desde el proyecto; comprobar `gentle-ai skill-registry list`. No sobrescribir `.atl/skill-registry.md` ni archivos globales del orquestador manualmente. Referencia: https://github.com/Gentleman-Programming/gentle-ai/blob/main/docs/skill-registry.md

Pi: instalar primero `npm:pi-mcp-adapter` y después este paquete. Su extensión registra en runtime el MCP `craft_browser`, limitado al `cwd` de la sesión; su herramienta `craft_studio` publica una MCP App interactiva. En hosts sin MCP Apps, el resultado textual y la extensión Chrome/Edge son el fallback. Claude Code: `.claude/skills/craft-visual-experience`; Codex: `.agents/skills/craft-visual-experience`, siempre en el proyecto elegido por el instalador. No modificar AGENTS.md ni settings.json para forzar la carga. El usuario puede invocar «Usa craft-visual-experience para…» si el host no selecciona automáticamente.

SDD: aportar brief/alternativas a exploración y diseño, implementación al alcance autorizado de apply y evidencia visual a verify. No proclamar una revisión completa de arquitectura por haber aprobado una pantalla. El orquestador conserva su autoridad.

Instalador: Python estándar en Windows/Linux/macOS; verifica payload y evita sobreescribir una skill diferente. `--replace` conserva backup. `--dry-run` muestra destino. No instala Gentle AI, Pi, extensiones de navegador, SDKs ni credenciales.

iOS/iPadOS: no prometer instalación del runtime de agentes o Node/Python de escritorio dentro de una app iOS. Ruta soportada: usar un cliente SSH o Atajos «Ejecutar script por SSH» para ejecutar el instalador en un PC/Linux/Mac autorizado; la skill queda en ese equipo. El iPad/iPhone sirve para ideas, elección, comentarios y revisión de archivos. La prueba nativa requiere un Mac/dispositivo y herramientas apropiadas. No es un instalador nativo de iOS.

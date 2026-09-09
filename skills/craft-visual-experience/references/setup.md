# Estado de instalación y proyecto

La copia de esta skill aporta instrucciones; por sí sola no instala el motor, conecta el MCP ni abre un navegador.

1. Si las herramientas están conectadas, llamar `craft_project status`. La ruta debe corresponder al proyecto que se va a editar. Studio también muestra «Proyecto activo» y el modo del motor.
2. El MCP se inicia con `node /ruta/absoluta/Craft_Visual_Experience/mcp/craft-mcp.mjs`. Su `CRAFT_PROJECT` fija el proyecto durante esa conexión; sin esa variable usa el directorio de trabajo inicial. No existe cambio de proyecto por cada llamada. Corregir el entorno del servidor y reconectar para cambiarlo.
3. En el checkout del paquete, `npm run build:native` compila Go una vez. El MCP reconoce el nombre del sistema, incluyendo `dist/codegraft-windows-amd64.exe`. Un `CRAFT_CODEGRAFT_BIN` explícito incorrecto produce error: no se sustituye silenciosamente por `go run`.
4. Pi: instalar el paquete y `pi-mcp-adapter`; recargar. Otros hosts: registrar el MCP mediante sus ajustes y reiniciar la conexión. Tener la entrada de configuración no prueba que el proceso esté adjunto a la conversación actual: comprobar una respuesta real de `craft_project status`.
5. Si el host no presenta MCP Apps, `craft_studio local` devuelve Studio en el navegador del equipo. El navegador controlado necesita Playwright y Chromium. Un servidor situado en otro equipo necesita un mecanismo de acceso autorizado; localhost se refiere al equipo del servidor.

Conservar ajustes ajenos al MCP de Craft. No reemplazar archivos de configuración completos; comparar la modificación y conservar una copia previa. No cambiar la instalación activa del usuario salvo que esté autorizado.

`status` confirma que el MCP responde e identifica el ejecutable disponible o el fallback Go; no ejecuta una prueba de navegador ni de entrada/captura nativa. Registrar esas verificaciones por separado. Si faltan herramientas, continuar con revisión de código o artefactos posibles y comunicar el límite sin inventar resultados.

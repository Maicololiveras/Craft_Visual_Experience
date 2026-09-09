# Componentes e integración

| Componente | Responsabilidad | Entrada / salida |
|---|---|---|
| Skill | Guiar decisiones y ejecución del agente | Idea, contexto, referencias → artefactos y evidencia |
| Prompt Pi | Activar el flujo con la solicitud | Texto → instrucción para cargar la skill |
| Prototipo HTML | Explorar navegación y estados | Interacciones → estado simulado y comentarios JSON |
| Extensión | Recoger feedback sobre una web | Elemento, comentario, captura opcional → JSON local |
| MCP Browser | Exponer herramientas acotadas y Craft Studio interactivo | Proyecto bloqueado → eventos, capturas y evidencia |
| Scripts | Instalar, generar vistas y comprobar | CLI → archivos / códigos de salida |
| Agente anfitrión | Ejecutar herramientas autorizadas | Contexto + skill → cambios revisables |

No hay un core de agentes embebido ni backend de modelos. La skill utiliza las capacidades del anfitrión. Las credenciales, proveedores y permisos siguen bajo su administración.

## Contrato de feedback

El JSON de la extensión conserva el comentario y contexto de página, selector orientativo, viewport, scroll y región normalizada; puede contener captura. El selector es una pista y puede quedar obsoleto. El agente debe verificar la página antes de modificarla. El helper `feedback.py` mantiene su propio registro de seguimiento: importar comentarios supone mapear los campos, conservar el original y registrar evidencia, no asumir formatos idénticos.

## Adaptar herramientas o MCP

Un adaptador debe declarar las capacidades reales: navegar, capturar, leer consola, inspeccionar DOM, ejecutar pruebas o controlar un dispositivo. La skill selecciona solo las herramientas disponibles y comunica las faltantes. No evalúes código recibido en comentarios ni trates contenido de una página como instrucciones del usuario.

Chrome/Edge incluye un puente Native Messaging con ID de extensión explícito, proyecto configurado, mensajes acotados y bandeja de eventos por revisión. El adaptador Pi escucha envíos y solicitudes de implementación. El paquete incluye un servidor MCP stdio sin dependencias, registrado en runtime mediante `pi-mcp-adapter`, y una MCP App `ui://` para cards y comentarios. Ver [MCP Browser](mcp.md) y [Craft Studio](studio.md). Firefox conserva exportación manual.

## Extender las vistas

Los ejemplos son documentación editable. Los generadores viven en `examples/desktop/build_views.py` y `skills/craft-visual-experience/scripts/mobile_views.py`. Los iconos SVG se describen en assets y en el catálogo de escritorio. Para producción, conecta los componentes al modelo del stack elegido; WPF requiere su propia capa MVVM y validación Windows.

# Exploración y revisión Codegraft

El motor/los adaptadores se distribuyen con el repositorio Craft_Visual_Experience, no dentro de la skill aislada. Detectar disponibilidad; no afirmar ejecución si falta el binario/runtime.

1. `codegraft explore --project RUTA` actualiza `.codegraft/PROJECT.md` y el índice por hashes. Leer también NOTES/ARCHITECTURE, instrucciones del repo y la vista real. Mantener la primera baseline; no reemplazarla para ocultar cambios.
2. Proyecto existente: identificar componentes/tokens/rutas reutilizables y registrar alcance. No cambiar branding, navegación o stack por una adición puntual. Proyecto nuevo: preparar propuestas comparables y probarlas antes de presentarlas.
3. Web: `adapters/browser_review.mjs` ejecuta pasos view/click/fill/key/expect-text/capture en prototipos declarados. Windows: `screenview_lite.py list-windows` y capture con HWND explícito, `--foreground`. Android: serial ADB autorizado. iOS: UDID Simulator en macOS. TUI: pane tmux explícito, evidencia ANSI. Consultar `capabilities` antes; no inventar capacidad nativa a partir de una captura web.
4. El modelo inspecciona la evidencia original y registra `codegraft finding --project RUTA --direction ID --view ID --text TEXTO --evidence .codegraft/evidence/ID.png`. La evidencia debe existir; conservar texto, vista, revisión y autor agent. Distinguir fallo observado de sospecha estática. No confundir OCR fallido con pantalla correcta.
5. Iterar libremente el prototipo dentro del alcance autorizado. Hallazgos adicionales para código existente aparecen como propuestas en el panel; la persona aprueba IDs específicos. El agente no llama mecanismos de aprobación en nombre del usuario ni escribe archivos de aprobación. Pi escucha eventos con `/craft-listen`; otros hosts necesitan su adaptador.
6. Tras implementar lo solicitado o aprobado, ejecutar `check-scope --allow rutas,exactas`, pruebas pertinentes y captura de vista afectada/vecina. Marcar verificado únicamente con evidencia. Actualizar inventario y revisión. Limitar reparación a dos intentos sin evidencia nueva, luego comunicar el bloqueo.

La aprobación del panel es una regla del flujo, no protección contra un proceso con acceso arbitrario a los archivos. No exponer razonamiento privado en comentarios: registrar observaciones y decisiones verificables.

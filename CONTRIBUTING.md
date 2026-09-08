# Contribuir

Mantén cambios pequeños y revisables. Describe el problema del usuario, el comportamiento resultante y cómo lo comprobaste. Para un cambio visual adjunta antes/después y sus dimensiones; no presentes un mock como evidencia de ejecución nativa.

Ejecuta `python scripts/validate.py`, `npm test` y `npm pack --dry-run`. Cambios en permisos de la extensión deben justificar cada permiso. No añadas telemetría ni comunicación remota implícita.

La fuente del prototipo es `skills/craft-visual-experience/assets/interactive-preview.html`; sincroniza `examples/interactive/index.html` cuando la modifiques. Conserva las instrucciones de la skill enfocadas y lleva detalles largos a referencias. No prometas validación que no se haya ejecutado.

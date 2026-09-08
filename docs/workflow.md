# De la idea a la revisión

1. **Entender.** Identificar usuario, tarea principal, plataforma, identidad, restricciones y definición de éxito. Preguntar solo lo que cambia el diseño; aprovechar decisiones existentes.
2. **Comparar.** Mostrar dos o tres bocetos con diferencias reales de jerarquía, densidad y navegación. Explicar ventajas y permitir elegir o combinar.
3. **Explorar.** Construir un prototipo navegable con contenido plausible, estados vacíos, carga, error y éxito. Incluir tamaños relevantes, teclado y movimiento reducido.
4. **Implementar.** Tras acordar dirección y alcance, adaptar componentes y contratos al stack del proyecto. Mantener el core separado de la presentación.
5. **Depurar.** Reproducir, recoger evidencia, corregir la causa y volver a verificar el escenario. Usar browser cuando esté disponible para web; herramientas nativas para escritorio/móvil.
6. **Revisar comentarios.** Conservar texto original, vincular elemento/estado/viewport y registrar decisión y evidencia antes de marcar verificado.

## Referencias de la skill

- `discovery.md`: preguntas, usuarios y plataforma.
- `visuals.md`: composición, paleta, contenido y alternativas.
- `motion-debug.md`: prototipos, movimiento y modo Debug.
- `validation.md`: evidencia, navegador y límites de emulación.
- `feedback.md`: comentarios y seguimiento.
- `integration.md`: integración con agentes y capacidades disponibles.

Se encuentran en `skills/craft-visual-experience/references/`.

## Ejemplos de solicitudes

> Diseña una app para organizar documentos. Quiero ver tres opciones minimalistas y navegar una antes de implementar.

> Adapta esta web a móvil. Pregúntame dónde validar Android y conserva la identidad actual.

> Reproduce los problemas de este JSON de comentarios, corrígelos y adjunta evidencia de cada comprobación.

## Movimiento

El ejemplo usa transformaciones y opacidad, duraciones breves y `prefers-reduced-motion`. El movimiento debe explicar un cambio de estado, conservar el foco y permitir cancelar una operación. Evitar bucles decorativos que dificulten leer o trabajar.

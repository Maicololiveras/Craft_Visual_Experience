# Prototipo previo, movimiento y Debug

Antes de implementar código de producción, entregar una previsualización navegable de la dirección elegida. Un conjunto de PNG/Excalidraw sigue siendo necesario para edición, pero no demuestra transiciones, foco, teclado ni estados. El prototipo puede usar HTML/CSS/JS o herramienta de prototipado; explicar que contiene código de demostración y datos simulados. Nunca prometer un programa real sin backend por parecerse a uno.

Adaptar `assets/interactive-preview.html` al dominio y a las vistas elegidas. Incluye navegación, estado de espera simulado, error recuperable, comentario/exportación, perfiles de anchura, variantes de disposición y panel Debug. Es un punto de partida, no una plantilla visual obligatoria. Abrirlo en navegador real para validar las interacciones cuando el entorno lo permita. Si solo se comprobó sintaxis, declararlo.

Movimiento:
- Definir duración/easing semánticos; 120–220 ms es un punto de partida del ejemplo, no una norma universal.
- Explicar continuidad o estado; no decorar cada componente ni retrasar una acción hasta acabar una animación.
- Preferir transform/opacity cuando eviten layout por frame; medir antes de afirmar fluidez.
- Interrumpir/revertir al cambiar de intención; no acumular timers ni dejar estados de carga eternos.
- Respetar prefers-reduced-motion y preferencia interna. Con movimiento reducido conservar feedback y jerarquía.
- Evitar flashes, loops ornamentales y animar tamaños que provoquen saltos de contenido sin motivo.
- Probar foco, scroll, teclado abierto, safe areas, zoom de texto y taps durante transiciones.

Dos modalidades de Debug:
1. **Prototipo:** estados, acción pulsada, pantalla, viewport y fallos simulados; etiquetar cada dato simulado. No hablar de errores reales del producto.
2. **Implementación:** conectar navegador/runtime disponible al programa real, reproducir comentario, inspeccionar DOM/estilos/consola/red y pruebas. En nativo usar herramientas del framework. No afirmar corrección con un log del prototipo.

La extensión Visual Feedback añade diagnóstico bajo demanda: overflow y controles con posibles problemas de nombre/tamaño. Son candidatos, no certificación de accesibilidad ni depurador JavaScript. No recoge consola histórica ni tráfico de red de la app. El agente usa herramientas de navegador para esos pasos, según permisos disponibles.

Referencias primarias (2026-09-08):
- https://web.dev/articles/animations-guide
- https://www.w3.org/WAI/WCAG22/Techniques/css/C39
- https://m3.material.io/styles/motion/overview/how-it-works

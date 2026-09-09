# Lienzo editable y dirección visual · 1.8

## Producto antes que decoración

En proyectos existentes, ejecutar `explore`, leer el código de rutas/componentes/tokens y abrir la aplicación autorizada con `craft_browser` o el adaptador nativo disponible. Capturar el estado de partida y registrar qué es evidencia y qué es inferencia en `.codegraft/PROJECT.md`. Una captura informa el diseño; no se convierte automáticamente en capas ni demuestra que el código fue entendido. Conservar tareas, estados, navegación y lenguaje de producto fuera del cambio solicitado.

En proyectos nuevos, fijar usuario, tarea principal, contenido realista y stack si ya está elegido. Diferenciar la verdad del producto (qué hace, datos y acciones) de su presentación (jerarquía, tipografía, ritmo, distribución). Elegir el énfasis de la superficie: convencer, operar, leer o experimentar. No convertir todos los productos en dashboards ni usar métricas o testimonios inventados como hechos.

Producir tres propuestas comparables, con el mismo contenido y plataforma pero estructuras distintas. Una propuesta puede priorizar lectura editorial, otra exploración espacial y otra acceso directo a tareas cuando eso corresponda al producto. Justificar ventaja/coste; cambiar solamente colores no basta. Los arquetipos predeterminados de `shape` son un punto de partida determinístico, no sustituyen una composición específica del encargo.

Crear cada propuesta en `directions[].proposal.scene`. Para una infografía, estructurar argumento, datos con procedencia, títulos, grupos, formas e imágenes; evitar convertirla en una lista de tarjetas genéricas. Usar tamaños, contraste, alineación y espacio para marcar jerarquía. Revisar visualmente antes de ofrecer la elección. Imágenes generadas/importadas complementan la composición; mantener texto y controles como nodos editables.

Esta separación entre intención de producto, dirección visual y verificación está informada por el proyecto abierto [Impeccable](https://github.com/pbakaus/impeccable/tree/cd12f8660e2dde57b9615c8a6b8ea674101f9cfc), consultado el 9 de septiembre de 2026. Craft usa su propio contrato y motor; no incorpora el runtime, launcher ni detectores de Impeccable, ni requiere su instalación. No presentar esta adaptación de criterios como equivalencia completa entre herramientas.

## Contrato de escena

El agente escribe JSON. Go valida y genera HTML/CSS/JavaScript y SVG; el navegador edita ese documento. Para las tres propuestas, `proposal.id` siempre es `proposal`. Tras elegir, enviar todas las vistas con IDs propios y `scene` en cada vista. Las especificaciones antiguas sin escena siguen usando el inspector limitado de plantilla.

Ejemplo de una propuesta dentro de una dirección:

```json
{
  "id": "focus",
  "title": "Editorial cálido",
  "archetype": "focus",
  "description": "La historia y la tarea principal tienen prioridad.",
  "tradeoff": "Menos información simultánea.",
  "proposal": {
    "id": "proposal",
    "title": "Inicio",
    "headline": "Café de origen",
    "primary": "Ver carta",
    "scene": {
      "width": 1200,
      "height": 1000,
      "background": "#F6F0E4",
      "nodes": [
        {"id":"hero","type":"group","name":"Presentación","style":{"x":48,"y":120,"width":1104,"height":500}},
        {"id":"headline","parent":"hero","type":"text","name":"Título","text":"Café de origen","style":{"x":0,"y":20,"width":580,"height":180,"fontSize":64,"fontFamily":"Georgia","color":"#30251C"}},
        {"id":"primary","parent":"hero","type":"button","name":"Ver carta","text":"Ver carta","style":{"x":0,"y":280,"width":200,"height":56,"padding":16,"background":"#30251C","color":"#F6F0E4","radius":12}}
      ]
    }
  }
}
```

Este fragmento ilustra el contrato, no una propuesta terminada. Componer las tres direcciones completas del producto. Los IDs se mantienen entre revisiones; no usar el índice de una fila como identidad de un objeto que se reordena.

- Tipos: `group`, `text`, `rect`, `ellipse`, `image`, `button`, `input`.
- `parent`: ID de un grupo. Coordenadas `x/y` relativas a él. No se permiten ciclos ni más de 12 niveles.
- Lienzo: ancho 240–3840, alto 160–8000, hasta 240 nodos. IDs: letras minúsculas/dígitos/guiones, 2–49 caracteres, primer carácter letra; no usar IDs reservados del runtime.
- Estilo: `x`, `y`, `width`, `height`, `fontSize` (8–96), `fontFamily`, `fontWeight` (100–900), `color`, `background`, `opacity` (0–100), `padding`, `radius` (0–64), `order` (−1000–1000), `hidden`, `locked`. Colores hex de seis dígitos. Fuentes locales: serif, sans-serif, monospace, Georgia, Arial, Verdana, Trebuchet MS.
- Imagen: `referenceId` de una referencia existente y `text` como descripción alternativa. El binario incluye los bytes; el agente nunca repite base64. Importar desde cualquier generador o usar `craft_assets generate_image` con configuración y créditos propios. Se edita posición/tamaño/opacidad; una foto no se descompone en objetos vectoriales.
- Botón: `target` apunta al ID de otra vista del mapa. Sin destino abre un formulario de ejemplo. El campo `input` admite escritura. Esto es comportamiento de prototipo: el agente todavía debe implementar los efectos de negocio reales después de aprobación.
- TUI usa contenido de terminal y ANSI. No enviar `scene` ni propiedades de píxeles para una TUI. Validar el programa de terminal real.

## Iteración humana y agente

1. `shape` → `craft_studio`: la persona puede abrir **Editar y comentar** sin elegir todavía. Mueve/redimensiona nodos, edita texto con doble clic, añade texto/formas/grupos/imágenes y usa la jerarquía para ocultar o recuperar capas.
2. **Guardar cambios** publica `design.edited` y una revisión nueva. No invoca al modelo. **Enviar comentarios** publica `feedback.submitted`; el consumidor de eventos activo decide cuándo trabajar. Pi usa el listener del paquete; otros agentes leen `craft_project feedback` con cursor. La UI no contiene un modelo autónomo.
3. En `directions_ready`, aplicar comentarios a la propuesta y ejecutar `shape` con `baseRevision` actual. Después de `direction.selected`, enviar el mapa completo con `screens`. El primer screen debe ser la evolución de la propuesta elegida: el motor traslada allí sus ediciones. Mantener sus IDs y copiar componentes comunes a las demás vistas según corresponda.
4. `shape`/`screens` conservan las propiedades humanas por ID, incluso si el agente envía valores distintos, y los nodos añadidos manualmente. Las propiedades base no editadas sí pueden evolucionar. Mantener grupos y coordenadas de sus descendientes editados. No retirar una vista editada ni cambiar el tipo de una capa editada; resolverlo explícitamente.
5. Un comentario explícito puede pedir cambiar una propiedad que antes se editó manualmente. Leer el estado completo de esa vista y preparar una especificación con las demás propiedades preservadas; usar `resetElements:true` únicamente cuando esa petición autorice el cambio. Nunca reiniciar todas las ediciones para facilitar una regeneración. El indicador se consume.
6. Incluir `baseRevision` en cada regeneración. Si queda obsoleta, refrescar y volver a aplicar los cambios sobre la versión actual. Studio retiene cambios locales sin guardar cuando llega una revisión; al guardarlos comprueba la identidad/tipo de las capas antes de aplicarlos. Un conflicto incompatible permanece visible para resolverlo.
7. **Aprobar y seguir** corresponde a las vistas completas. Elegir una propuesta no autoriza implementación. Tras aprobación, `implementation` genera el MD del stack. Traducir el lienzo a componentes y layouts propios del stack, con teclado, accesibilidad, estados y comportamiento real; no copiar posiciones absolutas como solución responsive universal.

## Fidelidad y consumo

HTML/CSS es la referencia interactiva. SVG conserva grupos, texto y formas de la escena; sus saltos de línea usan métricas aproximadas y no garantizan identidad de píxeles con Chromium. PNG captura el HTML. Los documentos legados sin escena mantienen su SVG de resumen. Comprobar ambas salidas cuando se entrega un SVG.

Conservar artefactos locales y usar IDs/cursor. Pedir la imagen únicamente para decisiones visuales. Edición, arrastre, zoom, renderizado, exportación y actualización de Studio no llaman al modelo; el JSON de capas viaja en metadatos de app. El modelo consume contexto al diseñar, interpretar referencias/comentarios o revisar evidencia; las imágenes de proveedores pueden tener coste. No prometer cero tokens para la tarea completa.

Antes de presentar: recorrer las acciones principales del prototipo, inspeccionar recortes/solapes/texto largo, verificar jerarquía y anclajes, y comparar la versión regenerada con las propiedades humanas. Tras implementar: abrir el destino real y validar con el adaptador adecuado. Un lienzo web no prueba una aplicación nativa.

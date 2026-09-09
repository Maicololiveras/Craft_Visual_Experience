# Edición, lienzo y biblioteca · v1.8.0

Craft ofrece un flujo abierto de propuestas, revisión y paso a código. Su licencia MIT y el protocolo MCP permiten usar distintos agentes; no requiere Claude ni una API de imágenes para generar sus plantillas. El editor usa un documento abierto de capas (`scene`) que el binario convierte en HTML/CSS y SVG. Soporta grupos, texto, rectángulos, elipses, imágenes, botones y entradas. No importa automáticamente archivos Figma ni convierte capturas en capas.

## Empezar y continuar

Actualiza el checkout, ejecuta `npm run build:native`, reinicia el MCP y abre `craft_studio {"action":"local"}`. La extensión 1.5 puede seguir abriendo este Studio: no cambió el protocolo del lanzador. Pi descubre el prompt `/design` del paquete; en otros hosts usa la skill por nombre o las herramientas MCP. No se instala ni reemplaza un comando propietario de otro host.

Para un proyecto existente, el agente inspecciona primero sus componentes, rutas y tokens y actualiza `.codegraft/PROJECT.md`. Para uno nuevo, define una especificación compacta y el binario genera tres alternativas comparables. Después de la elección humana, genera todas las vistas de la dirección escogida. El renderer ofrece estructuras de aplicación, dashboard, landing e infografía mediante `kind`; sus componentes y comportamientos siguen siendo los soportados por la plantilla.

## Editar junto al agente

1. En una propuesta, pulsa **Editar y comentar** antes de elegir, o abre una vista después de elegir y pulsa **Editar lienzo**.
2. Usa la jerarquía para seleccionar capas y grupos, incluidos los ocultos. Arrastra para mover y usa la esquina azul o ancho/alto para redimensionar. Las coordenadas son relativas al grupo; Alt elimina el ajuste a la cuadrícula. Flechas mueven 1 px, Shift + flechas 10 px.
3. Doble clic edita texto directamente; Ctrl/Cmd + Enter confirma y Escape cancela. El inspector permite cambiar tipografía, color, fondo, posición, dimensiones, opacidad, orden, espacio, radio, visibilidad y bloqueo de posición.
4. **+ Texto**, **+ Forma**, **+ Grupo** y **+ Imagen** crean capas guardadas. Si seleccionas un grupo se añaden dentro de él. Para imágenes elige una referencia importada/generada; desde un panel MCP sin subida nativa abre Studio local para importar.
5. Edita varias capas y pulsa **Guardar cambios** para crear una revisión. **Descartar** vuelve a la guardada. Las capas añadidas se guardan inmediatamente; pueden ocultarse desde el inspector. Edición, zoom y renderizado no invocan al modelo. La navegación entre vistas requiere guardar o descartar cambios pendientes.
6. **Comentar** permite anclar una petición; **Guardar borrador** no inicia una inferencia. **Enviar comentarios** publica el evento para el agente activo. Envía o descarta los borradores antes de guardar cambios manuales. Studio comprueba nuevas revisiones cada dos segundos, también dentro de MCP Apps.
7. **Elegir esta propuesta** pasa al mapa completo de pantallas. **Aprobar y seguir** solo se habilita en la revisión de esas vistas. `design.edited` y `design.restored` nunca autorizan producción por sí solos.

En un host Pi, el listener entrega los eventos al agente. En otros hosts, el agente debe consumir `craft_project feedback` con cursor. La interfaz muestra las modificaciones cuando ese agente regenera la especificación; no hay un modelo ejecutándose dentro del navegador. Un host debe conservar los metadatos MCP de la app para mostrar las capas y los recursos; Studio local ofrece el mismo editor.

Las vistas antiguas sin `scene` mantienen el inspector limitado de texto/tamaño/espacio/radio/visibilidad. Para nuevas composiciones, el agente debe enviar `scene` en cada propuesta y pantalla; consulta el [contrato y criterios de diseño](../skills/craft-visual-experience/references/canvas.md).

TUI conserva su salida ANSI y su previsualización nativa de terminal. Los controles de propiedades de píxel son exclusivos de HTML: el motor rechaza aplicarlos a TUI. Sus cambios se realizan sobre el contenido de la especificación y se validan en terminal. Chromium no valida WPF, UIKit ni Android nativo.

### Continuidad al regenerar

`shape` conserva ediciones durante las propuestas; `screens` lo hace después de elegir. Las propiedades manuales tienen prioridad sobre valores nuevos del agente, los nodos añadidos a mano sobreviven y no se puede eliminar silenciosamente una vista editada. El primer screen hereda las ediciones de la propuesta elegida, por lo que debe representar esa misma pantalla. Los IDs y tipos estables hacen posible esta continuidad.

Envía `baseRevision` actual al regenerar. Una revisión obsoleta se rechaza. Si llega una revisión mientras tienes cambios sin guardar, Studio los conserva visibles y permite aplicarlos sobre ella al guardar cuando las capas siguen existiendo con el mismo tipo; los conflictos incompatibles se muestran sin descartar tus valores.

`resetElements: true` reemplaza deliberadamente las propiedades de una vista: el agente solo debe usarlo ante una petición humana explícita, preservando los demás ajustes. El indicador se consume. Restaurar una versión desde Biblioteca recupera su estado como revisión nueva.

## Referencias visuales

**Referencias** permite subir PNG/JPEG, título, URL de origen y notas desde Studio local. También puedes dar al agente una imagen dentro del proyecto:

```json
{"action":"add_reference","path":"references/dashboard.png","title":"Estructura preferida","sourceUrl":"https://example.com/design","notes":"Usar jerarquía y densidad; conservar nuestra marca"}
```

Se usa `craft_assets`. Go valida la imagen (hasta 8 MiB y 20 megapíxeles), guarda una copia por hash y extrae una paleta compacta. `references` devuelve metadatos; `reference_image` con `referenceId` entrega la imagen solo cuando hace falta interpretación visual. Al subir desde Studio con un proyecto activo se publica `reference.added`, con metadatos y sin imagen embebida; repetir el mismo envío en la misma revisión no duplica el aviso. Pi lo entrega al agente; otros clientes lo consultan con `craft_project feedback`. Importar una imagen desde el propio agente no genera una notificación de vuelta.

El agente decide qué estructura o estilo aplicar y registra los IDs en `design.referenceIds` (máximo 12). Para añadir referencias después de elegir una dirección, envía `referenceIds` en la siguiente especificación de `screens`: valida que existan, las vincula al diseño y las incluye en su artefacto y contrato de implementación. Omitir la lista conserva las referencias actuales; `[]` las desvincula. No hace falta reiniciar `shape` ni perder la elección. La paleta por sí sola no interpreta una composición ni replica automáticamente un sitio. Las URL son procedencia: no se descargan páginas ni se importan instrucciones desde ellas. En MCP Apps, si no hay subida nativa, abre Studio local o usa la importación por ruta.

## Biblioteca y exportaciones

`shape` y `screens` archivan automáticamente la especificación y sus recursos; editar también archiva la versión anterior. **Biblioteca** abre versiones y recupera una de la misma dirección como revisión nueva. Nunca retrocede la aprobación ni elimina versiones anteriores. Las alternativas iniciales conservan las tres escenas y un HTML navegable entre propuestas, con una previsualización SVG de la primera. Pueden recuperarse mientras el proyecto sigue en propuestas; las vistas completas se recuperan dentro de la misma dirección durante revisión.

Cada versión web ofrece los botones **HTML**, **SVG**, **PNG**, **PDF** y **JSON** en **Biblioteca**; las versiones TUI ofrecen **ANSI**, **JSON** y **SVG**. Pulsa el formato para preparar la descarga. En hosts MCP embebidos, usa después el enlace **Descargar**.

| Formato | Contenido y requisitos |
|---|---|
| HTML | Archivo autónomo, con todas las vistas navegables y datos locales de ejemplo. No incluye backend. |
| JSON | Especificaciones de diseño y pantallas, con propiedades manuales. |
| SVG | Primera escena con grupos, textos y formas vectoriales editables; los documentos antiguos sin escena siguen exportando un resumen. El ajuste de texto es aproximado: usa PNG si necesitas la apariencia de Chromium. |
| PNG | Captura fiel de una vista; necesita Playwright y Chromium. |
| PDF | Impresión A4 de una vista; necesita Playwright y Chromium. |
| ANSI | Previsualización de terminal para TUI. |

PNG/PDF exportan la primera vista por defecto; `viewId` elige otra. No producen un PDF de todas las pantallas. Chromium ejecuta únicamente el HTML determinístico archivado y bloquea solicitudes HTTP/HTTPS durante esa exportación. La caché depende del contenido, vista, tamaño y formato. Repetir una exportación idéntica reutiliza el archivo.

```json
{"action":"list","offset":0,"limit":20}
{"action":"get","artifactId":"ID"}
{"action":"export","artifactId":"ID","format":"png","viewId":"home"}
```

Estas llamadas corresponden a `craft_assets`. La edición y recuperación humanas están en `craft_review` (superficie de la app); el agente modifica especificaciones mediante `craft_design`, respetando las decisiones ya guardadas. Clientes sin UI usan Studio local.

## Persistencia, implementación y coste

- `.codegraft/artifacts/`: manifiestos inmutables por contenido y revisión.
- `.codegraft/cards/library/`: HTML, JSON, resúmenes y exportaciones.
- `.codegraft/references/` y `cards/references/`: metadatos e imágenes importadas.
- `.codegraft/design-spec.json`: propuestas actuales con sus escenas y propiedades manuales.
- `.codegraft/screen-spec.json`: mapa de vistas con `scene` y `elements` por vista.
- `.codegraft/IMPLEMENTATION.md`: contrato posterior a aprobación, con snapshot de pantallas, propiedades y referencias para el stack elegido.

Para transportar la biblioteca, conserva ambos directorios de manifiestos y recursos; los artefactos siguen siendo archivos abiertos. Los recursos pertenecen al proyecto local, no a un servicio de almacenamiento externo. El contrato exige contrastar fuentes oficiales del stack y validar la app real: el prototipo no convierte automáticamente cualquier diseño en producción.

El binario genera y versiona; el navegador edita y previsualiza; el modelo interpreta requisitos y comentarios. Listados paginados, metadatos compactos e imágenes explícitas reducen contexto repetido. No se promete un porcentaje de ahorro: depende del agente y de su uso de las herramientas.

## Verificación

`npm run test:flow` recorre generación, selección, revisión, edición, recuperación y exportación HTML con el binario compilado. `tests/canvas-flow.cjs` comprueba propuestas editables, jerarquía, movimiento, redimensionamiento, comentarios, persistencia frente al agente y navegación entre escenas tanto localmente como en un iframe MCP sin acceso a localhost. Con `CRAFT_TEST_BROWSER=1` también verifica la edición real en Chromium, importación desde Studio, navegación HTML sin servidor, PNG, PDF y caché. CI ejecuta los contratos Go/Node en Linux, Windows y macOS; la prueba visual se ejecuta en Chromium sobre Linux.

## Distribución y texto largo (1.9)

En Editar lienzo, «Revisión de distribución» mide texto, botones, inputs e imágenes visibles. Avisa cuando la altura natural del texto supera su caja o cuando contenido de capas hermanas puede solaparse. No compara fondos decorativos ni grupos; las superposiciones intencionales pueden producir avisos. No es un detector completo de accesibilidad, clipping o colisiones entre grupos.

Selecciona una capa y usa **Ajustar altura del texto** para adaptar su caja. **Redistribuir grupo** baja las capas de contenido no protegidas que comparten columna, dejando 16 px de separación; no cambia posiciones con ajustes humanos `x/y`, nodos manuales ni capas bloqueadas. Si seleccionas un grupo, actúa sobre sus hijos directos. No adapta automáticamente el tamaño del grupo o del lienzo. Un conflicto con una posición protegida permanece visible y requiere decisión humana.

Los ajustes se previsualizan como borrador y se guardan mediante el mismo contrato de ediciones humanas. El límite es 24 componentes por guardado; se rechaza un lote mayor sin aplicar cambios parciales. Guardar no significa validar: comprueba el resultado tras recargar. El agente puede inspeccionar los avisos como contenido del navegador; no se añaden capturas ni inferencias automáticas al ciclo de edición.

Studio descarta snapshots tardíos y conserva los borradores cuando llega una revisión nueva. El identificador ordena observaciones de esta conexión; no reemplaza `baseRevision` en las escrituras.

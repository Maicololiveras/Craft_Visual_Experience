# Edición y biblioteca · v1.6.1

Craft ofrece un flujo abierto de propuestas, revisión y paso a código. Su licencia MIT y el protocolo MCP permiten usar distintos agentes; no requiere Claude ni una API de imágenes para generar sus plantillas. El editor tiene controles acotados, no es un lienzo de diseño arbitrario.

## Empezar y continuar

Actualiza el checkout, ejecuta `npm run build:native`, reinicia el MCP y abre `craft_studio {"action":"local"}`. La extensión 1.5 puede seguir abriendo este Studio: no cambió el protocolo del lanzador. Pi descubre el prompt `/design` del paquete; en otros hosts usa la skill por nombre o las herramientas MCP. No se instala ni reemplaza un comando propietario de otro host.

Para un proyecto existente, el agente inspecciona primero sus componentes, rutas y tokens y actualiza `.codegraft/PROJECT.md`. Para uno nuevo, define una especificación compacta y el binario genera tres alternativas comparables. Después de la elección humana, genera todas las vistas de la dirección escogida. El renderer ofrece estructuras de aplicación, dashboard, landing e infografía mediante `kind`; sus componentes y comportamientos siguen siendo los soportados por la plantilla.

## Editar junto al agente

1. Abre una vista en Studio y pulsa **Editar propiedades**.
2. Señala un elemento o selecciónalo en el inspector. Puedes cambiar texto, tamaño de letra, espaciado, radio y ocultarlo. El selector permite recuperar elementos ocultos.
3. La previsualización cambia inmediatamente en el navegador. **Guardar cambios** persiste una nueva revisión; **Descartar** vuelve a la guardada. Esas operaciones no invocan al modelo.
4. Alterna a **Interactuar** para probar controles o a **Comentar** para pedir cambios al agente. Envía o descarta los borradores antes de guardar propiedades.
5. El agente recibe `design.edited` o `design.restored`; debe conservar esos cambios y revisar el prototipo. Ninguno de esos eventos autoriza producción. **Aprobar y seguir** sigue siendo una decisión humana.

Los cambios llevan revisión, dirección, vista y elemento. Una revisión antigua se rechaza. Solo se edita durante una revisión activa; termina el ciclo de comentarios pendiente antes de editar. El HTML es la referencia de estilos; las tarjetas SVG resumen el contenido y no reproducen cada propiedad de píxel. Para una imagen fiel usa PNG.

TUI conserva su salida ANSI y su previsualización nativa de terminal. Los controles de propiedades de píxel son exclusivos de HTML: el motor rechaza aplicarlos a TUI. Sus cambios se realizan sobre el contenido de la especificación y se validan en terminal. Chromium no valida WPF, UIKit ni Android nativo.

### Continuidad al regenerar

Desde 1.6.1, `craft_design screens` conserva las propiedades existentes por ID de vista y elemento, y combina las propiedades que el agente envía. No es necesario repetir todo el estado del inspector. Envía `baseRevision` en la especificación para rechazar trabajo sobre una revisión obsoleta. Para reemplazar deliberadamente todas las propiedades de una vista usa `resetElements: true` en esa vista; el indicador se consume y no se arrastra a revisiones posteriores.

Si cambia el contenido base de una fila o campo con propiedades editadas, se exige una asignación explícita de sus propiedades; si se elimina ese control, usa el reinicio de propiedades para esa vista y conserva explícitamente las restantes. Esto evita trasladar silenciosamente un ajuste a otro elemento. Recuperar una versión desde Biblioteca sigue restaurando exactamente sus propiedades.

## Referencias visuales

**Referencias** permite subir PNG/JPEG, título, URL de origen y notas desde Studio local. También puedes dar al agente una imagen dentro del proyecto:

```json
{"action":"add_reference","path":"references/dashboard.png","title":"Estructura preferida","sourceUrl":"https://example.com/design","notes":"Usar jerarquía y densidad; conservar nuestra marca"}
```

Se usa `craft_assets`. Go valida la imagen (hasta 8 MiB y 20 megapíxeles), guarda una copia por hash y extrae una paleta compacta. `references` devuelve metadatos; `reference_image` con `referenceId` entrega la imagen solo cuando hace falta interpretación visual. Al subir desde Studio con un proyecto activo se publica `reference.added`, con metadatos y sin imagen embebida; repetir el mismo envío en la misma revisión no duplica el aviso. Pi lo entrega al agente; otros clientes lo consultan con `craft_project feedback`. Importar una imagen desde el propio agente no genera una notificación de vuelta.

El agente decide qué estructura o estilo aplicar y registra los IDs en `design.referenceIds` (máximo 12). Para añadir referencias después de elegir una dirección, envía `referenceIds` en la siguiente especificación de `screens`: valida que existan, las vincula al diseño y las incluye en su artefacto y contrato de implementación. Omitir la lista conserva las referencias actuales; `[]` las desvincula. No hace falta reiniciar `shape` ni perder la elección. La paleta por sí sola no interpreta una composición ni replica automáticamente un sitio. Las URL son procedencia: no se descargan páginas ni se importan instrucciones desde ellas. En MCP Apps, si no hay subida nativa, abre Studio local o usa la importación por ruta.

## Biblioteca y exportaciones

`shape` y `screens` archivan automáticamente la especificación y sus recursos; editar también archiva la versión anterior. **Biblioteca** abre versiones y recupera una de la misma dirección como revisión nueva. Nunca retrocede la aprobación ni elimina versiones anteriores. Las alternativas iniciales se conservan como especificación de las tres direcciones con una previsualización de la primera; recuperar vistas requiere un artefacto posterior a la selección.

Cada versión web ofrece los botones **HTML**, **SVG**, **PNG**, **PDF** y **JSON** en **Biblioteca**; las versiones TUI ofrecen **ANSI**, **JSON** y **SVG**. Pulsa el formato para preparar la descarga. En hosts MCP embebidos, usa después el enlace **Descargar**.

| Formato | Contenido y requisitos |
|---|---|
| HTML | Archivo autónomo, con todas las vistas navegables y datos locales de ejemplo. No incluye backend. |
| JSON | Especificaciones de diseño y pantallas, con propiedades manuales. |
| SVG | Resumen vectorial de la primera vista. |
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
- `.codegraft/screen-spec.json`: especificación actual y `elements` por vista.
- `.codegraft/IMPLEMENTATION.md`: contrato posterior a aprobación, con snapshot de pantallas, propiedades y referencias para el stack elegido.

Para transportar la biblioteca, conserva ambos directorios de manifiestos y recursos; los artefactos siguen siendo archivos abiertos. Los recursos pertenecen al proyecto local, no a un servicio de almacenamiento externo. El contrato exige contrastar fuentes oficiales del stack y validar la app real: el prototipo no convierte automáticamente cualquier diseño en producción.

El binario genera y versiona; el navegador edita y previsualiza; el modelo interpreta requisitos y comentarios. Listados paginados, metadatos compactos e imágenes explícitas reducen contexto repetido. No se promete un porcentaje de ahorro: depende del agente y de su uso de las herramientas.

## Verificación

`npm run test:flow` recorre generación, selección, revisión, edición, recuperación y exportación HTML con el binario compilado. Con `CRAFT_TEST_BROWSER=1` también verifica la edición real en Chromium, importación desde Studio, navegación HTML sin servidor, PNG, PDF y caché. CI ejecuta los contratos Go/Node en Linux, Windows y macOS; la prueba visual se ejecuta en Chromium sobre Linux.

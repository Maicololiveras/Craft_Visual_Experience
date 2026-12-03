# ![Gentle Browser. La extensión de Gentle Shell para que tu agente use el navegador.](assets/gentle-browser.png)

Extensión de Gentle Shell para trabajar con un Chromium local desde el agente. El navegador arranca al abrir el primer espacio. Un lote puede navegar, esperar, escribir, pulsar y devolver un único cambio de estado. La extensión se distribuye bajo MIT y su ejecución usa exclusivamente APIs de Node y CDP.

## Instalar

Plataformas de distribución: Windows x64 y macOS (Intel y Apple Silicon). Necesitas Gentle Shell, Node 22.13 o posterior y Chrome, Chromium, Edge o Brave. Si el navegador está en una ubicación personalizada, configura `GENTLE_BROWSER_EXECUTABLE` con la ruta al ejecutable.

```sh
gentle-shell install git:github.com/Maicololiveras/Craft_Visual_Experience
```

Reinicia la sesión. La herramienta visible se llama `craft_browser` y puede convivir con la herramienta `browser` integrada en GPUI. Prueba `{ "action": "status" }` para consultar los espacios sin abrir Chromium. En codemode puedes invocar directamente las operaciones del ejemplo.

```js
await tools.browser_space({
  name: "docs",
  options: { allowOrigins: ["https://example.org"], headless: false }
});
return await tools.browser_run({
  name: "docs",
  steps: [
    { action: "navigate", url: "https://example.org" },
    { action: "snapshot", maxTokens: 500 }
  ]
});
```

## Un navegador visible para cada agente

Un TaskSpace es un espacio de trabajo con sus propias pestañas. Para ver a dos agentes trabajar en ventanas independientes, asigna un nombre distinto a cada tarea y abre ambos en modo temporal. Cada espacio inicia su propio Chromium con un directorio de perfil nuevo. Las pestañas de un mismo espacio comparten cookies y almacenamiento.

| Para qué lo quieres | Opciones al abrir el espacio | Qué pasa al cerrarlo |
| --- | --- | --- |
| Ver una tarea en una sesión limpia | `mode: "ephemeral", headless: false` | Se cierra Chromium y se elimina su perfil temporal |
| Conservar un inicio de sesión del agente entre tareas | `mode: "persistent", headless: false`, siempre con el mismo nombre | El perfil propio de Gentle Browser queda en disco |
| Trabajar en un navegador que abriste expresamente con CDP | `mode: "attached", endpoint: "http://127.0.0.1:9222"` | Se cierran las pestañas administradas. El navegador externo sigue abierto |

Por ejemplo, puedes darle estas instrucciones a dos agentes de Gentle Shell:

- **Agente de documentación.** «Usa `craft_browser`. Crea el espacio `docs-api` con `mode: "ephemeral"` y `headless: false`. Abre la documentación que te indique, busca la sección y déjame verla».
- **Agente de pruebas.** «Usa `craft_browser`. Crea el espacio `qa-web` con `mode: "ephemeral"` y `headless: false`. Abre la URL de pruebas y verifica el formulario».

Para mantener tu navegación personal separada, usa uno de los dos perfiles administrados. En modo `attached` el agente comparte las sesiones iniciadas en el navegador al que lo conectaste. Si trabajas con un perfil persistente, inicia sesión dentro de la ventana de ese agente.

Gentle Browser usa la identidad de sesión de Pi para separar espacios, perfiles persistentes y localizadores aprendidos. Dos agentes con sesiones distintas pueden usar el mismo nombre, incluso `default`. Para recuperar un perfil persistente, reabre la misma sesión y el mismo espacio. Los perfiles de versiones anteriores permanecen en disco; la primera apertura con el nuevo esquema crea un perfil de sesión limpio y puede requerir iniciar sesión de nuevo.

Para ahorrar contexto, usa `compact: true` en `run` cuando ya sabes qué condición comprobar. El lote omite la lectura automática final del DOM y devuelve el número de pasos terminados junto con los resultados solicitados, incluido el identificador de popup. Una captura o un snapshot explícito siguen disponibles. La captura visual inicial devuelve solo las dimensiones; la comparación final muestra una imagen.

### Confirmar que una búsqueda terminó

Envía `fill` y `press` con `key: "Enter"` dentro del mismo lote que la comprobación del resultado. Usa `waitForHeading` si conoces el encabezado, `waitForUrl` para una URL exacta o `wait` para un control propio de la página de resultados. En modo compacto, terminar con `press` solo confirma el envío de la tecla. Si hay dos botones con el mismo nombre, el error ofrece hasta tres localizadores; también puedes limitar la búsqueda con `scope` (selector CSS).

### Retomar un login en otra pestaña

1. Incluye el clic y `waitForNewTab` en el mismo lote. Usa el `pageId` devuelto para pedir `requestHuman` con motivo `login`.
2. El espacio pasa por **Pausando** mientras termina la operación en vuelo. La persona completa el acceso en la pestaña indicada y devuelve el control.
3. El agente pide `snapshot` de esa pestaña y comprueba el resultado antes de enviar otro lote. Si el popup ya se cerró, la lectura de retorno consulta la pestaña que lo abrió y devuelve su `pageId`.
4. En **Historial** de `/navegadores` o con la acción `history` puedes consultar los últimos 16 lotes del espacio abierto. Cada paso conserva su índice, operación y estado. Un paso pendiente no llegó a iniciarse. Si aparece `failed-possible-effect`, comprueba el estado del sitio antes de repetirlo. Los argumentos, resultados y errores del sitio quedan fuera del historial.

### Revisar un cambio visual en el chat

Pide al agente una revisión visual en la misma pestaña. La acción `visualReview` con `phase: "before"` fija el tamaño y guarda el punto de partida en memoria. Después del cambio, `phase: "after"` devuelve una imagen PNG en Gentle Shell, con el antes a la izquierda y el después a la derecha. Usa el mismo `viewport`: `desktop` (1280 × 800) o `mobile` (390 × 844). Se ajusta la ventana gráfica para probar el diseño responsive. Esta acción muestra el contenido visible de la página en el chat.

### Panel de navegadores

Escribe `/navegadores` en Gentle Shell o en una pestaña de agente de GPUI. El selector muestra el nombre del espacio, el origen del sitio y el estado. Incluye los espacios de otros procesos locales del usuario y los cierres recientes de la sesión actual. Desde la pestaña del agente propietario puedes seleccionar **Ver pestaña**, **Tomar control**, **Devolver al agente** o **Cerrar espacio**. El directorio local publica metadatos de estado; los campos de formularios, las capturas y los parámetros de URL quedan fuera.

Al tomar el control manual, solo la persona puede devolverlo desde el navegador, el panel o `/browser-resume`. Mientras tanto las herramientas del agente solo consultan estado. Una orden CDP ya enviada puede terminar. Si pulsas Detener, el lote comprueba la cancelación antes de iniciar el próximo paso y durante las esperas.

### Esperar el resultado de una acción

Dentro del mismo lote puedes enviar Enter y esperar una condición comprobable:

```js
return await tools.browser_run({name:"consulta",steps:[
  {action:"press",target:"Buscar",key:"Enter"},
  {action:"waitForHeading",target:"Medellín",timeoutMs:10000}
]});
```

También existen `waitForUrl` (URL exacta en la página actual) y `waitForNewTab` (detecta una pestaña con la página actual como opener que se haya abierto desde el inicio del lote y esté en un origen permitido). La detección devuelve el origen y un `pageId` que puedes usar en `requestHuman`, `snapshot` y `run`.

## Cuando el agente necesita tu ayuda

Para tareas que requieren una cuenta, pide un espacio visible desde el principio. Elige `ephemeral` para un acceso puntual o `persistent` con un nombre propio para recordar la sesión en ese equipo. Un ejemplo que puedes pegar en Gentle Shell:

> Abre un espacio visible llamado portal-trabajo con perfil persistente. Cuando el sitio pida iniciar sesión, usa requestHuman con motivo login y espera. Yo escribiré las credenciales en el navegador. Cuando te devuelva el control, comprueba que llegamos a la página esperada.

1. El agente identifica que necesita un inicio de sesión, una verificación o una decisión. Llama a `craft_browser` con `{"action":"requestHuman","name":"portal-trabajo","reason":"login"}` y termina su turno. Los demás motivos son `verification` y `decision`.
2. Gentle Browser pone la pestaña al frente y publica el motivo en Gentle Shell. Durante la solicitud, el espacio suspende el cierre por inactividad y las herramientas de ese espacio dejan de aceptar nuevas acciones, lecturas y capturas del agente.
3. Completa el paso directamente en la ventana. Pulsa **Devolver al agente** o escribe `/browser-resume portal-trabajo` en Gentle Shell. El agente recibe un nuevo turno para comprobar el resultado y continuar. Puedes consultar la solicitud con la acción `space`.

Cuando el agente solicita ayuda, el cliente interactivo muestra un diálogo. En GPUI este usa la alerta «Needs you» y, según tus preferencias, puede reproducir sonido y llamar la atención en la barra de tareas o el Dock si GPUI está en segundo plano. Mantén la sesión de Shell abierta durante el relevo. Al usar una lista de orígenes permitidos, incluye los orígenes del proveedor de identidad que necesite tu aplicación.

## Operaciones del navegador

Para interactuar, usa el nombre accesible, la referencia de un snapshot previo, por ejemplo `@1`, o `loc=` seguido del localizador. Un nombre ambiguo falla inmediatamente. Los nombres aprendidos se verifican de nuevo contra el DOM. `steps` admite `navigate`, `wait`, `click`, `fill`, `press`, `evaluate`, `snapshot`, `capture`, `screenshot`, `markdown` y `pdf`. Los pasos anteriores a un error pueden haber tenido efecto.

| Operación en codemode | Argumentos principales | Resultado |
| --- | --- | --- |
| browser_space | name, options | Páginas administradas, pestañas y propietario |
| browser_run | name, pageId, steps | Resultados solicitados y snapshot final |
| browser_snapshot | name, pageId, diff, scope, maxTokens | Nodos con referencias o cambios desde la última lectura de ese ámbito |
| browser_quick | name, pageId, kind | Markdown, ruta de PDF o ruta y dimensiones de PNG |
| browser_handoff | name, owner | Control humano o del agente. Invalida mutaciones pendientes |
| browser_learnings | name, pageId | Localizadores aprendidos para el origen actual |

El despachador `craft_browser` admite las mismas operaciones con `action` sin prefijo. También acepta `newPage`, `status` y `close`. En páginas visibles, los botones «Tomar control» y «Devolver al agente» permiten el relevo. Los artefactos de captura quedan en un directorio temporal para que el usuario pueda abrirlos después de cerrar la sesión.

## Perfiles y red

- **ephemeral** abre un proceso y perfil temporal por espacio. El TTL predeterminado es de cinco minutos de inactividad. Usa `options.ttlMs` para ajustarlo.
- **persistent** conserva los datos del perfil identificado por nombre. Dos sesiones que deban reutilizar almacenamiento deben abrir el mismo perfil sucesivamente.
- **attached** usa `options.endpoint`, por ejemplo `http://127.0.0.1:9222`, para conectarse a un Chromium que el usuario abrió con CDP. Crea pestañas propias en el perfil existente y las cierra al terminar.
- **allowOrigins** acepta orígenes HTTP(S) exactos. Se inspeccionan las cabeceras de las navegaciones Document. CSS, imágenes, fuentes y scripts se transfieren en Chromium. Las páginas reciben restricciones de conexiones y workers, que pueden afectar aplicaciones con workers o APIs en otros orígenes. El alcance es la pestaña administrada. La extensión admite JavaScript de confianza mediante evaluate.
- Los learnings se guardan por sesión y origen bajo `gentle-browser/sessions/<id>/learnings` en el directorio de datos del usuario. Se guardan el nombre, rol y localizador después de verificar el elemento. Los valores de los formularios quedan fuera del registro.

## Mediciones en Windows y macOS

Veinte repeticiones por runner con el navegador del sistema. Las latencias son medianas en milisegundos. El lote fue más rápido en Windows y más lento en el Mac Intel de esta corrida.

| Plataforma | Carga local | Lote / pasos separados | Chromium en reposo / un espacio / dos espacios |
| --- | ---: | ---: | ---: |
| Windows x64, Chrome 158 | 69,13 ms | 40,58 / 61,35 ms | 0 / 632 / 1.187 MiB |
| macOS Intel, Chrome 151 | 131,83 ms | 132,70 / 119,40 ms | 0 / 794 / 1.462 MiB |

Ambas plataformas redujeron el snapshot de 25.760 a 264 bytes al consultar el cambio del formulario. [Resultados y archivos JSON de los runners](https://github.com/Maicololiveras/Craft_Visual_Experience/actions/runs/46905368920)

## Gentle Hub

El catálogo descubre repositorios públicos mediante el topic de GitHub `gentle-shell-package` y los clasifica como extensión mediante `gentle-shell-extension`. El descubrimiento es eventual. Los keywords npm describen el paquete y el campo `pi.extensions` señala el punto de entrada para Gentle Shell. [Criterios de Gentle Hub](https://gentlemanprogramming.com/gentle-hub/#join)

### Galería visual de la sesión

Escribe `/galeria` en Gentle Shell. Abre una ventana local de la extensión, independiente de los sitios que visita el agente. Las tarjetas muestran el espacio, la sesión, el estado y el origen. Selecciona una tarjeta para ampliarla. **Ver navegador** enfoca la pestaña original, **Tomar control** espera el drenaje y **Devolver al agente** exige una lectura fresca. Escape vuelve a la galería. **Crear espacio** abre un Chromium efímero visible. El tema se elige localmente.

La galería funciona con metadatos, sin tomar capturas ni transmitir vídeo. Durante el relevo y el control humano muestra una máscara privada. La verificación posterior también mantiene el sitio oculto. Las otras sesiones siguen disponibles en el selector de metadatos `/navegadores`.

Al crear un espacio desde la sesión padre, la acción `space` acepta el `taskId` de una tarea de Gentle Agents activa en esa sesión. Solo un espacio efímero nuevo asociado a esa ejecución se libera con su evento terminal de Shell. Un turno terminado, un espacio persistente, una ventana externa y un relevo humano quedan fuera de ese cierre dirigido. Los espacios sin asociación conservan su ciclo de vida habitual.

### Visor sintético en Gentle Shell GPUI (experimental)

Arranca el anfitrión con soporte para `open_craft_fixture` y configura una misma clave aleatoria de al menos 32 caracteres en `GENTLE_CRAFT_FIXTURE_PAIRING` para GPUI y la extensión. Define `GENTLE_CRAFT_GPUI_EXECUTABLE` con la ruta al binario de ese anfitrión. La primera llamada a `craft_browser {"action":"syntheticViewer"}` abre la tarjeta. Repetirla consulta el mismo espacio. Para ver al agente escribir en la página original, usa `{"action":"syntheticViewer","kind":"writeSample"}`. Introduce el texto fijo «Gentle Shell» en el formulario de prueba. Pulsa **Tomar control**, interactúa con el formulario ficticio y pulsa **Devolver al agente**. El campo `verified` confirma que Craft obtuvo una lectura FULL estable después del relevo.

Usa solo contenido sintético. La vía de pantalla del anfitrión permanece bloqueada mientras exista la tarjeta, incluso oculta. Ciérrala desde la bandeja al terminar. La prueba admite una tarjeta protegida por usuario a la vez. Terminales, otros MCP y capturadores del sistema quedan fuera de esta protección.

### Galería nativa de una tarea (B1, prueba local)

El perfil experimental `GENTLE_CRAFT_NATIVE_GALLERY=synthetic` usa el mismo ejecutable GPUI y pairing del visor sintético. Una notificación de tarea activa de Gentle Agents habilita `craft_browser` en esa sesión. La primera llamada a `run`, `space` o `snapshot` con su `taskId` abre la tarjeta sobre la página original. Por ejemplo, `run` puede rellenar «Texto de prueba» con datos ficticios. El botón **Sesiones** abre la lista dentro de la tarjeta.

Las llamadas posteriores requieren el mismo `taskId` y nombre. `status` e `history` consultan metadatos sin crear un navegador. Este corte admite un formulario local y una sola tarea activa. El control de captura sigue siendo el del host experimental. Las pruebas de escritorio de esta revisión requieren el host fijado en el workflow nativo.

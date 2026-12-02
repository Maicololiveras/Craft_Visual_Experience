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

Hoy el nombre identifica al espacio dentro de la instancia de la extensión. Omitirlo selecciona `default`. Las llamadas de una misma instancia que usan el mismo nombre comparten el espacio. La asignación y el control de acceso por identidad de agente son una mejora propuesta. Los localizadores aprendidos actualmente se comparten por origen.

## Cuando el agente necesita tu ayuda

Para tareas que requieren una cuenta, pide un espacio visible desde el principio. Elige `ephemeral` para un acceso puntual o `persistent` con un nombre propio para recordar la sesión en ese equipo. Un ejemplo que puedes pegar en Gentle Shell:

> Abre un espacio visible llamado portal-trabajo con perfil persistente. Cuando el sitio pida iniciar sesión, usa requestHuman con motivo login y espera. Yo escribiré las credenciales en el navegador. Cuando te devuelva el control, comprueba que llegamos a la página esperada.

1. El agente identifica que necesita un inicio de sesión, una verificación o una decisión. Llama a `craft_browser` con `{"action":"requestHuman","name":"portal-trabajo","reason":"login"}` y termina su turno. Los demás motivos son `verification` y `decision`.
2. Gentle Browser pone la pestaña al frente y publica el motivo en Gentle Shell. Durante la solicitud, el espacio suspende el cierre por inactividad y las herramientas de ese espacio dejan de aceptar nuevas acciones, lecturas y capturas del agente.
3. Completa el paso directamente en la ventana. Pulsa **Devolver al agente** o escribe `/browser-resume portal-trabajo` en Gentle Shell. El agente recibe un nuevo turno para comprobar el resultado y continuar. Puedes consultar la solicitud con la acción `space`.

El aviso se entrega dentro de Gentle Shell cuando el agente lo solicita. Mantén la sesión de Shell abierta durante el relevo. Al usar una lista de orígenes permitidos, incluye los orígenes del proveedor de identidad que necesite tu aplicación.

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
- Los learnings se guardan por origen en `$XDG_DATA_HOME/gentle-browser/learnings`, con respaldo en `~/.local/share`, o en `%LOCALAPPDATA%\gentle-browser\learnings` en Windows. Se guardan el nombre, rol y localizador después de verificar el elemento. Los valores de los formularios quedan fuera del registro.

## Mediciones en Windows y macOS

Veinte repeticiones por runner con el navegador del sistema. Las latencias son medianas en milisegundos. El lote fue más rápido en Windows y más lento en el Mac Intel de esta corrida.

| Plataforma | Carga local | Lote / pasos separados | Chromium en reposo / un espacio / dos espacios |
| --- | ---: | ---: | ---: |
| Windows x64, Chrome 158 | 69,13 ms | 40,58 / 61,35 ms | 0 / 632 / 1.187 MiB |
| macOS Intel, Chrome 151 | 131,83 ms | 132,70 / 119,40 ms | 0 / 794 / 1.462 MiB |

Ambas plataformas redujeron el snapshot de 25.760 a 264 bytes al consultar el cambio del formulario. [Resultados y archivos JSON de los runners](https://github.com/Maicololiveras/Craft_Visual_Experience/actions/runs/46905368920)

## Gentle Hub

El catálogo descubre repositorios públicos mediante el topic de GitHub `gentle-shell-package` y los clasifica como extensión mediante `gentle-shell-extension`. El descubrimiento es eventual. Los keywords npm describen el paquete y el campo `pi.extensions` señala el punto de entrada para Gentle Shell. [Criterios de Gentle Hub](https://gentlemanprogramming.com/gentle-hub/#join)

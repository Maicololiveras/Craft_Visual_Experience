# Codegraft · arquitectura de Craft Visual Experience

Estado: ampliación implementada en rama `feat/codegraft-native-agent`; las pruebas locales no equivalen a validación multiplataforma. Este documento es curado; `PROJECT.md` y `project.json` se actualizan con el explorador.

## Objetivo

Construir y evolucionar interfaces web, escritorio, móvil y TUI con el agente y la persona revisando la misma evidencia. En un proyecto existente, conservar el lenguaje visual, componentes, navegación y comportamiento. Una petición para agregar un componente no autoriza rediseñar el resto.

## Lo que ya está construido

| Elemento | Código | Responsabilidad |
|---|---|---|
| Skill y referencias | `skills/craft-visual-experience/` | Descubrimiento, preservación del diseño, propuestas, revisión y límites del agente |
| Extensión Chrome/Edge | `browser-extension/chrome/` | Tarjetas de propuestas; vistas de la dirección elegida; comentarios humanos; hallazgos del agente; aprobación explícita |
| Motor Go | `engine/cmd/codegraft/`, `engine/internal/core/` | Exploración incremental, máquina de estados, render determinístico de direcciones/cards/TUI, contrato de implementación, diff visual, alcance, hallazgos y Native Messaging |
| Adaptador Pi | `extensions/craft-review.ts` | Escucha eventos persistidos y encola revisión, implementación o hallazgos aprobados; no ejecuta borradores |
| Navegador del agente | `adapters/browser_review.mjs` | Recorrido Playwright por vistas declaradas, acciones acotadas, expectativas y capturas con metadatos |
| Screenview Lite propio | `adapters/screenview_lite.py` | Windows HWND/enfoque/captura, Android ADB, iOS Simulator, TUI tmux; devuelve capacidades y evidencia |
| Bootstrap del host | `scripts/install_native_host.py` | Registra el binario Go y el adaptador para el ID de extensión/proyecto elegidos |
| Legado | `native-host/host.py`, `browser-extension/firefox/` | Host anterior como referencia de compatibilidad; Firefox conserva anotación/exportación |

## Decisión de lenguaje

Se elige **Go para el motor local** por distribución como ejecutable y una primera implementación sin dependencias externas de módulos. JavaScript sigue siendo la interfaz de extensión y la automatización de Chromium. Los adaptadores de captura mantienen APIs nativas y bibliotecas de imagen existentes. El instalador usa Python solo como bootstrap; el Native Messaging diario lo atiende Go.

Rust sigue siendo una alternativa si un perfil de rendimiento identifica un cuello de botella concreto en procesamiento de imágenes o integración nativa. No se introduce un segundo motor ahora. Go no acelera la inferencia del modelo ni la generación remota de imágenes. Medir exploración, creación de miniaturas, tiempo de captura, render y modelo separadamente.

## Datos persistentes por proyecto

| Ruta | Uso | Regla de actualización |
|---|---|---|
| `.codegraft/PROJECT.md` | Inventario legible de código, plataformas candidatas, símbolos/anclas y tokens | Regenerable por `explore` |
| `.codegraft/project.json` | Índice SHA-256 y resultados reutilizables de extracción | Actualización incremental |
| `.codegraft/baseline.json` | Primera exploración de referencia | No se reemplaza al reexplorar; iniciar nueva baseline requiere una decisión explícita |
| `.codegraft/ARCHITECTURE.md` | Explicación curada del sistema | Mantener junto con cambios arquitectónicos |
| `.codegraft/NOTES.md` | Decisiones locales, alcance y excepciones aceptadas | Edición humana/agente sin sobrescritura por explorador |
| `.codegraft/evidence/` | Capturas originales, ANSI y metadatos | Evidencia nueva por ID; no versionar datos de aplicaciones por defecto |
| `.codegraft/thumbnails/` | JPEG pequeños para el panel | Caché por hash; no reemplaza evidencia original |
| `.codegraft/findings/` | Comentarios del agente con autor, vista, revisión y hash de evidencia | Propuesta separada de aprobación |
| `.codegraft/design-spec.json` | Intención compacta y tres direcciones normalizadas | `shape` valida y normaliza; no contiene dibujo manual |
| `.codegraft/screen-spec.json` | Mapa completo de pantallas, contenido y estados | El agente cambia esta especificación entre revisiones |
| `.codegraft/cards/` | SVG de direcciones/pantallas o ANSI TUI | Regenerado por el binario, nunca por tokens de plantilla |
| `.codegraft/workflow.json` | Etapa, selección, revisión aprobada e historial | Solo transiciones válidas del motor/eventos nativos |
| `.codegraft/IMPLEMENTATION.md` | Contrato de traducción al stack y definición de terminado | Solo después de aprobar la revisión actual |
| `.craft/session.json` | Propuestas y vistas del proyecto actual | Revisión explícita al modificar diseño |
| `.craft/events/` | Entregas y aprobaciones de revisión | Archivos completos, UUID e idempotencia por contenido |
| `.craft/handled/` | Pi encoló el evento | No significa que el cambio esté implementado o verificado |

El explorador es estático y heurístico, no un compilador ni una reconstrucción visual. No puede asegurar una réplica exacta solamente leyendo el código. Requiere el runtime real, su estado y las capturas correspondientes.

## Flujo para proyecto existente

1. Leer instrucciones del repositorio y ejecutar `codegraft explore --project RUTA`.
2. Completar NOTES con tarea pedida, componentes reutilizables, tokens, comandos documentados y vistas afectadas; no ejecutar automáticamente comandos encontrados en archivos.
3. Capturar la vista existente con el adaptador real. Identificar densidad, espaciado, tipografía, navegación y estados. No sustituir el stack actual.
4. Preparar propuestas solo sobre la adición pedida, manteniendo el entorno existente. Una dirección ya elegida no necesita volver a elegirse.
5. Recorrer el prototipo, leer captura original y registrar hallazgos observables con evidencia. El agente puede iterar el prototipo dentro del alcance ya autorizado.
6. Presentar hallazgos adicionales sobre el programa actual en el panel. La persona selecciona los que quiere implementar. El agente no genera su propia aprobación.
7. Implementar lo solicitado y los IDs aprobados, comprobar `check-scope`, probar la vista afectada y una vecina y registrar evidencia. Un cambio fuera de alcance exige revisión del diff; no se borra ni modifica la baseline para ocultarlo.
8. Actualizar inventario y revisión del prototipo; separar enviado, aprobado, implementado y verificado. La versión actual registra enviado/aprobado; la evidencia de implementación/verificación se documenta con el flujo de feedback de la skill.

## Flujo para proyecto nuevo

El agente entrega un `design.json` compacto → `shape` produce exactamente tres alternativas comparables → la persona elige y el motor persiste `direction.selected` → el agente entrega `screens.json` → `screens` produce todas las cards de la revisión → persona/agente comentan → `feedback.submitted` abre la siguiente revisión o `design.approved` la congela → `implementation` crea el contrato del stack → implementación → captura real y `compare` → validación. Las tarjetas son evidencia de dirección visual, no prueba suficiente del funcionamiento.

Estados válidos: `discovered → directions_ready → direction_selected → reviewing ↔ changes_requested → design_approved → implementation_spec_ready → implementing → validating → completed`. No se puede crear el contrato antes de aprobar, aprobar con comentarios pendientes ni validar antes de iniciar implementación.

## Contrato de revisión del agente

`codegraft finding --project . --direction ID --view ID --text "hallazgo observable" --evidence .codegraft/evidence/ID.png`

El hallazgo se crea como `author: agent`, `status: proposed`. Requiere vista/revisión registradas y evidencia existente dentro del directorio del proyecto. El motor no juzga el contenido visual: el modelo debe inspeccionarlo. Una imagen negra, una ventana tapada o un fallo de OCR no prueban que la UI esté correcta.

El panel recarga hallazgos con **Conectar proyecto**. **Aprobar hallazgos seleccionados** emite `findings.approved` con IDs concretos. El host verifica revisión, hash del texto mostrado y hash de la evidencia; guarda una copia inmutable `approvedFindings` en el evento. Pi consume esa copia, no un hallazgo mutable. Pi procesa solo estos IDs. La aprobación es una regla de interacción del producto, no una frontera de seguridad contra procesos que ya puedan escribir libremente en el proyecto.

## Adaptadores y cobertura

| Superficie | Captura | Navegación/entrada entregada | Requisitos y límites |
|---|---|---|---|
| Web | Playwright, viewport PNG + señales | Vistas, click, fill, teclas acotadas, expectativas | Chromium instalado; prototipos de prueba y orígenes declarados; sin evaluación arbitraria de JS |
| Windows UI | HWND explícito, restaurar/enfocar, verificar foreground y bounds, PNG | Enfoque de ventana | Python/Pillow/Windows; entrada semántica requiere UI Automation o herramienta del framework; overlays todavía pueden ocluir |
| TUI | tmux capture-pane con ANSI | Teclas de navegación a pane explícito | tmux y pane de prueba existente; ANSI no es imagen gráfica ni validación del render del emulador |
| Android | adb screencap a serial explícito | Tap y teclas acotadas | Dispositivo/emulador autorizado; captura de pantalla no identifica por sí sola la app |
| iOS Simulator | simctl screenshot de UDID explícito | Captura | macOS/Xcode; interacción requiere XCTest/Appium; no entrega captura de iPhone físico |
| ScreenView MCP existente | Herramientas del MCP instalado | Solo las capacidades reales que anuncie | Integración opcional del agente; no se incluye su código privado |

El panel puede solicitar la captura de una vista nativa registrada. El host resuelve superficie y destino desde la sesión y ejecuta el adaptador instalado, no un comando proporcionado por la página. El panel muestra miniatura y permite comentar esa vista. La captura original permanece disponible para inspección del agente.

## ADD: drivers y primera iteración

| Driver | Prioridad | Escenario / respuesta esperada | Medida y evidencia |
|---|---|---|---|
| D1 Preservación | Alta | Al añadir un componente en un proyecto existente, reutilizar la base y detectar cambios ajenos | Cero cambios de fuentes inventariadas fuera de los paths aprobados en `check-scope`; no demuestra regresión funcional cero |
| D2 Iteración visual | Alta | El agente solicita captura de un target, inspecciona y registra hallazgo antes de modificar | Evidencia original + vista/revisión/hash en cada hallazgo |
| D3 Control humano | Alta | Un hallazgo adicional llega al panel y solo los IDs elegidos se encolan para implementar | Pruebas de aprobación, revisión obsoleta y evidencia modificada |
| D4 Respuesta local | Media | Reexplorar sin cambios reutiliza extracción; panel recibe miniaturas | Benchmark local separado de modelo/render; objetivos de latencia pendientes de hardware destino |
| D5 Portabilidad honesta | Alta | Una capacidad no disponible no se simula como validada | Detección explícita y error no ambiguo del adaptador |

Iteración: descomponer motor local/revisión/adaptadores para D1–D5. Tácticas: caché por contenido, evidencia inmutable, permisos por target, capacidades explícitas, comparación con baseline. Patrón: puertos/adaptadores con archivos de eventos durables. Resultado: motor Go y contratos existentes compatibles; capacidades nativas pendientes de validación en sus plataformas.

| Alternativa | Ventaja | Coste / decisión |
|---|---|---|
| Mantener todo Python | Menor migración, reutiliza librerías | Runtime interpretado y empaquetado por OS; queda en adaptadores |
| Motor Go + adaptadores | Binario nativo, stdlib, migración acotada | Seleccionada; no convierte por sí sola la captura o el modelo en más rápidos |
| Motor Rust + adaptadores | Control fino de memoria e integración nativa | Válida; coste de nueva implementación no justificado por un perfil de rendimiento actual |

| Driver | Elemento | Cobertura actual | Pendiente / prueba |
|---|---|---|---|
| D1 | Explore / CheckScope | Parcial | Tests estáticos pasan; comprobar regresiones en app real |
| D2 | Finding / adaptadores | Parcial | Runtime móvil/escritorio y modelo con capacidad de imagen |
| D3 | Panel / Native / Pi | Parcial | Tests de contrato; integración con una sesión real de Pi |
| D4 | Caché / miniaturas | Parcial | Benchmark explorador; medir captura y render en Windows |
| D5 | Capabilities | Parcial | Certificar matriz con OS/dispositivos disponibles |

Backlog: UI Automation para Windows; entrada XCTest para iOS; captura gráfica del emulador terminal; conexión persistente para grandes volúmenes; actualización de estado implementado/verificado con evidencia; pruebas e2e en equipos reales. No afirmar soporte universal ni funcionamiento perfecto mientras estos puntos estén pendientes.

Candidatos ADR: motor local Go; separación propuesta/aprobación/evidencia; preservación por baseline y alcance; ScreenView externo + adaptadores por superficie. Memoria durable: decisiones, contratos, capacidades verificadas y restricciones; nunca razonamiento privado del agente.

## Referencias

- Chrome Native Messaging: https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
- Go: https://go.dev/doc/install
- Enfoque Windows: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow
- Pillow ImageGrab: https://pillow.readthedocs.io/en/stable/reference/ImageGrab.html
- Android ADB: https://developer.android.com/tools/adb

La inspección de ScreenView se realizó mediante un explorador independiente autorizado. Se comprobó que el producto existente aporta captura/diff por MCP, pero no enfoque de ventana, móvil ni TUI semántica. El adaptador Lite de este repositorio es una implementación propia de alcance reducido; no incorpora fuentes de repositorios privados.


## Studio 1.6: edición y archivos de diseño

`engine/internal/core/artifacts.go` concentra parches tipados por elemento, archivo por hash, recuperación a revisión nueva, importación validada PNG/JPEG y paleta determinística. `mcp/design-library.mjs` expone el catálogo y exporta PNG/PDF mediante Chromium con caché por contenido; HTML/JSON/SVG/ANSI salen del binario. `mcp/studio.html` aloja inspector, biblioteca y referencias; la previsualización inmediata usa mensajes iframe, sin invocar un modelo. `craft_assets` es portable entre clientes MCP. Las escrituras de Studio usan la cola de revisión compartida.

`design.edited` y `design.restored` notifican al agente sin aprobar producción. `IMPLEMENTATION.md` incorpora el snapshot de pantallas y propiedades humanas para evitar perder ediciones al traducir al stack. Los manifiestos viven en `.codegraft/artifacts`, recursos en `.codegraft/cards/library`, referencias en `.codegraft/references` y `.codegraft/cards/references`. El formato es abierto, local y transportable con el proyecto.

La edición de píxeles corresponde a HTML. TUI usa contenido nativo y ANSI. SVG resume contenido; PNG/PDF capturan una vista real del prototipo. Estas capacidades se verifican con `tests/design-editor-flow.cjs`; la evidencia de navegador en CI es Chromium Linux, no validación nativa universal. Consultar `docs/design-editor.md` para contratos y límites.


En 1.6.1, `preserveScreenEdits` combina propiedades omitidas por ID y rechaza cambios ambiguos de identidad en filas/campos editados. `baseRevision` detecta regeneraciones obsoletas y `resetElements` permite reemplazo explícito por vista; restaurar un artefacto omite esa combinación para recuperar el snapshot exacto. `screens.referenceIds` asocia referencias ya importadas sin reiniciar la selección. La subida humana publica `reference.added` con ID derivado de contenido/metadatos y revisión, sin imagen embebida; Pi notifica y otros hosts consumen el cursor MCP. Ninguna de estas acciones equivale a aprobar producción.

## Artwork 1.7

`engine/internal/core/images.go` implementa generación Pollinations con clave explícita de entorno, caché por solicitud, bloqueo para solicitudes idénticas y validación del archivo. No consume el modelo de texto para descargar una imagen ni reutiliza credenciales de otros clientes. `Artwork` referencia imágenes importadas por contenido y permite banner/split/illustration con alt text; el binario crea derivados JPEG e incrusta datos solo en los artefactos de navegador, manteniendo compactas las especificaciones MCP. La generación remota exige habilitación local, usa créditos del proveedor y no se ejecuta en CI. Archivos locales ya generados funcionan sin proveedor. El prototipo, SVG y bundle de biblioteca incorporan recursos, y el MD de implementación conserva su identidad. Las pruebas de proveedor son HTTP controlado; la prueba Chromium valida imágenes locales y exportaciones offline.


## Revisión 1.9: layout, snapshots y disponibilidad

- `mcp/native-path.cjs` centraliza los nombres portables del binario y rechaza rutas explícitas inválidas. Lo comparten construcción, MCP y pruebas.
- `craft_project status` informa del proyecto fijado al arrancar y del ejecutable localizado. `studio.html` lo muestra; no implica validación de navegador o adaptadores nativos.
- `sessionSnapshot` usa la cola de `ReviewStore` para leer respecto a escrituras MCP serializadas. Cada respuesta tiene origen/contador; Studio ignora respuestas antiguas y conserva borradores. No coordina procesos externos que escriban directamente esos archivos.
- `scene-client.js` mide layout en DOM, emite avisos compactos y propone ajustes explícitos. `studio.html` los aplica como parches humanos sujetos al límite de 24 capas. No hay llamadas al modelo al medir o editar; el agente inspecciona los avisos por navegador cuando los necesita.
- `scripts/test_all.mjs` reúne validaciones; `layout-flow.cjs` comprueba geometría y persistencia. La matriz de navegador cubre Linux/Windows, sin afirmar captura nativa.

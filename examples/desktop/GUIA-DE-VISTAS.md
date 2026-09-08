# WEGcode · Dev y Work

Propuesta de interacción y pantallas editables. Son diseños, no una aplicación ejecutable: los datos, estados, pruebas y conexiones mostrados son ejemplos. No se ha medido rendimiento real ni se ha probado un core conectado.

## Abrir los diseños

- `WEGcode-todas-las-vistas.excalidraw`: las 32 vistas organizadas en marcos con nombre.
- `WEGcode-Dev.excalidraw`: 14 vistas Dev.
- `WEGcode-Work.excalidraw`: 12 vistas Work y 6 compartidas.
- `vistas/`: un archivo por pantalla para abrir solo la que necesitas.
- `../../docs/previews/`: galerías de referencia. El generador permite reconstruir SVG y PNG individuales.
- `build_views.py` e `icons.json`: fuente reproducible. Python y Pillow para regenerar.

Arrastra un `.excalidraw` a un dibujo nuevo de Excalidraw. Usa los nombres D01–D14, W01–W12 y S01–S06 para localizar el flujo. Dentro de cada marco las formas son editables: desagrupa para cambiar una pieza. No son capturas incrustadas. Las vistas no contienen navegación ejecutable. Excalidraw puede mostrar una tipografía ligeramente distinta de los PNG de referencia.

## Dirección visual

Marco principal 1200 × 800, barra izquierda de 64, una superficie central y compositor inferior. Fondo blanco cálido, bordes discretos y azul para selección/acción principal. Se emplean los iconos Microfine creados en esta conversación. El engranaje representa Ajustes; el globo representa navegador. La posición inferior izquierda reserva la identidad de empresa mediante una placa tipográfica WEG: no sustituye al isotipo oficial final. Puede reemplazarse conservando su proporción y zona de seguridad.

La barra agrupa nueva conversación, chat, archivos, navegador, actividad y habilidades. Búsqueda, ajustes e identidad quedan abajo. Los iconos necesitan tooltip y nombre accesible. En Work el mismo globo se nombra «Fuentes», la actividad se nombra «Avance» y las habilidades se nombran «Ayudas».

El texto de entrada permanece abajo. Al abrir un artefacto, el centro muestra ese artefacto y el chat queda contextualizado; al volver a conversación se recuperan posición de scroll y selección. Una respuesta en curso no obliga a cerrar documentos. El progreso breve aparece junto al mensaje; las trazas se consultan en Dev.

## Inventario completo

| ID | Vista | Comportamiento |
|---|---|---|
| D01 | Inicio Dev | Entrada limpia. Explorador, navegador y actividad cerrados. |
| D02 | Conversación y streaming | La respuesta crece en el mismo mensaje; el estado de herramientas se despliega a petición. |
| D03 | Explorador y editor | Se abre al pedir un archivo; selección anclada al archivo y su versión. |
| D04 | Navegador de desarrollo | Abierto por el agente para comprobar UI. No roba foco si hay selección o edición activa. |
| D05 | Diff y revisión | Se abre al existir una propuesta relevante; aplicar y descartar son explícitos. |
| D06 | Orquestador y subagentes | FG y BG explícitos. Detener una tarea no cancela automáticamente las demás. |
| D07 | Plan SDD | Plan desplegado solo para cambios que requieren ese recorrido. |
| D08 | Pruebas y revisión | Estado de ejemplo. La implementación deberá enlazar evidencias reales. |
| D09 | Skills y creación | Selección de skill más editor breve; instalación y permisos se revisan antes de activar. |
| D10 | Conectores MCP | Estados de conexión reales, alcance por proyecto y reconexión. |
| D11 | Modelos y asignación | Login solo mediante proveedores compatibles; no presupone uso de una suscripción en APIs arbitrarias. |
| D12 | Proyectos y sesiones | Abrir proyecto no altera sesiones previas. Búsqueda por nombre. |
| D13 | Terminal y eventos | Salida de herramientas, no razonamiento privado. Panel técnico bajo demanda. |
| D14 | Consumo y diagnóstico | Solo mostrar cuotas y costes si el proveedor los informa. |
| W01 | Inicio Work | Mismo shell. El usuario expresa una tarea y no configura herramientas. |
| W02 | Conversación Work | Avance en lenguaje cotidiano, sin comandos ni subagentes. |
| W03 | Elegir proyecto | Nombre y contexto cotidiano, sin rutas ni ramas. |
| W04 | Documentos del proyecto | Muestra formato y capacidad disponible; no promete edición universal. |
| W05 | Documento y comentarios | La propuesta queda vinculada a la selección y a la versión del documento. |
| W06 | Hoja de cálculo | Selección de celdas, fórmula propuesta y resumen; aplicar requiere revisar la propuesta. |
| W07 | Buscar y consultar fuentes | El navegador se abre para mostrar una fuente; navegación técnica oculta. |
| W08 | Comparar cambios | Antes y después, sin signos Git. Guardar como nueva versión permite volver atrás. |
| W09 | Avance del trabajo | Agrupa tareas internas en resultados comprensibles; mantiene detener y pedir ayuda. |
| W10 | Ayudas y preferencias | Skills traducidas a ayudas; creación guiada por descripción sin editar archivos. |
| W11 | Resultado y exportación | Entrega con vista previa; exportar no equivale a enviar a otras personas. |
| W12 | Historial y recuperación | Recuperar crea una nueva versión y conserva el historial. |
| S01 | Acceso y perfil | La empresa define los modos permitidos; el nombre de Windows no autentica por sí solo. |
| S02 | Ajustes | Preferencias globales; configuración técnica solo visible a perfiles autorizados. |
| S03 | Búsqueda y acciones | Accesible con teclado. Esc cierra y devuelve foco al control de origen. |
| S04 | Decisión necesaria | Confirmación concreta de una acción con efecto externo. No pedirla para cada lectura. |
| S05 | Error y reconexión | Conservar borrador y selección. Reintentar no duplica la acción anterior. |
| S06 | Ventana compacta | Diseño a 760 DIP de ancho: un solo panel. Navegador y documentos sustituyen el centro. |

## Recorridos principales

**Desarrollo:** D01 → D02 → D03 → D04 → D05 → D08. Si la tarea requiere delegación o planificación: D06 y D07. D13 expone la salida real de herramientas; D14 la información disponible de consumo y diagnóstico. D09–D11 configuran habilidades, herramientas y modelos. D12 recupera proyectos y sesiones.

**Trabajo cotidiano:** W01 → W03 → W04 → W02 → W09 → W05/W06 → W08 → W11. W07 permite inspeccionar fuentes y W12 recuperar versiones. W10 personaliza instrucciones sin lenguaje de programación.

**Comunes:** S01 acceso, S02 ajustes, S03 búsqueda global, S04 confirmación concreta, S05 recuperación y S06 ventana compacta. La sesión se identifica con nombre de proyecto; solo Dev puede desplegar ruta, rama y contexto Git en un inspector secundario.

## Cuándo se abre cada superficie

| Solicitud o evento | Superficie | Regla |
|---|---|---|
| El usuario pide abrir un archivo | Editor/visor | Abrir directamente; conservar borrador del chat |
| El agente consulta una fuente | Navegador | Mantener en segundo plano salvo que sea útil enseñarla |
| El agente verifica una interfaz | Navegador Dev | Abrir una vez y explicar qué se comprueba |
| Hay cambios que revisar | Diff Dev / propuesta Work | Presentar la propuesta antes de aplicarla cuando requiera decisión |
| Comienza una tarea delegada | Actividad | Mostrar estado breve; no abrir todo el panel por cada tarea |
| El usuario pide seguimiento | Actividad | Abrir con tarea, estado, resultado y opción de detener |
| Falla una conexión | Recuperación | Conservar texto y mostrar acción para reintentar |
| Se necesita permiso con efecto externo | Confirmación | Indicar acción, destinatarios/alcance y efecto concreto |

Si el usuario está escribiendo, arrastrando o seleccionando, una apertura automática queda pendiente y se ofrece «Ver». No se roba el foco. Fijar un panel impide que el agente lo sustituya. Cerrar un panel no cancela su tarea. El agente puede sugerir una superficie mediante un evento de UI, pero la UI decide foco y disposición. Para cambios concurrentes se valida la versión del documento antes de aplicar.

## Dev y Work: mismo motor, presentación distinta

| Información | Dev | Work |
|---|---|---|
| Contexto | Proyecto; ruta/rama bajo demanda | «Estás trabajando en el proyecto…» |
| Cambios | Diff por archivo y evidencias | Antes/después y guardar nueva versión |
| Ejecución | Herramienta, salida y estado | Tarea y avance comprensible |
| Delegación | Orquestador, FG/BG, conversación y cancelación | Actividades agrupadas y resultado |
| Modelo | Asignación por agente/tarea | Automático; conexiones en ajustes |
| Skills | Registro y borrador de habilidad | Ayudas e instrucciones cotidianas |
| Fallos | Detalles y diagnóstico | Explicación clara y recuperación |

Ocultar datos técnicos no elimina permisos ni oculta efectos relevantes. El backend determina el perfil autenticado y las capacidades permitidas. Un nombre local de usuario de Windows no basta para autenticar a una persona. No se muestran cadenas de razonamiento privadas.

## Cobertura de Gentle Pi y extensiones propuestas

Referencia inspeccionada: checkout local de `Gentleman-Programming/gentle-pi`, commit `d119c85`. Esta propuesta no declara ser la última versión publicada. Se consultaron README y registros en `extensions/gentle-shell.ts`, `extensions/gentle-agents.ts` y `extensions/gentle-ai.ts`.

- Cambios Git y diffs: D05, basados en el registro de la vista de cambios.
- Subagentes y conversaciones: D06, basados en la vista de agentes.
- SDD, instalación, estado y continuación: D07 y D14, proyectando los comandos del harness.
- Modelos, persona, política de fondo y revisión: D11, D06, D08 y S02.
- Skills: D09, registro y creación de borrador.
- Consumo/diagnóstico: D14; nunca inventar cuota o coste si no se informa.
- Memoria y navegación web: capacidades de paquetes complementarios según el README, no atribuidas al núcleo de gentle-pi.
- Editor de documentos, Excel, navegador de escritorio, comentarios anclados, exportación y modo Work: extensiones de producto propuestas aquí; no se afirma que Gentle Pi ya las implemente.

Fuente del proyecto: https://github.com/Gentleman-Programming/gentle-pi

## Estados y accesibilidad al implementar

Normal/hover/pulsado deben variar de forma discreta; foco visible de 2 DIP y nombre accesible para todos los iconos. Área interactiva de 40–44 DIP aunque el dibujo mida 20. Deshabilitado conserva etiqueta y motivo. Carga se muestra junto a su acción; éxito usa texto además de color. Escape cierra la superficie temporal y devuelve el foco. Un error recuperable conserva los datos (S05); formato no soportado tiene alternativa (W04). Confirmación muestra alcance concreto (S04).

Las pantallas muestran estados representativos, no cada permutación de hover/foco. El prototipo de implementación debe probar tabulación, lectores de pantalla, textos largos, zoom/DPI y tema de alto contraste. En anchuras compactas (S06) solo hay una superficie central, con retorno a la conversación.

## Objetivos de rapidez, todavía no medidos

Abrir paneles locales sin esperar al modelo. Cargar visores pesados bajo demanda. Agrupar deltas de streaming y virtualizar listas largas. Preservar la selección y no desplazar el scroll cuando el usuario consulta mensajes anteriores. Cancelación cooperativa con respuesta visual inmediata. El streaming no crea una fila por token. Medir latencia de entrada, apertura de panel y estabilidad de memoria con sesiones largas y documentos reales antes de prometer una cifra.

## Alcance de esta entrega

32 vistas con elementos nativos Excalidraw, revisiones visuales de las hojas Dev/Work y validación JSON/SVG. No se ha ejecutado una app WPF, un navegador conectado al core ni una prueba interactiva de importación en Excalidraw. Los SVG/PNG se renderizaron con un generador propio desde la misma geometría; no son exportaciones verificadas desde Excalidraw. Para implementar habrá que conectar navegación, documentos, autenticación, modelos y eventos del core.

---
name: craft-visual-experience
description: Diseñar y mejorar interfaces web, escritorio y móviles desde una idea o comentarios del usuario, ofreciendo alternativas visuales, pantallas editables y ciclos de implementación y validación visual con navegador o herramientas nativas disponibles. Usar para explorar UI, crear vistas Excalidraw, corregir errores de interacción y revisar resultados en dispositivos. No convertir una petición de diseño en implementación o despliegue no solicitados.
---

# Craft Visual Experience

Convertir la idea en una experiencia elegible y verificable. «Perfecto» es una aspiración de calidad: no declarar ausencia de errores ni rendimiento sin evidencia.

## Continuidad de proyecto y revisión del agente

Para proyectos existentes, leer `.codegraft/PROJECT.md`, `ARCHITECTURE.md` y `NOTES.md` si existen. Actualizar el inventario con `codegraft explore` cuando el motor esté disponible. Preservar componentes, tokens y navegación; proponer únicamente la adición solicitada en su contexto. El inventario heurístico no demuestra una réplica visual: contrastarlo con la aplicación real.

Para exploración automática y UI/TUI/escritorio/móvil, leer [codegraft.md](references/codegraft.md). El agente puede navegar prototipos autorizados, capturar y registrar comentarios propios con evidencia. Pedir aprobación para implementar hallazgos adicionales en la app actual; no repetir aprobación del alcance ya pedido. No esperar capturas manuales cuando haya un adaptador funcional y un destino autorizado.

## Detectar y encuadrar

Leer contexto, instrucciones del proyecto, pantallas/código actuales y comentarios. Clasificar el encargo: explorar, diseñar, implementar o reparar. Registrar plataforma, usuario, tarea principal, dirección existente y restricciones. Mantener elecciones previas; no reiniciar discovery ante una corrección puntual.

Si faltan decisiones que cambian el diseño, hacer 1–3 preguntas cortas. Si existe herramienta de preguntas, ofrecer 2–3 opciones con una diferencia concreta y permitir respuesta libre. No preguntar lo ya respondido ni decisiones técnicas rutinarias. Leer [discovery.md](references/discovery.md) para ejemplos. Si el usuario pide ir directo, asumir lo reversible, anotarlo y avanzar.

**Para Android, preguntar dónde quiere verlo antes de iniciar validación:** teléfono conectado, emulador Android o maqueta en navegador. Ofrecer solo opciones viables cuando se conoce el entorno. Recordar la elección durante el proyecto. Una maqueta no valida una app nativa. Para iOS aplicar la misma distinción entre dispositivo, Simulator en Mac y vista web.

## Ofrecer opciones y construir

Para propuestas editables, jerarquía de capas, infografías o edición conjunta, leer [canvas.md](references/canvas.md). Componer `scene` por propuesta y por vista; el binario renderiza HTML/SVG y conserva ajustes humanos. La persona puede editar y comentar propuestas antes de elegir.

Cuando la dirección no esté elegida, mostrar 2–3 propuestas del mismo flujo con contenido y tamaño comparables. Cambiar estructura/navegación/densidad de forma significativa, no solo el color. Una tabla comparativa sola no sustituye los bocetos: generar capturas, SVG o Excalidraw comparables antes de pedir la elección visual. Explicar una ventaja y un coste por opción y pedir elección. Si ya existe dirección, aplicarla sin imponer otra selección.

Si las herramientas MCP de Craft están disponibles, usar `craft_project` y `craft_design` para producir los artefactos determinísticos; invocar `craft_studio` para que la persona vea, haga click, elija y comente. La elección y aprobación son humanas: no llamar esas acciones en su nombre. Para una web registrada, usar `craft_browser` al recorrer y validar las rutas autorizadas. Si solo está `codegraft`, usar el pipeline equivalente: escribir un `design.json` compacto, ejecutar `shape`, esperar `direction.selected`, escribir el mapa completo en `screens.json` y ejecutar `screens`. No construir manualmente el HTML/SVG de cada card. Tras comentarios, consultar la etapa: en `directions_ready` iterar `shape`; después de la elección iterar `screens`; incluir `baseRevision` actual y preservar IDs y ediciones humanas; tras `design.approved`, ejecutar `implementation --stack STACK` antes de tocar producción. Leer [codegraft.md](references/codegraft.md) para contratos y estados.

Definir tokens semánticos, tipografía, jerarquía y familia de iconos. Derivar las vistas de tareas y estados, no de un número fijo de pantallas. Distinguir vacío, carga, éxito, error recuperable, permisos y selección; hacer visibles los relevantes al flujo. No imponer WEGcode, paleta azul, chat ni barra lateral a productos ajenos.

Para Excalidraw, usar elementos nativos editables y grupos/frame con IDs únicos. Incluir índices y hojas por plataforma cuando el lienzo sea grande. Leer [visuals.md](references/visuals.md). `scripts/mobile_views.py` genera ejemplos adaptables iOS, Android compacto y Android grande, con 4 vistas por perfil, desde `assets/icons.json`. No tratarlos como medidas exactas de hardware ni como UI ejecutable. Para modificar tokens/contenido, adaptar el script o generar una especificación propia.

Si se solicita implementar, respetar el stack existente y entregar un flujo funcional antes de multiplicar pantallas. Utilizar la skill especializada del framework si está disponible, sin convertirla en dependencia obligatoria. Para apps de agentes, aplicar divulgación progresiva: Work muestra tarea/resultado/decisión; Dev puede exponer herramientas/diffs. Nunca mostrar razonamiento privado como registro técnico.

## Studio abierto y contexto compacto

Con MCP v1.6, leer [open-studio.md](references/open-studio.md) antes de navegar o consumir revisiones. Usar el Studio local si el host no presenta MCP Apps. Prototipos y aplicación real conservan URLs diferentes. Las acciones de aprobación pertenecen a la persona. La inspección por referencias y cursor evita repetir contexto; las capturas se solicitan cuando la decisión necesita evidencia visual.

Para edición manual, referencias de imagen, recuperación o exportación, leer [design-editor.md](references/design-editor.md). Conservar las propiedades humanas por elemento al regenerar vistas; consultar imágenes solo cuando metadatos y notas no basten.

## Previsualización y modo Debug

Antes de código de producción, entregar un prototipo navegable de la dirección elegida con estados y transiciones reales del prototipo. Leer [motion-debug.md](references/motion-debug.md) para animación, accesibilidad y separación entre debug simulado y diagnóstico del programa real. Adaptar `assets/interactive-preview.html`; nunca usar una captura estática como evidencia de comportamiento. Respetar movimiento reducido.

## Validar y reparar

Descubrir herramientas realmente conectadas. Leer [validation.md](references/validation.md) antes de probar. Abrir la app real y recorrer el flujo autorizado, capturar antes/después, revisar consola/errores de red, teclado, scroll, estados y ancho mínimo. El navegador valida web/PWA y partes web, no WPF ni UIKit/Compose nativos. Respetar las reglas de autenticación de la herramienta del entorno.

Si no hay navegador controlable, usar el helper Playwright solo si el entorno permite ejecución y dependencias. `scripts/web_probe.mjs URL OUTPUT_DIR` captura Chromium a tres anchos y reporta señales observables; no prueba todo el flujo ni demuestra accesibilidad completa. Documentar si faltan dependencias y continuar con la revisión permitida. Nunca instalar paquetes ni lanzar herramientas privilegiadas para eludir un bloqueo.

Reproducir cada fallo, aislar su causa, corregir el alcance mínimo y repetir el caso más una regresión vecina justificada. Tras dos intentos sin evidencia nueva, cambiar hipótesis/instrumentación; detener la corrección afectada y explicar el bloqueo si falta acceso o entorno. No esconder errores, desactivar pruebas, borrar datos ni ampliar despliegues para conseguir un resultado verde.

## Revisión con extensión propia

Si el repositorio incluye Craft Studio, usar su panel de navegador: primero propuestas con previsualizaciones comparables; después de la selección mostrar las vistas de esa dirección. Preparar `.craft/session.json` siguiendo [studio.md](references/studio.md). Permitir editar/comentar la propuesta antes de elegir; generar las demás vistas después de la elección. No iniciar producción antes de aprobar las vistas completas. Conservar una selección existente salvo que el usuario quiera cambiarla.

## Incorporar comentarios

Aceptar texto, capturas marcadas, IDs de elementos y anotaciones. Mantener el comentario original y una referencia a pantalla/revisión/elemento o región normalizada. Leer [feedback.md](references/feedback.md). Resolver lo inequívoco; preguntar solo por conflictos que cambien intención. Los comentarios sobre UI no autorizan acciones externas ajenas al cambio.

Usar `scripts/feedback.py` para registrar observaciones y vincular evidencia. No marcar resuelto por haber editado código: recorrer el caso y adjuntar resultado; si solo hubo inspección estática, nombrarlo. Si cambia la pantalla, reubicar el ancla o marcarla obsoleta. Mostrar qué se incorporó, qué no y por qué.

## Integrar y cerrar

Para Gentle AI/Pi, leer [integration.md](references/integration.md): la skill complementa al orquestador, no sustituye SDD ni reescribe sus reglas. En Pi, el paquete registra su MCP si `pi-mcp-adapter` está instalado; la extensión Chrome/Edge y los SDK móviles siguen siendo instalaciones explícitas. La selección automática depende del host y su registro; conservar invocación explícita por nombre.

Entregar artefactos del alcance pedido, decisiones escogidas, evidencia real y limitaciones. Guardar en el destino persistente autorizado del entorno; respetar el flujo de Library si aplica. Separar diseño, prototipo y app probada. No afirmar funcionamiento Windows/iOS/Android si solo se ejecutó en Linux.

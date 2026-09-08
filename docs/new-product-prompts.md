# Un producto nuevo, conversando con el agente

Copia un bloque cada vez. Espera la respuesta y revisa el resultado antes de continuar. Sustituye los corchetes por tus datos; no hace falta decidir el stack al comienzo.

## Preparación

Instala el paquete con `pi install git:github.com/Maicololiveras/Craft_Visual_Experience`, abre una carpeta vacía de tu producto con Pi y recarga sus recursos si hace falta. Si ya tenías el paquete, actualízalo con `pi update --extensions` antes de abrir una sesión nueva.

La skill guía al agente. Las capacidades de abrir navegador, generar imágenes o controlar dispositivos dependen de las herramientas de tu instalación. El agente debe ofrecer una alternativa local si alguna falta.

## 1. Cuenta la idea

```text
Usa craft-visual-experience. Vamos a crear un producto nuevo con identidad propia.
Mi idea: [qué quieres construir].
Lo usará: [tipo de persona].
Su tarea principal: [qué debe poder conseguir].
Quiero comenzar por [web / escritorio / móvil / necesito decidirlo].
Hazme hasta tres preguntas que cambien realmente el diseño y espera mis respuestas.
Todavía no implementes la aplicación de producción. No reutilices la marca, el shell ni las pantallas de WEGcode.
```

**Tu interacción:** responde con ejemplos cotidianos y restricciones reales. Para probar sin inventar una idea: «Una app para que un estudio pequeño organice tareas y entregas sin reuniones constantes».

## 2. Cierra el alcance

```text
Con mis respuestas, resume el usuario, su tarea principal, el recorrido mínimo y las pantallas necesarias para una primera versión.
Separa lo imprescindible de lo que dejaremos para después. Señala tus supuestos.
Si elegimos Android, pregúntame dónde quiero revisar: navegador, emulador o dispositivo físico. Distingue esa elección del dispositivo donde se usará el producto.
Espera mis correcciones antes de diseñar las opciones.
```

**Tu interacción:** confirma el alcance o retira funcionalidades. Así las propuestas se comparan sobre el mismo producto.

## 3. Pide opciones que puedas ver

```text
Con el alcance confirmado, crea tres direcciones visuales del mismo producto.
Diferéncialas en composición, jerarquía, densidad y navegación; no solo en colores.
Usa el mismo contenido y la misma tarea principal para compararlas.
Muéstrame bocetos reales y editables, o una galería HTML local que pueda abrir, con escritorio y móvil cuando corresponda.
Incluye una breve explicación de paleta, tipografía y ventajas de cada alternativa.
Dame la ruta o enlace para verlas. Una tabla de descripciones no sustituye los visuales.
Espera a que elija.
```

**Tu interacción:** abre los archivos, compara cómo encuentras la tarea principal y elige A/B/C. Las referencias Brisa del repositorio demuestran este paso; son inspiración, no una plantilla obligatoria.

## 4. Elige y afina

```text
Elijo [A/B/C]. Me gusta [composición o detalle concreto].
Quiero cambiar [elemento] porque [problema o necesidad].
Conserva [lo que no debe perderse].
Actualiza la propuesta visual y registra la dirección elegida, los tokens y las decisiones.
Muéstrame el resultado antes de pasar al prototipo.
```

## 5. Pruébalo antes de producción

```text
Con esta dirección, crea un prototipo navegable del recorrido principal.
Quiero poder [acciones concretas: crear tarea, abrir detalle, completar, volver].
Incluye estados vacío, carga, error y éxito donde sean relevantes, foco visible, teclado y movimiento reducido.
Usa datos ficticios y etiqueta claramente las simulaciones.
Dame un comando y la URL local para abrirlo, más una lista breve de acciones para probarlo.
Si tienes un navegador disponible, ábrelo y recorre el flujo; si no, dilo y explícame cómo probarlo.
No conectes todavía un backend real.
```

## 6. Comenta y revisa

```text
Revisa los comentarios que adjunto y estos cambios:
- [pantalla / elemento / problema / resultado esperado].
Preserva el texto original y vincula cada comentario con su vista y estado.
Reproduce el problema, corrige el prototipo y muestra antes/después.
Marca verificado solo lo que hayas comprobado con evidencia. Lo pendiente debe quedar explícito.
Espera mi revisión de la nueva versión.
```

**Tu interacción:** usa comentarios del prototipo, capturas o el JSON de la extensión. Indica el tamaño de ventana y la acción que produjo el problema.

## 7. Autoriza la implementación

```text
Apruebo la dirección y el recorrido del prototipo.
Ahora inspecciona el proyecto y propone cómo implementarlo en [stack / ayúdame a elegirlo].
Conserva componentes, tokens, estados y comportamiento aprobados.
Implementa la primera entrega acordada y conecta únicamente las capacidades incluidas en su alcance.
Durante el desarrollo usa Debug y herramientas reales disponibles para detectar y corregir errores de UI.
Entrega instrucciones para ejecutar, evidencia de las pruebas y limitaciones pendientes.
```

## Ver Brisa en acción ahora

Desde una copia de este repositorio:

```sh
python -m http.server 8080 --bind 127.0.0.1
```

Abre `http://127.0.0.1:8080/examples/brisa/`. Windows: puedes sustituir `python` por `py -3`. También puedes abrir el HTML directamente; no depende de servicios externos.

1. Cambia **Dirección** entre agenda editorial, panel operativo y tablero visual.
2. Cambia **Vista** a móvil y compara las composiciones.
3. Crea una tarea y abre su detalle.
4. Completa la tarea; en el tablero pasa a Listo.
5. Comenta qué cambiarías y exporta el JSON antes de cerrar.
6. Abre Debug para ver los eventos de esta demo.

La demo conserva datos solo durante la sesión. No es un producto terminado ni valida un runtime móvil nativo.

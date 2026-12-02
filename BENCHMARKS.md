# Rendimiento de Gentle Browser

Cada prueba usa una página HTTP local con 150 enlaces, un formulario, un iframe, Shadow DOM, CSS y dos recursos de 128 KiB (JavaScript y SVG). Después de una ronda de calentamiento se ejecutan veinte repeticiones. La carga termina cuando el documento de la URL solicitada informa `readyState === "complete"`.

| Plataforma | Carga p50 / p95 (ms) | Lote p50 / p95 (ms) | Pasos separados p50 / p95 (ms) | Memoria de Chromium con 1 / 2 espacios (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Windows x64, Chrome 158 | 69,13 / 79,49 | 40,58 / 44,88 | 61,35 / 103,83 | 632 / 1.187 |
| macOS Intel, Chrome 151 | 131,83 / 154,84 | 132,70 / 265,06 | 119,40 / 170,45 | 794 / 1.462 |
| macOS Apple Silicon, Chrome 158 | 86,31 / 239,23 | 48,00 / 59,92 | 61,33 / 78,38 | 904 / 1.753 |

Cada fila corresponde a un runner y una versión de Chrome. El lote ejecuta esperar, escribir y obtener un snapshot. La variante separada también genera los snapshots intermedios de cada llamada. Las mediciones cubren la ejecución local y excluyen el tiempo del modelo. [Artefactos de Windows e Intel](https://github.com/Maicololiveras/Craft_Visual_Experience/actions/runs/46905368920) · [Artefacto de Apple Silicon](https://github.com/Maicololiveras/Craft_Visual_Experience/actions/runs/46908442544)

## Contexto y memoria

El snapshot completo ocupó 25.760 bytes. Al consultar solo el formulario después de un cambio, el delta ocupó 264 bytes. Con la aproximación de cuatro bytes UTF-8 por token son 6.440 y 66 tokens. El tamaño medido incluye el JSON completo. El límite `maxTokens` de la herramienta se aplica a la lista de nodos.

Antes de abrir el primer espacio, el consumo de Chromium fue de 0 MiB. El benchmark suma los procesos descendientes del navegador mediante RSS en macOS y working set en Windows. La suma puede contar memoria compartida varias veces.

## Reproducir

En Windows o macOS, instala las dependencias con `npm ci` y ejecuta `npm run benchmark`. El resultado se imprime en JSON. Usa `ROUNDS` para cambiar las repeticiones y `GENTLE_BROWSER_EXECUTABLE` para seleccionar el navegador. El workflow de validación publica el JSON por plataforma.

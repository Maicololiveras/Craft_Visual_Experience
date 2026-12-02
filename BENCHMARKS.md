# Medición local

Linux x64, Node v24.22.3 y HeadlessChrome 131.0.6778.85. Se usó el mismo ejecutable en ambas ramas de carga, en un entorno de pruebas aislado. Veinte repeticiones después de un calentamiento por operación. Percentiles por rango más próximo. Cada navegación usa una URL nueva y se espera al documento cargado. La fixture local contiene 150 enlaces, formulario, iframe, Shadow DOM, CSS, JS y SVG. Los dos últimos incluyen 128 KiB de contenido cada uno. El brazo histórico reproduce route.fetch y route.fulfill con Playwright, siguiendo adapters/browser_session.mjs en c9af7e5.

| Operación | p50 (ms) | p95 (ms) |
| --- | ---: | ---: |
| Carga CDP con guardia activa | 38,07 | 51,56 |
| Carga con proxy de assets del adaptador anterior | 56,15 | 72,09 |
| Lote wait + fill + snapshot | 50,48 | 72,66 |
| Mismos pasos en tres invocaciones | 64,13 | 78,07 |

| Lectura | Bytes de JSON | Tokens estimados |
| --- | ---: | ---: |
| Snapshot completo | 25.760 | 6.440 |
| Delta del formulario después de cambiar un campo, presupuesto de 128 | 264 | 66 |

La estimación divide los bytes UTF-8 entre cuatro y redondea hacia arriba. El presupuesto de nodos excluye el envoltorio de respuesta. El lote mide llamadas locales al core, incluyendo snapshots intermedios de las invocaciones separadas. Las cifras excluyen latencia y facturación de modelos.

| Espacios en uso | RSS Node (MiB) | Suma de RSS de procesos Chromium (MiB) |
| --- | ---: | ---: |
| Antes de abrir | 67 | 0 |
| Uno | 76 | 465 |
| Dos | 75 | 896 |

La suma de RSS cuenta páginas compartidas en cada proceso. Son muestras puntuales. El equipo de pruebas no representa una certificación de rendimiento en portátiles de 8 GB.

## Reproducir

Ejecuta `npm ci`, `npm test` y `npm run benchmark` con un Chromium instalado. `ROUNDS` controla las repeticiones. Define `GENTLE_BROWSER_EXECUTABLE` para fijar el ejecutable y `BENCH_PLAYWRIGHT` con la ruta absoluta a una instalación externa de Playwright para reproducir el brazo histórico. El benchmark emite JSON y usa null para los comparadores omitidos. En Windows se suma el working set de cada proceso mediante Win32_Process. La CI guarda una medición por plataforma como artefacto JSON.

Para comparar capturas con un servidor Steel local ya iniciado, configura `BENCH_STEEL_URL` con su URL. El runner comprueba que ambos brazos devuelvan PNG. La sesión de medición publicada no obtuvo resultados de ese brazo. El binario oficial de ego-lite para Linux no estaba disponible en la revisión contrastada.

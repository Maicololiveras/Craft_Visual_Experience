# Validación: evidencia y límites

## Comprobaciones automatizadas

```sh
python scripts/validate.py
npm test
npm pack --dry-run
```

- El validador revisa recursos de manifiestos, IDs únicos de Excalidraw y sintaxis JavaScript.
- Las pruebas del instalador cubren instalación en cuatro destinos, modo de simulación, idempotencia, protección de modificaciones y respaldo.
- Las pruebas del background usan una API de navegador simulada para comprobar origen, guardado serial, recorte de URL, captura opcional y límite de comentarios.
- GitHub Actions ejecuta estas comprobaciones en Windows, Linux y macOS. Un resultado verde demuestra esas comprobaciones, no todas las capacidades de cada agente.

## Inspección web opcional

En un proyecto de pruebas con Node.js:

```sh
npm install --save-dev playwright
npx playwright install chromium
node skills/craft-visual-experience/scripts/web_probe.mjs http://127.0.0.1:8080 web-evidence
```

La carpeta de salida debe ser nueva y su directorio padre debe existir. El script debe ejecutarse donde pueda resolver el paquete `playwright`; si lo copias a otro proyecto, conserva allí sus dependencias. Revisa su salida y las capturas. Captura errores y señales de layout en varios anchos; los hallazgos requieren interpretación.

## Antes de distribuir

- Cargar extensión en Chrome/Edge/Firefox reales y comprobar selección, Esc, captura, exportación y almacenamiento.
- Navegar el prototipo con teclado, zoom, tamaños móviles y movimiento reducido.
- Importar los archivos Excalidraw y revisar legibilidad y edición.
- Probar la carga de la skill en las versiones concretas de Pi/Gentle AI de tu equipo.
- Para apps nativas, comprobar el build y la interacción en el dispositivo/emulador correspondiente.

Estas verificaciones interactivas no están sustituidas por las pruebas de sintaxis o los mocks. Debug del HTML muestra eventos simulados del prototipo; el diagnóstico de la extensión inspecciona el DOM real actual. Una captura web con tamaño iPhone no valida SwiftUI ni Android nativo.

## Craft Studio 1.1 · evidencia de este cambio

Ejecutados en Linux con Python 3.12 / Node 24:

- Validación del paquete, manifiestos, sintaxis JavaScript, Excalidraw e instalador.
- Pruebas de Native Messaging: framing binario, mensaje incompleto/excesivo, revisión obsoleta, rechazo de continuar con comentarios, persistencia y reintento sin duplicar evento.
- Pruebas del background con APIs simuladas: aislamiento de proyecto/vista/revisión, origen del mensaje, caída del puente que mantiene comentarios pendientes y envío confirmado.
- Listener Pi probado con su API simulada: entrega de revisión/implementación, ignorar borradores, recibos persistentes sin repetir en la siguiente escucha, cierre del temporizador.
- ZIP Chrome/Firefox: comprobado `manifest.json` en la raíz.

**No ejecutado:** render/interacción con Chromium real, registro HKCU en Windows, carga en Chrome/Edge, Native Messaging de extremo a extremo con navegador, ni integración con una sesión real de Pi. El binario de Chromium no estaba disponible; la descarga de Playwright falló con HTTP 502/timeout. No se presenta una maqueta como captura de navegador.

Puerta pendiente antes de una release estable: cargar la carpeta Chrome; instalar host con el ID real; iniciar `/craft-listen`; seleccionar cada propuesta; abrir cada vista; señalar/guardar/enviar; verificar llegada al agente y revisión del prototipo; cerrar el host/reintentar; recargar la extensión; confirmar que los comentarios sobreviven. Recorrer con teclado y anchos 390/1024. Verificar por separado Windows Chrome y Edge. El editor conserva envío como estado distinto de resolución.

## Codegraft 1.2 · motor y adaptadores

Comprobado localmente en Linux amd64, Go 1.27.1, Python 3.12 y Node 24:

- Motor Go compilado y proceso real probado por stdin/stdout (sesión, envío y reintento idempotente). Cross-compilación a Windows amd64 y macOS arm64 completada; esos binarios no se ejecutaron aquí. Pruebas de inventario/caché, baseline inalterada, adiciones/eliminaciones fuera del alcance.
- Framing Native Messaging, eventos inválidos, idempotencia de entrega, revisión obsoleta y aprobación rechazada si cambia el hash de la evidencia.
- Regresión de aprobación: cambiar el texto después de mostrarlo impide aprobar con el hash anterior; el evento conserva el texto aprobado. La evidencia ANSI se muestra como texto sin escapes de color.
- Miniatura de PNG generada por Go y acotada; fuente original conservada.
- Adaptadores bajo pruebas de contrato: Android recibe el serial explícito y rechaza salida que no es PNG; tmux captura el pane indicado y declara evidencia ANSI; Windows no se anuncia disponible desde Linux.
- Pruebas previas de extensión, instalador y listener Pi conservadas. El listener ahora reconoce `findings.approved`.
- Exploración del propio repositorio: 39 archivos, primera ejecución 33 ms, repetición 3 ms con 39 resultados reutilizados. Muestra puntual, sin promesa de p95 ni comparación con Rust/Python.
- Benchmark sintético: 200 archivos TSX, 3 iteraciones de exploración con caché, 5.98 ms/op en Intel Xeon Platinum 8573C del entorno Linux. Incluye lectura/hash y escritura de reportes; no mide navegador, captura ni modelo.

No comprobado en ejecución real: HWND/enfoque/captura Windows, ADB móvil, iOS Simulator, interacción tmux con una TUI real, recorrido Playwright, panel renderizado ni Pi real. No había targets de esas plataformas; el nuevo intento acotado de descarga de Chromium terminó en timeout. No se publican capturas falsas como evidencia.

CI incluye tests/build del motor en Windows, Ubuntu y macOS. Que compile en otro OS no certifica sus adaptadores visuales. Consultar la ejecución de CI de la rama antes de afirmar que esos jobs pasaron.

## Una validación completa del checkout

Requisitos: Node.js 22+, Python 3.12+, Go compatible con `engine/go.mod` y dependencias de navegador. Prepararlas una vez:

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright@1.62.1 @modelcontextprotocol/ext-apps@1.7.2
npx playwright install --with-deps chromium
```

Después, en Windows, Linux o macOS:

```sh
npm run test:all
```

Compila el motor y ejecuta pruebas de extensión, validación de paquete/instalador, Go y todos los recorridos MCP/Chromium. Requiere el checkout con `tests/`; no es un comando de la skill copiada. `npm run test:browser` ejecuta solo los recorridos con un binario previamente compilado. `CRAFT_CODEGRAFT_BIN` permite elegir explícitamente otro ejecutable y no se sobrescribe en las pruebas. El comando termina con error si falta un requisito o falla un caso, sin instalar dependencias silenciosamente.

La CI ejecuta Chromium/MCP en Linux y Windows, además del motor/paquete en tres sistemas. El caso de título largo comprueba altura real, separación, posiciones protegidas, guardado, recarga y conservación tras regeneración. Las pruebas del panel aislado esperan la etapa y las vistas recibidas, y guardan estado/screenshot en `artifacts/` ante un fallo. Los artefactos CI se separan por sistema.

Esto no prueba WPF, entrada nativa móvil, dispositivos ni todos los flujos de productos externos. Antes de comunicar una integración terminada, verificar también la ejecución de `main` para el mismo commit; el verde de una rama no sustituye esa ejecución.

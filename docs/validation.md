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

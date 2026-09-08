# Visual Feedback · extensión para revisar UI

Marca un elemento de una web, escribe un comentario y guarda una captura opcional. Exporta un JSON que puedes adjuntar al agente con la skill Craft Visual Experience. El modo Diagnóstico de UI añade señales de desbordamiento, tamaño y nombre accesible.

## Chrome (Windows, Linux o macOS)

1. Extrae `Visual-Feedback-extension.zip` en una carpeta estable.
2. Abre `chrome://extensions` en Chrome.
3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y selecciona la carpeta `chrome` que contiene `manifest.json`.
5. En el icono de extensiones (pieza de rompecabezas), fija **Visual Feedback — Craft UI**.
6. Abre tu web o `http://localhost:...`, pulsa la extensión y **Señalar página**.
7. Pulsa el elemento, escribe lo que quieres cambiar y elige si incluir la captura.
8. Guarda. Después abre la extensión y pulsa **Exportar comentarios**.
9. Adjunta el JSON al agente y pide: «Usa craft-visual-experience para corregir estos comentarios y verificar los cambios».

Esc sale del modo selección. Si haces scroll o cambias de tamaño durante la anotación, vuelve a seleccionar para que las coordenadas correspondan a la captura. Los comentarios se conservan en el almacenamiento de la extensión, hasta que pulses Vaciar o desinstales. Máximo 20; las capturas también dependen de la cuota disponible del navegador.

## Edge y Firefox

Edge: abre `edge://extensions`, activa modo desarrollador y carga la misma carpeta `chrome`.

Firefox 126 o posterior: abre `about:debugging#/runtime/this-firefox`, pulsa **Cargar complemento temporal** y selecciona `firefox/manifest.json`. La carga temporal dura hasta cerrar Firefox; para distribución permanente hay que firmar/publicar mediante Mozilla. No se entrega un complemento firmado.

Esta extensión trabaja sobre páginas HTTP(S), incluidos buscadores como Google o Bing y aplicaciones locales. No se inyecta en páginas internas, tiendas de extensiones ni apps nativas. Los iframes y shadow DOM de la página pueden limitar la selección al contenedor visible. No se implementó selección dentro de todos los marcos.

## Debug durante implementación

Pulsa **Diagnóstico de UI** sobre la app abierta. Exporta URL sin query/hash, viewport, overflow horizontal y candidatos de controles sin nombre o muy pequeños. El agente reproduce el caso, inspecciona estilos/código y corrige. No certifica WCAG, no captura consola/red histórica y no puede depurar una app Android/iOS nativa.

El JSON de comentarios incluye captura visible opcional, región normalizada, scroll, selector orientativo, comentario y fecha. La captura conserva lo que se ve en pantalla; omítela si no quieres exportarlo. No se leen contraseñas/cookies ni se manda información a un servidor. La URL se guarda sin parámetros ni fragmento; el path puede seguir conteniendo información del proyecto. La exportación es manual; no hay integración MCP en vivo en esta versión.

## iOS y Safari

El paquete entregado se dirige a Chrome/Edge de escritorio y Firefox. No afirmar que se instala en Chrome de iPhone. Una versión Safari/iOS requiere su propio empaquetado, permisos y validación; no se entrega firmada. Puedes revisar el prototipo y enviar comentarios desde el iPad mediante el propio HTML o capturas, y ejecutar la skill en un host remoto.

## Comprobaciones realizadas

Prueba del background con APIs simuladas: guardado en serie, origen, recorte de URL, captura opcional y límite. Sintaxis de scripts y manifiestos verificada. No ejecutada en Chrome/Edge/Firefox reales en este entorno; falta comprobar carga, captura y exportación en tu navegador.

Fuentes oficiales:
- https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world
- https://developer.chrome.com/docs/extensions/develop/concepts/activeTab
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background

# Nuevo: Craft Studio en Chrome/Edge

El panel de propuestas, vistas y envío nativo se instala con la [guía de Craft Studio](studio.md). Lo siguiente describe la anotación clásica y su exportación, también disponibles en Firefox.

# Revisar una web con comentarios

La extensión añade anotaciones a la página abierta. El usuario controla la exportación; no hay envío automático al agente.

**Abrir web → señalar elemento → escribir comentario → guardar → exportar JSON → adjuntar al agente → reproducir y verificar.**

## Chrome y Edge

1. Descarga o clona el repositorio en una carpeta estable.
2. Abre `chrome://extensions` (Edge: `edge://extensions`).
3. Activa **Modo de desarrollador**.
4. Selecciona **Cargar descomprimida** y elige `browser-extension/chrome`.
5. Fija la extensión desde el menú de la pieza de rompecabezas.
6. En una página HTTP(S), pulsa **Señalar página**, elige el elemento y escribe el cambio.
7. Decide si incluir una captura visible. Guarda y exporta desde el popup.

Esc sale de la selección. Si cambias el tamaño o haces scroll mientras anotas, selecciona otra vez el elemento. Conserva hasta 20 comentarios; las capturas dependen de la cuota disponible.

## Firefox

Abre `about:debugging#/runtime/this-firefox`, carga complemento temporal y selecciona `browser-extension/firefox/manifest.json`. Requiere Firefox 126+. Para instalación permanente se necesita firmar/distribuir mediante Mozilla; esta copia temporal se elimina al cerrar el navegador.

## Diagnóstico

**Diagnóstico de UI** exporta indicios de overflow horizontal, controles pequeños y candidatos sin nombre accesible. El agente debe revisar los resultados: son heurísticas, no una certificación de accesibilidad. No recoge la consola ni la red histórica.

## Datos y permisos

Usa `activeTab`, `scripting`, `storage` y `downloads`. Guarda comentarios localmente y elimina query/hash de la URL exportada. La ruta, texto y captura pueden contener contenido del proyecto; revisa el archivo antes de compartirlo. No hay host externo ni puente MCP en vivo.

No actúa sobre páginas internas del navegador, tiendas ni aplicaciones nativas. Los iframes y shadow DOM pueden limitar la selección. No se entrega extensión Safari/iOS.

## Paquete distribuible

```sh
python scripts/package_extension.py
```

Produce `dist/craft-studio-chrome.zip` para Chrome/Edge y `dist/visual-feedback-firefox.zip` para Firefox. Cada ZIP tiene `manifest.json` en su raíz; extrae y carga esa carpeta. `dist/visual-feedback-extension.zip` es una copia del paquete Chrome por compatibilidad.

[Documentación técnica y fuentes oficiales](../browser-extension/LEEME.md).

## Studio compartido v1.5

Tras iniciar `craft_studio` con `action: local`, el botón **Abrir Studio compartido** abre la misma revisión usada por MCP. Recompila y registra el host nativo actualizado, luego recarga la extensión. Sus borradores se guardan en el proyecto; los del panel clásico permanecen locales hasta enviarlos. Consulta [el flujo completo](open-design-studio.md).

## Icono de Craft

La cinta plegada verde de [nuestro logo](previews/Craft-hero.png) identifica la extensión, sin texto y con fondo transparente. Cada carpeta `icons/` contiene PNG de 16, 32, 48 y 128 px; el manifiesto los registra en `icons` y `action.default_icon`.

Para ver el icono tras actualizar los archivos locales, abre `chrome://extensions` (o `edge://extensions`), pulsa **Recargar** en Craft y fija la extensión en la barra. No requiere nuevos permisos.

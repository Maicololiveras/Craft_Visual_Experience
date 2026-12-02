# Desarrollo de Gentle Browser

Necesitas Windows o macOS, Node 22.13+ y un navegador Chromium instalado. Desde la raíz del repositorio ejecuta:

```sh
npm ci
npm run typecheck
npm test
npm pack --dry-run
```

El registro de herramientas de Gentle Shell vive en `src/extension/index.ts`. El lanzamiento de Chromium y la selección de perfil están en `src/core/launcher.ts`. El ciclo de vida de cada espacio y el relevo de control se gestionan en `src/core/space-manager.ts`.

Las pruebas de integración levantan páginas locales y ejercitan navegaciones, lectura del DOM, políticas de red y cierre de perfiles. Para elegir un ejecutable concreto, configura `GENTLE_BROWSER_EXECUTABLE`. Para medir carga, contexto y memoria, sigue la [guía de benchmarks](BENCHMARKS.md).

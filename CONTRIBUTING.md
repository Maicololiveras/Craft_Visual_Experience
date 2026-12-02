# Desarrollo

Instala Node 22.13+ y un navegador Chromium. Ejecuta `npm ci`, `npm run typecheck`, `npm test` y `npm pack --dry-run`. La extensión se carga desde `src/extension/index.ts`. Las políticas del core viven en `src/core`; las pruebas de integración inician sus propias páginas HTTP locales. Los resultados comparativos se reproducen con `npm run benchmark`. Consulta BENCHMARKS.md para los comparadores opcionales.

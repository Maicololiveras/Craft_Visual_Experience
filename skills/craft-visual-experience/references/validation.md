# Validación por superficie

| Superficie | Instrumentación | Qué no demuestra |
|---|---|---|
| Web/PWA | Navegador conectado o Playwright; acciones, DOM, capturas y consola | Una captura no prueba un flujo completo |
| Web móvil | Viewport/touch y navegador móvil real si disponible | Emulación no valida UIKit/Compose nativo |
| Android nativo | Emulador o teléfono autorizado, ADB y test runner del proyecto/Appium si existe | Browser de escritorio no valida el APK |
| iOS nativo | Xcode Simulator en macOS o dispositivo autorizado con runner disponible | Linux/Windows no ejecutan Xcode Simulator |
| WPF | Compilación Windows, UI Automation/runner del proyecto y capturas reales | HTML parecido no valida XAML |

Descubrir capacidades antes de ofrecer ejecución. Preguntar destino Android cuando no se conoce; no enumerar ni conectar dispositivos por red sin contexto autorizado. No instalar APKs en teléfonos ajenos ni activar depuración por cuenta propia. Un comando de lectura de dispositivos conocidos puede ayudar a determinar disponibilidad.

El helper web_probe.mjs requiere `playwright` y su Chromium instalados en un entorno Node accesible al script (para un proyecto: copiar el helper dentro del proyecto). No resuelve dependencias desde el cwd por arte de magia. Crea un directorio nuevo de salida, nunca sobreescribe evidencia. Visita solo la URL autorizada a anchos 1440, 390 y 360; captura errores de página, consola, respuestas HTTP 4xx/5xx, desbordamiento horizontal y botones sin nombre aparente. Son señales para investigar: no equivalen a fallos confirmados ni auditoría WCAG. Un error HTTP esperado no es automáticamente bug. La política de autenticación y navegación del entorno prevalece.

Para flujos reales escribir o usar tests del proyecto con aserciones observables: enviar segundo mensaje tras cancelar, abrir/cerrar panel y recuperar foco, editar y deshacer, reintentar sin duplicar. No escribir tests que solo busquen CSS o texto del generador. Guardar evidencia con plataforma, viewport, revisión y fecha.

Reparación: fallo reproducible → causa → cambio mínimo → volver a ejecutar → comparar evidencia. Medir rendimiento solo en entorno descrito. Si faltan runtime, SDK o dispositivo, marcar «no ejecutado» y entregar el trabajo comprobable restante.

Fuentes primarias consultadas 2026-09-08:
- https://playwright.dev/docs/emulation
- https://developer.apple.com/xcode/
- https://developer.android.com/studio/run/emulator

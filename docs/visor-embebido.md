# Exploración del visor embebido

Base de Craft: `d94b9c8`. Anfitrión examinado: [GPUI, 503a49c](https://github.com/Maicololiveras/gentle-shell-gpui/tree/503a49cc5aebffb5ff8542b4e2e6fa4c52481c7f/crates/app/src/features).

## Recorrido probado

Un TaskSpace efímero headless carga una página sintética local. La prueba solicita el relevo, recibe frames CDP, los muestra en un viewport independiente y convierte un clic real del viewport en coordenadas de la página original. Un botón comprueba `event.isTrusted` antes de cambiar su texto a «Confirmado». La prueba exige un nuevo frame y comprueba ese mismo texto en una lectura completa de la página original tras devolver el control. La API de lectura de TaskSpace rechaza la lectura durante el relevo. No se modifica el flujo instalado ni se registra una herramienta para el modelo.

Ejecutar la prueba automática con `node --experimental-strip-types --test tests/embedded-viewer.test.ts`. Solo usa contenido local sintético; los dos Chromium de CI son headless. La prueba reporta la cantidad de frames y bytes JPEG por recorrido. No mide memoria total, latencia de entrada nativa ni tráfico de una página pública.

El lanzador de evaluación `node --experimental-strip-types scripts/embedded/open-in-shell.ts <ruta-a-gentle-shell-gpui>` abre el mismo fixture en una tarjeta del anfitrión ya iniciado mediante su comando público. Requiere una validación nativa independiente. Ninguna prueba aquí reinicia la autoridad nativa de la revisión previa.

## Lo que falta para habilitar datos reales

El builtin de navegador en GPUI usa superficies nativas propias y ofrece snapshot, evaluación y screenshot de sus pestañas. La herramienta screen ofrece captura de ventana o pantalla completa. Véanse [browser](https://github.com/Maicololiveras/gentle-shell-gpui/tree/503a49cc5aebffb5ff8542b4e2e6fa4c52481c7f/crates/app/src/features/browser) y [screen](https://github.com/Maicololiveras/gentle-shell-gpui/tree/503a49cc5aebffb5ff8542b4e2e6fa4c52481c7f/crates/app/src/features/screen). Estas rutas no consultan el propietario ni la época de Craft. El perfil privado del lanzador separa almacenamiento, pero no impide observar la tarjeta o la pantalla.

La siguiente unidad necesita una región propiedad del anfitrión con exclusión de todos los canales accesibles al modelo, revocación de frames tardíos y una política explícita frente a capturadores fuera del host. Si esto no se puede imponer en la plataforma y el perfil concretos, el relevo privado para contenido real debe quedar deshabilitado allí. El transporte actual únicamente admite el botón del fixture. No debe usarse para autenticación, texto privado ni páginas externas.

Siguen pendientes el inicio automático normal, Stop, recuperación de pestaña cerrada sin creación, FULL estable y no truncada por interfaz pública, navegación CORE, teclado e IME nativos, lease de inspección y mediciones multiplataforma en GPUI. El visor experimental no acredita la aceptación de esos puntos.

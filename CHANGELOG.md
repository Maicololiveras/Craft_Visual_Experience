# 1.9.0

- Studio detecta desbordes de texto y posibles solapamientos con medidas del navegador. Añade ajuste explícito de altura y redistribución del grupo que conserva posiciones manuales y capas bloqueadas, sin llamadas al modelo.
- Proyecto activo visible y `craft_project status` para distinguir conexión MCP, ruta fijada y motor disponible. Una ruta de binario explícita inválida ya no cae silenciosamente en `go run`.
- Al guardar durante una actualización concurrente, Studio aplica el snapshot más reciente y libera la pausa de refresco: las revisiones siguientes vuelven a aparecer. Regresión determinística y diagnóstico del lienzo ante fallos.
- Lecturas de sesión serializadas con las escrituras y snapshots ordenados para impedir que respuestas tardías reemplacen revisiones recientes o borradores humanos.
- Resolución del ejecutable compartida por construcción, MCP y pruebas; esperas por etapa/vista hidratada y diagnóstico del panel aislado cuando falla.
- `npm run test:all` reúne validación de paquete, Python, Go y recorridos Chromium. CI ejecuta la suite de navegador en Linux y Windows; no equivale a validar adaptadores nativos.
- Skill compacta con una pregunta por turno, flujo coherente shape/screens, evidencia al cierre y guía de conexión. Se mantienen tres propuestas iniciales y hasta 24 vistas por mapa.

# 1.8.0

- CI excluye el repositorio APT ajeno de Google Chrome antes de instalar dependencias de Playwright, evitando que un índice desincronizado bloquee las pruebas. Se mantienen las comprobaciones de integridad y todos los recorridos de navegador.
- Escenas abiertas de capas renderizadas por el binario a HTML/CSS y SVG: grupos, texto, formas, imágenes, botones e inputs con IDs estables.
- Studio permite editar y comentar propuestas antes de elegir: jerarquía, arrastre, redimensionamiento, doble clic de texto, inspector, zoom y adición de componentes. El mapa completo sigue requiriendo elección humana; producción requiere aprobación posterior.
- Regeneraciones con revisión conservan propiedades humanas y nodos añadidos; se rechazan pérdida de vistas editadas y cambios incompatibles de identidad. Las propuestas archivadas pueden recuperarse como nueva revisión.
- Comentarios de propuestas llegan al agente por eventos; Pi distingue shape/screens. Studio actualiza revisiones sin inferencia y retiene borradores locales de propiedades cuando llega una revisión concurrente.
- Los árboles editables viajan en metadatos de la app, fuera del contenido del modelo. Se mantienen el transporte de recursos de 1.7.3, la compatibilidad con plantillas antiguas y la salida TUI nativa.
- Documentación del contrato de escenas, criterios de composición informados por Impeccable y límites reales de fidelidad/exportación. Pruebas Go y recorrido Chromium local/MCP aislado con conservación de ediciones humanas.

# 1.7.3

- Corrige las cards y los prototipos rotos en paneles MCP aislados: los recursos generados se entregan por `craft_review resource` en `_meta`, sin depender de acceso del iframe a localhost ni incluir HTML/base64 en el contenido del modelo.
- Navegación entre vistas, formularios, edición, comentarios y exportación SVG comprobados con MCP real y Chromium en un iframe de origen opaco que bloquea acceso de red a los recursos.
- Caché acotada por revisión, cuatro solicitudes visuales concurrentes y carga de Biblioteca/Referencias al abrirlas. Las versiones archivadas no se modifican.
- Acceso explícito a Studio local y errores de carga visibles. Lectura compartida de artefactos limitada a `.codegraft/cards`, tipos permitidos y 8 MiB; rechaza escapes del directorio.

# 1.7.2

- Icono de extensión basado en la cinta verde del logo de Craft, con fondo transparente y tamaños PNG de 16, 32, 48 y 128 px.
- Iconos registrados para la barra de herramientas y el gestor de extensiones en Chrome/Edge (1.5.1) y Firefox (1.0.1); paquete Chrome actualizado.

# 1.7.1

- Studio muestra el botón SVG en Biblioteca para versiones web y permite descargar el resumen vectorial archivado de la primera vista.
- README y documentación del editor aclaran la diferencia entre el resumen SVG y la captura PNG.
- Se completa el historial de 1.5.0 a 1.7.0 y se incluye este changelog en el paquete instalable.
- La validación comprueba que la versión del paquete tenga una entrada inicial en el changelog; el flujo de navegador comprueba la descarga SVG desde Studio.

# 1.7.0

- Imágenes para plantillas mediante adaptador Go de Pollinations, con clave propia, activación explícita, caché por solicitud y bloqueo de solicitudes duplicadas. El proveedor puede consumir créditos; no se promete generación gratuita.
- Herramientas `image_status` y `generate_image`, imágenes importadas reutilizables y composiciones banner, split e illustration para las vistas web.
- Originales conservados y derivados compactos; HTML/SVG incluyen las imágenes y PNG/PDF pueden exportarlas sin acceso de red durante el renderizado.
- El contrato de implementación conserva los recursos aprobados. Las TUI mantienen su representación ANSI, sin imágenes rasterizadas.

# 1.6.1

- Las regeneraciones conservan propiedades editadas manualmente; `resetElements` permite restablecerlas por vista y `baseRevision` rechaza cambios sobre revisiones antiguas.
- Se rechazan cambios de identidad ambiguos en elementos indexados; recuperar una versión restaura su snapshot exacto.
- Las referencias subidas por la persona notifican al agente mediante `reference.added`, con metadatos compactos y entrega idempotente.
- Las referencias pueden vincularse después de elegir una dirección sin reiniciar el diseño.

# 1.6.0

- Editor manual de texto, visibilidad, tamaño, espaciado y radios, con previsualización y guardado como nueva revisión.
- Biblioteca de artefactos inmutables: abrir, recuperar y exportar HTML/JSON/SVG/ANSI; PNG/PDF mediante Chromium y caché por contenido. El acceso SVG para vistas web desde Studio se corrige en 1.7.1.
- Importación de referencias PNG/JPEG con procedencia, notas y paleta; la imagen solo se entrega al agente cuando la solicita.
- Herramienta `craft_assets`, prompt `/design` para Pi y eventos de edición/recuperación que no equivalen a aprobación.
- El contrato de implementación incluye las propiedades manuales aprobadas.

# 1.5.0

- Studio local accesible desde el navegador, con autenticación por token en loopback y soporte opcional de MCP Apps.
- Prototipos HTML determinísticos: tres alternativas, mapa de vistas y navegación, formularios, búsqueda y estados de ejemplo.
- Navegador Playwright compartido y persistente, pestañas, inspección incremental, capturas opcionales y pausa de acciones del agente al tomar el control humano.
- Comentarios anclados persistentes, envíos idempotentes, aprobación humana y seguimiento de resoluciones con evidencia.
- Separación entre prototipos y URL de la aplicación real; lanzamiento desde la extensión local Chrome/Edge e integración portable MCP bajo licencia MIT.

# 1.4.0

- Corrección de issue #1: handshake `appInfo`, CSP de previews por origen registrado y navegador dedicado visible/persistente con cierre explícito. Prueba con SDK MCP Apps 1.7.2 y Chromium real, incluido modo visible bajo Xvfb en CI.

- Comando portable `npm run build:native` y documentación explícita de requisitos, binarios locales y escucha automática de Pi.

- Servidor MCP instalable para Pi con registro lazy, raíz de proyecto bloqueada y seis herramientas compactas.
- MCP App de Craft Studio para elegir cards, recorrer vistas, comentar y aprobar dentro de hosts compatibles.
- Navegación Playwright acotada reutiliza el runner validado; la extensión Chrome/Edge sigue disponible para navegación y anotación a pantalla completa.
- Recursos, pruebas de protocolo, documentación de instalación y fallback para hosts sin UI embebida.

# 1.3.0

- Pipeline determinístico `shape → select → screens → approve → implementation → compare` controlado por el binario Go.
- Tres direcciones SVG, cards completas por revisión y previsualizador TUI ANSI ejecutable sin plantillas generadas por el agente.
- Máquina de estados durable, comentarios por card, selección persistida y aprobación de la revisión actual.
- Contrato de implementación por stack y comparación píxel a píxel con evidencia.

# 1.2.0

- Motor Go: explorador incremental, baseline/alcance, host nativo y miniaturas cacheadas.
- Inventario y arquitectura en .codegraft; preservación de UI/TUI existente.
- Comentarios del agente con evidencia y aprobación de hallazgos seleccionados.
- Adaptadores de captura por destino para Windows, Android, Simulator y terminal; runner web acotado.
- El instalador del host requiere compilar el binario Go. Capacidades nativas pendientes de validación en sus plataformas.

# 1.1.0

- Craft Studio: propuestas visuales, vistas por dirección y panel nativo Chrome/Edge.
- Native Messaging y listener Pi con eventos por proyecto/revisión.
- ZIP Chrome con manifest.json en la raíz; Firefox conserva su paquete independiente.

# Historial

## 1.0.0

- Skill portable con descubrimiento, alternativas visuales, prototipo, movimiento, debug y feedback.
- Paquete instalable en Pi con prompt y skill.
- Instalador Python y envoltorios Windows/POSIX con respaldo.
- Extensión para anotación y diagnóstico DOM en Chrome/Edge y variante Firefox.
- Prototipo HTML, 32 vistas de escritorio y 12 móviles en Excalidraw.
- Documentación, galerías y comprobaciones automatizadas multiplataforma.

No incluye aplicación nativa terminada, extensión Safari ni publicación npm.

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

# Vistas reutilizables

Usar una fuente geométrica para los iconos y la exportación. Referencia Microfine en assets/icons.json: original, MIT (LICENSE). No convertir un SVG externo en líneas sin conservar curvas, márgenes e identidad. Para Excalidraw las curvas pueden aproximarse con puntos, roughness=0; los dibujos deben ser editables y no imágenes enmarcadas.

El script móvil entrega inicio, conversación, documento y comentarios por perfil. Los perfiles son dimensiones de diseño genéricas: iOS 390×844, Android 360×800 y Android 412×915. Adaptar insets, tipografía, teclado, navegación atrás y controles a plataforma/framework real. La status bar es indicativa; no prueba un dispositivo concreto.

Criterios al ampliar:
- Un objetivo principal por pantalla; áreas táctiles mayores que el glifo.
- Texto escalable y multilinea; no recortar para salvar una maqueta.
- Safe areas y teclado no deben tapar enviar, cancelar ni la selección.
- Paneles móviles en hoja inferior o ruta secundaria; mantener regreso y estado.
- Estados con texto y no solo color. Orden de foco coherente y etiquetas accesibles.
- Diferenciar iconos decorativos de botones. Conservar contraste de texto y controles.

Entregar las alternativas con la misma tarea/contenido. Revisar capturas al tamaño real, no únicamente miniaturas. La exportación del generador no es prueba de importación en Excalidraw; indicarlo si no se pudo probar el editor.

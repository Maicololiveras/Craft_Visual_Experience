# Exploración de Craft_Visual_Experience

Generado: 2026-09-08T19:11:40Z. 39 archivos, 29 resultados reutilizados, 17 ms.

Inventario estático orientativo. Los símbolos y candidatos de plataforma no prueban cómo se renderiza la aplicación: confirmar con código y captura real. No se ejecutaron scripts del proyecto.

## Preservar lo existente

Reutilizar componentes, tokens, navegación y convenciones registrados. Agregar solamente el alcance solicitado. Validar una vista afectada y una vecina. Mantener notas manuales en `NOTES.md`; este archivo se regenera. `baseline.json` conserva la primera exploración.

## Archivos y puntos de extensión

| Archivo | Superficie candidata | Símbolos / anclas |
|---|---|---|
| adapters/browser_review.mjs | source |  |
| adapters/screenview_lite.py | source |  |
| browser-extension/chrome/background.js | source | action |
| browser-extension/chrome/content.js | source | cleanup, key, moved, pick |
| browser-extension/chrome/panel.css | web-ui |  |
| browser-extension/chrome/panel.html | web-ui | project, connect, step1, step2, explore, directions, empty, editor, back, directionTitle, views, nativePreview, nativeImage, nativeTerminal, nativeArtifact, nativeText, nativeSave, annotate, findings, approve, count, comments, submit, continue, status |
| browser-extension/chrome/panel.js | source | node, request, guard, load, render, send |
| browser-extension/chrome/popup.html | web-ui | studio, start, debug, export, clear, status |
| browser-extension/chrome/popup.js | source | count |
| browser-extension/chrome/studio-worker.js | source | ownedPanel, craftAction |
| browser-extension/firefox/background.js | source | action |
| browser-extension/firefox/content.js | source | cleanup, key, moved, pick |
| browser-extension/firefox/popup.html | web-ui | start, debug, export, clear, status |
| browser-extension/firefox/popup.js | source | count |
| docs/craft-flow.html | web-ui | craft-flow-title, craft-flow-desc, arrow, arrow-accent, arrow-link |
| engine/cmd/codegraft/main.go | source | main, emit, run |
| engine/go.mod | source |  |
| engine/internal/core/capture.go | source | captureView |
| engine/internal/core/core_test.go | source | put, TestExploreIncrementalScopeAndBaseline, SaveButton, Dependency, SaveButton, Other, fixture, TestFindingsApprovalAndEvidence, TestNativeFramingAndInvalidEvents, TestThumbnailBounded, BenchmarkExploreCached, Component, save, TestApprovalPinsShownFindingAndTerminalPreview |
| engine/internal/core/explore.go | desktop-wpf | sourceAllowed, sourceList, inferSurface, hash, AtomicJSON, atomicWrite, Explore, within, CheckScope |
| engine/internal/core/preview.go | source | thumbnail, textPreview |
| engine/internal/core/review.go | source | ID, loadSession, validView, findingHash, Findings, AddFinding, stringField, persistEvent, Dispatch, Serve, NativeProject |
| examples/brisa/index.html | web-ui | layout, device, comment, export, rationale, surface, new, total, completed, list, board, status, log, taskDialog, taskForm, title, detailDialog, detailTitle, detailText, commentDialog, commentForm, feedback, report, row, render |
| examples/desktop/build_views.py | source | View, ProjectList, frame-, label- |
| examples/interactive/index.html | web-ui | device, layout, reduce, debugButton, export, frame, page, state, compose, prompt, send, debug, closeDebug, fail, clearLog, log, commentDialog, commentForm, commentText, log, render, comment, apply, message, answer, comment, go, stop, toggleDebug |
| extensions/craft-review.ts | source | stop |
| native-host/host.py | source |  |
| package.json | source |  |
| scripts/install.py | source |  |
| scripts/install_native_host.py | source |  |
| scripts/package_extension.py | source |  |
| scripts/validate.py | source |  |
| skills/craft-visual-experience/assets/interactive-preview.html | web-ui | device, layout, reduce, debugButton, export, frame, page, state, compose, prompt, send, debug, closeDebug, fail, clearLog, log, commentDialog, commentForm, commentText, log, render, comment, apply, message, answer, comment, go, stop, toggleDebug |
| skills/craft-visual-experience/scripts/feedback.py | source |  |
| skills/craft-visual-experience/scripts/mobile_views.py | source | mv- |
| skills/craft-visual-experience/scripts/web_probe.mjs | source |  |
| tests/test_installer.py | source | InstallerTests |
| tests/test_native_host.py | source | NativeHostTests |
| tests/test_screenview_lite.py | source | AdapterTests |

## Tokens encontrados

- engine/internal/core/core_test.go: StaticResource PrimaryButton
- examples/brisa/index.html: --accent:#315e4c; --paper:#faf9f4; --accent:#304fa3; --paper:#f3f5f9}.surface[data-layout="operations"] .stats{display:grid}.surface[data-layout="opera; --accent:#873c29; --paper:#faf6f0}.surface[data-layout="board"] .workspace{display:none}.surface[data-layout="board"
- examples/interactive/index.html: --bg:#fcfcfa; --ink:#203340; --muted:#60737f; --line:#dfe6e9; --accent:#086da7; --fast:140ms; --panel:210ms; --ease:cubic-bezier(.2,.7,.2,1)}*{box-sizing:border-box}body{margin:0
- skills/craft-visual-experience/assets/interactive-preview.html: --bg:#fcfcfa; --ink:#203340; --muted:#60737f; --line:#dfe6e9; --accent:#086da7; --fast:140ms; --panel:210ms; --ease:cubic-bezier(.2,.7,.2,1)}*{box-sizing:border-box}body{margin:0

## Cobertura

0 archivos omitidos por tamaño, tipo o enlace. No incluye carpetas de dependencias, secretos ni archivos ignorados por Git. No garantiza una reconstrucción visual exacta: completar con el adaptador real de la superficie.

import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { launch } from "../core/launcher.ts";
import { type Spaces } from "../core/space-manager.ts";

// A separate, extension-owned window. Agent tools never receive this CDP client.
export async function openGallery(
  spaces: Spaces,
  sessionLabel: string,
  headless = false,
) {
  const html = await readFile(
    new URL("./gallery.html", import.meta.url),
    "utf8",
  );
  const script = await readFile(
    new URL("./gallery-ui.js", import.meta.url),
    "utf8",
  );
  const runtime = await launch("gallery", { headless });
  const client = runtime.client;
  try {
    const { targetInfos } = await client.send("Target.getTargets");
    const targetId = targetInfos.find(
      (t: { type: string; url: string }) =>
        t.type === "page" && t.url === "about:blank",
    )?.targetId;
    if (!targetId) throw new Error("No se pudo abrir la ventana de espacios");
    const { sessionId } = await client.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const send = (method: string, params = {}) =>
      client.send(method, params, sessionId);
    await send("Page.enable");
    await send("Runtime.enable");
    const { frameTree } = await send("Page.getFrameTree");
    const frameId = frameTree.frame.id;
    await send("Page.setDocumentContent", { frameId, html });
    const { executionContextId: contextId } = await send(
      "Page.createIsolatedWorld",
      { frameId, worldName: "craft-gallery" },
    );
    await send("Runtime.addBinding", {
      name: "craftGalleryCommand",
      executionContextId: contextId,
    });
    const evaluate = (expression: string) =>
      send("Runtime.evaluate", { contextId, expression }).then((result) => {
        if (result.exceptionDetails)
          throw new Error("La galería se desconectó");
      });
    await evaluate(script);
    let closed = false,
      busy = false,
      dirty = false;
    let previous = "";
    const close = () => {
      closed = true;
      return runtime.close();
    };
    client.once("disconnect", () => {
      void close().catch(() => {});
    });
    client.on("Target.detachedFromTarget", (p) => {
      if (p.sessionId === sessionId) void close().catch(() => {});
    });
    client.on("Runtime.executionContextsCleared", (_, s) => {
      if (s === sessionId) void close().catch(() => {});
    });
    async function refresh() {
      dirty = true;
      if (busy || closed) return;
      busy = true;
      try {
        while (dirty && !closed) {
          dirty = false;
          const data = JSON.stringify(
            spaces
              .galleryRows()
              .map((row) => ({ ...row, agent: sessionLabel })),
          );
          if (data !== previous) {
            await evaluate("render(" + data + ")");
            previous = data;
          }
        }
      } finally {
        busy = false;
      }
    }
    let commandPending = false;
    client.on("Runtime.bindingCalled", async (p, s) => {
      if (
        closed ||
        s !== sessionId ||
        p.executionContextId !== contextId ||
        p.name !== "craftGalleryCommand" ||
        commandPending
      )
        return;
      commandPending = true;
      try {
        const { action, id, epoch, pageId } = JSON.parse(p.payload);
        if (action === "add")
          await spaces.useOrCreateTaskSpace(
            "Espacio " + randomUUID().slice(0, 8),
            { headless: false },
          );
        else {
          const row = spaces.galleryRows().find((r) => r.id === id);
          const space = row && (await spaces.existing(row.name));
          if (
            !space ||
            space.id !== id ||
            space.epoch !== epoch ||
            space.focusPageId !== pageId
          )
            throw new Error("El espacio cambió. Revisa su estado.");
          if (action === "focus")
            await space.page(pageId).send("Page.bringToFront");
          else if (action === "take" && space.owner === "agent")
            await space.handOff(pageId);
          else if (
            action === "return" &&
            space.owner === "human" &&
            !space.pausing
          )
            space.takeOver();
          else throw new Error("Acción indisponible");
        }
      } catch {
        await evaluate(
          'notice("El espacio cambió o la operación falló. Revisa su estado.")',
        ).catch(() => {});
      } finally {
        commandPending = false;
        await refresh().catch(() => {});
      }
    });
    await refresh();
    await send("Page.bringToFront");
    return {
      close,
      refresh,
      focus: () => send("Page.bringToFront"),
      get closed() {
        return closed;
      },
    };
  } catch (e) {
    await runtime.close();
    throw e;
  }
}

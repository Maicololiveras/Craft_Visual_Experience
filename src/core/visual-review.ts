import type { Page } from "./page.ts";

const sizes = { desktop: [1280, 800], mobile: [390, 844] } as const;
const baselines = new WeakMap<Page, Map<string, string>>();

export async function visualReview(
  page: Page,
  phase: string,
  viewport: string,
  check: () => void,
) {
  if (phase !== "before" && phase !== "after")
    throw new Error("Expected before or after");
  if (viewport !== "desktop" && viewport !== "mobile")
    throw new Error("Expected desktop or mobile");
  const [width, height] = sizes[viewport];
  const frames = baselines.get(page) ?? new Map<string, string>();
  const before = frames.get(viewport);
  if (phase === "after" && !before)
    throw new Error("Capture before on this page and viewport first");
  await page.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  check();
  await page.evaluate(
    "new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))",
  );
  const { data } = await page.send("Page.captureScreenshot", { format: "png" });
  check();
  if (phase === "before") {
    frames.set(viewport, data);
    baselines.set(page, frames);
    return { label: "Punto de partida guardado", width, height };
  }
  // Compose in a separate blank target so the inspected site cannot access either image.
  const { targetId } = await page.client.send("Target.createTarget", {
    url: "about:blank",
    background: true,
  });
  try {
    const { sessionId } = await page.client.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const expression = `(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = ${width * 2}; canvas.height = ${height};
      const ctx = canvas.getContext("2d");
      const frames = ${JSON.stringify([before, data])};
      for (const [i, src] of frames.entries()) {
        const image = new Image();
        image.src = "data:image/png;base64," + src;
        await image.decode();
        ctx.drawImage(image, i * ${width}, 0);
      }
      return canvas.toDataURL("image/png").split(",")[1];
    })()`;
    const result = await page.client.send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    );
    check();
    if (typeof result.result?.value !== "string")
      throw new Error("Unable to compose screenshots");
    return {
      label: "Antes (izquierda) y después (derecha)",
      data: result.result.value,
    };
  } finally {
    await page.client.send("Target.closeTarget", { targetId }).catch(() => {});
  }
}

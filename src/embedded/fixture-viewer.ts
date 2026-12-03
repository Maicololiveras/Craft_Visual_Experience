import { run } from "../core/actions.ts";
import { Spaces } from "../core/space-manager.ts";
import { pageViewer } from "./page-viewer.ts";
import { syntheticSite } from "./synthetic-site.ts";
export async function fixtureViewer() {
  const spaces = new Spaces(),
    site = await syntheticSite();
  try {
    const space = await spaces.useOrCreateTaskSpace("synthetic", {
      headless: true,
      allowOrigins: [site.origin],
    });
    const page = space.page();
    await site.load(page);
    const viewer = await pageViewer(space, page);
    return {
      ...viewer,
      async writeSample(signal?: AbortSignal) {
        if (!viewer.displayed() || space.needsSnapshot)
          throw new Error("Wait for the verified context");
        await space.mutate(page.id, async (check) => {
          await run(
            page,
            [
              {
                action: "fill",
                target: "Texto de prueba",
                value: "Gentle Shell",
              },
            ],
            check,
            signal,
            undefined,
            undefined,
            true,
          );
          check();
        });
      },
      siteOrigin: site.origin,
      async close() {
        try {
          await viewer.close();
        } finally {
          site.close();
          await spaces.shutdown();
        }
      },
    };
  } catch (e) {
    site.close();
    await spaces.shutdown();
    throw e;
  }
}

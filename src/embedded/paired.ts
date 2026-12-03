// Synthetic QA only. The host is started by the person with the same pairing secret.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fixtureViewer } from "./fixture-viewer.ts";

export async function openPairedFixture(
  executable = process.env.GENTLE_CRAFT_GPUI_EXECUTABLE,
) {
  const pairing = process.env.GENTLE_CRAFT_FIXTURE_PAIRING;
  if (!executable || !pairing || pairing.length < 32)
    throw new Error("Configure the GPUI fixture executable and pairing first");
  const fixture = await fixtureViewer();
  try {
    const operation = {
      op: "open_craft_fixture",
      pairing,
      space: fixture.space.id,
      page: fixture.page.id,
      epoch: fixture.space.epoch + 1,
      url: fixture.url,
    };
    const result = await promisify(execFile)(
      executable,
      ["--browser", "--json", JSON.stringify(operation)],
      { timeout: 15000 },
    );
    const binding = JSON.parse(result.stdout).ok;
    await fixture.bind(binding);
    return {
      close: fixture.close,
      writeSample: fixture.writeSample,
      status: () => ({
        surface: binding.surface,
        displayed: fixture.displayed(),
        space: fixture.space.id,
        page: fixture.page.id,
        owner: fixture.space.owner,
        verified: !!fixture.returnedSnapshot(),
      }),
    };
  } catch {
    await fixture.close();
    throw new Error(
      "GPUI did not confirm the synthetic surface. Check the host pairing and close any previous fixture card.",
    );
  }
}

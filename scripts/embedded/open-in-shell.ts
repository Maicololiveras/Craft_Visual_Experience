// Manual synthetic QA. The executable routes the operation to an already running GPUI app.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { fixtureViewer } from "./fixture-viewer.ts";

const executable = process.argv[2];
if (!executable) throw new Error("Provide the path to gentle-shell-gpui");
const request = (op: Record<string, unknown>) =>
  promisify(execFile)(executable, ["--browser", "--json", JSON.stringify(op)], {
    timeout: 15000,
  });
const fixture = await fixtureViewer();
const name = "craft-fixture-" + randomUUID();
try {
  await request({
    op: "open",
    name,
    url: fixture.url,
    profile: "private",
    show: true,
  });
  console.log(
    "Fixture abierto en GPUI. Pulsa Confirmar dentro de la página. Ctrl+C termina la prueba.",
  );
  await new Promise<void>((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
} finally {
  await fixture.close();
  await request({ op: "close", tab: name }).catch(() => {});
}

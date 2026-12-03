// Dedicated disposable desktop runner only. Launch the actual host, then
// require its webview to decode a frame before checking the model-facing CLI.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { openPairedFixture } from "../../src/embedded/paired.ts";

if (process.env.GITHUB_ACTIONS !== "true" || !process.argv[2])
  throw new Error(
    "Run on a disposable GitHub desktop runner with the host binary",
  );
const executable = resolve(process.argv[2]);
const root = await mkdtemp(join(tmpdir(), "craft-host-"));
process.env.GENTLE_SHELL_GPUI_DATA_DIR = join(root, "host");
process.env.GENTLE_CRAFT_FIXTURE_PAIRING = randomBytes(32).toString("hex");
await mkdir(process.env.GENTLE_SHELL_GPUI_DATA_DIR);
await writeFile(
  join(process.env.GENTLE_SHELL_GPUI_DATA_DIR, "settings.json"),
  JSON.stringify({ onboarding: { done: true } }),
);
const host = spawn(executable, [root], { stdio: "inherit" });
const invoke = async (mode: string, op: Record<string, unknown>) => {
  try {
    return JSON.parse(
      (
        await promisify(execFile)(
          executable,
          [mode, "--json", JSON.stringify(op)],
          { timeout: 5000 },
        )
      ).stdout,
    );
  } catch (error) {
    const out = (error as { stdout?: string }).stdout;
    if (out) return JSON.parse(out);
    throw new Error("Host CLI unavailable");
  }
};
let fixture: Awaited<ReturnType<typeof openPairedFixture>> | undefined;
try {
  const deadline = Date.now() + 90000;
  while (true) {
    assert.equal(
      host.exitCode,
      null,
      "GPUI exited before creating a workspace",
    );
    try {
      if ((await invoke("--browser", { op: "tabs" })).ok) break;
    } catch {}
    assert.ok(Date.now() < deadline, "GPUI workspace did not start");
    await delay(500);
  }
  fixture = await openPairedFixture(executable);
  while (!fixture.status().displayed) {
    assert.ok(
      Date.now() < deadline,
      "Native webview did not decode the original page frame",
    );
    await delay(200);
  }
  await fixture.writeSample();
  const tabs = (await invoke("--browser", { op: "tabs" })).ok.tabs;
  const i = tabs.findIndex((t: { protected?: boolean }) => t.protected);
  assert.ok(i >= 0);
  assert.deepEqual(tabs[i], { protected: true });
  for (const op of [
    { op: "eval", js: "document.title" },
    { op: "snapshot" },
    { op: "screenshot" },
    { op: "act", action: "press", text: "Tab" },
  ]) {
    assert.equal(
      (await invoke("--browser", { ...op, tab: String(i + 1) })).error?.kind,
      "not_allowed",
    );
  }
  assert.equal(
    (await invoke("--screen", { op: "screenshot" })).error?.kind,
    "not_allowed",
  );
  console.log(
    "Native GPUI decoded a Chromium frame; protected browser and screen operations denied.",
  );
} finally {
  try {
    await fixture?.close();
  } finally {
    host.kill();
  }
}

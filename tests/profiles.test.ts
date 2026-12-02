import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import extension from "../src/extension/index.ts";
import { Spaces } from "../src/core/space-manager.ts";
import { run } from "../src/core/actions.ts";
import { fixture } from "./fixture.ts";
import { dataDir } from "../src/core/launcher.ts";
test("attached spaces close only their own tabs and persistent sessions retain storage", async (t) => {
  const host = await fixture(),
    spaces = new Spaces(),
    dir = await mkdtemp(join(tmpdir(), "gentle-profiles-test-"));
  const variable =
    process.platform === "win32" ? "LOCALAPPDATA" : "XDG_DATA_HOME";
  const prior = process.env[variable];
  process.env[variable] = dir;
  t.after(async () => {
    await spaces.shutdown();
    await host.close();
    if (prior === undefined) delete process.env[variable];
    else process.env[variable] = prior;
    await rm(dir, { force: true, recursive: true, maxRetries: 4 });
  });
  const opts = { mode: "persistent" as const, allowOrigins: [host.url] };
  const original = await spaces.useOrCreateTaskSpace("profile", opts);
  const page = original.page();
  await run(page, [{ action: "navigate", url: host.url }], () => {});
  await page.evaluate('localStorage.setItem("profile-test","verified")');
  const [port] = (
    await readFile(
      join(
        dataDir(),
        "profiles",
        Buffer.from("profile").toString("hex"),
        "DevToolsActivePort",
      ),
      "utf8",
    )
  ).split("\n");
  const attached = await spaces.useOrCreateTaskSpace("delegated", {
    mode: "attached",
    endpoint: "http://127.0.0.1:" + port,
  });
  assert.notEqual(attached.page().id, page.id);
  await run(attached.page(), [{ action: "navigate", url: host.url }], () => {});
  assert.equal(
    await attached.page().evaluate('localStorage.getItem("profile-test")'),
    "verified",
  );
  const tools = new Map(),
    commands = new Map(),
    events = new Map();
  const messages: string[] = [],
    notices: string[] = [];
  extension({
    registerTool: (tool) => tools.set(tool.name, tool),
    registerCommand: (name, cmd) => commands.set(name, cmd),
    on: (name, handler) => events.set(name, handler),
    sendMessage: (m) => {
      messages.push(m.customType);
    },
  });
  const ctx = { ui: { notify: (text: string) => notices.push(text) } };
  const invoke = (action: string, args = {}) =>
    tools
      .get("craft_browser")
      .execute(
        "test",
        { name: "auth", action, ...args },
        undefined,
        undefined,
        ctx,
      );
  try {
    await invoke("space", {
      options: { mode: "attached", endpoint: "http://127.0.0.1:" + port },
    });
    await invoke("run", { steps: [{ action: "navigate", url: host.url }] });
    await invoke("requestHuman", { reason: "login" });
    await invoke("requestHuman", { reason: "login" });
    assert.equal(notices.length, 1);
    assert.match(notices[0], /Inicia sesión/);
    for (const action of ["snapshot", "quick", "learnings", "newPage", "close"])
      await assert.rejects(invoke(action));
    await assert.rejects(invoke("run", { steps: [] }));
    await assert.rejects(invoke("handoff", { owner: "agent" }));
    await commands.get("browser-resume").handler("auth", ctx);
    await invoke("snapshot");
    assert.deepEqual(messages, [
      "gentle-browser-needs-human",
      "gentle-browser-resumed",
    ]);
  } finally {
    await events.get("session_shutdown")();
  }
  await spaces.close("delegated");
  assert.equal(await page.evaluate("location.origin"), host.url);
  await spaces.close("profile");
  const reopened = await spaces.useOrCreateTaskSpace("profile", opts);
  await run(reopened.page(), [{ action: "navigate", url: host.url }], () => {});
  assert.equal(
    await reopened.page().evaluate('localStorage.getItem("profile-test")'),
    "verified",
  );
});
test("TTL is suspended during an operation", async () => {
  const spaces = new Spaces();
  try {
    await spaces.use("ttl", { ttlMs: 30 }, async (s) => {
      await delay(70);
      assert.equal(await s.page().evaluate("1"), 1);
      s.handOff();
    });
    await delay(100);
    assert.deepEqual(spaces.names(), ["ttl"]);
    (await spaces.existing("ttl"))!.takeOver();
    await delay(200);
    assert.deepEqual(spaces.names(), []);
  } finally {
    await spaces.shutdown();
  }
});

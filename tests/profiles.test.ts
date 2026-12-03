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
    for (let round = 1; round <= 3; round++) {
      await t.test("popup login handoff round " + round, async () => {
        const result = async (action: string, args = {}) =>
          JSON.parse((await invoke(action, args)).content[0].text);
        const opened = await result("run", {
          compact: true,
          steps: [
            { action: "navigate", url: host.url + "/login-start" },
            { action: "click", target: "Iniciar sesión" },
            { action: "waitForNewTab" },
          ],
        });
        const { pageId } = opened.find((item: any) => item.opened);
        assert.ok(pageId);
        assert.deepEqual(opened.at(-1), { completed: 3 });
        await invoke("requestHuman", { pageId, reason: "login" });
        assert.equal((await result("space")).controlPage, pageId);
        await assert.rejects(invoke("snapshot", { pageId }), /person/);
        // Independent driver stands in for the person in CI.
        const { sessionId } = await page.client.send("Target.attachToTarget", {
          targetId: pageId,
          flatten: true,
        });
        await page.client.send(
          "Runtime.evaluate",
          {
            expression:
              "document.querySelector('input').value='fixture-secret';document.querySelector('form').requestSubmit()",
          },
          sessionId,
        );
        await page.client.send("Target.detachFromTarget", { sessionId });
        await commands.get("browser-resume").handler("auth", ctx);
        await assert.rejects(
          invoke("run", { pageId, steps: [] }),
          /fresh snapshot/,
        );
        const limit = Date.now() + 5000;
        while (
          !JSON.stringify(await result("snapshot", { pageId })).includes(
            "Acceso confirmado",
          )
        ) {
          assert.ok(Date.now() < limit, "Expected signed-in heading");
          await delay(20);
        }
        await assert.rejects(
          invoke("run", {
            pageId,
            steps: [
              { action: "waitForHeading", target: "Acceso confirmado" },
              {
                action: "evaluate",
                expression:
                  "localStorage.setItem('saved','1');throw Error('fixture-secret')",
              },
              { action: "click", target: "unused" },
            ],
          }),
        );
        const ledger = await result("history");
        assert.deepEqual(
          ledger.at(-1).steps.map((s: any) => s.state),
          ["completed", "failed-possible-effect", "pending"],
        );
        assert.ok(!JSON.stringify(ledger).includes("fixture-secret"));
      });
    }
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
      await s.handOff();
    });
    await delay(100);
    assert.deepEqual(spaces.names(), ["ttl"]);
    (await spaces.existing("ttl"))!.takeOver();
    // Expiration starts disposal. The directory removes the row after Chromium exits.
    const deadline = Date.now() + 10000;
    while (spaces.names().length && Date.now() < deadline) await delay(25);
    assert.deepEqual(spaces.names(), []);
  } finally {
    await spaces.shutdown();
  }
});

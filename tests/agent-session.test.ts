import assert from "node:assert/strict";
import test from "node:test";
import extension from "../src/extension/index.ts";
import { fixture } from "./fixture.ts";

test("host sessions isolate tabs and enforce cancellation and human ownership", async (t) => {
  const host = await fixture(),
    tools = new Map(),
    cmds = new Map(),
    events = new Map();
  extension({
    registerTool: (tool) => tools.set(tool.name, tool),
    registerCommand: (n, c) => cmds.set(n, c),
    on: (n, f) => events.set(n, f),
  });
  t.after(async () => {
    await events.get("session_shutdown")();
    await host.close();
  });
  const ctx = (id: string) => ({
    sessionManager: { getSessionId: () => id },
    ui: { notify: () => {} },
  });
  const call = async (
    id: string,
    action: string,
    opts = {},
    signal?: AbortSignal,
  ) =>
    JSON.parse(
      (
        await tools
          .get("craft_browser")
          .execute("test", { action, ...opts }, signal, undefined, ctx(id))
      ).content[0].text,
    );
  await assert.rejects(call("a", "space", {}, AbortSignal.abort()));
  assert.deepEqual((await call("a", "status")).spaces, []);
  const [a, b] = await Promise.all(["a", "b"].map((id) => call(id, "space")));
  assert.notEqual(a.pages[0], b.pages[0]);
  await assert.rejects(
    call("b", "snapshot", { pageId: a.pages[0] }),
    /Unknown page/,
  );
  await call("a", "run", {
    steps: [
      { action: "navigate", url: host.url },
      { action: "evaluate", expression: "localStorage.test='agent-a'" },
    ],
  });
  const result = await call("b", "run", {
    steps: [
      { action: "navigate", url: host.url },
      { action: "evaluate", expression: "localStorage.test ?? null" },
    ],
  });
  assert.equal(result[0], null);
  await call("a", "handoff", { owner: "human" });
  for (const action of [
    "snapshot",
    "quick",
    "learnings",
    "close",
    "newPage",
    "run",
    "handoff",
  ])
    await assert.rejects(
      call("a", action, { owner: "agent", steps: [] }),
      /person|human/,
    );
  await cmds.get("browser-resume").handler("default", ctx("b"));
  await assert.rejects(call("a", "snapshot"), /person|human/);
  await cmds.get("browser-resume").handler("default", ctx("a"));
  await assert.rejects(call("a", "run", { steps: [] }), /fresh snapshot/);
  await call("a", "snapshot");
  const controller = new AbortController();
  const batch = call(
    "a",
    "run",
    {
      steps: [
        { action: "evaluate", expression: "localStorage.first='yes'" },
        { action: "wait", target: "Missing", timeoutMs: 10000 },
        { action: "evaluate", expression: "localStorage.late='yes'" },
      ],
    },
    controller.signal,
  );
  setTimeout(() => controller.abort(), 200);
  await assert.rejects(batch, /cancelled/);
  const after = await call("a", "run", {
    steps: [{ action: "evaluate", expression: "localStorage.late ?? null" }],
  });
  assert.equal(after[0], null);
  const [snap] = await call("a", "run", {
    steps: [
      {
        action: "evaluate",
        expression: `document.body.innerHTML='<input autocomplete="one-time-code" aria-label="Código" value="123098">' ; void 0`,
      },
      { action: "snapshot" },
    ],
  }).then((r) => r.slice(-1));
  assert.match(JSON.stringify(snap), /Código/);
  assert.doesNotMatch(JSON.stringify(snap), /123098/);
  const rows = await call("a", "run", {
    steps: [
      { action: "navigate", url: host.url },
      { action: "waitForUrl", url: host.url + "/" },
      {
        action: "evaluate",
        expression: "document.body.innerHTML = '<h1>Medellín</h1>'; void 0",
      },
      { action: "waitForHeading", target: "Medellín" },
      {
        action: "evaluate",
        expression: `document.body.innerHTML = '<a href="/frame" rel="opener" target="_blank">Abrir detalle</a>'; void 0`,
      },
      { action: "click", target: "Abrir detalle" },
      { action: "waitForNewTab" },
    ],
  });
  assert.ok(rows.some((r: any) => r?.opened && r.origin === host.url));
  for (const phase of ["before", "after"]) {
    const review = await tools
      .get("craft_browser")
      .execute(
        "visual",
        { action: "visualReview", phase, viewport: "mobile" },
        undefined,
        undefined,
        ctx("a"),
      );
    if (phase === "before") {
      assert.equal(review.content.length, 1);
      continue;
    }
    const png = Buffer.from(review.content[1].data, "base64");
    assert.equal(png.readUInt32BE(16), 780);
    assert.equal(png.readUInt32BE(20), 844);
  }
  const options: string[][] = [];
  await cmds.get("navegadores").handler("", {
    ...ctx("a"),
    ui: {
      notify: () => {},
      select: async (_title: string, choices: string[]) => {
        options.push(choices);
        return undefined;
      },
    },
  });
  assert.ok(options[0].length >= 2);
});

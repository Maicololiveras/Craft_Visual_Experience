import test from "node:test";
import assert from "node:assert/strict";
import { Snapshots } from "../src/core/snapshot.ts";
import { networkPolicy } from "../src/core/network-guard.ts";
import extension from "../src/extension/index.ts";
test("loadout has one visible tool, registration and status are lazy", async () => {
  const tools: any[] = [],
    events = new Map();
  const registered = new Set(["browser"]); // Built-in GPUI tool.
  extension({
    registerTool: (t) => {
      assert.ok(!registered.has(t.name), "Duplicate tool: " + t.name);
      registered.add(t.name);
      tools.push(t);
    },
    on: (e, f) => events.set(e, f),
  });
  const loadout = { declared: [{ name: "codemode" }, ...tools] };
  assert.deepEqual(
    tools.filter((t) => !t.prepareLoadout(loadout)).map((t) => t.name),
    ["craft_browser"],
  );
  const { content } = await tools[0].execute("id", { action: "status" });
  assert.deepEqual(JSON.parse(content[0].text), { spaces: [] });
  await events.get("session_shutdown")();
});
test("truncation preserves unseen changes and removal identity", () => {
  const snap = new Snapshots(),
    rows = ["a", "b", "c"].map((loc) => ({ loc, name: loc, role: "link" }));
  const first = snap.project(rows, { maxTokens: 22 });
  assert.ok(first.truncated);
  const rest = snap.project(rows, { diff: true });
  assert.equal(rest.nodes.length + first.nodes.length, 3);
  const next = snap.project([rows[0], { ...rows[1], name: "updated" }], {
    diff: true,
  });
  assert.deepEqual(
    next.nodes.map((n) => n.op),
    ["modified", "removed"],
  );
});
test("origin policy validates scheme, identity and port", () => {
  const policy = networkPolicy(["http://localhost:3000"]);
  assert.ok(policy.permits("http://localhost:3000/example"));
  assert.ok(!policy.permits("http://localhost:3001"));
  assert.ok(!policy.permits("file:///tmp/file"));
  assert.throws(() => networkPolicy(["https://user@localhost"]));
});

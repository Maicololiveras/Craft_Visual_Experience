import test from "node:test";
import assert from "node:assert/strict";
import { quick } from "../src/core/quick.ts";
import { access } from "node:fs/promises";
import { visualReview } from "../src/core/visual-review.ts";
import { Spaces } from "../src/core/space-manager.ts";
import { run } from "../src/core/actions.ts";
import { openGallery } from "../src/extension/gallery.ts";
import { fixture } from "./fixture.ts";

test("gallery opens on Chromium; human handoff revokes task cleanup and visual baselines", async (t) => {
  const host = await fixture();
  let refresh = () => {};
  const spaces = new Spaces("gallery-test", () => refresh());
  const gallery = await openGallery(spaces, "Agente de pruebas", true);
  refresh = () => {
    void gallery.refresh().catch(() => {});
  };
  t.after(async () => {
    await gallery.close();
    await spaces.shutdown();
    await host.close();
  });
  const a = await spaces.useOrCreateTaskSpace("research", undefined, "task-a");
  const b = await spaces.useOrCreateTaskSpace("other", undefined, "task-b");
  const c = await spaces.useOrCreateTaskSpace("human", undefined, "task-a");
  const d = await spaces.useOrCreateTaskSpace(
    "persistent",
    { mode: "persistent" },
    "task-a",
  );
  const capture = (await quick(c.page(), "screenshot")) as { path: string };
  await visualReview(c.page(), "before", "mobile", () => {});
  await c.handOff();
  await assert.rejects(access(capture.path), { code: "ENOENT" });
  await assert.rejects(
    visualReview(c.page(), "after", "mobile", () => {}),
    /Capture before/,
  );
  assert.equal(
    spaces.galleryRows().find((row) => row.id === c.id)?.private,
    true,
  );
  assert.equal(spaces.galleryRows().find((row) => row.id === c.id)?.site, "");
  await gallery.refresh();
  await Promise.all([spaces.finishTask("task-a"), spaces.finishTask("task-a")]);
  assert.ok(!spaces.existing(a.name));
  for (const space of [b, c, d])
    assert.equal(await spaces.existing(space.name), space);
  c.takeOver();
  assert.ok(spaces.galleryRows().find((row) => row.id === c.id)?.verifying);
});

test("learned names cannot override ambiguity or stale DOM identity; empty fill respects readonly", async (t) => {
  const host = await fixture(),
    spaces = new Spaces();
  t.after(async () => {
    await spaces.shutdown();
    await host.close();
  });
  const p = (await spaces.useOrCreateTaskSpace("guards")).page();
  const batch = (steps: Parameters<typeof run>[1]) => run(p, steps, () => {});
  await batch([{ action: "navigate", url: host.url }]);
  await p.evaluate(
    `document.body.innerHTML='<button id="save">Guardar</button><input readonly value="intacto" aria-label="Campo">'`,
  );
  await batch([{ action: "wait", target: "Guardar" }]);
  const ref = (await p.snapshot({})).nodes.find(
    (n) => n.node.name === "Guardar",
  )!.node.ref;
  await p.evaluate(
    "document.querySelector('button').replaceWith(document.querySelector('button').cloneNode(true))",
  );
  await assert.rejects(
    batch([{ action: "click", target: ref }]),
    /Stale|Unknown snapshot/,
  );
  await p.evaluate(
    "document.body.append(document.querySelector('button').cloneNode(true))",
  );
  await assert.rejects(
    batch([{ action: "click", target: "Guardar" }]),
    /Ambiguous/,
  );
  await assert.rejects(
    batch([{ action: "fill", target: "Campo", value: "" }]),
    /cannot receive/,
  );
  assert.equal(
    await p.evaluate("document.querySelector('input').value"),
    "intacto",
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { Spaces } from "../src/core/space-manager.ts";
import { TaskGallery } from "../src/embedded/task-gallery.ts";

// The desktop host is exercised separately in native-smoke. Chromium here
// supplies both the original page and an independent renderer for the viewer.
test("gallery borrows one live task page and rejects other names and leases", async (t) => {
  const tasks = new Spaces("qa-session"),
    renderer = new Spaces();
  let registrations = 0;
  const gallery = new TaskGallery(async (viewer) => {
    registrations++;
    const host = (await renderer.useOrCreateTaskSpace("renderer")).page();
    await viewer.bind({
      surface: 1,
      space: viewer.space.id,
      page: viewer.page.id,
      epoch: viewer.space.epoch + 1,
      protected: true,
    });
    await host.send("Page.navigate", { url: viewer.url });
  });
  t.after(async () => {
    await gallery.close();
    await renderer.shutdown();
    await tasks.shutdown();
  });
  await assert.rejects(
    gallery.ensure(tasks, "A", "run", () => false),
    /Inactive/,
  );
  assert.deepEqual(tasks.names(), []);
  const call = () => gallery.ensure(tasks, "A", "run", () => true);
  const [a, b] = await Promise.all([call(), call()]);
  assert.equal(a, b);
  assert.equal(a.space, await tasks.existing("A"));
  assert.equal(registrations, 1);
  assert.equal(a.space.page(a.pageId).id, a.pageId);
  await a.space.handOff(a.pageId);
  await assert.rejects(
    gallery.ensure(tasks, "alias", "run", () => true),
    /owns/,
  );
  await assert.rejects(
    gallery.ensure(tasks, "A", "other", () => true),
    /owns/,
  );
  assert.deepEqual(tasks.names(), ["A"]);
  await gallery.finish("run");
  assert.equal(a.live(), true);
  await gallery.close();
  assert.equal(a.live(), false);
  assert.equal(await tasks.existing("A"), a.space);
});

test("ordinary registered tool opens the selected task session once", async (t) => {
  const { ordinaryTask } = await import("../scripts/embedded/ordinary-task.ts");
  const renderer = new Spaces();
  const original = process.env.GENTLE_CRAFT_NATIVE_GALLERY;
  process.env.GENTLE_CRAFT_NATIVE_GALLERY = "synthetic";
  t.after(async () => {
    if (original === undefined) delete process.env.GENTLE_CRAFT_NATIVE_GALLERY;
    else process.env.GENTLE_CRAFT_NATIVE_GALLERY = original;
    await renderer.shutdown();
  });
  let count = 0;
  const stop = await ordinaryTask(async (viewer) => {
    count++;
    const host = (await renderer.useOrCreateTaskSpace("renderer")).page();
    await viewer.bind({
      surface: 4,
      space: viewer.space.id,
      page: viewer.page.id,
      epoch: viewer.space.epoch + 1,
      protected: true,
    });
    await host.send("Page.navigate", { url: viewer.url });
  });
  t.after(stop);
  assert.equal(count, 1);
});

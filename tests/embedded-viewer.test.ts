import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fixtureViewer } from "../scripts/embedded/fixture-viewer.ts";
import { Spaces } from "../src/core/space-manager.ts";

test("fixture viewer forwards a trusted click to the same TaskSpace page", async (t) => {
  const demo = await fixtureViewer(),
    driver = new Spaces();
  t.after(async () => {
    await driver.shutdown();
    await demo.close();
  });
  const host = (
    await driver.useOrCreateTaskSpace("viewport", { headless: true })
  ).page();
  await host.send("Page.navigate", { url: demo.url });
  const deadline = Date.now() + 15000;
  while (
    !(await host.evaluate(
      "document.querySelector('output')?.textContent==='Página de prueba disponible'",
    ))
  ) {
    assert.ok(Date.now() < deadline, "No frame reached the viewport");
    await delay(30);
  }
  await assert.rejects(
    demo.space.read(() => demo.page.snapshot({})),
    /person/,
  );
  const before = await host.evaluate("document.querySelector('img').src");
  const { x, y } = await host.evaluate(
    "(()=>{const r=document.querySelector('img').getBoundingClientRect();return {x:r.left+90*r.width/640,y:r.top+55*r.height/360}})()",
  );
  for (const type of ["mousePressed", "mouseReleased"])
    await host.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      clickCount: 1,
    });
  while (
    (await host.evaluate("document.querySelector('img').src")) === before
  ) {
    assert.ok(Date.now() < deadline, "Page effect not rendered");
    await delay(30);
  }
  demo.space.takeOver();
  const snap = await demo.space.read(() => demo.page.snapshot({ diff: false }));
  assert.ok(snap.nodes.some((n) => n.node.name === "Confirmado"));
  t.diagnostic(JSON.stringify(demo.metrics()));
});

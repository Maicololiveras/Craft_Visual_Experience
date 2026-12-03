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
  const ack = {
    surface: 1,
    protected: true,
    space: demo.space.id,
    page: demo.page.id,
    epoch: demo.space.epoch + 1,
  };
  await assert.rejects(demo.bind({ ...ack, page: "wrong" }));
  await demo.bind(ack);
  await host.send("Page.navigate", { url: demo.url });
  let deadline = Date.now() + 15000;
  while (
    !(await host.evaluate("document.querySelector('#take')?.disabled===false"))
  ) {
    assert.ok(Date.now() < deadline);
    await delay(20);
  }
  let finish!: () => void;
  const reading = demo.space.read(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  try {
    const take = await host.evaluate(
      "(()=>{const r=document.querySelector('#take').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
    );
    for (const type of ["mousePressed", "mouseReleased"])
      await host.send("Input.dispatchMouseEvent", {
        type,
        ...take,
        button: "left",
        clickCount: 1,
      });
    deadline = Date.now() + 15000;
    while (!demo.space.pausing) {
      assert.ok(Date.now() < deadline);
      await delay(10);
    }
  } finally {
    finish();
    await assert.rejects(reading, /changed during reading/);
  }
  deadline = Date.now() + 15000;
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
  await assert.rejects(demo.writeSample(), /control|stopped/i);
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
  deadline = Date.now() + 15000;
  while (
    (await host.evaluate("document.querySelector('img').src")) === before
  ) {
    assert.ok(Date.now() < deadline, "Page effect not rendered");
    await delay(30);
  }
  const click = async (x: number, y: number) => {
    for (const type of ["mousePressed", "mouseReleased"])
      await host.send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        clickCount: 1,
      });
  };
  const rect = await host.evaluate(
    "(()=>{const r=document.querySelector('img').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()",
  );
  await click(rect[0] + (50 * rect[2]) / 640, rect[1] + (128 * rect[3]) / 360);
  await host.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ñ",
    text: "ñ",
  });
  await host.send("Input.dispatchKeyEvent", { type: "keyUp", key: "ñ" });
  await host.send("Input.dispatchMouseEvent", {
    type: "mouseWheel",
    x: rect[0] + 50,
    y: rect[1] + 100,
    deltaX: 0,
    deltaY: 180,
  });
  // A second space shares the fixture origin, never its storage partition.
  const neighbor = (await driver.useOrCreateTaskSpace("neighbor")).page();
  await neighbor.send("Page.navigate", {
    url: new URL("/fixture", demo.siteOrigin).href,
  });
  await neighbor.evaluate(
    "localStorage.setItem('partition','neighbor');document.cookie='synthetic=neighbor;path=/'",
  );
  const button = await host.evaluate(
    "(()=>{const b=giveBack.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()",
  );
  await click(button[0], button[1]);
  deadline = Date.now() + 15000;
  while (!demo.returnedSnapshot()) {
    assert.ok(Date.now() < deadline, "Return did not verify the context");
    await delay(30);
  }
  const snap = demo.returnedSnapshot()!;
  assert.equal(snap.truncated, false);
  assert.ok(snap.nodes.some((n) => n.node.name === "Confirmado"));
  assert.ok(snap.nodes.some((n) => n.node.value === "ñ"));
  assert.ok(await demo.page.evaluate("scrollY>0"));
  assert.equal(
    await demo.page.evaluate("localStorage.getItem('partition')"),
    null,
  );
  assert.equal(
    await demo.page.evaluate("document.cookie.includes('synthetic=neighbor')"),
    false,
  );
  await demo.writeSample();
  assert.equal(
    await demo.page.evaluate("document.querySelector('input').value"),
    "Gentle Shell",
  );
  deadline = Date.now() + 15000;
  while (
    !(await host.evaluate(
      "!!document.querySelector('img').getAttribute('src')",
    ))
  ) {
    assert.ok(Date.now() < deadline, "No frame after human return");
    await delay(20);
  }
  t.diagnostic(JSON.stringify(demo.metrics()));
});

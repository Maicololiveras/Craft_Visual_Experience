import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core/actions.ts";
import { Spaces } from "../src/core/space-manager.ts";
import { fixture } from "./fixture.ts";

test("search controls report dispatched keys, clean labels and ambiguous choices", async (t) => {
  const spaces = new Spaces();
  const host = await fixture();
  t.after(async () => {
    await spaces.shutdown();
    await host.close();
  });
  const page = (await spaces.useOrCreateTaskSpace("search-controls")).page();
  await run(page, [{ action: "navigate", url: host.url }], () => {});
  await page.evaluate(`document.body.innerHTML =
    '<span hidden id="label"><style>.noise{color:red}</style>Consulta</span>' +
    '<textarea aria-labelledby="label"></textarea>' +
    '<section id="first"><button>Buscar<style>.other{color:blue}</style></button></section>' +
    '<section id="second"><input type="submit" value="Buscar"></section>';
    const input = document.querySelector('textarea');
    let query;
    input.oninput = e => { if (e.isTrusted) query = input.value; };
    input.onkeydown = e => {
      if (e.key === "Enter" && query === "Medellín") {
        e.preventDefault();
        document.body.insertAdjacentHTML("beforeend","<h1>Resultados</h1>");
      }
    };`);
  const rows = await page.rows();
  assert.deepEqual(
    rows.map((r) => r.name),
    ["Consulta", "Buscar", "Buscar"],
  );
  await assert.rejects(
    run(page, [{ action: "click", target: "Buscar" }], () => {}),
    /2 matches.*loc=/,
  );
  await run(
    page,
    [{ action: "wait", target: "Buscar", scope: "#second" }],
    () => {},
  );
  const compact = await run(
    page,
    [{ action: "press", key: "Enter", target: "Consulta" }],
    () => {},
    undefined,
    undefined,
    undefined,
    true,
  );
  assert.match(JSON.stringify(compact), /unverified/);
  await assert.rejects(
    run(
      page,
      [{ action: "waitForHeading", target: "Resultados", timeoutMs: 50 }],
      () => {},
    ),
    /Step 1\/1.*50 ms/,
  );
  await run(
    page,
    [
      { action: "fill", target: "Consulta", value: "Medellín" },
      { action: "press", target: "Consulta", key: "Enter" },
      { action: "waitForHeading", target: "Resultados" },
    ],
    () => {},
  );
});

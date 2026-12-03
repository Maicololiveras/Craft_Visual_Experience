import { createServer as createTcpServer } from "node:net";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { Spaces } from "../src/core/space-manager.ts";
import { run, listLearnings } from "../src/core/actions.ts";
import { quick } from "../src/core/quick.ts";
import { fixture } from "./fixture.ts";
test("Chromium task isolation, policy, snapshots, actions, learning and shutdown", async (t) => {
  const host = await fixture(),
    other = await fixture(),
    spaces = new Spaces();
  t.after(async () => {
    await spaces.shutdown();
    await host.close();
    await other.close();
  });
  const [a, b] = await Promise.all(
    ["a", "b"].map((name) =>
      spaces.useOrCreateTaskSpace(name, { allowOrigins: [host.url] }),
    ),
  );
  const p = a.page();
  const pid = a.pid!;
  await Promise.all(
    [p, b.page()].map((page) =>
      run(
        page,
        [
          { action: "navigate", url: host.url },
          { action: "wait", target: "Frame button" },
        ],
        () => {},
      ),
    ),
  );
  const snapshot = await p.snapshot({});
  assert.ok(
    snapshot.nodes.some(
      (n) => n.node.name === "Shadow button" && n.node.loc.includes("#host"),
    ),
  );
  assert.ok(snapshot.nodes.every((n) => /^@\d+$/.test(n.node.ref)));
  assert.equal((await p.snapshot({ diff: true })).nodes.length, 0);
  assert.equal((await p.snapshot({ scope: "form" })).nodes.length, 2);
  assert.ok((await p.snapshot({ maxTokens: 65 })).estimatedTokens <= 65);
  await run(
    p,
    [
      { action: "fill", target: "Query", value: "gentle" },
      { action: "click", target: "Save" },
      { action: "snapshot", diff: true },
    ],
    () => {},
  );
  assert.equal(
    await p.evaluate('document.querySelector("input").value'),
    "gentle",
  );
  assert.ok((await listLearnings(p)).Query);
  await p.evaluate('document.querySelector("input").id="changed"');
  await run(
    p,
    [{ action: "fill", target: "Query", value: "healed" }],
    () => {},
  );
  assert.match((await listLearnings(p)).Query.loc, /changed/);
  await assert.rejects(
    run(p, [{ action: "wait", target: "@999999" }], () => {}),
    { kind: "permanent" },
  );
  await assert.rejects(
    run(p, [{ action: "wait", target: "Absent", timeoutMs: 10 }], () => {}),
    { kind: "transient" },
  );
  assert.ok(host.requests.includes("/style.css"));
  assert.equal(
    await p.evaluate(
      "navigator.serviceWorker.register('/sw.js').then(()=>false,()=>true)",
    ),
    true,
  );
  await p.evaluate(
    'document.querySelector("iframe").src=' + JSON.stringify(other.url),
  );
  assert.equal(
    await p.evaluate(
      "new Promise(resolve=>{const s=new WebSocket(" +
        JSON.stringify(other.url.replace("http:", "ws:")) +
        ");s.onerror=()=>resolve(true);s.onopen=()=>resolve(false)}).catch(()=>true)",
    ),
    true,
  );
  assert.deepEqual(other.requests, []);
  assert.match(String(await quick(p, "markdown")), /Saved/);
  for (const kind of ["screenshot", "pdf"]) {
    const result = (await quick(p, kind)) as { path: string; width?: number };
    const bytes = await readFile(result.path);
    assert.ok(
      kind === "pdf"
        ? bytes.subarray(0, 4).equals(Buffer.from("%PDF"))
        : result.width! > 0,
    );
    await rm(dirname(result.path), { recursive: true });
  }
  let release!: () => void;
  const held = a.mutate(
    p.id,
    () => new Promise<void>((resolve) => (release = resolve)),
  );
  await b.mutate(b.page().id, async () => true);
  assert.ok((await p.snapshot({})).nodes.length > 0);
  const blocked = a.mutate(p.id, async () => true);
  const drained = a.handOff();
  release();
  await held;
  await assert.rejects(blocked, /Control/);
  await drained;
  a.takeOver();
  await a.mutate(p.id, async () => true);
  await spaces.shutdown();
  assert.throws(() => process.kill(pid, 0));
});

test("navigation accepts a successful document with an empty HTTP reason phrase", async (t) => {
  const html = "<h1>Loaded</h1>";
  const server = createTcpServer(socket => socket.once("data", () => {
    socket.end([
      "HTTP/1.1 200 ", "Content-Type: text/html", "Connection: close",
      "Content-Length: " + Buffer.byteLength(html), "", html
    ].join("\r\n"));
  }));
  const spaces = new Spaces();
  t.after(async () => { await spaces.shutdown(); server.close(); });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const page = (await spaces.useOrCreateTaskSpace("empty-phrase")).page();
  await run(page, [{ action: "navigate", url }], () => {});
  assert.equal(await page.evaluate("document.querySelector('h1').textContent"), "Loaded");
});

test("press Enter submits the focused search form with a physical Enter key", async t => {
  const host = await fixture();
  const spaces = new Spaces();
  t.after(async () => { await spaces.shutdown(); await host.close(); });
  const page = (await spaces.useOrCreateTaskSpace("search")).page();
  await run(page,[{action:"navigate",url:host.url}],()=>{});
  await page.evaluate(`document.body.innerHTML = '<form action="/frame"><input aria-label="Buscar" name="q"></form>';
    document.addEventListener('keydown', e => sessionStorage.setItem('enter', JSON.stringify([e.key,e.code,e.keyCode])), {once:true});`);
  await run(page,[{action:"fill",target:"Buscar",value:"Medellín"},
    {action:"press",target:"Buscar",key:"Enter"}],()=>{});
  assert.deepEqual(JSON.parse(await page.evaluate("sessionStorage.getItem('enter')")),["Enter","Enter",13]);
  await run(page,[{action:"wait",target:"Frame button"}],()=>{});
  assert.equal(await page.evaluate("new URL(location.href).searchParams.get('q')"), "Medellín");
});

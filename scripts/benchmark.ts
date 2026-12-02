import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import { fixture } from "../tests/fixture.ts";
import { quick } from "../src/core/quick.ts";
import { readFile, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { Spaces } from "../src/core/space-manager.ts";
import { run } from "../src/core/actions.ts";
const rounds = Number(process.env.ROUNDS || 20);
if (!Number.isSafeInteger(rounds) || rounds < 5)
  throw new Error("ROUNDS must be at least 5");
async function sample(fn: () => Promise<unknown>) {
  await fn();
  const times: number[] = [];
  for (let i = 0; i < rounds; i++) {
    const t = performance.now();
    await fn();
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const percentile = (p: number) =>
    Math.round(times[Math.ceil(times.length * p) - 1] * 100) / 100;
  return { p50Ms: percentile(0.5), p95Ms: percentile(0.95) };
}
function memory(...roots: number[]) {
  let chromiumMiB: number | null = roots.length ? null : 0;
  if (roots.length) {
    const children:number[][] = process.platform==="win32"
      ? JSON.parse(execFileSync("powershell.exe",["-NoProfile","-Command","Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,WorkingSetSize | ConvertTo-Json -Compress"],{encoding:"utf8"})).map((p:{ProcessId:number,ParentProcessId:number,WorkingSetSize:number})=>[p.ProcessId,p.ParentProcessId,Number(p.WorkingSetSize)/1024])
      : execFileSync("ps", ["-axo", "pid=,ppid=,rss="], {
      encoding: "utf8",
    })
      .trim()
      .split("\n")
      .map((line) => line.trim().split(/\s+/).map(Number));
    const pids = new Set(roots);
    for (let prev = 0; prev !== pids.size; ) {
      prev = pids.size;
      for (const [pid, parent] of children) if (pids.has(parent)) pids.add(pid);
    }
    chromiumMiB = Math.round(
      children.reduce((s, [pid, , rss]) => s + (pids.has(pid) ? rss : 0), 0) /
        1024,
    );
  }
  return {
    nodeMiB: Math.round(process.memoryUsage().rss / 1048576),
    chromiumMiB,
  };
}
const host = await fixture(),
  spaces = new Spaces();
try {
  const lazy = memory();
  const space = await spaces.useOrCreateTaskSpace("one", {
    allowOrigins: [host.url],
  });
  const page = space.page();
  const version = await page.send("Browser.getVersion");
  async function load() {
    const url = host.url + "/?r=" + Math.random();
    await page.send("Page.navigate", { url });
    const deadline = Date.now() + 15000;
    while (
      !(await page.evaluate(
        "location.href===" +
          JSON.stringify(url) +
          " && document.readyState==='complete'",
      ))
    ) {
      if (Date.now() > deadline)
        throw new Error("Timed out waiting for fixture load");
      await new Promise((r) => setTimeout(r, 5));
    }
  }
  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  const native = await sample(load);
  const one = memory(space.pid!);
  const second = await spaces.useOrCreateTaskSpace("two");
  await run(second.page(), [{ action: "navigate", url: host.url }], () => {});
  const two = memory(space.pid!, second.pid!);
  await spaces.close("two");
  const full = await page.snapshot({});
  await page.snapshot({ scope: "form" });
  await page.evaluate('document.querySelector("input").value="changed"');
  const delta = await page.snapshot({
    scope: "form",
    diff: true,
    maxTokens: 128,
  });
  const size = (x: unknown) => {
    const bytes = Buffer.byteLength(JSON.stringify(x));
    return { bytes, estimatedTokens: Math.ceil(bytes / 4) };
  };
  const steps = [
    { action: "wait", target: "Query" },
    { action: "fill", target: "Query", value: "bench" },
    { action: "snapshot", diff: true },
  ];
  const batch = await sample(() => run(page, steps, () => {}));
  const separate = await sample(async () => {
    for (const step of steps) await run(page, [step], () => {});
  });
  let legacy = null;
  if (process.env.BENCH_PLAYWRIGHT) {
    const { chromium } = createRequire(import.meta.url)(
      process.env.BENCH_PLAYWRIGHT,
    );
    const browser = await chromium.launch({
      executablePath: process.env.GENTLE_BROWSER_EXECUTABLE,
      headless: true,
    });
    try {
      const context = await browser.newContext({ serviceWorkers: "block" });
      await context.route("**/*", async (route: any) => {
        const response = await route.fetch({ maxRedirects: 0 });
        try {
          await route.fulfill({ response });
        } finally {
          await response.dispose();
        }
      });
      const tab = await context.newPage();
      legacy = await sample(() =>
        tab.goto(host.url + "/?r=" + Math.random(), { waitUntil: "load" }),
      );
    } finally {
      await browser.close();
    }
  }
  let screenshots = null;
  if (process.env.BENCH_STEEL_URL) {
    const native = await sample(async () => {
      await load();
      const shot = (await quick(page, "screenshot")) as { path: string };
      try {
        const png = await readFile(shot.path);
        if (png[0] !== 137) throw Error("Expected PNG");
      } finally {
        await rm(dirname(shot.path), { recursive: true });
      }
    });
    const steel = await sample(async () => {
      const response = await fetch(
        new URL("/v1/screenshot", process.env.BENCH_STEEL_URL),
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            url: host.url + "/?r=" + Math.random(),
            fullPage: false,
            delay: 0,
          }),
          signal: AbortSignal.timeout(30000),
        },
      );
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!response.ok || bytes[0] !== 137)
        throw Error(
          "Steel screenshot " +
            response.status +
            " " +
            bytes.toString("utf8", 0, 300),
        );
    });
    screenshots = { native, steel };
  }
  console.log(
    JSON.stringify(
      {
        node: process.version,
        os: process.platform,
        chromium: version.product,
        rounds,
        screenshots,
        load: { native, legacyProxy: legacy },
        snapshot: { full: size(full), delta: size(delta) },
        actions: { batch, separate },
        rss: { lazy, one, two },
      },
      null,
      2,
    ),
  );
} finally {
  await spaces.shutdown();
  await host.close();
}

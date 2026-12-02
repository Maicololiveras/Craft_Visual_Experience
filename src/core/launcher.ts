import { spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { track } from "./shutdown.ts";
import { CDP } from "./cdp-client.ts";

export type Options = {
  mode?: "attached" | "ephemeral" | "persistent";
  endpoint?: string;
  headless?: boolean;
  allowOrigins?: string[];
  ttlMs?: number;
};
export const dataDir = () =>
  join(
    process.platform === "win32"
      ? process.env.LOCALAPPDATA || homedir()
      : process.env.XDG_DATA_HOME || join(homedir(), ".local/share"),
    "gentle-browser",
  );
async function executable() {
  const candidates = [
    process.env.GENTLE_BROWSER_EXECUTABLE,
    ...["Google Chrome", "Chromium", "Brave Browser", "Microsoft Edge"].flatMap(
      (n) =>
        ["/Applications", join(homedir(), "Applications")].map((dir) =>
          join(dir, n + ".app", "Contents/MacOS", n),
        ),
    ),
    ...[
      process.env.PROGRAMFILES,
      process.env["PROGRAMFILES(X86)"],
      process.env.LOCALAPPDATA,
    ]
      .filter(Boolean)
      .flatMap((dir) =>
        [
          "Google/Chrome/Application/chrome.exe",
          "BraveSoftware/Brave-Browser/Application/brave.exe",
          "Microsoft/Edge/Application/msedge.exe",
          "Chromium/Application/chrome.exe",
        ].map((p) => join(dir!, p)),
      ),
  ];
  for (const path of candidates)
    if (path) {
      try {
        await access(path);
        return path;
      } catch {}
    }
  throw new Error("Set GENTLE_BROWSER_EXECUTABLE to your Chromium executable");
}
export async function launch(name: string, options: Options, scope?: string) {
  if (options.mode === "attached") {
    const url = new URL(options.endpoint || "http://127.0.0.1:9222");
    if (
      !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
      url.protocol !== "http:" ||
      url.username ||
      url.password
    )
      throw new Error("Expected a loopback HTTP CDP endpoint");
    const version = (await (
      await fetch(new URL("/json/version", url), {
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      })
    ).json()) as { webSocketDebuggerUrl: string };
    const ws = new URL(version.webSocketDebuggerUrl);
    if (ws.host !== url.host || ws.protocol !== "ws:")
      throw new Error("Unexpected debugger endpoint");
    const client = await CDP.connect(ws.href);
    return { client, pid: undefined, close: async () => client.close() };
  }
  const binary = await executable();
  const persistent = options.mode === "persistent";
  const profile = persistent
    ? join(dataDir(), "profiles", scope || "", Buffer.from(name).toString("hex"))
    : await mkdtemp(join(tmpdir(), "gentle-browser-"));
  await mkdir(profile, { recursive: true, mode: 0o700 });
  // Chromium reports its own random port on stderr, including for persistent profiles.
  const child = spawn(
    binary,
    [
      "--remote-debugging-port=0",
      "--remote-debugging-address=127.0.0.1",
      "--user-data-dir=" + profile,
      "--no-first-run",
      "--disable-search-engine-choice-screen",
      "--disable-background-networking",
      "--disable-component-update",
      "--enable-automation",
      ...(process.env.GENTLE_BROWSER_TRACE ? ["--enable-logging=stderr"] : []),
      "--disable-default-apps",
      "--disable-sync",
      ...(process.platform==="darwin" && !persistent ? ["--use-mock-keychain"] : []),
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "--no-default-browser-check",
      ...(options.headless === false ? [] : ["--headless"]),
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  if(process.env.GENTLE_BROWSER_TRACE)child.stderr.on("data",(chunk:Buffer)=>process.stderr.write(chunk));
  let client: CDP | undefined;
  const exited = once(child, "exit").catch(() => {});
  let closing: Promise<void> | undefined;
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      if (client) await client.send("Browser.close").catch(() => {});
      else child.kill();
      await Promise.race([exited, delay(2000, undefined, { ref: false })]);
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await exited;
      }
    }
    client?.close();
    if (!persistent)
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      });
  };
  const close = () => (closing ??= stop().finally(untrack));
  const untrack = track(close);
  try {
    const endpoint = await new Promise<string>((resolve, reject) => {
      let tail = "";
      const timer = setTimeout(
        () => finish(new Error("Chromium startup timeout")),
        15000,
      );
      const finish = (error?: Error, ws?: string) => {
        clearTimeout(timer);
        child.stderr.off("data", data);
        child.off("exit", exit);
        child.off("error", finish);
        if (error) reject(error);
        else resolve(ws!);
      };
      const exit = () =>
        finish(
          new Error("Chromium exited during startup: " + tail.slice(-500)),
        );
      const data = (buffer: Buffer) => {
        tail = (tail + buffer.toString()).slice(-8192);
        const match = tail.match(/DevTools listening on (ws:\/\/[^\s]+)\s/);
        if (match) finish(undefined, match[1]);
      };
      child.stderr.on("data", data);
      child.once("exit", exit);
      child.once("error", finish);
    });
    client = await CDP.connect(endpoint);
    return { client, pid: child.pid, close };
  } catch (error) {
    await close();
    throw error;
  }
}

import { createHash } from "node:crypto";
import { join } from "node:path";
import { Learnings } from "./learnings.ts";
import { launch, dataDir, type Options } from "./launcher.ts";
import { Page } from "./page.ts";
import { networkPolicy } from "./network-guard.ts";
export const assistanceLabels = {
  login: "Inicia sesión",
  verification: "Completa la verificación del sitio",
  decision: "Revisa la página y toma una decisión",
} as const;
export type Assistance = {
  reason: keyof typeof assistanceLabels;
  pageId: string;
};
export class TaskSpace {
  pending?: Assistance;
  private onResume?: () => void;
  private activeReads = new Set<Promise<unknown>>();
  private ownerChanged: (owner: "human" | "agent") => void;
  name: string;
  owner: "agent" | "human" = "agent";
  epoch = 0;
  learnings = new Learnings();
  private visible: boolean;
  private handles = new Map<string, Page>();
  private tails = new Map<string, Promise<unknown>>();
  private runtime: Awaited<ReturnType<typeof launch>>;
  private policy: ReturnType<typeof networkPolicy>;
  constructor(
    name: string,
    runtime: Awaited<ReturnType<typeof launch>>,
    policy: ReturnType<typeof networkPolicy>,
    visible: boolean,
    ownerChanged: (owner: "human" | "agent") => void = () => {},
  ) {
    this.ownerChanged = ownerChanged;
    this.visible = visible;
    this.name = name;
    this.runtime = runtime;
    this.policy = policy;
  }
  get busy() {
    return this.tails.size > 0 || this.activeReads.size > 0;
  }
  get pid() {
    return this.runtime.pid;
  }
  pages() {
    return [...this.handles.keys()];
  }
  tabs() {
    return this.pages();
  }
  needsSnapshot?: string;
  private manualPage?: string;
  private openers = new Map<string, string>();
  async returnedPage(id: string) {
    const opener = this.openers.get(id);
    if (!opener) return this.page(id);
    const { targetInfos } = await this.runtime.client.send("Target.getTargets");
    if (
      targetInfos.some((target: { targetId: string }) => target.targetId === id)
    )
      return this.page(id);
    return this.page(opener);
  }
  private draining = false;
  get pausing() {
    return this.draining;
  }
  get controlPage() {
    return this.pending?.pageId ?? this.manualPage;
  }
  async handOff(pageId = this.pages()[0]) {
    if (this.owner === "human") return this.owner;
    this.manualPage = pageId;
    this.draining = true;
    this.epoch++;
    this.owner = "human";
    this.ownerChanged(this.owner);
    await Promise.allSettled([...this.tails.values(), ...this.activeReads]);
    this.draining = false;
    this.ownerChanged(this.owner);
    return this.owner;
  }
  takeOver() {
    if (this.draining || this.owner !== "human") return this.owner;
    this.needsSnapshot = this.controlPage;
    this.manualPage = undefined;
    this.epoch++;
    this.owner = "agent";
    const notify = this.onResume;
    this.pending = undefined;
    this.onResume = undefined;
    this.ownerChanged(this.owner);
    notify?.();
    return this.owner;
  }
  async requestHuman(
    request: Assistance,
    ready: () => void,
    resumed: () => void,
  ) {
    if (!this.visible)
      throw new Error(
        "Human assistance requires a visible space (headless: false)",
      );
    const page = this.page(request.pageId);
    if (this.pending) return this.pending;
    this.pending = request;
    this.onResume = resumed;
    await this.handOff(page.id);
    if (this.pending === request) {
      await page.send("Page.bringToFront").catch(() => {});
      if (this.pending === request) ready();
    }
    return this.pending;
  }
  async read<T>(fn: () => Promise<T>) {
    if (this.owner === "human")
      throw new Error("Waiting for the person to return control");
    const epoch = this.epoch;
    const operation = fn();
    this.activeReads.add(operation);
    try {
      const result = await operation;
      if (this.epoch !== epoch)
        throw new Error("Control changed during reading");
      return result;
    } finally {
      this.activeReads.delete(operation);
    }
  }
  async newPage() {
    if (this.owner !== "agent") throw new Error("Human owns this space");
    const epoch = this.epoch;
    const { client } = this.runtime;
    const { targetId } = await client.send("Target.createTarget", {
      url: "about:blank",
      background: this.visible,
    });
    return this.attach(targetId, epoch);
  }
  async adoptPopup(targetId: string, openerId: string) {
    this.page(openerId);
    const { targetInfo } = await this.runtime.client.send(
      "Target.getTargetInfo",
      { targetId },
    );
    if (
      this.owner !== "agent" ||
      targetInfo.openerId !== openerId ||
      targetInfo.type !== "page" ||
      !this.policy.permits(targetInfo.url)
    )
      throw new Error("Popup is no longer available within this space");
    if (this.handles.has(targetId)) return this.page(targetId);
    const page = await this.attach(targetId, this.epoch, true);
    this.openers.set(targetId, openerId);
    return page;
  }
  private async attach(targetId: string, epoch: number, popup = false) {
    const { client } = this.runtime;
    try {
      const { sessionId } = await client.send("Target.attachToTarget", {
        targetId,
        flatten: true,
      });
      const page = new Page(
        client,
        targetId,
        sessionId,
        this.policy,
        this.learnings,
      );
      try {
        await page.initialize();
        if (popup) {
          // TargetInfo can announce the destination before the first document commits.
          const deadline = Date.now() + 5000;
          for (;;) {
            const { frameTree } = await page.send("Page.getFrameTree");
            const url = frameTree.frame.url as string;
            if (this.policy.permits(url)) {
              page.origin = new URL(url).origin;
              break;
            }
            if (
              (url && url !== "about:blank" && url !== ":") ||
              Date.now() >= deadline ||
              this.epoch !== epoch
            )
              throw new Error(
                "Popup did not commit an allowed document (" +
                  (url.split(":")[0] || "initial") +
                  ")",
              );
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        }
        if (this.visible)
          await page.enableHandoff((owner) => {
            if (this.controlPage && this.controlPage !== page.id) return;
            if (owner === "agent") this.takeOver();
            else void this.handOff(page.id);
          });
      } catch (e) {
        await page.close();
        throw e;
      }
      if (this.epoch !== epoch) {
        await page.close();
        throw new Error("Control changed while opening a page");
      }
      this.handles.set(targetId, page);
      return page;
    } catch (e) {
      await client.send("Target.closeTarget", { targetId }).catch(() => {});
      throw e;
    }
  }
  page(id = this.pages()[0]) {
    const page = this.handles.get(id);
    if (!page) throw new Error("Unknown page in this space");
    return page;
  }
  mutate<T>(id: string, fn: (check: () => void) => Promise<T>) {
    const epoch = this.epoch;
    const check = () => {
      if (epoch !== this.epoch || this.owner !== "agent")
        throw new Error("Control changed; batch stopped");
    };
    const previous = this.tails.get(id) || Promise.resolve();
    const next = previous
      .catch(() => {})
      .then(() => {
        check();
        return fn(check);
      });
    this.tails.set(id, next);
    const clear = () => {
      if (this.tails.get(id) === next) this.tails.delete(id);
    };
    next.then(clear, clear);
    return next;
  }
  async close() {
    this.pending = undefined;
    this.onResume = undefined;
    await this.handOff();
    await Promise.allSettled([...this.handles.values()].map((p) => p.close()));
    await this.runtime.close();
    this.handles.clear();
  }
}
export class Spaces {
  readonly finished = new Set<string>();
  private scope?: string;
  private updated: () => void;
  summaries() {
    return [...this.entries].flatMap(([name, entry]) => {
      const space = entry.live;
      return space
        ? [
            {
              name,
              state: space.pausing
                ? "Pausando"
                : space.pending
                  ? "Necesita tu ayuda"
                  : space.owner === "human"
                    ? "Bajo tu control"
                    : entry.users
                      ? "Trabajando"
                      : "Disponible",
              site: space.page().origin || "Sin sitio",
            },
          ]
        : [];
    });
  }
  constructor(identity?: string, updated: () => void = () => {}) {
    this.updated = updated;
    this.scope =
      identity && createHash("sha256").update(identity).digest("hex");
  }
  private entries = new Map<
    string,
    {
      space: Promise<TaskSpace>;
      options: Options;
      expires?: NodeJS.Timeout;
      human?: boolean;
      live?: TaskSpace;
      users: number;
    }
  >();
  async useOrCreateTaskSpace(name: string, options?: Options) {
    if (!name || name.length > 100)
      throw new Error("Expected a space name of 1–100 characters");
    let entry = this.entries.get(name);
    if (
      entry &&
      options &&
      Object.entries(options).some(
        ([k, v]) =>
          JSON.stringify(v) !==
          JSON.stringify(entry!.options[k as keyof Options]),
      )
    )
      throw new Error("Space already exists with different options");
    if (!entry) {
      this.finished.delete(name);
      const opts = { mode: "ephemeral" as const, ...options };
      if (!["ephemeral", "attached", "persistent"].includes(opts.mode))
        throw new Error("Unknown mode");
      if (
        opts.ttlMs !== undefined &&
        (!Number.isSafeInteger(opts.ttlMs) ||
          opts.ttlMs <= 0 ||
          opts.ttlMs > 2147483647)
      )
        throw new Error("Invalid TTL");
      const policy = networkPolicy(opts.allowOrigins);
      const space = (async () => {
        const task = new TaskSpace(
          name,
          await launch(name, opts, this.scope),
          policy,
          opts.headless === false || opts.mode === "attached",
          (owner) => {
            if (!entry || this.entries.get(name) !== entry) return;
            entry.human = owner === "human";
            this.arm(name, entry);
            this.updated();
          },
        );
        if (this.scope)
          task.learnings = new Learnings(
            join(dataDir(), "sessions", this.scope, "learnings"),
          );
        try {
          await task.newPage();
          return task;
        } catch (e) {
          await task.close();
          throw e;
        }
      })();
      entry = { space, options: opts, users: 0 };
      this.entries.set(name, entry);
      const createdEntry = entry;
      void space.then(
        (task) => {
          if (this.entries.get(name) === createdEntry) {
            createdEntry.live = task;
            this.updated();
          }
        },
        () => {},
      );
      space.catch(() => {
        if (this.entries.get(name) === entry) this.entries.delete(name);
      });
    }
    this.arm(name, entry);
    return entry.space;
  }
  private arm(
    name: string,
    entry: NonNullable<ReturnType<typeof this.entries.get>>,
  ) {
    clearTimeout(entry.expires);
    if (!entry.human && !entry.users && entry.options.mode === "ephemeral")
      entry.expires = setTimeout(
        () => void this.close(name).catch(() => {}),
        entry.options.ttlMs ?? 300000,
      ).unref();
  }
  async use<T>(
    name: string,
    options: Options | undefined,
    fn: (space: TaskSpace) => Promise<T>,
  ) {
    const opening = this.useOrCreateTaskSpace(name, options);
    const entry = this.entries.get(name);
    if (!entry) return await opening.then(fn);
    entry.users++;
    this.updated();
    clearTimeout(entry.expires);
    try {
      return await fn(await opening);
    } finally {
      entry.users--;
      this.updated();
      if (this.entries.get(name) === entry) this.arm(name, entry);
    }
  }
  existing(name: string) {
    return this.entries.get(name)?.space;
  }
  names() {
    return [...this.entries.keys()];
  }
  async close(name: string) {
    const e = this.entries.get(name);
    if (!e) return;
    this.entries.delete(name);
    this.finished.add(name);
    if (this.finished.size > 8)
      this.finished.delete(this.finished.values().next().value!);
    this.updated();
    clearTimeout(e.expires);
    await (await e.space).close();
  }
  async shutdown() {
    await Promise.allSettled(this.names().map((n) => this.close(n)));
  }
}

import { setTimeout as delay } from "node:timers/promises";
import type { Spaces, TaskSpace } from "../core/space-manager.ts";
import { pageViewer } from "./page-viewer.ts";
import { pairViewer } from "./paired.ts";
import { syntheticSite } from "./synthetic-site.ts";

// One protected native surface until the host supports a registry of leases.
export type PairTaskViewer = (
  viewer: Awaited<ReturnType<typeof pageViewer>>,
) => Promise<unknown>;
export class TaskGallery {
  private readonly pair: PairTaskViewer;
  constructor(pair: PairTaskViewer = pairViewer) {
    this.pair = pair;
  }

  private active?: {
    spaces: Spaces;
    name: string;
    lease: string;
    opening: ReturnType<TaskGallery["open"]>;
  };

  async ensure(
    spaces: Spaces,
    name: string,
    lease: string,
    current: () => boolean,
  ) {
    if (!current()) throw new Error("Inactive browser task");
    if (!this.active) {
      if (spaces.existing(name))
        throw new Error("Task space already exists outside this gallery");
      const opening = this.open(spaces, name, lease, current);
      this.active = { spaces, name, lease, opening };
      opening.catch(() => {
        if (this.active?.opening === opening) this.active = undefined;
      });
    }
    const bound = this.active;
    if (bound.spaces !== spaces || bound.name !== name || bound.lease !== lease)
      throw new Error("A different task already owns the native gallery");
    const resource = await bound.opening;
    if (
      !current() ||
      !resource.live() ||
      (await spaces.existing(name)) !== resource.space ||
      !resource.space.pages().includes(resource.pageId)
    )
      throw new Error("Task gallery disconnected");
    return resource;
  }

  matches(spaces: Spaces, name: string, lease: string) {
    return (
      this.active?.spaces === spaces &&
      this.active.name === name &&
      this.active.lease === lease
    );
  }
  private async open(
    spaces: Spaces,
    name: string,
    lease: string,
    current: () => boolean,
  ) {
    const site = await syntheticSite();
    let space: TaskSpace | undefined,
      viewer: Awaited<ReturnType<typeof pageViewer>> | undefined;
    const check = () => {
      if (!current())
        throw new Error("Task finished while opening the gallery");
    };
    try {
      check();
      space = await spaces.useOrCreateTaskSpace(
        name,
        { headless: true, mode: "ephemeral", allowOrigins: [site.origin] },
        lease,
      );
      check();
      const page = space.page();
      await site.load(page);
      check();
      viewer = await pageViewer(space, page);
      check();
      await this.pair(viewer);
      check();
      const deadline = Date.now() + 90000;
      while (!viewer.displayed()) {
        check();
        if (Date.now() > deadline)
          throw new Error(
            "The native gallery did not confirm the first frame: " +
              JSON.stringify(viewer.displayState()),
          );
        await delay(100);
      }
      const attached = viewer;
      return {
        space,
        pageId: page.id,
        live: attached.displayed,
        close: async () => {
          try {
            await attached.close();
          } finally {
            site.close();
          }
        },
      };
    } catch (e) {
      try {
        await viewer?.close();
      } finally {
        site.close();
      }
      if (
        space &&
        space.owner === "agent" &&
        (await spaces.existing(name)) === space
      )
        await spaces.close(name);
      throw e;
    }
  }

  async finish(lease: string) {
    const active = this.active;
    if (!active || active.lease !== lease) return;
    const resource = await active.opening.catch(() => undefined);
    if (
      resource &&
      (await active.spaces.existing(active.name)) !== resource.space
    ) {
      await resource.close();
      if (this.active === active) this.active = undefined;
    }
  }
  async close() {
    const active = this.active;
    this.active = undefined;
    const resource = await active?.opening.catch(() => undefined);
    await resource?.close();
  }
}

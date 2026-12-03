import {
  Spaces,
  assistanceLabels,
  type Assistance,
  type TaskSpace,
} from "../core/space-manager.ts";
import { type Options } from "../core/launcher.ts";
import { run, listLearnings, type Step } from "../core/actions.ts";
import { openGallery } from "./gallery.ts";
import { BrowserDirectory } from "./directory.ts";
import { randomUUID } from "node:crypto";
import { visualReview } from "../core/visual-review.ts";
import { quick } from "../core/quick.ts";
type Request = {
  action: string;
  taskId?: string;
  name?: string;
  pageId?: string;
  options?: Options;
  steps?: Step[];
  kind?: string;
  phase?: string;
  compact?: boolean;
  viewport?: string;
  owner?: string;
  reason?: Assistance["reason"];
  scope?: string;
  diff?: boolean;
  maxTokens?: number;
};
type UI = {
  select?(
    title: string,
    choices: string[],
    options?: { signal?: AbortSignal },
  ): Promise<string | undefined>;
  notify(message: string, level: "warning" | "info"): void;
};
type Context = {
  ui: UI;
  isIdle?: () => boolean;
  sessionManager?: { getSessionId(): string };
};
export function browserExtension(
  pi: {
    registerCommand?: (
      name: string,
      command: {
        description: string;
        handler: (args: string, ctx: Context) => Promise<void>;
      },
    ) => void;
    sendMessage?: (
      message: { customType: string; content: string; display: boolean },
      options?: { triggerTurn: boolean; deliverAs?: "followUp" },
    ) => void;
    events?: { on(name: string, fn: (value: any) => void): () => void };
    registerTool: (tool: any) => void;
    on: (event: string, fn: () => Promise<void>) => void;
  },
  pairTaskViewer?: import("../embedded/task-gallery.ts").PairTaskViewer,
) {
  // Explicit synthetic QA profile. Ordinary installations retain their existing transport.
  const trial = process.env.GENTLE_CRAFT_NATIVE_GALLERY === "synthetic";
  let gallery:
    Promise<import("../embedded/task-gallery.ts").TaskGallery> | undefined;
  const fixtures = new Map<
    Spaces,
    Promise<
      Awaited<
        ReturnType<typeof import("../embedded/paired.ts").openPairedFixture>
      >
    >
  >();
  const tasks = new Map<string, string>();
  const stopTasks = pi.events?.on("gentle-pi:notification:source", (e) => {
    if (
      e?.source !== "subagent" ||
      typeof e.sessionId !== "string" ||
      e.parentSessionId !== e.sessionId ||
      typeof e.taskId !== "string" ||
      typeof e.runId !== "string" ||
      typeof e.producerId !== "string" ||
      e.event !== "subagent." + e.status
    )
      return;
    const key = JSON.stringify([e.sessionId, e.taskId]);
    const lease = JSON.stringify([
      e.sessionId,
      e.taskId,
      e.producerId,
      e.runId,
    ]);
    if (e.status === "running" || e.status === "queued") tasks.set(key, lease);
    if (
      ["completed", "failed", "cancelled", "timed_out"].includes(e.status) &&
      tasks.get(key) === lease
    ) {
      tasks.delete(key);
      void sessions
        .get(e.sessionId)
        ?.finishTask(lease)
        .then(async () => {
          await (await gallery)?.finish(lease);
        })
        .catch(() => {});
    }
  });
  const localIdentity = randomUUID();
  const sessions = new Map<string, Spaces>();
  type Entry = { index: number; action: string; state: string };
  type Batch = { id: string; pageId: string; steps: Entry[] };
  const history = new WeakMap<TaskSpace, Batch[]>();
  const actions = new Set(
    "navigate waitForUrl waitForNewTab waitForHeading click fill press wait snapshot evaluate markdown screenshot capture pdf".split(
      " ",
    ),
  );
  const writes = new Set(["navigate", "click", "fill", "press", "evaluate"]);
  const directory = new BrowserDirectory();
  const galleries = new Map<Spaces, ReturnType<typeof openGallery>>();
  function publish() {
    for (const gallery of galleries.values())
      void gallery.then((g) => g.refresh()).catch(() => {});
    try {
      directory.publish(
        [...sessions].flatMap(([session, spaces]) =>
          spaces.summaries().map((row) => ({ ...row, session })),
        ),
      );
    } catch {
      /* Directory availability must not interrupt an active browser. */
    }
  }
  function owned(ctx?: Context) {
    const identity = ctx?.sessionManager?.getSessionId() || localIdentity;
    let spaces = sessions.get(identity);
    if (!spaces) {
      spaces = new Spaces(identity, publish);
      sessions.set(identity, spaces);
    }
    return spaces;
  }
  pi.registerCommand?.("galeria", {
    description: "Galería visual de los espacios de esta sesión",
    async handler(_, ctx) {
      const spaces = owned(ctx);
      if (trial) {
        ctx.ui.notify(
          spaces.names().length
            ? "La sesión está en la tarjeta de Gentle Shell."
            : "La primera tarea de navegador abrirá la galería.",
          "info",
        );
        return;
      }
      let opening = galleries.get(spaces);
      if (opening && !(await opening).closed) {
        await (await opening).focus();
        return;
      }
      opening = openGallery(
        spaces,
        "Agente · " +
          (ctx.sessionManager?.getSessionId() || localIdentity).slice(0, 8),
      );
      galleries.set(spaces, opening);
      try {
        await opening;
      } catch (e) {
        if (galleries.get(spaces) === opening) galleries.delete(spaces);
        throw e;
      }
    },
  });
  pi.registerCommand?.("navegadores", {
    description: "Ver y controlar los navegadores de esta sesión",
    async handler(_args, ctx) {
      const spaces = owned(ctx);
      const rows = await Promise.all(
        spaces.names().map(async (name) => {
          const space = await spaces.existing(name);
          if (!space) return;
          const state = space.pausing
            ? "Pausando"
            : space.pending
              ? "Necesita tu ayuda"
              : space.owner === "human"
                ? "Bajo tu control"
                : space.busy
                  ? "Trabajando"
                  : "Disponible";
          return {
            name,
            space,
            label:
              name +
              " · " +
              state +
              " · " +
              (space.owner === "agent" &&
              !space.needsSnapshot &&
              space.focusPageId
                ? space.page(space.focusPageId).origin || "Sin sitio"
                : "Sin previsualización"),
          };
        }),
      );
      const entries = rows.filter((row) => row !== undefined);
      const remote = [
        ...directory.peers(),
        ...[...sessions]
          .filter(([, s]) => s !== spaces)
          .flatMap(([session, s]) =>
            s.summaries().map((row) => ({ ...row, session })),
          ),
      ];
      const remoteLabels = remote.map(
        (r) =>
          r.name +
          " · " +
          r.state +
          " · " +
          r.site +
          " · sesión " +
          r.session.slice(0, 8),
      );
      const finishedLabels = [...spaces.finished].map(
        (name) => name + " · Finalizado",
      );
      if (
        (!entries.length && !remoteLabels.length && !finishedLabels.length) ||
        !ctx.ui.select
      ) {
        ctx.ui.notify(
          [
            ...entries.map((r) => r.label),
            ...remoteLabels,
            ...finishedLabels,
          ].join("\n") || "No hay navegadores abiertos.",
          "info",
        );
        return;
      }
      const label = await ctx.ui.select("Navegadores", [
        ...entries.map((r) => r.label),
        ...remoteLabels,
        ...finishedLabels,
      ]);
      if (label && finishedLabels.includes(label)) return;
      const row = entries.find((r) => r.label === label);
      if (!row) {
        if (label)
          ctx.ui.notify(
            "Para intervenir, abre la pestaña de ese agente y ejecuta /navegadores.",
            "info",
          );
        return;
      }
      const action = await ctx.ui.select(row.name, [
        "Ver pestaña",
        "Historial",
        row.space.owner === "agent" ? "Tomar control" : "Devolver al agente",
        "Cerrar espacio",
      ]);
      if ((await spaces.existing(row.name)) !== row.space) return;
      if (action === "Historial") {
        const lines = (history.get(row.space) ?? []).flatMap((b) =>
          b.steps.map(
            (step) =>
              b.id.slice(0, 8) +
              " · " +
              (step.index + 1) +
              " · " +
              step.action +
              " · " +
              step.state,
          ),
        );
        ctx.ui.notify(lines.join("\n") || "Sin pasos registrados", "info");
      }
      if (action === "Ver pestaña")
        await row.space.page(row.space.controlPage).send("Page.bringToFront");
      if (action === "Tomar control") await row.space.handOff();
      if (action === "Devolver al agente") row.space.takeOver();
      if (action === "Cerrar espacio") await spaces.close(row.name);
    },
  });
  const ops = ["space", "run", "snapshot", "quick", "handoff", "learnings"];
  pi.registerCommand?.("browser-resume", {
    description:
      "Devolver al agente un espacio que ha pedido ayuda: /browser-resume nombre",
    async handler(args, ctx) {
      const space = await owned(ctx).existing(args.trim() || "default");
      if (space?.owner !== "human") {
        ctx.ui.notify("No hay una solicitud pendiente en ese espacio.", "info");
        return;
      }
      space.takeOver();
    },
  });
  async function dispatch(r: Request, ctx?: Context, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const spaces = owned(ctx);
    const ui = ctx?.ui;
    const name = r.name || "default";
    let expected: TaskSpace | undefined;
    let boundTask: string | undefined;
    const checkLease = () => {
      if (
        trial &&
        tasks.get(
          JSON.stringify([ctx?.sessionManager?.getSessionId(), r.taskId]),
        ) !== boundTask
      )
        throw new Error("Task lease expired");
    };
    if (trial) {
      if (r.action === "status") return { spaces: spaces.names() };
      if (r.action === "history" && !spaces.existing(name)) return [];
      const session = ctx?.sessionManager?.getSessionId();
      const key = JSON.stringify([session, r.taskId]);
      boundTask = tasks.get(key);
      if (!session || !r.taskId || !boundTask)
        throw new Error("Expected an active task in this host session");
      if (r.options && Object.keys(r.options).length)
        throw new Error("The trial uses an isolated headless profile");
      if (!["space", "run", "snapshot", "history"].includes(r.action))
        throw new Error("Unsupported operation in the synthetic gallery");
      if (
        r.action === "run" &&
        (!Array.isArray(r.steps) ||
          r.steps.some(
            (step) =>
              !["fill", "click", "press", "wait", "snapshot"].includes(
                step.action,
              ),
          ))
      )
        throw new Error("The trial accepts only synthetic form interaction");
      if (r.action === "history") {
        if (!gallery || !(await gallery).matches(spaces, name, boundTask))
          throw new Error("Task does not own this history");
      } else {
        gallery ??= import("../embedded/task-gallery.ts").then(
          (m) => new m.TaskGallery(pairTaskViewer),
        );
        const resource = await (
          await gallery
        ).ensure(spaces, name, boundTask, () => tasks.get(key) === boundTask);
        expected = resource.space;
        if (r.pageId && r.pageId !== resource.pageId)
          throw new Error("Page outside the task gallery");
        r = { ...r, pageId: resource.pageId };
      }
    }
    if (r.action === "syntheticViewer") {
      let opening = fixtures.get(spaces);
      if (!opening) {
        opening = import("../embedded/paired.ts").then(
          ({ openPairedFixture }) => openPairedFixture(),
        );
        fixtures.set(spaces, opening);
        opening.catch(() => {
          if (fixtures.get(spaces) === opening) fixtures.delete(spaces);
        });
      }
      const fixture = await opening;
      if (r.kind === "writeSample") await fixture.writeSample(signal);
      return fixture.status();
    }
    if (r.action === "status") return { spaces: spaces.names() };
    if (r.action === "close") {
      if ((await spaces.existing(name))?.owner === "human")
        throw new Error("Waiting for human assistance");
      await spaces.close(name);
      return { closed: name };
    }
    if (
      ![
        "space",
        "newPage",
        "requestHuman",
        "handoff",
        "run",
        "quick",
        "snapshot",
        "learnings",
        "visualReview",
        "history",
      ].includes(r.action)
    )
      throw new Error("Unknown browser action");
    if (r.action === "history") {
      const space = await spaces.existing(name);
      checkLease();
      return space ? (history.get(space) ?? []) : [];
    }
    const task =
      r.taskId &&
      tasks.get(
        JSON.stringify([ctx?.sessionManager?.getSessionId(), r.taskId]),
      );
    if (r.taskId && (!task || (!trial && r.action !== "space")))
      throw new Error(
        "Expected an active task in this session when creating a space",
      );
    const result = await spaces.use(
      name,
      r.options,
      async (space: TaskSpace) => {
        signal?.throwIfAborted();
        checkLease();
        if (
          space.owner === "human" &&
          r.action !== "space" &&
          r.action !== "history" &&
          !(space.pending && r.action === "requestHuman")
        )
          throw new Error("Only the person can return control");
        if (
          space.needsSnapshot &&
          !["snapshot", "history", "space", "handoff", "requestHuman"].includes(
            r.action,
          )
        )
          throw new Error("Read a fresh snapshot of the returned page first");
        switch (r.action) {
          case "visualReview": {
            if (space.needsSnapshot)
              throw new Error(
                "Read a fresh snapshot of the returned page first",
              );
            const p = space.page(r.pageId);
            return space.mutate(p.id, (check) =>
              visualReview(p, r.phase ?? "", r.viewport ?? "desktop", () => {
                check();
                signal?.throwIfAborted();
              }),
            );
          }
          case "space":
            return {
              name,
              owner: space.owner,
              pending: space.pending,
              pausing: space.pausing,
              controlPage: space.controlPage,
              needsSnapshot: space.needsSnapshot,
              inFlight: (history.get(space) ?? []).flatMap((b) =>
                b.steps
                  .filter((s) => s.state === "running")
                  .map((s) => ({ pageId: b.pageId, ...s })),
              ),
              pages: space.pages(),
              tabs: space.tabs(),
            };
          case "newPage":
            return { pageId: (await space.newPage()).id };
          case "requestHuman": {
            if (!r.reason || !Object.hasOwn(assistanceLabels, r.reason))
              throw new Error("Expected login, verification or decision");
            const reason = r.reason;
            const page = space.page(r.pageId);
            const dialog = new AbortController();
            const pending = await space.requestHuman(
              { reason, pageId: page.id },
              () => {
                const message = `${name}: ${assistanceLabels[reason]}. Al terminar pulsa «Devolver al agente» o escribe /browser-resume ${name}.`;
                pi.sendMessage?.(
                  {
                    customType: "gentle-browser-needs-human",
                    content: message,
                    display: true,
                  },
                  { triggerTurn: false },
                );
                if (ui?.select) {
                  void ui
                    .select(message, ["Ver pestaña", "Seguir esperando"], {
                      signal: dialog.signal,
                    })
                    .then(async (choice) => {
                      if (
                        choice === "Ver pestaña" &&
                        space.pending?.pageId === page.id
                      )
                        await page.send("Page.bringToFront");
                    })
                    .catch(() => {});
                } else ui?.notify(message, "warning");
              },
              () => {
                dialog.abort();
                pi.sendMessage?.(
                  {
                    customType: "gentle-browser-resumed",
                    display: true,
                    content: `La persona devolvió el control del espacio ${JSON.stringify(name)}, pestaña ${JSON.stringify(page.id)}. Verifica el resultado antes de continuar la tarea.`,
                  },
                  ctx?.isIdle?.()
                    ? { triggerTurn: true }
                    : { triggerTurn: true, deliverAs: "followUp" },
                );
              },
            );
            return { owner: space.owner, pending };
          }
          case "handoff":
            if (space.pending)
              throw new Error(
                "Only the person can return control after a request for assistance",
              );
            if (!["human", "agent"].includes(r.owner || ""))
              throw new Error("Expected human or agent");
            return {
              owner:
                r.owner === "human"
                  ? await space.handOff(space.page(r.pageId).id)
                  : space.takeOver(),
            };
          case "snapshot": {
            const epoch = space.epoch;
            const requested = r.pageId ?? space.needsSnapshot;
            const fresh = !!requested && requested === space.needsSnapshot;
            const page = fresh
              ? await space.returnedPage(requested!)
              : space.page(requested);
            const result = await space.read(async () => {
              if (!fresh) return page.snapshot(r);
              const before = await page.send("Page.getFrameTree");
              const snapshot = await page.snapshot({
                maxTokens: r.maxTokens,
                diff: false,
              });
              const after = await page.send("Page.getFrameTree");
              if (
                before.frameTree.frame.loaderId !==
                  after.frameTree.frame.loaderId ||
                before.frameTree.frame.url !== after.frameTree.frame.url ||
                (snapshot.truncated && !snapshot.nodes.length)
              )
                throw new Error("Fresh context could not be verified");
              return snapshot;
            });
            if (fresh && space.epoch === epoch) {
              space.needsSnapshot = undefined;
              space.changed();
            }
            return fresh ? { ...result, pageId: page.id } : result;
          }
          case "quick": {
            const epoch = space.epoch;
            return space.read(() =>
              quick(
                space.page(r.pageId),
                r.kind || "markdown",
                r.maxTokens,
                () => {
                  if (space.epoch !== epoch)
                    throw new Error("Control changed during capture");
                  signal?.throwIfAborted();
                },
              ),
            );
          }
          case "learnings":
            return space.read(() => listLearnings(space.page(r.pageId)));
          case "run": {
            if (!Array.isArray(r.steps)) throw new Error("Expected steps");
            const p = space.page(r.pageId);
            if (space.needsSnapshot)
              throw new Error(
                "Read a fresh snapshot of the returned page first",
              );
            const steps = r.steps;
            if (steps.length > 256)
              throw new Error("Maximum 256 steps per batch");
            const batch: Batch = {
              id: randomUUID(),
              pageId: p.id,
              steps: steps.map((s, index) => ({
                index,
                action: actions.has(s.action) ? s.action : "unknown",
                state: "pending",
              })),
            };
            const batches = history.get(space) ?? [];
            batches.push(batch);
            if (batches.length > 16) batches.shift();
            history.set(space, batches);
            return space.mutate(p.id, (check) =>
              run(
                p,
                steps,
                () => {
                  check();
                  checkLease();
                },
                signal,
                (id) => space.adoptPopup(id, p.id),
                (index, state) => {
                  const entry = batch.steps[index];
                  entry.state =
                    state === "failed" && writes.has(entry.action)
                      ? "failed-possible-effect"
                      : state;
                },
                r.compact,
              ),
            );
          }
          default:
            throw new Error("Unknown browser action");
        }
      },
      task,
      expected,
    );
    checkLease();
    return result;
  }
  const properties = {
    action: { type: "string" },
    taskId: {
      type: "string",
      description:
        "On space creation, bind a new ephemeral space to an active Gentle Agents task in this session.",
    },
    name: { type: "string" },
    pageId: { type: "string" },
    options: { type: "object" },
    steps: { type: "array", items: { type: "object" } },
    kind: { type: "string" },
    compact: { type: "boolean" },
    phase: { enum: ["before", "after"] },
    viewport: { enum: ["desktop", "mobile"] },
    reason: { enum: ["login", "verification", "decision"] },
    owner: { enum: ["agent", "human"] },
    scope: { type: "string" },
    diff: { type: "boolean" },
    maxTokens: { type: "integer", minimum: 1 },
  };
  for (const op of ["craft_browser", ...ops.map((x) => "browser_" + x)]) {
    const direct = op === "craft_browser";
    pi.registerTool({
      name: op,
      label: direct ? "Gentle Browser" : op,
      ...(direct
        ? {
            promptSnippet:
              "Work in a session-isolated local Chromium window with human takeover.",
            promptGuidelines: [
              "After Enter, verify the expected result in the same batch with waitForHeading, waitForUrl or wait. Key dispatch alone does not confirm submission. On ambiguous targets narrow scope or inspect the suggested locators.",
              "For a visible isolated task use craft_browser with headless: false. Use compact: true for batches with a known outcome, and request a scoped snapshot when evidence is needed. Keep the same space and pageId throughout the task.",
              "When login or verification needs the user, requestHuman on that page and end the turn. On resume read a fresh snapshot. After a partial failure consult history before repeating an action.",
            ],
          }
        : {}),
      description: direct
        ? "Local Chromium. Use action visualReview (phase before/after, viewport desktop/mobile), history, space, newPage, run, snapshot, quick, handoff, learnings, status or close. For interactive tasks open a visible space (headless: false). When sign-in, verification or a human decision is needed, call requestHuman with reason login, verification or decision and end the turn. Use the pageId from waitForNewTab for popup assistance. After resume take a fresh snapshot before another run. The person enters credentials in the browser."
        : "Local Chromium " + op.slice(8),
      parameters: {
        type: "object",
        properties,
        required: direct ? ["action"] : [],
      },
      prepareLoadout: (loadout: { declared: { name: string }[] }) =>
        !direct ? { hiddenDeclarations: [op] } : undefined,
      async execute(
        _id: string,
        params: Request,
        _signal?: AbortSignal,
        _update?: unknown,
        ctx?: Context,
      ) {
        const result = await dispatch(
          direct ? params : { ...params, action: op.slice(8) },
          ctx,
          _signal,
        );
        if (
          direct &&
          params.action === "visualReview" &&
          result &&
          typeof result === "object" &&
          "data" in result &&
          typeof result.data === "string" &&
          "label" in result
        )
          return {
            content: [
              { type: "text", text: result.label },
              { type: "image", mimeType: "image/png", data: result.data },
            ],
            details: {},
          };
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
          details: {},
        };
      },
    });
  }
  pi.on("session_shutdown", async () => {
    await Promise.allSettled(
      [...galleries.values()].map(async (opening) => (await opening).close()),
    );
    await Promise.allSettled(
      [...fixtures.values()].map(async (opening) => (await opening).close()),
    );
    await (await gallery)?.close();
    fixtures.clear();
    galleries.clear();
    stopTasks?.();
    tasks.clear();
    await Promise.all(
      [...sessions.values()].map((spaces) => spaces.shutdown()),
    );
    sessions.clear();
  });
}
export default browserExtension;

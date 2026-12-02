import {
  Spaces,
  assistanceLabels,
  type Assistance,
  type TaskSpace,
} from "../core/space-manager.ts";
import { type Options } from "../core/launcher.ts";
import { run, listLearnings, type Step } from "../core/actions.ts";
import { BrowserDirectory } from "./directory.ts";
import { randomUUID } from "node:crypto";
import { quick } from "../core/quick.ts";
type Request = {
  action: string;
  name?: string;
  pageId?: string;
  options?: Options;
  steps?: Step[];
  kind?: string;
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
type Context = { ui: UI; sessionManager?: { getSessionId(): string } };
export function browserExtension(pi: {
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
  registerTool: (tool: any) => void;
  on: (event: string, fn: () => Promise<void>) => void;
}) {
  const localIdentity = randomUUID();
  const sessions = new Map<string, Spaces>();
  const directory = new BrowserDirectory();
  function publish() {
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
  pi.registerCommand?.("navegadores", {
    description: "Ver y controlar los navegadores de esta sesión",
    async handler(_args, ctx) {
      const spaces = owned(ctx);
      const rows = await Promise.all(
        spaces.names().map(async (name) => {
          const space = await spaces.existing(name);
          if (!space) return;
          const state = space.pending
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
              (space.page().origin || "Sin sitio"),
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
        row.space.owner === "agent" ? "Tomar control" : "Devolver al agente",
        "Cerrar espacio",
      ]);
      if ((await spaces.existing(row.name)) !== row.space) return;
      if (action === "Ver pestaña")
        await row.space
          .page(row.space.pending?.pageId)
          .send("Page.bringToFront");
      if (action === "Tomar control") row.space.handOff();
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
    if (r.action === "status") return { spaces: spaces.names() };
    const name = r.name || "default";
    if (r.action === "close") {
      if ((await spaces.existing(name))?.owner === "human")
        throw new Error("Waiting for human assistance");
      await spaces.close(name);
      return { closed: name };
    }
    return spaces.use(name, r.options, async (space: TaskSpace) => {
      signal?.throwIfAborted();
      if (
        space.owner === "human" &&
        r.action !== "space" &&
        !(space.pending && r.action === "requestHuman")
      )
        throw new Error("Only the person can return control");
      switch (r.action) {
        case "space":
          return {
            name,
            owner: space.owner,
            pending: space.pending,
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
                { triggerTurn: true, deliverAs: "followUp" },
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
            owner: r.owner === "human" ? space.handOff() : space.takeOver(),
          };
        case "snapshot":
          return space.read(() => space.page(r.pageId).snapshot(r));
        case "quick":
          return space.read(() =>
            quick(space.page(r.pageId), r.kind || "markdown", r.maxTokens),
          );
        case "learnings":
          return space.read(() => listLearnings(space.page(r.pageId)));
        case "run": {
          if (!Array.isArray(r.steps)) throw new Error("Expected steps");
          const p = space.page(r.pageId);
          return space.mutate(p.id, (check) => run(p, r.steps!, check, signal));
        }
        default:
          throw new Error("Unknown browser action");
      }
    });
  }
  const properties = {
    action: { type: "string" },
    name: { type: "string" },
    pageId: { type: "string" },
    options: { type: "object" },
    steps: { type: "array", items: { type: "object" } },
    kind: { type: "string" },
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
      label: op,
      description: direct
        ? "Local Chromium. Use action space, newPage, run, snapshot, quick, handoff, learnings, status or close. For interactive tasks open a visible space (headless: false). When sign-in, verification or a human decision is needed, call requestHuman with reason login, verification or decision and end the turn. The person enters credentials in the browser."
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
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
          details: {},
        };
      },
    });
  }
  pi.on("session_shutdown", async () => {
    await Promise.all(
      [...sessions.values()].map((spaces) => spaces.shutdown()),
    );
    sessions.clear();
  });
}
export default browserExtension;

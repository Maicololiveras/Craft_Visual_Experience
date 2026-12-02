import {
  Spaces,
  assistanceLabels,
  type Assistance,
  type TaskSpace,
} from "../core/space-manager.ts";
import { type Options } from "../core/launcher.ts";
import { run, listLearnings, type Step } from "../core/actions.ts";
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
type UI = { notify(message: string, level: "warning" | "info"): void };
export function browserExtension(pi: {
  registerCommand?: (
    name: string,
    command: {
      description: string;
      handler: (args: string, ctx: { ui: UI }) => Promise<void>;
    },
  ) => void;
  sendMessage?: (
    message: { customType: string; content: string; display: boolean },
    options?: { triggerTurn: boolean; deliverAs?: "followUp" },
  ) => void;
  registerTool: (tool: any) => void;
  on: (event: string, fn: () => Promise<void>) => void;
}) {
  const spaces = new Spaces();
  const ops = ["space", "run", "snapshot", "quick", "handoff", "learnings"];
  pi.registerCommand?.("browser-resume", {
    description:
      "Devolver al agente un espacio que ha pedido ayuda: /browser-resume nombre",
    async handler(args, ctx) {
      const space = await spaces.existing(args.trim() || "default");
      if (!space?.pending) {
        ctx.ui.notify("No hay una solicitud pendiente en ese espacio.", "info");
        return;
      }
      space.takeOver();
    },
  });
  async function dispatch(r: Request, ui?: UI) {
    if (r.action === "status") return { spaces: spaces.names() };
    const name = r.name || "default";
    if (r.action === "close") {
      if ((await spaces.existing(name))?.pending)
        throw new Error("Waiting for human assistance");
      await spaces.close(name);
      return { closed: name };
    }
    return spaces.use(name, r.options, async (space: TaskSpace) => {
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
              ui?.notify(message, "warning");
            },
            () => {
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
          return space.mutate(p.id, (check) => run(p, r.steps!, check));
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
        ctx?: { ui: UI },
      ) {
        const result = await dispatch(
          direct ? params : { ...params, action: op.slice(8) },
          ctx?.ui,
        );
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
          details: {},
        };
      },
    });
  }
  pi.on("session_shutdown", () => spaces.shutdown());
}
export default browserExtension;

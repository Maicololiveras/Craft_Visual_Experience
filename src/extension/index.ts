import { Spaces, type TaskSpace } from "../core/space-manager.ts";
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
  scope?: string;
  diff?: boolean;
  maxTokens?: number;
};
export function browserExtension(pi: {
  registerTool: (tool: any) => void;
  on: (event: string, fn: () => Promise<void>) => void;
}) {
  const spaces = new Spaces();
  const ops = ["space", "run", "snapshot", "quick", "handoff", "learnings"];
  async function dispatch(r: Request) {
    if (r.action === "status") return { spaces: spaces.names() };
    const name = r.name || "default";
    if (r.action === "close") {
      await spaces.close(name);
      return { closed: name };
    }
    return spaces.use(name, r.options, async (space: TaskSpace) => {
      switch (r.action) {
        case "space":
          return {
            name,
            owner: space.owner,
            pages: space.pages(),
            tabs: space.tabs(),
          };
        case "newPage":
          return { pageId: (await space.newPage()).id };
        case "handoff":
          if (!["human", "agent"].includes(r.owner || ""))
            throw new Error("Expected human or agent");
          return {
            owner: r.owner === "human" ? space.handOff() : space.takeOver(),
          };
        case "snapshot":
          return space.page(r.pageId).snapshot(r);
        case "quick":
          return quick(space.page(r.pageId), r.kind || "markdown", r.maxTokens);
        case "learnings":
          return listLearnings(space.page(r.pageId));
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
        ? "Local Chromium. Use action space, newPage, run, snapshot, quick, handoff, learnings, status or close. See README for steps."
        : "Local Chromium " + op.slice(8),
      parameters: {
        type: "object",
        properties,
        required: direct ? ["action"] : [],
      },
      prepareLoadout: (loadout: { declared: { name: string }[] }) =>
        !direct ? { hiddenDeclarations: [op] } : undefined,
      async execute(_id: string, params: Request) {
        const result = await dispatch(
          direct ? params : { ...params, action: op.slice(8) },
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

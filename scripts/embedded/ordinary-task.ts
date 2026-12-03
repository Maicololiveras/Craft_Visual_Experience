import assert from "node:assert/strict";
import extension from "../../src/extension/index.ts";
import type { PairTaskViewer } from "../../src/embedded/task-gallery.ts";

export async function ordinaryTask(pair?: PairTaskViewer) {
  const tools = new Map(),
    events = new Map(),
    listeners = new Map();
  const ctx = {
    sessionManager: { getSessionId: () => "session" },
    ui: { notify() {} },
  };
  extension(
    {
      registerTool: (tool) => tools.set(tool.name, tool),
      on: (event, callback) => listeners.set(event, callback),
      events: {
        on(event, callback) {
          events.set(event, callback);
          return () => events.delete(event);
        },
      },
    },
    pair,
  );
  const call = async (action: string, opts: Record<string, unknown> = {}) =>
    JSON.parse(
      (
        await tools
          .get("craft_browser")
          .execute(
            "qa",
            { action, taskId: "task", ...opts },
            undefined,
            undefined,
            ctx,
          )
      ).content[0].text,
    );
  const stop = () => listeners.get("session_shutdown")();
  try {
    assert.deepEqual(await call("status"), { spaces: [] });
    assert.deepEqual(await call("history"), []);
    await assert.rejects(call("space"), /active task/);
    assert.deepEqual(await call("status"), { spaces: [] });
    events.get("gentle-pi:notification:source")({
      source: "subagent",
      status: "running",
      event: "subagent.running",
      sessionId: "session",
      parentSessionId: "session",
      taskId: "task",
      producerId: "producer",
      runId: "run",
    });
    await call("run", {
      compact: true,
      steps: [
        { action: "fill", target: "Texto de prueba", value: "Tarea ordinaria" },
      ],
    });
    const info = await call("space");
    assert.equal(info.pages.length, 1);
    const snap = await call("snapshot", { pageId: info.pages[0], diff: false });
    assert.ok(
      snap.nodes.some(
        (row: { node: { value?: string } }) =>
          row.node.value === "Tarea ordinaria",
      ),
    );
    assert.deepEqual((await call("space")).pages, info.pages);
    assert.equal((await call("history")).length, 1);
    await assert.rejects(call("space", { name: "alias" }), /owns/);
    assert.deepEqual(await call("status"), { spaces: ["default"] });
    return stop;
  } catch (e) {
    await stop();
    throw e;
  }
}

import { Learnings } from "./learnings.ts";
import { CDP, type Params } from "./cdp-client.ts";
import { guard, networkPolicy } from "./network-guard.ts";
import { scan, Snapshots, type Row } from "./snapshot.ts";

export class Page {
  client: CDP;
  id: string;
  session: string;
  policy: ReturnType<typeof networkPolicy>;
  learnings: Learnings;
  snapshots = new Snapshots();
  private cleanup: (() => void)[] = [];
  origin?: string;
  sessions = new Set<string>();
  private children = new Map<string, Promise<void>>();
  private failure?: Error;
  constructor(
    client: CDP,
    id: string,
    session: string,
    policy: ReturnType<typeof networkPolicy>,
    learnings = new Learnings(),
  ) {
    this.learnings = learnings;
    this.client = client;
    this.id = id;
    this.session = session;
    this.policy = policy;
  }
  send(method: string, params: Params = {}, session = this.session) {
    return this.client.send(method, params, session);
  }
  async initialize() {
    const navigated = (p: Params, id: string) => {
      if (id !== this.session || p.frame.parentId) return;
      try {
        this.origin = new URL(p.frame.url).origin;
      } catch {
        this.origin = undefined;
      }
    };
    this.client.on("Page.frameNavigated", navigated);
    this.cleanup.push(() => this.client.off("Page.frameNavigated", navigated));
    const attached = (p: Params, parent: string) => {
      if (!this.sessions.has(parent)) return;
      const id = p.sessionId;
      const job = (async () => {
        if (p.targetInfo.type === "iframe") await this.configure(id);
        await this.send("Runtime.runIfWaitingForDebugger", {}, id);
      })().catch((e) => {
        if (this.children.has(id)) this.failure = e;
      });
      this.children.set(id, job);
    };
    const detached = (p: Params) => {
      this.sessions.delete(p.sessionId);
      this.children.delete(p.sessionId);
    };
    this.client.on("Target.attachedToTarget", attached);
    this.client.on("Target.detachedFromTarget", detached);
    this.cleanup.push(
      () => this.client.off("Target.attachedToTarget", attached),
      () => this.client.off("Target.detachedFromTarget", detached),
    );
    await this.send("Runtime.runIfWaitingForDebugger");
    await this.send("Page.setWebLifecycleState", { state: "active" });
    await this.configure(this.session);
    return this;
  }
  private async configure(session: string) {
    this.sessions.add(session);
    this.cleanup.push(await guard(this.client, session, this.policy));
    await this.send("Page.enable", {}, session);
    await this.send(
      "Page.addScriptToEvaluateOnNewDocument",
      {
        source: `if(globalThis.ServiceWorkerContainer)Object.defineProperty(ServiceWorkerContainer.prototype,'register',{value:()=>Promise.reject(new DOMException('Workers disabled in this task','SecurityError'))});`,
      },
      session,
    );
    if (this.policy.origins)
      await this.send(
        "Page.addScriptToEvaluateOnNewDocument",
        {
          source: `{
      const allowed = new Set(${JSON.stringify(this.policy.origins)});
      const NativeSocket = WebSocket;
      globalThis.WebSocket = new Proxy(NativeSocket,{construct(target,args,newTarget){
        const url = new URL(args[0],location.href);
        if(!allowed.has(url.origin.replace(/^ws/,'http')))throw new DOMException('Socket origin blocked','SecurityError');
        return Reflect.construct(target,args,newTarget);
      }});
    }`,
        },
        session,
      );
    await this.send(
      "Target.setAutoAttach",
      {
        autoAttach: true,
        waitForDebuggerOnStart: true,
        flatten: true,
        filter: [{ type: "iframe" }, { exclude: true }],
      },
      session,
    );
  }
  async frames() {
    await Promise.all(this.children.values());
    if (this.failure) throw this.failure;
    const frames = new Map<
      string,
      { session: string; context: number; key: string }
    >();
    for (const session of this.sessions) {
      const { frameTree } = await this.send("Page.getFrameTree", {}, session);
      const visit = async (tree: Params, path: string) => {
        const id = tree.frame.id;
        const { executionContextId } = await this.send(
          "Page.createIsolatedWorld",
          { frameId: id, worldName: "gentle-browser" },
          session,
        );
        frames.set(id, { session, context: executionContextId, key: path });
        for (const [i, child] of (tree.childFrames || []).entries())
          await visit(child, path + "/" + i);
      };
      await visit(
        frameTree,
        session === this.session ? "main" : "remote:" + frameTree.frame.id,
      );
    }
    return [...frames.values()];
  }
  async evaluate(
    expression: string,
    frame?: { session: string; context: number },
    userGesture = false,
  ) {
    const result = await this.send(
      "Runtime.evaluate",
      {
        expression,
        contextId: frame?.context,
        userGesture,
        awaitPromise: true,
        returnByValue: true,
      },
      frame?.session,
    );
    if (result.exceptionDetails)
      throw new Error(
        result.exceptionDetails.exception?.description ||
          result.exceptionDetails.text,
      );
    return result.result.value;
  }
  async rows(scope?: string) {
    // A navigation can replace the isolated world between frame discovery and scanning.
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.scanRows(scope);
      } catch (error) {
        if (
          attempt >= 3 ||
          !(error instanceof Error) ||
          !/Cannot find context|Execution context was destroyed|No frame with given id/i.test(
            error.message,
          )
        )
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
  }
  private async scanRows(scope?: string) {
    const result: Row[] = [];
    for (const frame of await this.frames()) {
      const rows: Row[] = await this.evaluate(
        "(" + scan.toString() + ")(" + JSON.stringify(scope) + ")",
        frame,
      );
      for (const row of rows)
        result.push({
          ...row,
          loc: JSON.stringify([frame.key, ...JSON.parse(row.loc)]),
        });
    }
    return result;
  }
  async snapshot(options: {
    scope?: string;
    diff?: boolean;
    maxTokens?: number;
  }) {
    return this.snapshots.project(await this.rows(options.scope), options);
  }
  refreshControls: () => void = () => {};
  async enableHandoff(
    change: (owner: "agent" | "human") => void,
    current: () => { human: boolean; disabled: boolean; label: string },
  ) {
    const world = "gentle-browser-controls";
    const contexts = new Set<number>();
    this.refreshControls = () => {
      for (const contextId of contexts)
        void this.send("Runtime.evaluate", {
          contextId,
          expression:
            "globalThis.craftControl?.(" + JSON.stringify(current()) + ")",
        }).catch(() => {});
    };
    const created = (p: Params, id: string) => {
      if (
        id === this.session &&
        p.context.name === world &&
        this.policy.permits(p.context.origin)
      ) {
        contexts.add(p.context.id);
        this.refreshControls();
      }
    };
    const removed = (p: Params, id: string) => {
      if (id === this.session) contexts.delete(p.executionContextId);
    };
    const cleared = (_: Params, id: string) => {
      if (id === this.session) contexts.clear();
    };
    const called = (p: Params, id: string) => {
      if (
        id === this.session &&
        contexts.has(p.executionContextId) &&
        p.name === "__craftHuman" &&
        ["human", "agent", "ready"].includes(p.payload)
      ) {
        if (p.payload === "ready") this.refreshControls();
        else change(p.payload);
      }
    };
    for (const [event, listener] of Object.entries({
      "Runtime.executionContextCreated": created,
      "Runtime.executionContextDestroyed": removed,
      "Runtime.executionContextsCleared": cleared,
      "Runtime.bindingCalled": called,
    })) {
      this.client.on(event, listener);
      this.cleanup.push(() => this.client.off(event, listener));
    }
    await this.send("Runtime.enable");
    await this.send("Runtime.addBinding", {
      name: "__craftHuman",
      executionContextName: world,
    });
    await this.send("Page.addScriptToEvaluateOnNewDocument", {
      worldName: world,
      runImmediately: true,
      source: `if(window===top){const install=()=>{
      const host=document.createElement('aside');host.style.cssText='position:fixed;bottom:8px;right:8px;z-index:2147483647';
      const root=host.attachShadow({mode:'closed'});
      const btn=document.createElement('button');btn.disabled=true;
      btn.style.cssText='border-radius:18px;padding:8px 14px;background:#282b32;color:white;border:1px solid #8793a7';
      root.append(btn);let action;
      globalThis.craftControl=state=>{action=state.human?'agent':'human';btn.textContent=state.label;btn.disabled=state.disabled};
      btn.onclick=e=>{if(e.isTrusted && action && !btn.disabled)globalThis.__craftHuman(action)};
      globalThis.__craftHuman('ready');
      document.body?.append(host);
    };if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install()}`,
    });
  }
  async close() {
    for (const dispose of this.cleanup) dispose();
    await this.client
      .send("Target.closeTarget", { targetId: this.id })
      .catch(() => {});
  }
}

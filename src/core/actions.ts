import { setTimeout as sleep } from "node:timers/promises";
import type { Page } from "./page.ts";
import { ElementResolutionError, type Row } from "./snapshot.ts";

import { quick } from "./quick.ts";
export type Step = {
  action: string;
  target?: string;
  url?: string;
  value?: string;
  key?: string;
  expression?: string;
  timeoutMs?: number;
  scope?: string;
  diff?: boolean;
  maxTokens?: number;
};

function interact(
  path: string[],
  action: string,
  value: string,
  identity?: string,
) {
  let root: Document | ShadowRoot = document;
  let el: HTMLElement | null = null;
  for (const [i, selector] of path.entries()) {
    el = root.querySelector(selector);
    if (!el) return false;
    if (i < path.length - 1) {
      if (!el.shadowRoot) return false;
      root = el.shadowRoot;
    }
  }
  if (
    !el ||
    (
      globalThis as typeof globalThis & {
        craftNodes?: WeakMap<Element, string>;
      }
    ).craftNodes?.get(el) !== identity
  )
    return false;
  if (action === "click") el.click();
  if (action === "press") {
    el.focus();
    if (root.activeElement !== el)
      throw new Error("Keyboard target did not receive focus");
  }
  if (action === "fill") {
    if (
      el.matches(
        ":disabled, [readonly], [aria-disabled=true], [aria-readonly=true]",
      )
    )
      throw new Error("Text field cannot receive input");
    if (
      value &&
      (el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLInputElement &&
          ["text", "search", "url", "tel", "email", "password"].includes(
            el.type,
          )))
    ) {
      el.focus();
      if (root.activeElement !== el || el.readOnly || el.disabled)
        throw new Error("Text field cannot receive input");
      el.select();
      return "insertText";
    }
    if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    )
      el.value = value;
    else if (el.isContentEditable) el.textContent = value;
    else throw new Error("Target cannot be filled");
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  return true;
}
async function element(
  page: Page,
  step: Step,
  check: () => void,
  site: string,
) {
  const key = step.target || "";
  if (!key) throw new ElementResolutionError("permanent", "Missing target");
  const ref = key.startsWith("@");
  const explicit = key.startsWith("loc=");
  let loc = ref
    ? page.snapshots.locate(key)
    : explicit
      ? key.slice(4)
      : undefined;
  if (ref && !loc)
    throw new ElementResolutionError("permanent", "Unknown snapshot reference");
  if (explicit) {
    try {
      const p = JSON.parse(loc!);
      if (
        !Array.isArray(p) ||
        p.length < 2 ||
        !p.every((x) => typeof x === "string")
      )
        throw Error();
    } catch {
      throw new ElementResolutionError("permanent", "Invalid locator");
    }
  }
  const learned = (await page.learnings.entries(site)).get(key);

  const rows = await page.rows(step.scope);
  let row = rows.find(
    (r) =>
      r.loc === loc &&
      (!learned || (r.role === learned.role && r.name === learned.name)),
  );
  if (ref && (!row || row.identity !== page.snapshots.identity(key)))
    throw new ElementResolutionError(
      "permanent",
      "Stale snapshot reference; read a fresh snapshot",
    );
  if (!ref && !explicit) {
    const matches = rows.filter((r) =>
      learned
        ? r.role === learned.role && r.name === learned.name
        : r.name === key,
    );
    const candidates = matches.length
      ? matches
      : rows.filter((r) => r.name === (learned?.name || key));
    if (candidates.length > 1)
      throw new ElementResolutionError(
        "permanent",
        "Ambiguous target: " +
          key +
          " (" +
          candidates.length +
          " matches). Use scope or one of these locators: " +
          candidates
            .slice(0, 3)
            .map((r) => "loc=" + r.loc)
            .join(" | "),
      );
    row = candidates[0];
  }
  if (!row) {
    if (learned) await page.learnings.record(site, key, null);
    throw new ElementResolutionError("transient", "Target unavailable: " + key);
  }
  const [frameKey, ...path] = JSON.parse(row.loc);
  const frame = (await page.frames()).find((f) => f.key === frameKey);
  if (!frame) throw new ElementResolutionError("transient", "Frame changed");
  check();
  const interaction = await page.evaluate(
    "(" +
      interact.toString() +
      ")(" +
      [path, step.action, step.value || "", row.identity]
        .map((v) => JSON.stringify(v))
        .join(",") +
      ")",
    frame,
    step.action === "click",
  );
  if (!interaction)
    throw new ElementResolutionError("transient", "DOM changed");
  if (interaction === "insertText") {
    check();
    await page.send("Input.insertText", { text: step.value }, frame.session);
  }
  if (step.action === "press") {
    const key = step.key;
    if (!key) throw new Error("Expected key");
    const keyboard =
      key === "Enter"
        ? { key, code: "Enter", windowsVirtualKeyCode: 13 }
        : { key };
    check();
    await page.send(
      "Input.dispatchKeyEvent",
      {
        type: "keyDown",
        ...keyboard,
        text: key === "Enter" ? "\r" : key.length === 1 ? key : undefined,
      },
      frame.session,
    );
    await page.send(
      "Input.dispatchKeyEvent",
      { type: "keyUp", ...keyboard },
      frame.session,
    );
  }
  if (
    !ref &&
    !explicit &&
    !row.sensitive &&
    !(row.value && [key, row.name, row.loc].some((v) => v.includes(row.value!)))
  )
    await page.learnings.record(site, key, row);
}
export async function run(
  page: Page,
  steps: Step[],
  ownerCheck: () => void,
  signal?: AbortSignal,
  adoptPopup?: (targetId: string) => Promise<Page>,
  onStep?: (index: number, state: "running" | "completed" | "failed") => void,
  compact = false,
) {
  let completed = 0;
  const check = () => {
    if (signal?.aborted)
      throw new Error(
        "Browser batch cancelled. Completed steps: " +
          completed +
          " of " +
          steps.length,
      );
    ownerCheck();
  };
  check();
  const previousTabs = new Set<string>();
  if (steps.some((step) => step.action === "waitForNewTab")) {
    const { targetInfos } = await page.client.send("Target.getTargets");
    for (const target of targetInfos) previousTabs.add(target.targetId);
  }
  const outputs: unknown[] = [];
  for (const s of steps) {
    check();
    onStep?.(completed, "running");
    try {
      if (s.action === "navigate") {
        if (!s.url || !page.policy.permits(s.url))
          throw new Error("Navigation outside policy");
        const result = await page.send("Page.navigate", { url: s.url });
        if (result.errorText)
          throw new Error(
            "Navigation to " +
              new URL(s.url).origin +
              " failed: " +
              result.errorText,
          );
        const until = Date.now() + 15000;
        while (result.loaderId) {
          check();
          const { frameTree } = await page.send("Page.getFrameTree");
          if (
            frameTree.frame.loaderId === result.loaderId &&
            (await page.evaluate("document.readyState !== 'loading'"))
          )
            break;
          if (Date.now() > until) throw new Error("Navigation timeout");
          await sleep(20);
        }
      } else if (
        ["waitForUrl", "waitForNewTab", "waitForHeading"].includes(s.action)
      ) {
        const expected =
          s.action === "waitForUrl" ? new URL(s.url || "").href : undefined;
        if (s.action === "waitForHeading" && !s.target)
          throw new Error("Expected heading text");
        const deadline = Date.now() + (s.timeoutMs ?? 5000);
        if (!Number.isFinite(deadline)) throw new Error("Invalid timeout");
        while (true) {
          check();
          if (expected) {
            const { frameTree } = await page.send("Page.getFrameTree");
            if (frameTree.frame.url === expected) break;
          }
          if (
            s.action === "waitForHeading" &&
            (await page.rows(s.scope)).some(
              (row) => row.role === "heading" && row.name === s.target,
            )
          )
            break;
          if (s.action === "waitForNewTab") {
            const { targetInfos } = await page.client.send("Target.getTargets");
            const popup = targetInfos.find(
              (t: {
                type: string;
                openerId: string;
                url: string;
                targetId: string;
              }) =>
                t.type === "page" &&
                t.openerId === page.id &&
                !previousTabs.has(t.targetId) &&
                page.policy.permits(t.url),
            );
            if (popup) {
              previousTabs.add(popup.targetId);
              const adopted = await adoptPopup?.(popup.targetId);
              outputs.push({
                opened: true,
                origin: adopted?.origin ?? new URL(popup.url).origin,
                pageId: adopted?.id,
              });
              break;
            }
          }
          if (Date.now() >= deadline)
            throw new Error(
              s.action +
                " timed out after " +
                (s.timeoutMs ?? 5000) +
                " ms on " +
                (page.origin ?? "current page") +
                "; expected " +
                (s.action === "waitForHeading"
                  ? "heading was not observed"
                  : s.action === "waitForNewTab"
                    ? "allowed popup was not observed"
                    : "URL was not reached"),
            );
          await sleep(50);
        }
      } else if (["click", "fill", "press", "wait"].includes(s.action)) {
        const site = await page.evaluate("location.href");
        const until = Date.now() + (s.timeoutMs ?? 3000);
        if (!Number.isFinite(until)) throw new Error("Invalid timeout");
        while (true) {
          check();
          try {
            await element(page, s, check, site);
            break;
          } catch (e) {
            if (
              !(e instanceof ElementResolutionError) ||
              e.kind === "permanent" ||
              Date.now() >= until
            )
              throw e;
            await sleep(50);
          }
        }
      } else if (s.action === "snapshot") outputs.push(await page.snapshot(s));
      else if (s.action === "evaluate")
        outputs.push(await page.evaluate(s.expression || "undefined"));
      else if (["markdown", "screenshot", "capture", "pdf"].includes(s.action))
        outputs.push(
          await quick(
            page,
            s.action === "capture" ? "screenshot" : s.action,
            s.maxTokens,
            check,
          ),
        );
      else throw new Error("Unknown batch action: " + s.action);
    } catch (error) {
      onStep?.(completed, "failed");
      if (error instanceof Error)
        error.message =
          "Step " +
          (completed + 1) +
          "/" +
          steps.length +
          " (" +
          s.action +
          ") on " +
          (page.origin ?? "initial page") +
          ": " +
          error.message;
      throw error;
    }
    onStep?.(completed, "completed");
    completed++;
  }
  check();
  if (compact)
    outputs.push(
      steps.at(-1)?.action === "press"
        ? { completed, outcome: "key dispatched; page effect unverified" }
        : { completed },
    );
  else if (steps.at(-1)?.action !== "snapshot")
    outputs.push(await page.snapshot({ diff: true }));
  check();
  return outputs;
}
export async function listLearnings(page: Page) {
  return Object.fromEntries(
    await page.learnings.entries(await page.evaluate("location.href")),
  );
}

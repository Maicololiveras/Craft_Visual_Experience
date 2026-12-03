export interface Row {
  identity?: string;
  sensitive?: boolean;
  loc: string;
  role: string;
  name: string;
  value?: string;
}
export type VisibleRow = Row & { ref: string };
export class ElementResolutionError extends Error {
  kind: "transient" | "permanent";
  constructor(kind: "transient" | "permanent", message: string) {
    super(message);
    this.kind = kind;
  }
}
// Serialized into each isolated frame world. Locators encode shadow boundaries as JSON.
export function scan(scope?: string) {
  const world = globalThis as typeof globalThis & {
    craftNodes?: WeakMap<Element, string>;
  };
  const identities = (world.craftNodes ??= new WeakMap());
  const rows: Row[] = [];
  function labelText(el?: Element | null): string {
    if (!el) return "";
    // innerText on hidden ARIA labels falls back to textContent, including styles.
    const parts: string[] = [];
    const walker = el.ownerDocument.createTreeWalker(
      el,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
          return (node as Element).matches(
            "style,script,template,noscript,[aria-hidden=true],[hidden]",
          )
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_SKIP;
        },
      },
    );
    while (walker.nextNode()) parts.push(walker.currentNode.textContent || "");
    return parts.join("").trim();
  }
  const selector = (el: Element, root: Document | ShadowRoot) => {
    if (el.id && root.querySelectorAll("#" + CSS.escape(el.id)).length === 1)
      return "#" + CSS.escape(el.id);
    const path: string[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const tag = e.localName;
      const index = e.parentElement
        ? [...e.parentElement.children]
            .filter((s) => s.localName === tag)
            .indexOf(e) + 1
        : 1;
      path.unshift(CSS.escape(tag) + ":nth-of-type(" + index + ")");
    }
    return path.join(">");
  };
  const visit = (
    root: Document | ShadowRoot,
    prefix: string[],
    inside: boolean,
  ) => {
    const scopes = scope ? [...root.querySelectorAll(scope)] : [];
    for (const el of root.querySelectorAll("*")) {
      const active = inside || !scope || scopes.some((s) => s.contains(el));
      if (el.shadowRoot)
        visit(el.shadowRoot, [...prefix, selector(el, root)], active);
      if (
        !active ||
        !el.matches(
          "a[href],button,input:not([type=hidden]),select,textarea,[role],h1,h2,h3,h4,h5,h6,summary,[contenteditable=true]",
        ) ||
        el.closest("[hidden],[inert],[aria-hidden=true]") ||
        getComputedStyle(el).visibility !== "visible" ||
        !el.getClientRects().length
      )
        continue;
      const tag = el.localName;
      const input = el as HTMLInputElement;
      const role =
        el.getAttribute("role") ||
        (
          {
            a: "link",
            button: "button",
            input:
              (
                {
                  checkbox: "checkbox",
                  radio: "radio",
                  button: "button",
                  submit: "button",
                } as Record<string, string>
              )[input.type] || "textbox",
            textarea: "textbox",
            select: "combobox",
            h1: "heading",
            h2: "heading",
            h3: "heading",
            h4: "heading",
            h5: "heading",
            h6: "heading",
          } as Record<string, string>
        )[tag] ||
        tag;
      const labelled = (el.getAttribute("aria-labelledby") || "")
        .split(/\s+/)
        .map((id) => labelText(root.getElementById(id)))
        .join(" ")
        .trim();
      const privateInput =
        input.type === "password" ||
        /(?:^|\s)(?:username|current-password|new-password|one-time-code|cc-[a-z-]+)(?:$|\s)/i.test(
          el.getAttribute("autocomplete") || "",
        ) ||
        /(?:otp|passcode|verification.?code|password)/i.test(
          [
            el.id,
            el.getAttribute("name"),
            labelled,
            el.getAttribute("aria-label"),
          ].join(" "),
        );
      const name = (
        labelled ||
        el.getAttribute("aria-label") ||
        labelText(input.labels?.[0]) ||
        (!privateInput &&
          ["submit", "button", "reset"].includes(input.type) &&
          input.value) ||
        (!privateInput && labelText(el)) ||
        input.placeholder ||
        el.getAttribute("title") ||
        ""
      )
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 500);
      const row: Row = {
        loc: JSON.stringify([...prefix, selector(el, root)]),
        role,
        name,
      };
      if (!privateInput && ["input", "select", "textarea"].includes(tag))
        row.value = input.value.slice(0, 200);
      if (!identities.has(el))
        identities.set(
          el,
          Array.from(crypto.getRandomValues(new Uint32Array(3))).join("."),
        );
      if (privateInput) row.sensitive = true;
      row.identity = identities.get(el);
      rows.push(row);
    }
  };
  visit(document, [], false);
  return rows;
}
export class Snapshots {
  private baselines = new Map<string, Map<string, VisibleRow>>();
  private next = 0;
  private refs = new Map<string, string>();
  private identities = new Map<string, string | undefined>();
  clear() {
    this.baselines.clear();
    this.refs.clear();
    this.identities.clear();
  }
  identity(ref: string) {
    return this.identities.get(ref);
  }
  locate(ref: string) {
    return this.refs.get(ref);
  }
  project(
    rows: Row[],
    options: { scope?: string; diff?: boolean; maxTokens?: number } = {},
  ) {
    const key = options.scope || "";
    const old = this.baselines.get(key) || new Map<string, VisibleRow>();
    const current = new Map<string, VisibleRow>();
    const changes: { op: string; node: VisibleRow }[] = [];
    for (const row of rows) {
      const before = old.get(row.loc);
      const { identity, sensitive, ...visible } = row;
      const ref =
        before && this.identities.get(before.ref) === identity
          ? before.ref
          : "@" + ++this.next;
      this.identities.set(ref, identity);
      const node = { ...visible, ref };
      current.set(row.loc, node);
      this.refs.set(ref, row.loc);
      if (
        !options.diff ||
        !before ||
        JSON.stringify(before) !== JSON.stringify(node)
      )
        changes.push({
          op: options.diff ? (before ? "modified" : "added") : "node",
          node,
        });
    }
    for (const [loc, node] of old)
      if (!current.has(loc)) {
        this.refs.delete(node.ref);
        if (options.diff) changes.push({ op: "removed", node });
      }
    const max = options.maxTokens;
    if (max !== undefined && (!Number.isSafeInteger(max) || max < 1))
      throw new Error("maxTokens must be a positive integer");
    let bytes = 2;
    const nodes = [];
    for (const item of changes) {
      const size =
        Buffer.byteLength(JSON.stringify(item)) + (nodes.length ? 1 : 0);
      if (max !== undefined && bytes + size > max * 4) break;
      bytes += size;
      nodes.push(item);
    }
    // Never advance a truncated delta past unseen changes.
    if (nodes.length < changes.length) {
      const partial = options.diff
        ? new Map(old)
        : new Map<string, VisibleRow>();
      for (const { op, node } of nodes)
        if (op === "removed") partial.delete(node.loc);
        else partial.set(node.loc, node);
      this.baselines.set(key, partial);
    } else this.baselines.set(key, current);
    this.refs.clear();
    for (const baseline of this.baselines.values())
      for (const node of baseline.values()) this.refs.set(node.ref, node.loc);
    for (const ref of this.identities.keys())
      if (!this.refs.has(ref)) this.identities.delete(ref);
    return {
      nodes,
      truncated: nodes.length !== changes.length,
      estimatedTokens: Math.ceil(bytes / 4),
    };
  }
}

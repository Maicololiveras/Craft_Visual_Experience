import { STATUS_CODES } from "node:http";
import type { CDP, Params } from "./cdp-client.ts";
export function origin(value: string) {
  const url = new URL(value);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hostname.includes("*")
  )
    throw new Error("Expected an exact HTTP(S) origin");
  return url.origin;
}
export function networkPolicy(values?: string[]) {
  const origins = values && new Set(values.map(origin));
  const source =
    origins &&
    [...origins].flatMap((o) => [o, o.replace(/^http/, "ws")]).join(" ");
  return {
    origins: origins && [...origins],
    permits(value: string) {
      try {
        const o = origin(value);
        return !origins || origins.has(o);
      } catch {
        return false;
      }
    },
    // Delivered by Chromium before scripts run. Worker restriction also covers service workers.
    csp:
      "worker-src 'none'" +
      (origins ? "; connect-src " + (source || "'none'") : ""),
  };
}
export async function guard(
  client: CDP,
  session: string,
  policy: ReturnType<typeof networkPolicy>,
) {
  const send = (method: string, params: Params = {}) =>
    client.send(method, params, session);
  const paused = async (p: Params, id: string) => {
    if (id !== session) return;
    const args = { requestId: p.requestId };
    try {
      if (!policy.permits(p.request.url))
        await send("Fetch.failRequest", {
          ...args,
          errorReason: "BlockedByClient",
        });
      else if (p.responseStatusCode && !p.responseErrorReason)
        await send("Fetch.continueResponse", {
          ...args,
          responseCode: p.responseStatusCode,
          // HTTP/2 has no reason phrase. CDP requires one when replacing headers.
          responsePhrase: p.responseStatusText || STATUS_CODES[p.responseStatusCode] || "Response",
          responseHeaders: [
            ...(p.responseHeaders || []),
            { name: "Content-Security-Policy", value: policy.csp },
          ],
        });
      else
        await send("Fetch.continueRequest", {
          ...args,
          interceptResponse: true,
        });
    } catch {
      await send("Fetch.failRequest", { ...args, errorReason: "Failed" }).catch(
        () => {},
      );
    }
  };
  client.on("Fetch.requestPaused", paused);
  try {
    await send("Network.enable");
    await send("Network.setBypassServiceWorker", { bypass: true });
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: "*", resourceType: "Document", requestStage: "Request" },
      ],
    });
  } catch (error) {
    client.off("Fetch.requestPaused", paused);
    throw error;
  }
  return () => client.off("Fetch.requestPaused", paused);
}

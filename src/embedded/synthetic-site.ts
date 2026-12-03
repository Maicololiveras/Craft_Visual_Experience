import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Page } from "../core/page.ts";
export async function syntheticSite() {
  const server = createServer((req, res) => {
    if (
      req.headers.host !== address.host ||
      req.url !== "/fixture" ||
      req.method !== "GET"
    ) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; frame-ancestors 'none'",
    );
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    res.end(
      '<button style="position:absolute;left:20px;top:20px;width:180px;height:80px" onclick="if(event.isTrusted)this.textContent=\'Confirmado\'">Confirmar</button><input aria-label="Texto de prueba" style="position:absolute;top:120px;left:20px"><div style="height:1200px"></div>',
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = new URL(
    "http://127.0.0.1:" + (server.address() as AddressInfo).port,
  );
  return {
    origin: address.origin,
    async load(page: Page) {
      await page.send("Page.navigate", { url: address.origin + "/fixture" });
      const until = Date.now() + 8000;
      while (!(await page.evaluate("!!document.querySelector('button')"))) {
        if (Date.now() > until) throw new Error("Synthetic page did not load");
        await new Promise((r) => setTimeout(r, 30));
      }
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

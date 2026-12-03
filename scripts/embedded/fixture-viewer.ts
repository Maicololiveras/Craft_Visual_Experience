// Isolated transport experiment. No extension registration or arbitrary browsing.
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import type { Page } from "../../src/core/page.ts";
import { Spaces, type TaskSpace } from "../../src/core/space-manager.ts";

export async function fixtureViewer() {
  const key = randomBytes(24).toString("hex");
  const path = "/" + key;
  const spaces = new Spaces();
  let space: TaskSpace, page: Page;
  let frames = 0,
    bytes = 0,
    stream: ServerResponse | undefined;
  let epoch = 0,
    ready = false;
  const width = 640,
    height = 360;
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.host !== address.host) {
        res.writeHead(403).end();
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      if (req.method === "GET" && req.url === "/fixture") {
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; frame-ancestors 'none'",
        );
        res.setHeader("Content-Type", "text/html;charset=utf-8");
        res.end(
          '<button style="position:absolute;left:20px;top:20px;width:180px;height:80px" onclick="if(event.isTrusted)this.textContent=\'Confirmado\'">Confirmar</button>',
        );
        return;
      }
      if (req.method === "GET" && req.url === path) {
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'none'; img-src data:; script-src 'unsafe-inline'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
        );
        res.setHeader("Content-Type", "text/html;charset=utf-8");
        res.end(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Prueba de visor · Gentle Browser</title><style>body{font:16px system-ui;margin:24px;background:#f2f5fa;color:#253043}img{display:block;width:min(100%,640px);height:auto;border-radius:8px}output{display:block;margin:12px 0}</style><h1>Prueba de interacción</h1><output aria-live="polite">Conectando</output><img width="640" height="360" alt="Página de prueba interactiva"><script>
        const img=document.querySelector("img"), status=document.querySelector("output");
        const events=new EventSource(location.pathname+"/frames");let frameEpoch;
        events.onmessage=e=>{const f=JSON.parse(e.data);img.onload=()=>{frameEpoch=f.epoch;status.textContent="Página de prueba disponible"};img.src="data:image/jpeg;base64,"+f.image};
        events.onerror=()=>{frameEpoch=undefined;img.removeAttribute("src");status.textContent="Desconectado";events.close()};
        img.onclick=async e=>{if(!e.isTrusted||!frameEpoch)return;const r=img.getBoundingClientRect();const x=Math.floor((e.clientX-r.left)*640/r.width),y=Math.floor((e.clientY-r.top)*360/r.height);
        const result=await fetch(location.pathname+"/click?"+new URLSearchParams({x,y,epoch:frameEpoch}),{method:"POST"});if(!result.ok)status.textContent="Entrada rechazada"};
        </script></html>`);
        return;
      }
      if (
        req.url === path + "/frames" &&
        req.method === "GET" &&
        ready &&
        !stream
      ) {
        const active = ++epoch;
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.flushHeaders();
        stream = res;
        res.on("close", () => {
          if (epoch === active) {
            stream = undefined;
            epoch++;
            void page.send("Page.stopScreencast").catch(() => {});
          }
        });
        await page.send("Page.startScreencast", {
          format: "jpeg",
          quality: 70,
          maxWidth: width,
          maxHeight: height,
        });
        return;
      }
      const url = new URL(req.url || "/", address);
      if (
        req.method === "POST" &&
        url.pathname === path + "/click" &&
        req.headers.origin === address.origin &&
        stream &&
        Number(url.searchParams.get("epoch")) === epoch
      ) {
        const x = Number(url.searchParams.get("x")),
          y = Number(url.searchParams.get("y"));
        if (
          !Number.isInteger(x) ||
          !Number.isInteger(y) ||
          x < 0 ||
          x >= width ||
          y < 0 ||
          y >= height
        ) {
          res.writeHead(400).end();
          return;
        }
        if (
          space.owner !== "human" ||
          space.pausing ||
          space.controlPage !== page.id
        ) {
          res.writeHead(409).end();
          return;
        }
        const inputEpoch = space.epoch;
        for (const type of ["mousePressed", "mouseReleased"]) {
          if (inputEpoch !== space.epoch || space.owner !== "human")
            throw new Error("Revoked");
          await page.send("Input.dispatchMouseEvent", {
            type,
            x,
            y,
            button: "left",
            clickCount: 1,
          });
        }
        res.writeHead(204).end();
        return;
      }
      res.writeHead(404).end();
    } catch {
      if (!res.headersSent) res.writeHead(409);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = new URL(
    "http://127.0.0.1:" + (server.address() as AddressInfo).port,
  );
  const close = async () => {
    ready = false;
    epoch++;
    stream?.end();
    server.close();
    server.closeAllConnections();
    await spaces.shutdown();
  };
  try {
    space = await spaces.useOrCreateTaskSpace("synthetic", {
      headless: true,
      allowOrigins: [address.origin],
    });
    page = space.page();
    await page.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await page.send("Page.navigate", { url: address.origin + "/fixture" });
    const until = Date.now() + 8000;
    while (!(await page.evaluate("!!document.querySelector('button')"))) {
      if (Date.now() > until) throw new Error("Fixture did not load");
      await new Promise((r) => setTimeout(r, 30));
    }
    await space.handOff(page.id);
    page.client.on("Page.screencastFrame", (event, session) => {
      if (session !== page.session) return;
      if (
        stream &&
        !stream.writableNeedDrain &&
        ready &&
        space.owner === "human" &&
        !space.pausing
      ) {
        stream.write(
          "data:" + JSON.stringify({ epoch, image: event.data }) + "\n\n",
        );
        frames++;
        bytes += Buffer.byteLength(event.data, "base64");
      }
      void page
        .send("Page.screencastFrameAck", { sessionId: event.sessionId })
        .catch(() => {});
    });
    ready = true;
    return {
      url: address.origin + path,
      space,
      page,
      close,
      metrics: () => ({ frames, bytes }),
    };
  } catch (e) {
    await close();
    throw e;
  }
}

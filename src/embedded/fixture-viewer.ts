// Isolated transport experiment. No extension registration or arbitrary browsing.
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { run } from "../core/actions.ts";
import type { Page } from "../core/page.ts";
import { Spaces, type TaskSpace } from "../core/space-manager.ts";

export async function fixtureViewer() {
  const key = randomBytes(24).toString("hex");
  const path = "/" + key;
  const cookie = "craftViewer=" + randomBytes(32).toString("hex");
  let claimed = false;
  let binding:
    | {
        surface: number;
        space: string;
        page: string;
        epoch: number;
        protected: boolean;
      }
    | undefined;
  const isBound = () =>
    binding?.space === space.id &&
    binding.page === page.id &&
    binding.epoch === space.epoch;
  let full: Awaited<ReturnType<Page["snapshot"]>> | undefined;
  const spaces = new Spaces();
  let space: TaskSpace, page: Page;
  let displayed = false;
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
          '<button style="position:absolute;left:20px;top:20px;width:180px;height:80px" onclick="if(event.isTrusted)this.textContent=\'Confirmado\'">Confirmar</button><input aria-label="Texto de prueba" style="position:absolute;top:120px;left:20px"><div style="height:1200px"></div>',
        );
        return;
      }
      if (req.method === "GET" && req.url === path) {
        if (claimed && req.headers.cookie !== cookie) {
          res.writeHead(403).end();
          return;
        }
        claimed = true;
        res.setHeader(
          "Set-Cookie",
          cookie + "; HttpOnly; SameSite=Strict; Path=" + path,
        );
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'none'; img-src data:; script-src 'unsafe-inline'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
        );
        res.setHeader("Content-Type", "text/html;charset=utf-8");
        res.end(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Prueba de visor · Gentle Browser</title><style>body{font:16px system-ui;margin:24px;background:#f2f5fa;color:#253043}img{display:block;width:min(100%,640px);height:auto;border-radius:8px}output{display:block;margin:12px 0}</style><h1>Prueba de interacción</h1><output aria-live="polite">Conectando</output><button id="take" disabled>Tomar control</button><button id="giveBack" disabled>Devolver al agente</button><img width="640" height="360" alt="Página de prueba interactiva"><script>
        const img=document.querySelector("img"), status=document.querySelector("output");
        const events=new EventSource(location.pathname+"/frames");let frameEpoch,returning=false;let inputQueue=Promise.resolve();
        function input(kind,params){const stamp=frameEpoch;inputQueue=inputQueue.then(()=>fetch(location.pathname+"/"+kind+"?"+new URLSearchParams({...params,epoch:stamp}),{method:"POST"})).then(r=>{if(!r.ok)throw new Error()}).catch(()=>{status.textContent="Entrada rechazada"});}
        events.onmessage=e=>{const f=JSON.parse(e.data);if(returning&&f.human)return;img.onload=()=>{if(returning&&f.human)return;frameEpoch=f.human?f.epoch:undefined;status.textContent=f.human?"Página de prueba disponible":"Visor vinculado";if(!img.dataset.displayed){img.dataset.displayed="1";void fetch(location.pathname+"/displayed",{method:"POST"});}};img.src="data:image/jpeg;base64,"+f.image};
        events.onerror=()=>{frameEpoch=undefined;img.removeAttribute("src");status.textContent="Desconectado";events.close()};
        events.addEventListener("paired",()=>{take.disabled=false;status.textContent="Visor vinculado"});
        take.onclick=async e=>{if(!e.isTrusted)return;take.disabled=true;
          const response=await fetch(location.pathname+"/take",{method:"POST"});
          if(response.ok)giveBack.disabled=false;else status.textContent="Relevo rechazado";};
        giveBack.onclick=async e=>{if(!e.isTrusted||!frameEpoch)return;
          const ticket=frameEpoch;returning=true;giveBack.disabled=true;frameEpoch=undefined;img.onload=null;img.removeAttribute("src");
          await inputQueue;const res=await fetch(location.pathname+"/return?"+new URLSearchParams({epoch:ticket}),{method:"POST"});
          status.textContent=res.ok?"Contexto verificado":"Devolución pendiente";};
        img.tabIndex=0;
        img.onwheel=e=>{if(e.isTrusted&&frameEpoch){e.preventDefault();input("wheel",{dy:e.deltaY})}};
        img.onkeydown=e=>{if(!e.isTrusted||!frameEpoch||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
          if([...e.key].length===1){e.preventDefault();input("text",{text:e.key})}};
        img.onclick=async e=>{if(!e.isTrusted||!frameEpoch)return;const r=img.getBoundingClientRect();const x=Math.floor((e.clientX-r.left)*640/r.width),y=Math.floor((e.clientY-r.top)*360/r.height);
        img.focus();input("click",{x,y})};
        </script></html>`);
        return;
      }
      if (req.headers.cookie !== cookie) {
        res.writeHead(403).end();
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
        if (binding && space.owner === "agent")
          stream.write("event: paired\ndata: {}\n\n");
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
      if (
        req.method === "POST" &&
        req.url === path + "/take" &&
        req.headers.origin === address.origin &&
        binding &&
        stream &&
        space.owner === "agent" &&
        binding.epoch === space.epoch + 1
      ) {
        await space.handOff(page.id);
        if (!isBound()) throw new Error("Revoked handoff");
        await page.send("Page.stopScreencast");
        await page.send("Page.startScreencast", {
          format: "jpeg",
          quality: 70,
          maxWidth: width,
          maxHeight: height,
        });
        res.writeHead(204).end();
        return;
      }
      if (
        req.method === "POST" &&
        req.url === path + "/displayed" &&
        req.headers.origin === address.origin &&
        binding &&
        stream
      ) {
        displayed = true;
        res.writeHead(204).end();
        return;
      }
      const url = new URL(req.url || "/", address);
      if (
        req.method === "POST" &&
        ["/click", "/text", "/wheel", "/return"].some(
          (s) => url.pathname === path + s,
        ) &&
        isBound() &&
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
        if (url.pathname === path + "/return") {
          space.takeOver();
          await page.send("Page.stopScreencast");
          const returned = space.epoch;
          const snapshot = await space.read(async () => {
            const before = await page.send("Page.getFrameTree");
            const result = await page.snapshot({ diff: false });
            const after = await page.send("Page.getFrameTree");
            if (
              before.frameTree.frame.loaderId !==
                after.frameTree.frame.loaderId ||
              before.frameTree.frame.url !== after.frameTree.frame.url ||
              result.truncated
            )
              throw new Error("Unstable return");
            return result;
          });
          if (
            returned !== space.epoch ||
            space.needsSnapshot !== page.id ||
            space.page(page.id) !== page
          )
            throw new Error("Revoked return");
          full = snapshot;
          await page.send("Page.startScreencast", {
            format: "jpeg",
            quality: 70,
            maxWidth: width,
            maxHeight: height,
          });
          space.needsSnapshot = undefined;
          space.changed();
          res.writeHead(204).end();
          return;
        }
        if (url.pathname === path + "/text") {
          const text = url.searchParams.get("text") || "";
          if ([...text].length !== 1) {
            res.writeHead(400).end();
            return;
          }
          await page.send("Input.insertText", { text });
          res.writeHead(204).end();
          return;
        }
        if (url.pathname === path + "/wheel") {
          const dy = Number(url.searchParams.get("dy"));
          if (!Number.isFinite(dy)) {
            res.writeHead(400).end();
            return;
          }
          await page.send("Input.dispatchMouseEvent", {
            type: "mouseWheel",
            x: 80,
            y: 160,
            deltaX: 0,
            deltaY: Math.max(-640, Math.min(640, dy)),
          });
          res.writeHead(204).end();
          return;
        }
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

    page.client.on("Page.screencastFrame", (event, session) => {
      if (session !== page.session) return;
      if (
        stream &&
        !stream.writableNeedDrain &&
        ready &&
        binding &&
        (isBound() ||
          (space.owner === "agent" &&
            (binding.epoch === space.epoch + 1 ||
              (full && binding.epoch + 1 === space.epoch)))) &&
        !space.pausing
      ) {
        stream.write(
          "data:" +
            JSON.stringify({
              epoch,
              human: space.owner === "human",
              image: event.data,
            }) +
            "\n\n",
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
      async bind(ack: {
        surface: number;
        space: string;
        page: string;
        epoch: number;
        protected: boolean;
      }) {
        if (
          binding ||
          !ack.protected ||
          ack.space !== space.id ||
          ack.page !== page.id ||
          ack.epoch !== space.epoch + 1 ||
          !Number.isSafeInteger(ack.surface) ||
          ack.surface < 0
        )
          throw new Error("Invalid surface binding");
        binding = { ...ack };
        if (stream) {
          stream.write("event: paired\ndata: {}\n\n");
          await page.send("Page.stopScreencast");
          await page.send("Page.startScreencast", {
            format: "jpeg",
            quality: 70,
            maxWidth: width,
            maxHeight: height,
          });
        }
      },
      space,
      page,
      close,
      async writeSample(signal?: AbortSignal) {
        if (!binding || space.needsSnapshot)
          throw new Error("Wait for the verified context");
        await space.mutate(page.id, async (check) => {
          await run(
            page,
            [
              {
                action: "fill",
                target: "Texto de prueba",
                value: "Gentle Shell",
              },
            ],
            check,
            signal,
            undefined,
            undefined,
            true,
          );
          check();
        });
      },
      displayed: () => displayed,
      returnedSnapshot: () => full,
      metrics: () => ({ frames, bytes }),
    };
  } catch (e) {
    await close();
    throw e;
  }
}

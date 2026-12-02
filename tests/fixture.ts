import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
export async function fixture() {
  const requests: string[] = [];
  const server = createServer((req, res) => {
    const path = req.url || "/";
    requests.push(path);
    if (path === "/asset.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end("/*" + "x".repeat(128 * 1024) + "*/");
      return;
    }
    if (path === "/asset.svg") {
      res.setHeader("Content-Type", "image/svg+xml");
      res.end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><desc>' +
          "x".repeat(128 * 1024) +
          "</desc></svg>",
      );
      return;
    }
    if (path === "/sw.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end("");
      return;
    }
    if (path === "/style.css") {
      res.setHeader("Content-Type", "text/css");
      res.end("body{color:#222}");
      return;
    }
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    if (path === "/login-start") {
      res.end(
        '<a href="/login" target="_blank" rel="opener">Iniciar sesión</a>',
      );
      return;
    }
    if (path === "/login") {
      res.end(
        '<form action="/signed-in"><input type="password" aria-label="Clave"><button>Entrar</button></form>',
      );
      return;
    }
    if (path.split("?")[0] === "/signed-in") {
      res.end("<h1>Acceso confirmado</h1>");
      return;
    }
    if (path.split("?")[0] === "/frame") {
      res.end('<button id="frame">Frame button</button>');
      return;
    }
    res.end(
      '<main><script src="/asset.js"></script><img src="/asset.svg"><link rel="stylesheet" href="/style.css"><form><input aria-label="Query"><button type="button" id="save" onclick="this.textContent=\'Saved\'">Save</button></form><div id="host"></div>' +
        Array.from(
          { length: 150 },
          (_, i) => '<a href="#' + i + '">Item ' + i + "</a>",
        ).join("") +
        '</main><iframe src="/frame"></iframe><script>document.querySelector("#host").attachShadow({mode:"open"}).innerHTML=\'<button>Shadow button</button>\'</script>',
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: "http://127.0.0.1:" + (server.address() as AddressInfo).port,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

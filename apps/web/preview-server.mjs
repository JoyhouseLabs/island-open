// Build only our trusted activity player. A pack supplies JSON, never a Vite root,
// project configuration, HTML or public folder. Do not proxy any site requests.
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { learnerView } from "@island/contracts";
export async function preview(readPack, exportPack, wish) {
  const root = fileURLToPath(new URL("./", import.meta.url));
  const bundle = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      rollupOptions: { input: root + "pack-preview.html" },
    },
  });
  const assets = new Map(
    bundle.output.map((file) => [
      file.fileName === "pack-preview.html" ? "/" : "/" + file.fileName,
      file.type === "chunk" ? file.code : file.source,
    ]),
  );
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    );
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (req.headers.host !== "127.0.0.1:" + server.address().port) {
      res.writeHead(403).end();
      return;
    }
    if (
      exportPack &&
      req.method === "POST" &&
      (req.url === "/export" || (wish && req.url === "/wish")) &&
      req.headers.origin === "http://" + req.headers.host &&
      req.headers["content-type"] === "application/json"
    ) {
      try {
        let n = 0;
        const parts = [];
        for await (const part of req) {
          n += part.length;
          if (n > (req.url === "/wish" ? 4096 : 8388608)) {
            res.writeHead(413).end();
            return;
          }
          parts.push(part);
        }
        if (req.url === "/wish") {
          const draft = await wish.generate(
            JSON.parse(Buffer.concat(parts).toString()),
          );
          res
            .writeHead(200, {
              "Content-Type": "application/json; charset=utf-8",
            })
            .end(JSON.stringify(draft));
          return;
        }
        const bytes = exportPack(JSON.parse(Buffer.concat(parts).toString()));
        res
          .writeHead(200, { "Content-Type": "application/octet-stream" })
          .end(bytes);
      } catch (e) {
        res
          .writeHead(422, { "Content-Type": "text/plain; charset=utf-8" })
          .end(
            req.url === "/wish"
              ? "模型暂不可用或草稿未通过检查。请改写后重试。"
              : e.message,
          );
      }
      return;
    }
    if (req.method !== "GET") {
      res.writeHead(403).end();
      return;
    }
    if (
      exportPack &&
      req.url === "/editor.json" &&
      req.headers["x-island-editor"] === "1"
    ) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      try {
        res.end(
          JSON.stringify({ pack: await readPack(), wishLabel: wish?.label }),
        );
      } catch (e) {
        res.writeHead(422).end(JSON.stringify({ error: e.message }));
      }
      return;
    }
    if (req.url === "/preview.json") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      try {
        const pack = await readPack();
        if (!pack) throw Error("请从 /#edit 进入新世界编辑器。");
        res.end(
          JSON.stringify({ ...pack, lessons: pack.lessons.map(learnerView) }),
        );
      } catch (error) {
        res.writeHead(422).end(JSON.stringify({ error: error.message }));
      }
      return;
    }
    if (!assets.has(req.url)) {
      res.writeHead(404).end();
      return;
    }
    const mime =
      req.url === "/"
        ? "text/html"
        : req.url.endsWith(".css")
          ? "text/css"
          : "text/javascript";
    res
      .writeHead(200, { "Content-Type": mime + "; charset=utf-8" })
      .end(assets.get(req.url));
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  return server;
}

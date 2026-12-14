import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { preview } from "../../apps/web/preview-server.mjs";
import { readDirectory } from "./archive.mjs";

const sample = fileURLToPath(new URL("../../examples/forest-study/", import.meta.url));
let broken = false;
const server = await preview(async () => {
  if (broken) throw Error("manifest.json 格式错误");
  return readDirectory(sample);
});
const base = "http://127.0.0.1:" + server.address().port;
try {
  const html = await (await fetch(base)).text();
  assert.match(html, /id="preview"/);
  const data = await (await fetch(base + "/preview.json")).json();
  assert.equal(data.lessons.length, 2);
  assert.equal(data.scenes.length, 2);
  assert(!JSON.stringify(data).includes("correctIndex"));
  for (const path of ["/lessons/observe.json", "/manifest.json", "/api/auth/session"])
    assert.equal((await fetch(base + path)).status, 404);
  broken = true;
  const error = await fetch(base + "/preview.json");
  assert.equal(error.status, 422);
  assert.match((await error.json()).error, /manifest.json/);
  console.log("本机试玩检查通过");
} finally {
  server.close();
}

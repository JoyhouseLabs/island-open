#!/usr/bin/env node
import { localWish } from "./wish.mjs";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  buildArchive,
  createDirectory,
  digest,
  inspectArchive,
  preflightFlatMap,
  readDirectory,
} from "./archive.mjs";

const usage = `pnpm island create <新目录> [课程.json ...]
pnpm island validate <目录>
pnpm island dev <目录>
pnpm island edit <地图目录或.islandpack>
pnpm island world
pnpm island pack <目录> [输出.islandpack]
pnpm island inspect <文件.islandpack>`;
function summary({ manifest: m, lessons, scenes }) {
  console.log(m.title + " · " + m.id + "@" + m.version);
  console.log(m.author + " · " + m.license);
  console.log(
    lessons.length +
      " 门课，" +
      scenes.length +
      " 个场景。需要 " +
      m.requires.join("、"),
  );
  for (const l of lessons)
    console.log("  " + l.id + "  " + l.title + "（" + l.steps.length + " 步）");
  for (const s of scenes) console.log("  " + s.id + "  " + s.name);
}
function exportMap(input) {
  const bytes = buildArchive(input);
  preflightFlatMap(input);
  return bytes;
}
async function main([cmd, path, ...args]) {
  if (!cmd || cmd === "--help") return console.log(usage);
  if (cmd === "world" && path === undefined) {
    const { preview } = await import("../../apps/web/preview-server.mjs");
    const server = await preview(() => null, exportMap, localWish());
    console.log(
      "新建学习世界 http://127.0.0.1:" +
        server.address().port +
        "/#edit  请在退出前导出修改。",
    );
    return;
  }
  if (
    !path ||
    !["create", "validate", "pack", "inspect", "dev", "edit"].includes(cmd) ||
    (cmd !== "create" && args.length > (cmd === "pack" ? 1 : 0))
  )
    throw Error(usage);
  if (cmd === "create") return summary(await createDirectory(path, args));
  if (cmd === "inspect") {
    const { pack, hash } = await inspectArchive(path);
    summary(pack);
    console.log("校验通过 SHA-256 " + hash);
    return;
  }
  const read = async () =>
    cmd === "edit" && path.endsWith(".islandpack")
      ? (await inspectArchive(path)).pack
      : readDirectory(path);
  const pack = await read();
  preflightFlatMap(pack);
  const bytes = buildArchive(pack);
  summary(pack);
  if (cmd === "validate") return console.log("校验通过");
  if (cmd === "dev" || cmd === "edit") {
    const { preview } = await import("../../apps/web/preview-server.mjs");
    const server = await preview(
      read,
      cmd === "edit" ? exportMap : undefined,
      cmd === "edit" ? localWish() : undefined,
    );
    if (cmd === "edit")
      return console.log(
        "本机地图编辑器 http://127.0.0.1:" +
          server.address().port +
          "/#edit  请在退出前导出修改。",
      );
    console.log(
      "本机试玩 http://127.0.0.1:" +
        server.address().port +
        "  修改后刷新，Ctrl+C 退出。",
    );
    return;
  }
  const output = resolve(args[0] ?? resolve(path) + ".islandpack");
  if (!output.endsWith(".islandpack"))
    throw Error("输出文件名需以 .islandpack 结尾");
  await writeFile(output, bytes, { flag: "wx" });
  console.log(output + "\nSHA-256 " + digest(bytes));
}
main(process.argv.slice(2)).catch((e) => {
  console.error(
    e.code === "EEXIST" ? "目标已存在，请选择其他名称：" + e.path : e.message,
  );
  process.exitCode = 1;
});

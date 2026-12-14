import { createHash } from "node:crypto";
import { open, lstat, mkdir, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { zipSync, unzipSync } from "fflate";
import { activityRequirements,packManifestSchema, packSchema, lessonSchema } from "@island/contracts";

import { compilePackSpace, flatPackSpec } from "@island/world-core";

// Compatibility is separate from decoding. Old archives remain inspectable
// even if a site cannot safely activate their spawn or doorway.
export function preflightFlatMap({ manifest, scenes }) {
  if (manifest.schemaVersion !== 1 || !manifest.map) return;
  for (const [i, node] of manifest.map.scenes.entries()) {
    try {
      flatPackSpec(scenes[i], node.exits.includes("island"));
    } catch (error) {
      throw Error(member("scenes", node.id) + " · " + error.message);
    }
  }
}

function checkedPack(input) {
  const pack = parse(packSchema, input);
  for (const scene of pack.scenes) {
    if (!scene.space) continue;
    try {
      compilePackSpace(scene.space, scene.ground.size);
    } catch (error) {
      throw Error(member("scenes", scene.id) + " space：" + error.message);
    }
  }
  return pack;
}

const memberLimit = 512 * 1024;
const archiveLimit = 8 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });
export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const encode = (value) => Buffer.from(JSON.stringify(value, null, 2) + "\n");
const names = (manifest, kind) =>
  kind === "lessons" ? manifest.lessons : (manifest.map?.scenes.map((s) => s.id) ?? []);
const member = (kind, id) => kind + "/" + id + ".json";

function parse(schema, value, filename) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw Error(
    result.error.issues
      .map(({ path, message }) => {
        const [kind, index, ...rest] = path;
        if (filename) return filename + " " + path.join(".") + "：" + message;
        if (kind === "manifest") return "manifest.json " + path.slice(1).join(".") + "：" + message;
        if (typeof index === "number")
          return (
            member(kind, names(value.manifest, kind)[index]) + " " + rest.join(".") + "：" + message
          );
        return path.join(".") + "：" + message;
      })
      .join("\n"),
  );
}
function json(bytes, name) {
  try {
    return JSON.parse(decoder.decode(bytes));
  } catch {
    throw Error(name + "：请检查 UTF-8 编码和 JSON 语法");
  }
}
async function read(path, limit = memberLimit) {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > limit)
    throw Error(path + "：只允许不超过 " + limit + " 字节的普通文件");
  const file = await open(path, "r");
  try {
    const data = await file.readFile();
    if (data.length > limit) throw Error(path + "：文件过大");
    return data;
  } finally {
    await file.close();
  }
}
async function load(get) {
  let total = 0;
  async function loadJSON(name) {
    const data = await get(name);
    if (!data) throw Error(name + "：缺少清单声明的文件");
    total += data.length;
    if (total > archiveLimit) throw Error("内容合计超过 8 MiB");
    return json(data, name);
  }
  const manifest = parse(packManifestSchema, await loadJSON("manifest.json"), "manifest.json");
  const result = { manifest, lessons: [], scenes: [] };
  for (const kind of ["lessons", "scenes"]) {
    for (const id of names(manifest, kind)) result[kind].push(await loadJSON(member(kind, id)));
  }
  return checkedPack(result);
}
export async function readDirectory(dir) {
  return load(async (name) => {
    const folder = join(dir, dirname(name));
    if (!(await lstat(folder)).isDirectory()) throw Error(folder + "：请使用普通目录，不要使用符号链接");
    return read(join(dir, name));
  });
}
function files(pack) {
  const entries = { "manifest.json": encode(pack.manifest) };
  for (const kind of ["lessons", "scenes"])
    for (const item of pack[kind]) entries[member(kind, item.id)] = encode(item);
  return entries;
}
// This profile uses only stored entries. Local civil time keeps ZIP metadata
// identical across time zones. Never copy extra files from the source folder.
export function buildArchive(input) {
  const entries = files(checkedPack(input));
  const sorted = Object.keys(entries).sort();
  const sums = {};
  for (const name of sorted) {
    if (entries[name].length > memberLimit) throw Error(name + "：格式化后超过 512 KiB");
    sums[name] = digest(entries[name]);
  }
  const data = zipSync(
    { ...Object.fromEntries(sorted.map((key) => [key, entries[key]])), "checksums.json": encode(sums) },
    { level: 0, mtime: new Date(2000, 0, 1) },
  );
  if (data.length > archiveLimit) throw Error("归档超过 8 MiB");
  return Buffer.from(data);
}
export async function inspectArchive(path) {
  return inspectBytes(await read(path, archiveLimit));
}
export async function inspectBytes(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > archiveLimit) throw Error("归档超过 8 MiB");
  const seen = new Set();
  let total = 0;
  const entries = unzipSync(bytes, {
    filter: ({ name, size, originalSize, compression }) => {
      total += size;
      if (
        !/^(manifest\.json|checksums\.json|(lessons|scenes)\/[a-z0-9-]{2,40}\.json)$/.test(name) ||
        seen.has(name) ||
        seen.size >= 50 ||
        compression !== 0 ||
        size !== originalSize ||
        size > memberLimit ||
        total > archiveLimit
      )
        throw Error("归档含重复、未支持或超限的文件");
      seen.add(name);
      return true;
    },
  });
  const pack = await load((name) => entries[name]);
  // Rebuild to check checksums, CRC, headers and the exact member set together.
  // No archive entry is ever extracted to disk.
  if (!bytes.equals(buildArchive(pack))) throw Error("校验失败，请使用原目录重新打包，勿手工修改归档");
  return { pack, hash: digest(bytes) };
}
export async function createDirectory(dir, paths) {
  if (paths.length > 32) throw Error("每包最多 32 门课");
  const lessons = [];
  for (const path of paths) lessons.push(parse(lessonSchema, json(await read(path), path), path));
  if (!lessons.length)
    lessons.push({
      id: "cat-shapes",
      title: "拼出一只小猫",
      description: "观察小猫的耳朵，试着拆开再拼回去。",
      minutes: 5,
      trigger: "anywhere",
      steps: [
        {
          id: "look",
          kind: "reading",
          title: "耳朵藏在哪儿？",
          text: "拆开小猫，看看哪两个图形可以当耳朵。",
          demo: "cat-parts",
        },
        {
          id: "ears",
          kind: "choice",
          title: "找一找",
          text: "小猫的耳朵是什么形状？",
          options: ["圆形", "三角形", "椭圆形"],
          correctIndex: 1,
        },
        { id: "draw", kind: "cat-shapes", title: "我的小猫", text: "给小猫换种颜色，再说说你的发现。" },
      ],
    });
  const manifest = {
    schemaVersion: 1,
    id: "local/" + lessons[0].id,
    version: "1.0.0",
    title: lessons[0].title,
    author: "本地作者",
    license: "仅供本机试玩，分享前请确认授权",
    requires: ["lessons@1",...activityRequirements(lessons)],
    lessons: lessons.map((l) => l.id),
  };
  if (!paths.length)
    manifest.hints = [
      { lesson: "cat-shapes", optionalAI: "guide@1", fallback: "看看小猫头顶那两个尖尖的角。" },
    ];
  const pack = parse(packSchema, {
    manifest: parse(packManifestSchema, manifest, "manifest.json"),
    lessons,
    scenes: [],
  });
  await mkdir(dir);
  await mkdir(join(dir, "lessons"));
  for (const [name, data] of Object.entries(files(pack)))
    await writeFile(join(dir, name), data, { flag: "wx" });
  return pack;
}

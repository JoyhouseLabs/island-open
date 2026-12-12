import { execFileSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../", import.meta.url));
const origin = new URL(process.argv[2] || "https://island.joyhouse.chat");
if (origin.href !== origin.origin + "/" || !(origin.protocol === "https:" ||
    (origin.protocol === "http:" && ["localhost","127.0.0.1"].includes(origin.hostname)))) {
  throw Error("Use an HTTPS origin, or HTTP localhost for an isolated preview.");
}
const output = resolve(process.argv[3] || join(app,"dist/island-reading.aix"));
const temp = await mkdtemp(join(tmpdir(),"island-reading-"));
try {
  for (const file of ["app.js","app.json","AGENTS.md","pages","lib",".aix",".aixignore"])
    await cp(join(app,file),join(temp,file),{recursive:true});
  const page=join(temp,"pages/reader/index.ink");
  let source=await readFile(page,"utf8");
  // For guide pairing sessions, open the guide on first launch. Saved choices take precedence.
  if (process.argv[4] === "--guide") {
    const marker = 'const initialMode = "book";';
    if (!source.includes(marker)) throw Error("Missing initial mode declaration");
    source = source.replace(marker, 'const initialMode = "island";');
  }
  await writeFile(page,source.replace('"https://island.joyhouse.chat/api/guided"',JSON.stringify(origin.origin+"/api/guided")));
  await mkdir(dirname(output),{recursive:true});
  const cli=process.env.AIX_CLI || "aix";
  execFileSync(cli,["check",temp],{stdio:"inherit"});
  execFileSync(cli,["pack",temp,"-o",output],{stdio:"inherit"});
} finally {
  await rm(temp,{recursive:true,force:true});
}

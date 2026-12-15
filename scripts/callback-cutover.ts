import { loadEnvConfig } from "@next/env";
import { readFile } from "node:fs/promises";
loadEnvConfig(process.cwd());

async function main() {
  const { db } = await import("../src/platform/database");
  const { previewCallbackCutover, applyCallbackCutover } = await import("../src/modules/callbacks/infrastructure/cutover.repository");
  try {
    const args = process.argv.slice(2);
    if (!args.length) {
      console.log(JSON.stringify(await previewCallbackCutover(), null, 2));
      return;
    }
    if (args.length !== 4 || args[0] !== "--apply" || args[2] !== "--actor")
      throw new Error("Usage: tsx scripts/callback-cutover.ts [--apply reconciled-manifest.json --actor operator]");
    console.log(JSON.stringify(await applyCallbackCutover(JSON.parse(await readFile(args[1], "utf8")), args[3]), null, 2));
  } finally { await db().end(); }
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
